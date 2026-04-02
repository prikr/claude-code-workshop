import Anthropic from "@anthropic-ai/sdk";
import { chromium } from "playwright";

const DISPLAY_WIDTH = 1280;
const DISPLAY_HEIGHT = 800;

const client = new Anthropic();

// Parse URLs from command line
const urls = process.argv.slice(2);
if (urls.length === 0) {
  console.error("Usage: node judge.mjs <url1> <url2> <url3> ...");
  process.exit(1);
}

async function takeScreenshot(page) {
  const buffer = await page.screenshot({ type: "png" });
  return buffer.toString("base64");
}

async function handleAction(page, action) {
  switch (action.action) {
    case "screenshot":
      return await takeScreenshot(page);

    case "left_click":
      await page.mouse.click(action.coordinate[0], action.coordinate[1]);
      await page.waitForTimeout(500);
      return await takeScreenshot(page);

    case "scroll":
      const deltaX = action.scroll_direction === "left" ? -action.scroll_amount * 100
        : action.scroll_direction === "right" ? action.scroll_amount * 100 : 0;
      const deltaY = action.scroll_direction === "up" ? -action.scroll_amount * 100
        : action.scroll_direction === "down" ? action.scroll_amount * 100 : 0;
      await page.mouse.move(action.coordinate[0], action.coordinate[1]);
      await page.mouse.wheel(deltaX, deltaY);
      await page.waitForTimeout(600);
      return await takeScreenshot(page);

    case "key":
      await page.keyboard.press(action.text.replace("Return", "Enter"));
      await page.waitForTimeout(300);
      return await takeScreenshot(page);

    case "type":
      await page.keyboard.type(action.text);
      await page.waitForTimeout(300);
      return await takeScreenshot(page);

    case "mouse_move":
      await page.mouse.move(action.coordinate[0], action.coordinate[1]);
      return await takeScreenshot(page);

    case "wait":
      await page.waitForTimeout(2000);
      return await takeScreenshot(page);

    default:
      console.log(`  Unsupported action: ${action.action}`);
      return await takeScreenshot(page);
  }
}

