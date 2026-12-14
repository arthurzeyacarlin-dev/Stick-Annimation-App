#!/bin/bash
# (Dec 14, Arthur: "I don't know how to make a modal key") Sends the graphics-card key THIS Mac already uses (~/.modal.toml, the same
# account as the live card) to the server. Run by ARTHUR in Terminal, never by Claude. Shows nothing of the key.
# Usage: deploy/send-modal-key-from-this-mac.sh root@45.55.215.235
set -euo pipefail
SERVER="${1:-root@45.55.215.235}"
F="$HOME/.modal.toml"; test -f "$F" || { echo "This Mac has no graphics-card key. Nothing was sent."; exit 1; }
ID=$(awk -F'"' '/^[[:space:]]*token_id[[:space:]]*=/{print $2; exit}' "$F")
SE=$(awk -F'"' '/^[[:space:]]*token_secret[[:space:]]*=/{print $2; exit}' "$F")
case "$ID" in ak-*) ;; *) echo "The key on this Mac looks wrong. Nothing was sent."; exit 1;; esac
case "$SE" in as-*) ;; *) echo "The key on this Mac looks wrong. Nothing was sent."; exit 1;; esac
printf 'MODAL_TOKEN_ID=%s\nMODAL_TOKEN_SECRET=%s\n' "$ID" "$SE" | ssh "$SERVER" 'umask 077; cat > /srv/diamond/tracker.env; chmod 600 /srv/diamond/tracker.env'
echo "Done: the server has the key. You can go - tell Claude 'sent'."
