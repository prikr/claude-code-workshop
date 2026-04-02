import Anthropic from "@anthropic-ai/sdk";
import { chromium } from "playwright";
import { readFileSync, writeFileSync } from "fs";
import { exec } from "child_process";

const client = new Anthropic();

// Read URLs from args or from sites.txt
let urls = process.argv.slice(2);
if (urls.length === 1 && urls[0].endsWith(".txt")) {
  urls = readFileSync(urls[0], "utf-8")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#"));
}
if (urls.length === 0) {
  console.error("Usage: node judge.mjs <url1> <url2> ...");
  console.error("   of: node judge.mjs sites.txt");
  process.exit(1);
}

async function collectSiteData(browser, url, index) {
  console.log(`📸 ${index + 1}/${urls.length} Verzamelen: ${url}`);

  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });

  await page.goto(url, { waitUntil: "networkidle", timeout: 15000 }).catch(() => {
    console.log("   Timeout, maar we gaan door...");
  });
  await page.waitForTimeout(2000);

  // Full-page screenshot, maar cap op 7500px hoogte (API max = 8000)
  const fullPage = await page.screenshot({
    type: "jpeg",
    quality: 75,
    fullPage: true,
    clip: { x: 0, y: 0, width: 1280, height: Math.min(7500, await page.evaluate(() => document.body.scrollHeight)) },
  });

  // Mobile screenshot
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(500);
  const mobile = await page.screenshot({
    type: "jpeg",
    quality: 75,
    fullPage: true,
    clip: { x: 0, y: 0, width: 390, height: Math.min(7500, await page.evaluate(() => document.body.scrollHeight)) },
  });

  // Source code & tech detection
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
    if (document.querySelector("link[href*='tailwind']") || document.querySelector("style")?.textContent?.includes("tailwindcss")) hints.push("Tailwind CSS");
    if (document.querySelector("[data-aos]")) hints.push("AOS (scroll animations)");
    if (document.querySelector("[class*='framer']")) hints.push("Framer Motion");
    return [...new Set(hints)];
  });

  // Count interesting things
  const stats = await page.evaluate(() => ({
    totalElements: document.querySelectorAll("*").length,
    images: document.querySelectorAll("img").length,
    links: document.querySelectorAll("a").length,
    buttons: document.querySelectorAll("button").length,
    forms: document.querySelectorAll("form").length,
    animations: document.querySelectorAll("[data-aos], .animate, [class*='transition'], [class*='animate']").length,
    sections: document.querySelectorAll("section").length,
    hasCanvas: !!document.querySelector("canvas"),
    hasSVG: document.querySelectorAll("svg").length,
    hasDarkMode: !!document.querySelector("[class*='dark']") || !!document.querySelector("[data-theme]"),
  }));

  await page.close();
  console.log(`   ✓ ${frameworks.join(", ") || "Vanilla HTML"} — ${stats.sections} secties, ${stats.images} afbeeldingen`);

  return {
    url,
    fullPage: fullPage.toString("base64"),
    mobile: mobile.toString("base64"),
    source: sourceHTML.substring(0, 10000),
    js: scripts.substring(0, 4000),
    externalScripts,
    stylesheets,
    frameworks,
    stats,
  };
}

