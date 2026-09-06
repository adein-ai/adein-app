#!/bin/bash
# Prompts for a secret in a native macOS dialog and writes it into .env.local.
# Usage: scripts/set-env-key.sh VAR_NAME "Label shown in the dialog"
# The value is never echoed, never in shell history, never leaves this machine.

set -euo pipefail
VAR="${1:?usage: set-env-key.sh VAR_NAME [label]}"
LABEL="${2:-$VAR}"
ENV_FILE="$(cd "$(dirname "$0")/.." && pwd)/.env.local"

if [ ! -f "$ENV_FILE" ]; then
  echo "ERROR: .env.local not found at $ENV_FILE"
  exit 1
fi

KEY=$(osascript -e "try
  set r to display dialog \"Paste your $LABEL:\" default answer \"\" with title \"ClerAEO setup\" with hidden answer buttons {\"Cancel\",\"Save\"} default button \"Save\"
  return text returned of r
on error
  return \"\"
end try")

if [ -z "$KEY" ]; then
  echo "Cancelled. Nothing was written."
  exit 1
fi

KEY=$(printf '%s' "$KEY" | tr -d '[:space:]')

python3 - "$ENV_FILE" "$VAR" "$KEY" <<'PY'
import sys
path, var, key = sys.argv[1], sys.argv[2], sys.argv[3]
lines = open(path).read().splitlines()
found = False
for i, line in enumerate(lines):
    if line.startswith(var + "="):
        lines[i] = var + "=" + key
        found = True
        break
if not found:
    lines.append(var + "=" + key)
open(path, "w").write("\n".join(lines) + "\n")
PY

echo "$VAR saved (key length: ${#KEY} characters)"
