# Welkom bij de Claude Code workshop

## Stap 1: Codespace openen
Klik op de groene "Code" knop → Codespaces → "Create codespace on main".
Wacht ~1 minuut totdat de omgeving klaar is.

## Stap 2: API key instellen
Open de terminal (staat al open) en typ:

```
export ANTHROPIC_API_KEY=sk-ant-xxxx
```

Vervang `sk-ant-xxxx` door de key die je van de sessie-organisator hebt gekregen.

## Stap 3: Claude starten

```
claude
```

Je bent klaar. Volg de instructies van de sessie.

## Stap 4: Je site delen met de jury

Als de tijd om is, moet je je site openbaar maken zodat de jury hem kan bekijken.

### Optie A: Via de terminal (snelste)
```bash
bash share.sh
```
Dit toont je publieke URL. Stuur deze link naar de jury.

### Optie B: Handmatig
1. Klik linksonder in VS Code op **"Ports"** (naast Terminal)
2. Je ziet je actieve poort (bijv. 5500, 3000, 4321)
3. Klik met rechtermuisknop op de poort → **Port Visibility** → **Public**
4. Kopieer de URL en stuur deze naar de jury

> **Tip:** Start je site eerst! Klik op "Go Live" rechtsonder in VS Code, of check of je dev server draait.
