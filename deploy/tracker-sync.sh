#!/bin/bash
# (Dec 12) Copies Multi-Frame's helper (code only, ~1 MB: no model, no keys) from this Mac to the server.
# Usage: deploy/tracker-sync.sh root@<server address>
set -euo pipefail
SERVER="${1:?usage: deploy/tracker-sync.sh root@<server address>}"
SRC="${DIAMOND_TRACKER_SOURCE:-/Users/arthurcarlin/Projects/diamond-review/sam-test}"
test -f "$SRC/serve.py" && test -f "$SRC/serve2.py" && test -d "$SRC/sam2-code/sam2" || { echo "MISSING: the helper's files in $SRC"; exit 1; }
ssh "$SERVER" 'mkdir -p /srv/diamond/tracker'
rsync -az --exclude='__pycache__/' --exclude='*.so' "$SRC/serve.py" "$SRC/serve2.py" "$SRC/sam2-code/sam2" "$SERVER":/srv/diamond/tracker/
ssh "$SERVER" 'chown -R 1000:1000 /srv/diamond/tracker; test -s /srv/diamond/tracker.env && echo "helper copied" || echo "helper copied. STILL NEEDED: the Modal key (deploy/send-modal-key.sh, run by Arthur or dad)"'
