# Kennissessie: Coderen met Claude Code
## Plan via GitHub Codespaces (geen installatie voor deelnemers)

---

## Stap 1: Repository aanmaken op GitHub

Maak een nieuwe **publieke** repository aan, bijvoorbeeld `claude-code-workshop`.

Voeg de volgende twee bestanden toe:

### `.devcontainer/devcontainer.json`

```json
{
  "name": "Claude Code Workshop",
  "image": "mcr.microsoft.com/devcontainers/javascript-node:20",
  "postCreateCommand": "npm install -g @anthropic-ai/claude-code",
  "remoteEnv": {
    "ANTHROPIC_API_KEY": "${localEnv:ANTHROPIC_API_KEY}"
  }
}
```

### `README.md`

Zie stap 4 voor de inhoud van de README.

---

## Stap 2: Codespaces testen via je eigen VS Code

Installeer de extensie **"GitHub Codespaces"** in je eigen VS Code. Daarna:

1. Open de command palette (`Cmd+Shift+P` op Mac, `Ctrl+Shift+P` op Windows)
2. Typ `Codespaces: Create New Codespace`
3. Selecteer jouw workshop-repo
4. Wacht tot de omgeving is opgestart (~1 minuut)
5. Open de terminal en typ `claude` om in te loggen

Zo weet je zeker dat deelnemers dezelfde ervaring krijgen.

---

## Stap 3: API key regelen (grootste blocker)

Deelnemers hebben een Anthropic API key nodig om Claude Code te kunnen gebruiken. Je hebt twee opties:

### Optie A: Iedereen een eigen key
Vraag deelnemers **vóór de sessie** een account aan te maken op [console.anthropic.com](https://console.anthropic.com). Ze hebben ~€5 aan credits nodig om te starten.

### Optie B: Jij deelt één key
Je geeft één API key die iedereen tijdelijk gebruikt. Praktisch voor een sessie. Stel wel een **spend limit in** (bijv. $5) via de Anthropic Console zodat je niet voor verrassingen komt.

---

## Stap 4: README voor deelnemers

Dit is wat zij zien zodra hun Codespace opstart:

```markdown
# Welkom bij de Claude Code workshop

## Stap 1: Codespace openen
Klik op de groene "Code" knop → Codespaces → "Create codespace on main".
Wacht ~1 minuut totdat de omgeving klaar is.

## Stap 2: API key instellen
Open de terminal (staat al open) en typ:

export ANTHROPIC_API_KEY=sk-ant-xxxx

Vervang `sk-ant-xxxx` door de key die je van de sessie-organisator hebt gekregen.

## Stap 3: Claude starten
claude

Je bent klaar. Volg de instructies van de sessie.
```

---

## Stap 5: Op de dag zelf

1. Stuur de repo-link vooraf, bijvoorbeeld via een QR-code of chat
2. Laat iedereen tegelijk de Codespace openen. Geef ze 3 tot 4 minuten
3. Loop de README stap voor stap door terwijl zij meeklikken
4. Controleer of iedereen `claude` ziet draaien in de terminal
5. Dan pas beginnen met de inhoudelijke sessie

---

## Aandachtspunten

- Gratis GitHub-accounts krijgen 60 uur Codespaces per maand. Ruim genoeg voor een sessie.
- De eerste keer opstarten duurt 1 tot 3 minuten. Plan dit in.
- Zorg dat je zelf een werkende omgeving hebt als fallback voor demonstraties als iemand vastloopt.