#!/bin/bash
# (Dec 12) THE SWITCH TO THE NEW VERSION, in three parts. Run by Claude only after Arthur's or dad's word for that part.
#   deploy/go-live.sh check   <server>   looks only: version, room, people working right now
#   deploy/go-live.sh prepare <server>   builds the new version NEXT TO the running one (about 20 minutes; nobody notices, nothing changes)
#   deploy/go-live.sh go      <server>   the switch (1-3 minutes; the app is away for about a minute). The code must be on main first.
#   deploy/go-live.sh undo    <server>   back to the version from before
# <server> = root@<server address>. Needed once, before "prepare" is finished: deploy/send-modal-key.sh (Arthur or dad).
set -euo pipefail
WHAT="${1:?check | prepare | go | undo}"; SERVER="${2:?root@<server address>}"
HERE="$(cd "$(dirname "$0")/.." && pwd)"; ENGINE="${DIAMOND_ENGINE_SOURCE:-/Users/arthurcarlin/Projects/diamond-review}"
FIXES="$ENGINE/engine-fixes-dec12"; APP=/srv/diamond-app; NEXT=/srv/diamond-next; UNDO=diamond-animator:before-multiframe
C="docker compose -f deploy/docker-compose.yml"
busy() { ssh "$SERVER" 'ps aux | grep -c "[p]assed_engine" || true'; }
# (Dec 13) the "start from my own drawing" + "no invented words" engine fixes: sent only if the server still has the Nov 26 versions
NEW2="ltx-effects/seedance/h3_scene.py ltx-effects/v1k/passed_engine.py"
same_base() { ssh "$SERVER" "cd /srv/diamond/engine && sha256sum -c --quiet -" < "$FIXES/base-nov26.sha256"; }

case "$WHAT" in
check)
  ssh "$SERVER" "cd $APP && git log --oneline -1 && git status --short | head -5; docker ps --format '{{.Names}}  {{.Status}}'; free -m | sed -n 1,2p; df -h / | tail -1; docker compose version; test -s /srv/diamond/tracker.env && echo 'card key: there' || echo 'card key: MISSING'; grep -q '^DIAMOND_FIRST50_CODE=.' /srv/diamond/settings.env && echo '25% code: set' || echo '25% code: MISSING'"
  echo "animations being made right now: $(busy)"
  same_base && echo "engine h3_scene.py + passed_engine.py: the Nov 26 versions (Dec 13 fixes can go)" || echo "engine h3_scene.py / passed_engine.py: NOT the Nov 26 versions - look before go";;
prepare)
  for f in kimodo/wan.py $NEW2 base-nov26.sha256; do test -f "$FIXES/$f" || { echo "MISSING: $FIXES/$f"; exit 1; }; done
  # enough room for a second build (about 6 GB with the helper)
  FREE=$(ssh "$SERVER" "df --output=avail -BG / | tail -1 | tr -dc 0-9"); [ "$FREE" -ge 10 ] || { echo "Only $FREE GB free on the server: stop, make room first"; exit 1; }
  ssh "$SERVER" "mkdir -p $NEXT"
  rsync -az --delete --exclude='.git' --exclude='.env*' --exclude='.local' --exclude='node_modules' --exclude='.next*' --exclude='output' --exclude='backups' \
    --exclude='*.sqlite*' --exclude='*.local.txt' --exclude='tools/mf-exam' --exclude='review-videos*' --exclude='*.mp4' --exclude='*.tsbuildinfo' "$HERE/" "$SERVER:$NEXT/"
  "$HERE/deploy/tracker-sync.sh" "$SERVER"
  ssh "$SERVER" "cd $NEXT && nice -n 10 docker build -t diamond-animator:next -f deploy/Dockerfile --build-arg NEXT_PUBLIC_SUPABASE_URL=http://store:58700 --build-arg NEXT_PUBLIC_SUPABASE_ANON_KEY=unused-by-the-app . && nice -n 10 docker build -t diamond-tracker:latest -f deploy/Dockerfile.tracker deploy"
  # the helper can start and see the card (no card time is used)
  ssh "$SERVER" "docker run --rm --env-file /srv/diamond/tracker.env -v /srv/diamond/tracker:/srv/tracker:ro diamond-tracker:latest python -c \"import serve2, modal; modal.Cls.from_name('diamond-sam-live','Tracker').hydrate(); print('helper ok, card found')\""
  echo "PREPARED. The running app was not touched.";;