async function judgeSite(browser, url, siteNumber, totalSites) {
  console.log(`\n${"=".repeat(60)}`);
  console.log(`🔍 Site ${siteNumber}/${totalSites}: ${url}`);
  console.log("=".repeat(60));

  const page = await browser.newPage({
    viewport: { width: DISPLAY_WIDTH, height: DISPLAY_HEIGHT },
  });

  await page.goto(url, { waitUntil: "networkidle", timeout: 15000 }).catch(() => {
    console.log("  Page load timeout, continuing anyway...");
  });

  // Wait for animations to settle
  await page.waitForTimeout(2000);

  const initialScreenshot = await takeScreenshot(page);

  // Grab source code for technical analysis
  const sourceHTML = await page.content();
  const scripts = await page.evaluate(() =>
    Array.from(document.querySelectorAll("script:not([src])")).map((s) => s.textContent).join("\n")
  );
  const externalScripts = await page.evaluate(() =>
    Array.from(document.querySelectorAll("script[src]")).map((s) => s.src)
  );
  const stylesheets = await page.evaluate(() =>
    Array.from(document.querySelectorAll("link[rel='stylesheet']")).map((l) => l.href)
  );
  const frameworks = await page.evaluate(() => {
    const hints = [];
    if (document.querySelector("[data-astro-cid]") || document.querySelector("astro-island")) hints.push("Astro");
    if (document.getElementById("__next")) hints.push("Next.js");
    if (document.getElementById("__nuxt")) hints.push("Nuxt");
    if (document.getElementById("app") || document.getElementById("root")) hints.push("React/Vue SPA");
    if (document.querySelector("[class*='tailwind']") || document.querySelector("[class*='tw-']") || document.querySelector("style")?.textContent?.includes("tailwindcss")) hints.push("Tailwind CSS");
    if (document.querySelector("link[href*='tailwind']")) hints.push("Tailwind CSS");
    if (document.querySelector("[data-aos]")) hints.push("AOS (scroll animations)");
    if (document.querySelector("[class*='framer']")) hints.push("Framer Motion");
    return hints;
  });

  // Truncate source for token efficiency
  const sourceSnippet = sourceHTML.substring(0, 8000);

  const messages = [
    {
      role: "user",
      content: [
        {
          type: "image",
          source: { type: "base64", media_type: "image/png", data: initialScreenshot },
        },
        {
          type: "text",
          text: `Je bent een strenge maar eerlijke jury voor een bio-pagina design competitie. Site ${siteNumber}/${totalSites}: ${url}

CONTEXT: Een marketeer (geen developer) heeft deze pagina gebouwd met Claude Code in 60 minuten. Je beoordeelt niet alleen hoe het eruitziet, maar ook hoe ambitieus en diepgaand er gebouwd is.

TECHNISCHE ANALYSE (bekijk dit mee):
- Gedetecteerde frameworks: ${frameworks.length > 0 ? frameworks.join(", ") : "Geen gedetecteerd (mogelijk vanilla HTML)"}
- Externe scripts: ${externalScripts.length > 0 ? externalScripts.join(", ") : "Geen"}
- Stylesheets: ${stylesheets.length > 0 ? stylesheets.join(", ") : "Inline/geen"}

SOURCE CODE (eerste 8000 chars):
\`\`\`html
${sourceSnippet}
\`\`\`

INLINE JAVASCRIPT:
\`\`\`js
${scripts.substring(0, 3000) || "Geen inline scripts"}
\`\`\`

OPDRACHT:
1. Bekijk de site grondig — scroll naar beneden, klik op interactieve elementen, test hover-effecten, check dark mode toggles, etc.
2. Beoordeel daarna op deze criteria:

BEOORDELING SITE ${siteNumber}:
- Creativiteit (1-10): Hoe origineel en uniek is de aanpak? Gaat het verder dan een standaard template?
- Design (1-10): Visuele kwaliteit, typografie, kleurgebruik, spacing, consistentie
- Inhoud (1-10): Is er echt nagedacht over de content? Persoonlijk verhaal? Of alleen placeholder-tekst?
- Technische diepgang (1-10): Welk framework is gebruikt? Is er een build-systeem? API-koppelingen? Componenten? Hoe ambitieus is de code-keuze voor iemand zonder programmeerervaring?
- Interactiviteit & wow-factor (1-10): Animaties, hover-effecten, scroll-gedrag, dark mode, API-data, easter eggs — alles wat laat zien dat ze de mogelijkheden van Claude hebben uitgebuit
- Totaal: [X/50]
- In één zin: [pakkende samenvatting voor live presentatie]`,
        },
      ],
    },
  ];

  let iterations = 0;
  const maxIterations = 15;

  while (iterations < maxIterations) {
    iterations++;

    const response = await client.beta.messages.create({
      model: "claude-sonnet-4-6",
      max_tokens: 4096,
      tools: [
        {
          type: "computer_20251124",
          name: "computer",
          display_width_px: DISPLAY_WIDTH,
          display_height_px: DISPLAY_HEIGHT,
        },
      ],
      messages,
      betas: ["computer-use-2025-11-24"],
    });

    // Process response
    const assistantContent = response.content;
    messages.push({ role: "assistant", content: assistantContent });

    let hasToolUse = false;
    let textOutput = "";
    const toolResults = [];

    for (const block of assistantContent) {
      if (block.type === "text") {
        textOutput += block.text;
      } else if (block.type === "tool_use") {
        hasToolUse = true;
        console.log(`  → ${block.input.action}${block.input.coordinate ? ` (${block.input.coordinate})` : ""}${block.input.scroll_direction ? ` ${block.input.scroll_direction}` : ""}`);

        const screenshot = await handleAction(page, block.input);
        toolResults.push({
          type: "tool_result",
          tool_use_id: block.id,
          content: [
            {
              type: "image",
              source: { type: "base64", media_type: "image/png", data: screenshot },
            },
          ],
        });
      }
    }

    if (!hasToolUse) {
      console.log(`\n${textOutput}`);
      await page.close();
      return textOutput;
    }

    messages.push({ role: "user", content: toolResults });
  }

  console.log("  Max iterations reached.");
  await page.close();
  return "Beoordeling niet afgerond (max iteraties bereikt)";
}

// Main
async function main() {
  console.log("🏆 Claude Jury — Bio-pagina Challenge");
  console.log(`${urls.length} sites te beoordelen\n`);

  const browser = await chromium.launch({ headless: false });
  const reviews = [];

  for (let i = 0; i < urls.length; i++) {
    const review = await judgeSite(browser, urls[i], i + 1, urls.length);
    reviews.push({ url: urls[i], review });
  }

  // Final verdict
  console.log(`\n${"=".repeat(60)}`);
  console.log("🏆 EINDOORDEEL");
  console.log("=".repeat(60));

  const verdictResponse = await client.messages.create({
    model: "claude-sonnet-4-6",
    max_tokens: 2048,
    messages: [
      {
        role: "user",
        content: `Je bent de hoofdjury van een bio-pagina design competitie voor marketeers die met AI (Claude Code) hebben gebouwd. Hier zijn de individuele beoordelingen:

${reviews.map((r, i) => `--- SITE ${i + 1}: ${r.url} ---\n${r.review}`).join("\n\n")}

Geef nu het EINDOORDEEL. Dit wordt live voorgelezen aan de groep, dus maak het leuk:

1. 🏆 RANKING — alle sites van beste naar slechtste, met score
2. 🥇 WINNAAR — wie wint en waarom (2-3 zinnen, enthousiast)
3. 🎖️ EERVOLLE VERMELDING — iemand die opviel in een specifieke categorie
4. 💡 OPVALLEND — wat viel je op als jury? Wie heeft Claude het beste uitgebuit? Wie heeft de meest ambitieuze technische keuzes gemaakt?

Praat in het Nederlands. Wees enthousiast maar eerlijk. Dit is een feestelijk moment.`,
      },
    ],
  });

  console.log(verdictResponse.content[0].text);

  await browser.close();
}

main().catch(console.error);
