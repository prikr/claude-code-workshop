#!/bin/bash
# Detecteer welke poort actief is, maak hem public, en print de URL
PORT=""
for p in 5500 5501 3000 4321 5173; do
  if ss -tlnp 2>/dev/null | grep -q ":$p " || lsof -i :$p >/dev/null 2>&1; then
    PORT=$p
    break
  fi
done

if [ -z "$PORT" ]; then
  echo ""
  echo "⚠️  Geen actieve server gevonden. Start eerst je site!"
  echo "   - Live Server: klik op 'Go Live' rechtsonder in VS Code"
  echo "   - Of run: npx serve . -p 5500"
  echo ""
else
  # Maak de poort public
  gh codespace ports visibility ${PORT}:public -c $CODESPACE_NAME 2>/dev/null
  echo ""
  echo "✅ Poort ${PORT} is nu openbaar!"
  echo ""
  echo "🔗 Deel deze link met de jury:"
  echo ""
  echo "   https://${CODESPACE_NAME}-${PORT}.app.github.dev"
  echo ""
fi
