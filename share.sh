#!/bin/bash
# Detecteer welke poort actief is en print de publieke URL
PORT=""
for p in 5500 3000 4321 5173; do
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
  echo ""
  echo "🔗 Deel deze link met de jury:"
  echo ""
  echo "   https://${CODESPACE_NAME}-${PORT}.app.github.dev"
  echo ""
fi