go)
  ssh "$SERVER" "docker image inspect diamond-animator:next diamond-tracker:latest >/dev/null" || { echo "Not prepared: run 'prepare' first"; exit 1; }
  [ "$(busy)" = 0 ] || { echo "Somebody's animation is being made: wait a minute and run again"; exit 1; }
  same_base || { echo "STOP: the server's h3_scene.py / passed_engine.py are not the Nov 26 versions; look first"; exit 1; }
  ssh "$SERVER" "set -e; cd $APP; git rev-parse HEAD > /srv/diamond/before-multiframe.commit; git pull -q --ff-only
    BAD=0; for d in src app deploy book package.json package-lock.json; do diff -rq \$d $NEXT/\$d || BAD=1; done; [ \$BAD = 0 ] || { echo 'STOP: main is not the version that was prepared'; git reset -q --hard \$(cat /srv/diamond/before-multiframe.commit); exit 1; }
    docker image inspect $UNDO >/dev/null 2>&1 || docker tag diamond-animator:latest $UNDO
    B=/srv/diamond/backups/before-multiframe-\$(date +%Y%m%d-%H%M); mkdir -p \$B; cp -p /srv/diamond/engine/kimodo/wan.py /srv/diamond/engine/ltx-effects/v1k/luna-book.json /srv/diamond/engine/ltx-effects/seedance/h3_scene.py /srv/diamond/engine/ltx-effects/v1k/passed_engine.py \$B/; echo \$B > /srv/diamond/before-multiframe.backup"
  # only the engine files that changed since Nov 26 (never the whole engine: that would overwrite the server's own money records)
  scp -q "$FIXES/kimodo/wan.py" "$SERVER:/srv/diamond/engine/kimodo/wan.py.new"; scp -q "$ENGINE/ltx-effects/v1k/luna-book.json" "$SERVER:/srv/diamond/engine/ltx-effects/v1k/luna-book.json.new"
  for f in $NEW2; do scp -q "$FIXES/$f" "$SERVER:/srv/diamond/engine/$f.new"; done
  ssh "$SERVER" "set -e; cd $APP; B=\$(cat /srv/diamond/before-multiframe.backup); $C stop app; tar -czf \$B/accounts.tgz -C /srv/diamond data
    for f in kimodo/wan.py ltx-effects/v1k/luna-book.json $NEW2; do chown 1000:1000 /srv/diamond/engine/\$f.new; mv /srv/diamond/engine/\$f.new /srv/diamond/engine/\$f; done
    docker tag diamond-animator:next diamond-animator:latest; $C up -d --no-build
    for i in \$(seq 40); do curl -fsS -m 5 https://app.diamondanimator.com/api/health && echo ' LIVE' && exit 0; sleep 3; done; echo 'NOT HEALTHY: run undo'; $C logs --tail 40 app; exit 1";;
undo)
  ssh "$SERVER" "set -e; cd $APP; B=\$(cat /srv/diamond/before-multiframe.backup); $C stop app tracker || true; $C rm -f tracker || true
    cp -p \$B/wan.py /srv/diamond/engine/kimodo/wan.py; cp -p \$B/luna-book.json /srv/diamond/engine/ltx-effects/v1k/luna-book.json
    cp -p \$B/h3_scene.py /srv/diamond/engine/ltx-effects/seedance/h3_scene.py; cp -p \$B/passed_engine.py /srv/diamond/engine/ltx-effects/v1k/passed_engine.py
    chown 1000:1000 /srv/diamond/engine/kimodo/wan.py /srv/diamond/engine/ltx-effects/v1k/luna-book.json /srv/diamond/engine/ltx-effects/seedance/h3_scene.py /srv/diamond/engine/ltx-effects/v1k/passed_engine.py
    git reset -q --hard \$(cat /srv/diamond/before-multiframe.commit); docker tag $UNDO diamond-animator:latest; $C up -d --no-build
    for i in \$(seq 40); do curl -fsS -m 5 https://app.diamondanimator.com/api/health && echo ' the old version is back' && exit 0; sleep 3; done; exit 1"
  echo "(accounts are kept as they are now; the copy from before the switch is in the backup folder)";;
*) echo "check | prepare | go | undo"; exit 1;;
esac