async function judgeSites(sites) {
  console.log(`\n⚖️  Claude beoordeelt alle ${sites.length} sites...\n`);

  // Build one big message with all sites
  const content = [];

  for (let i = 0; i < sites.length; i++) {
    const s = sites[i];

    // Desktop screenshot
    content.push({
      type: "image",
      source: { type: "base64", media_type: "image/jpeg", data: s.fullPage },
    });

    // Mobile screenshot
    content.push({
      type: "image",
      source: { type: "base64", media_type: "image/jpeg", data: s.mobile },
    });

    // Technical context
    content.push({
      type: "text",
      text: `--- SITE ${i + 1}: ${s.url} ---
SCREENSHOT 1: Desktop (full page)
SCREENSHOT 2: Mobile (390px breed)

TECHNISCHE ANALYSE:
- Frameworks: ${s.frameworks.length > 0 ? s.frameworks.join(", ") : "Vanilla HTML/CSS/JS"}
- Externe scripts: ${s.externalScripts.length > 0 ? s.externalScripts.join(", ") : "Geen"}
- Stylesheets: ${s.stylesheets.length > 0 ? s.stylesheets.join(", ") : "Inline/geen"}
- Stats: ${s.stats.sections} secties, ${s.stats.images} afbeeldingen, ${s.stats.buttons} buttons, ${s.stats.links} links, ${s.stats.hasSVG} SVGs
- Canvas: ${s.stats.hasCanvas ? "Ja" : "Nee"} | Dark mode: ${s.stats.hasDarkMode ? "Ja" : "Nee"} | Animatie-elementen: ${s.stats.animations}

SOURCE CODE (eerste 10.000 chars):
\`\`\`html
${s.source}
\`\`\`

INLINE JAVASCRIPT:
\`\`\`js
${s.js || "Geen"}
\`\`\`
`,
    });
  }

  // Final instruction
  content.push({
    type: "text",
    text: `Je bent de hoofdjury van een bio-pagina competitie. ${sites.length} marketeers (geen developers) hebben met Claude Code in 60 minuten een persoonlijke bio-pagina gebouwd.

Je hebt zojuist alle ${sites.length} sites gezien: desktop screenshot, mobile screenshot, en de volledige source code.

BEOORDEEL ELKE SITE op deze criteria:
1. Creativiteit (1-10): Hoe origineel? Gaat het verder dan een standaard template? Eigen stijl?
2. Design (1-10): Visuele kwaliteit, typografie, kleurgebruik, spacing, consistentie. Zowel desktop als mobiel.
3. Inhoud (1-10): Echt persoonlijk verhaal? Of placeholder-tekst? Diepgang?
4. Technische diepgang (1-10): Welk framework? API-koppelingen? Componenten? Hoe ambitieus is het voor een niet-developer? Heeft deze persoon Claude echt uitgedaagd of is het bij de basis gebleven?
5. Interactiviteit & wow (1-10): Animaties, hover-effecten, dark mode, live data, canvas, easter eggs — alles wat laat zien dat de mogelijkheden zijn benut.

FORMAT per site:
SITE [nummer] — [url]
Creativiteit: [score] — [1 zin]
Design: [score] — [1 zin]
Inhoud: [score] — [1 zin]
Technische diepgang: [score] — [1 zin]
Interactiviteit & wow: [score] — [1 zin]
TOTAAL: [X/50]

Na alle individuele beoordelingen, geef het EINDOORDEEL:

🏆 RANKING — alle sites van hoog naar laag
🥇 WINNAAR — wie en waarom (2-3 zinnen, enthousiast)
🎖️ EERVOLLE VERMELDING — wie viel op in een specifieke categorie
💡 OPVALLEND — wie heeft Claude het beste uitgebuit? Wie maakte de meest ambitieuze technische keuzes?

Praat in het Nederlands. Wees enthousiast maar eerlijk. Dit wordt LIVE voorgelezen.`,
  });

  const response = await client.messages.create({
    model: "claude-sonnet-4-6",
    max_tokens: 8192,
    messages: [{ role: "user", content }],
  });

  return response.content[0].text;
}

