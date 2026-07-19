#!/bin/bash
# Prompts for the Supabase service-role key in a native macOS dialog and
# writes it into .env.local. The value is never echoed to the terminal, never
# stored in shell history, and never leaves this machine.

set -euo pipefail
ENV_FILE="$(cd "$(dirname "$0")/.." && pwd)/.env.local"

if [ ! -f "$ENV_FILE" ]; then
  echo "ERROR: .env.local not found at $ENV_FILE"
  exit 1
fi

KEY=$(osascript -e 'try
  set r to display dialog "Paste your Supabase service_role key (sb_secret_... or eyJ...):" default answer "" with title "ClerAEO setup" with hidden answer buttons {"Cancel","Save"} default button "Save"
  return text returned of r
on error
  return ""
end try')

if [ -z "$KEY" ]; then
  echo "Cancelled — nothing was written."
  exit 1
fi

# Strip any stray whitespace/newlines from the paste.
KEY=$(printf '%s' "$KEY" | tr -d '[:space:]')

python3 - "$ENV_FILE" "$KEY" <<'PY'
import sys
path, key = sys.argv[1], sys.argv[2]
lines = open(path).read().splitlines()
found = False
for i, line in enumerate(lines):
    if line.startswith("SUPABASE_SERVICE_ROLE_KEY="):
        lines[i] = "SUPABASE_SERVICE_ROLE_KEY=" + key
        found = True
        break
if not found:
    lines.append("SUPABASE_SERVICE_ROLE_KEY=" + key)
open(path, "w").write("\n".join(lines) + "\n")
PY

echo "saved ✅  (key length: ${#KEY} characters)"
