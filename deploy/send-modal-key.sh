#!/bin/bash
# (Dec 12) Gives the server the key of the rented graphics card (Modal). Run by ARTHUR (or dad) in Terminal, never by Claude.
# It asks for the two halves of a key made at modal.com -> Settings -> API Tokens -> New Token, and shows nothing of them.
# Usage: deploy/send-modal-key.sh root@<server address>
set -euo pipefail
SERVER="${1:?usage: deploy/send-modal-key.sh root@<server address>}"
read -rsp "Token ID (starts with ak-): " ID; echo
read -rsp "Token Secret (starts with as-): " SE; echo
case "$ID" in ak-*) ;; *) echo "That is not a Token ID. Nothing was sent."; exit 1;; esac
case "$SE" in as-*) ;; *) echo "That is not a Token Secret. Nothing was sent."; exit 1;; esac
printf 'MODAL_TOKEN_ID=%s\nMODAL_TOKEN_SECRET=%s\n' "$ID" "$SE" | ssh "$SERVER" 'umask 077; cat > /srv/diamond/tracker.env; chmod 600 /srv/diamond/tracker.env'
echo "The server has the key."