// Main
async function main() {
  console.log("🏆 Claude Jury — Bio-pagina Challenge");
  console.log(`${urls.length} sites te beoordelen\n`);

  const browser = await chromium.launch({ headless: true });

  // Collect all site data in parallel
  const siteData = await Promise.all(
    urls.map((url, i) => collectSiteData(browser, url, i))
  );

  await browser.close();

  // One API call to judge everything
  const verdict = await judgeSites(siteData);

  console.log(`\n${"=".repeat(60)}`);
  console.log("🏆 HET OORDEEL");
  console.log("=".repeat(60));
  console.log(verdict);

  // Extract top 3 from verdict using Claude
  console.log("\n🎨 Podium pagina genereren...");

  const podiumResponse = await client.messages.create({
    model: "claude-sonnet-4-6",
    max_tokens: 1024,
    messages: [
      {
        role: "user",
        content: `Uit dit jury-oordeel, geef me ALLEEN de top 3 als JSON. Geen uitleg, alleen valid JSON.

${verdict}

Format:
[
  { "place": 1, "name": "Voornaam van de persoon (haal uit de site content)", "url": "...", "score": 45, "quote": "korte quote uit de beoordeling" },
  { "place": 2, "name": "Voornaam", "url": "...", "score": 40, "quote": "..." },
  { "place": 3, "name": "Voornaam", "url": "...", "score": 38, "quote": "..." }
]

Als er minder dan 3 sites zijn, geef er dan minder terug.`,
      },
    ],
  });

  let top3;
  try {
    const jsonText = podiumResponse.content[0].text.replace(/```json?\n?/g, "").replace(/```/g, "").trim();
    top3 = JSON.parse(jsonText);
  } catch {
    console.log("Kon podium niet parsen, sla over.");
    return;
  }

  // Generate podium page
  const podiumHTML = `<!DOCTYPE html>
<html lang="nl">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Podium — Bio-pagina Challenge</title>
<link href="https://fonts.googleapis.com/css2?family=Inter+Tight:wght@300;400;700;800;900&family=Instrument+Serif:ital@0;1&display=swap" rel="stylesheet">
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body {
    background: #0a0f1e;
    color: #fff;
    font-family: 'Inter Tight', sans-serif;
    min-height: 100vh;
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: center;
    overflow: hidden;
  }
  body::after {
    content: '';
    position: fixed;
    inset: 0;
    background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='0.03'/%3E%3C/svg%3E");
    pointer-events: none;
    z-index: 0;
  }
  .content { position: relative; z-index: 1; text-align: center; width: 100%; max-width: 1400px; padding: 40px; }
  .label { font-size: 0.75em; font-weight: 600; letter-spacing: 0.15em; text-transform: uppercase; opacity: 0.4; margin-bottom: 16px; }
  h1 { font-weight: 900; font-size: clamp(2.5em, 5vw, 4.5em); letter-spacing: -0.03em; margin-bottom: 60px; }
  .serif { font-family: 'Instrument Serif', serif; font-style: italic; }
  .green { color: #3fa535; }
  .podium { display: flex; justify-content: center; align-items: flex-end; gap: 32px; margin-top: 20px; }
  .place { display: flex; flex-direction: column; align-items: center; opacity: 0; animation: fadeUp 0.8s ease forwards; }
  .place:nth-child(1) { animation-delay: 0.6s; order: 2; }
  .place:nth-child(2) { animation-delay: 0.3s; order: 1; }
  .place:nth-child(3) { animation-delay: 0.9s; order: 3; }
  @keyframes fadeUp { from { opacity: 0; transform: translateY(40px); } to { opacity: 1; transform: translateY(0); } }
  .name { font-weight: 800; font-size: 1.4em; letter-spacing: -0.02em; margin-bottom: 8px; }
  .place:nth-child(1) .name { font-size: 2em; }
  .medal { font-size: 3.5em; margin-bottom: 8px; }
  .place:nth-child(1) .medal { font-size: 5em; }
  .bar {
    width: 280px;
    border-radius: 12px 12px 0 0;
    display: flex;
    flex-direction: column;
    justify-content: flex-start;
    align-items: center;
    padding: 32px 24px;
  }
  .place:nth-child(1) .bar { height: 320px; background: linear-gradient(180deg, #3fa535 0%, #2d7a22 100%); }
  .place:nth-child(2) .bar { height: 240px; background: linear-gradient(180deg, rgba(255,255,255,0.12) 0%, rgba(255,255,255,0.04) 100%); border: 1px solid rgba(255,255,255,0.1); }
  .place:nth-child(3) .bar { height: 180px; background: linear-gradient(180deg, rgba(255,255,255,0.08) 0%, rgba(255,255,255,0.02) 100%); border: 1px solid rgba(255,255,255,0.06); }
  .score { font-family: 'Instrument Serif', serif; font-style: italic; font-size: 3em; line-height: 1; margin-bottom: 8px; }
  .place:nth-child(1) .score { font-size: 4em; }
  .out-of { font-size: 0.8em; opacity: 0.5; margin-bottom: 16px; }
  .quote { font-size: 0.85em; font-weight: 300; opacity: 0.75; line-height: 1.4; max-width: 240px; }
  .url { font-size: 0.7em; opacity: 0.35; margin-top: 12px; word-break: break-all; max-width: 240px; }
  .confetti { position: fixed; top: -10px; left: 50%; width: 8px; height: 8px; border-radius: 2px; z-index: 2; animation: fall linear forwards; }
  @keyframes fall { to { transform: translateY(110vh) rotate(720deg); } }
</style>
</head>
<body>
<div class="content">
  <div class="label">Bio-pagina Challenge — Het Podium</div>
  <h1>En de <span class="serif green">winnaar</span> is...</h1>
  <div class="podium">
    ${top3.map((p) => `
    <div class="place">
      <div class="name">${p.name || "Deelnemer"}</div>
      <div class="medal">${p.place === 1 ? "🥇" : p.place === 2 ? "🥈" : "🥉"}</div>
      <div class="bar">
        <div class="score">${p.score}</div>
        <div class="out-of">/ 50</div>
        <div class="quote">${p.quote}</div>
      </div>
    </div>`).join("")}
  </div>
</div>
<script>
  const colors = ['#3fa535','#4fc945','#fff','#f5f2ed','#FFD700','#C0C0C0','#CD7F32'];
  for (let i = 0; i < 80; i++) {
    const el = document.createElement('div');
    el.className = 'confetti';
    el.style.left = Math.random() * 100 + '%';
    el.style.background = colors[Math.floor(Math.random() * colors.length)];
    el.style.animationDuration = (2 + Math.random() * 3) + 's';
    el.style.animationDelay = (Math.random() * 3) + 's';
    el.style.width = (4 + Math.random() * 8) + 'px';
    el.style.height = (4 + Math.random() * 8) + 'px';
    document.body.appendChild(el);
  }
</script>
</body>
</html>`;

  const podiumPath = new URL("podium.html", import.meta.url).pathname;
  writeFileSync(podiumPath, podiumHTML);
  console.log(`\n🎉 Podium pagina: ${podiumPath}`);
  exec(`open "${podiumPath}"`);
}

main().catch(console.error);
