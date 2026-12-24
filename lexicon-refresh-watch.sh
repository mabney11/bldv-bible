#!/usr/bin/env bash
# lexicon-refresh-watch.sh — the reader corrects itself after a lexicon edit (fieldy, 2026-11-22:
# "i should only have to modify the details and the reader correct itself over time").
#
# Polls the gloss + rule files in server/lexicon (and server/name-map-expanded.json) every
# PALEO_REFRESH_INTERVAL seconds (default 20). When their content changed and has SETTLED (same
# hash two polls running — never mid-write, and a burst of edits makes one run), it runs
# server/refresh-lexicon-glosses.mjs in the background at low priority: the changed words'
# verses are written again from their Hebrew words with his new gloss, the reader's untouched
# rows take the text, saved verses are never touched (see that script's header).
#
# The SAME script runs on both machines; only the command differs:
#   fieldy's machine (default):  node server/refresh-lexicon-glosses.mjs --register
#       (--register: blank keys for every Strong's root with no lexicon entry yet — his worklist;
#        lexicon-watch.sh commits them. Only here: two machines adding keys would collide in git.)
#   the box (data volume + docker present, chosen below; PALEO_REFRESH_CMD still overrides): a
#       `docker run … paleo-studio refresh-lexicon-glosses.mjs /data/…` against the data volume,
#       with this checkout's server/lexicon mounted (the same mount the live container has).
# The LEXICON BOOK (books/BLD-Bible-Lexicon.pdf, export-corpus-books.py lexicon — fieldy 2026-12-10: "a book form of my
# lexicon that expands as lexicons grow") is made again here too, on fieldy's machine only (not the box): when any
# server/lexicon/*.json changed and settled, at most every PALEO_LEXBOOK_EVERY seconds (default 900), and only while the
# local server answers (PALEO_LEXBOOK_BASE, default http://localhost:3000). PALEO_LEXBOOK=0 turns it off; PALEO_BOOK_PY
# picks the python (default `py -3.12`, else python3). Log: ~/lexicon-book.log.
# Log: ~/lexicon-refresh-watch.log (set by the starter). State: server/.lexicon-watch/ (gitignored).
set -o pipefail
cd "$(dirname "$0")"
POLL_INTERVAL="${PALEO_REFRESH_INTERVAL:-2}"   # cheap: a stat per file; content is hashed only when a stat moved
STATE=server/.lexicon-watch
mkdir -p "$STATE"
SEEN="$STATE/.refresh-seen-hash" DONE="$STATE/.refresh-done-hash" PID_FILE="$STATE/.refresh-watch.pid"
LOG() { echo "$(date -u '+%F %T') $*"; }

# A re-exec (below) keeps the same pid, so the pid file holding $$ is this same watcher, not another copy.
if [ -f "$PID_FILE" ] && [ "$(cat "$PID_FILE")" != "$$" ] && kill -0 "$(cat "$PID_FILE")" 2>/dev/null; then LOG "already running as pid $(cat "$PID_FILE") — exiting"; exit 0; fi
echo $$ > "$PID_FILE"; trap 'rm -f "$PID_FILE"' EXIT
SELF="$(pwd)/$(basename "$0")"; SELF_HASH="$(sha1sum < "$SELF" | cut -d' ' -f1)"
echo "$SELF_HASH" > "$STATE/.refresh-watch.hash"   # scripts/ensure-lexicon-watchers.sh restarts a watcher whose code is older

NICE=""; command -v nice >/dev/null 2>&1 && NICE="nice -n 10"
# 2026-11-26: the box command lives HERE (was exported by lexicon-pull-watch.sh, so it only reached the box if that loop
# had been restarted by hand after 2026-11-22 — Judges 5:29 kept its 𐤔𐤓𐤄 placeholder on bldbible.com while fieldy's
# machine had "Princess" within a minute). The box = the data volume exists and docker is here.
DATA="${PALEO_PROD_DATA_DIR:-/mnt/paleo-data}"
if [ -z "${PALEO_REFRESH_CMD:-}" ] && [ -d "$DATA" ] && command -v docker >/dev/null 2>&1; then
  # --entrypoint node: skip entrypoint.sh (it rebuilds headings.json from corpus.db and copies the site's assets into the
  # archive on EVERY start — seconds a refresh never needed). WORKDIR is /app/server; the DBs are passed as /data paths.
  PALEO_REFRESH_CMD="$NICE docker run --rm --entrypoint node --cpus=2 --memory=4g -v $DATA:/data \
-v $(pwd)/server/lexicon:/app/server/lexicon -v $(pwd)/server/name-map-expanded.json:/app/server/name-map-expanded.json \
paleo-studio refresh-lexicon-glosses.mjs /data/corpus.db /data/translation.db /data/surface-index.db --state /data/.lexicon-refresh-state.json"
fi
CMD="${PALEO_REFRESH_CMD:-$NICE node server/refresh-lexicon-glosses.mjs --register}"
FILES="server/lexicon/lexicon.json server/lexicon/homographs.json server/lexicon/hebrew-extra-lexicon.json
       server/lexicon/modifier-labels.json server/lexicon/baseline-gloss-labels.json server/lexicon/name-form-rules.json server/lexicon/compound-hyphenation.json
       server/lexicon/reading-form-rules.json server/lexicon/strongs-location-overrides.json server/lexicon/strongs-renumber.json
       server/name-map-expanded.json"
content_hash() { cat $FILES 2>/dev/null | sha1sum | cut -d' ' -f1; }
stat_sig() { stat -c '%n %s %Y' $FILES 2>/dev/null | sha1sum | cut -d' ' -f1; }   # changes when any file is rewritten

# ── the lexicon book (fieldy's machine only) ──
BOOK_ON=1; { [ "${PALEO_LEXBOOK:-1}" = 0 ] || [ -n "${PALEO_REFRESH_CMD:-}" ]; } && BOOK_ON=0
BOOK_EVERY="${PALEO_LEXBOOK_EVERY:-900}"; BOOK_BASE="${PALEO_LEXBOOK_BASE:-http://localhost:3000}"
BOOK_PY="${PALEO_BOOK_PY:-}"; if [ -z "$BOOK_PY" ]; then if command -v py >/dev/null 2>&1; then BOOK_PY="py -3.12"; else BOOK_PY="python3"; fi; fi
BOOK_DONE="$STATE/.lexbook-done-sig" BOOK_SEEN="$STATE/.lexbook-seen-sig" BOOK_PID="" BOOK_STARTED=0 BOOK_SIG=""
book_sig() { stat -c '%n %s %Y' server/lexicon/*.json 2>/dev/null | sha1sum | cut -d' ' -f1; }
book_tick() {
  [ "$BOOK_ON" = 1 ] || return 0
  if [ -n "$BOOK_PID" ] && ! kill -0 "$BOOK_PID" 2>/dev/null; then
    if wait "$BOOK_PID"; then echo "$BOOK_RUN_SIG" > "$BOOK_DONE"; LOG "lexicon book made (books/BLD-Bible-Lexicon.pdf)"
    else LOG "lexicon book FAILED — see ~/lexicon-book.log; trying again after the next change or in ${BOOK_EVERY}s"; fi
    BOOK_PID=""
  fi
  local bs; bs="$(book_sig)"
  if [ -z "$BOOK_PID" ] && [ "$bs" != "$(cat "$BOOK_DONE" 2>/dev/null)" ] && [ "$bs" = "$(cat "$BOOK_SEEN" 2>/dev/null)" ] \
     && [ $(( $(date +%s) - BOOK_STARTED )) -ge "$BOOK_EVERY" ]; then
    if curl -sf -m 5 -o /dev/null "$BOOK_BASE/api/book-order"; then
      LOG "lexicon changed — making the lexicon book"
      BOOK_STARTED=$(date +%s); BOOK_RUN_SIG="$bs"
      bash -c "$NICE $BOOK_PY export-corpus-books.py lexicon --base-url $BOOK_BASE --jobs 4 >> \"$HOME/lexicon-book.log\" 2>&1" & BOOK_PID=$!
    fi
  fi
  echo "$bs" > "$BOOK_SEEN"
}

LOG "lexicon-refresh-watch starting — every ${POLL_INTERVAL}s; command: $CMD"
RUN_PID=""
SIG=""; H=""
while true; do
  S="$(stat_sig)"; if [ "$S" != "$SIG" ] || [ -z "$H" ]; then SIG="$S"; H="$(content_hash)"; fi
  if [ -n "$RUN_PID" ] && ! kill -0 "$RUN_PID" 2>/dev/null; then
    wait "$RUN_PID"; RC=$?
    if [ "$RC" = 0 ]; then echo "$RUN_H" > "$DONE"; LOG "refresh finished"; rm -f "$STATE/.refresh-failing"
    elif [ "$RC" = 75 ]; then LOG "a lexicon file is not valid JSON yet — trying again"; rm -f "$SEEN"
    else LOG "refresh FAILED — will try again in 10 minutes"
         [ -f "$STATE/.refresh-failing" ] || { touch "$STATE/.refresh-failing"; bash ./notify.sh "lexicon refresh: failing" "refresh-lexicon-glosses.mjs failed on $(hostname) — see lexicon-refresh-watch.log." high warning 2>/dev/null; }
    fi
    RUN_PID=""
  fi
  if [ -z "$RUN_PID" ] && [ "$H" != "$(cat "$DONE" 2>/dev/null)" ]; then
    FAIL_AGE=0; [ -f "$STATE/.refresh-failing" ] && FAIL_AGE=$(( $(date +%s) - $(date -r "$STATE/.refresh-failing" +%s 2>/dev/null || echo 0) ))
    if [ "$H" = "$(cat "$SEEN" 2>/dev/null)" ] && { [ ! -f "$STATE/.refresh-failing" ] || [ "$FAIL_AGE" -ge 600 ]; }; then
      LOG "lexicon changed and settled — refreshing the reading text"
      [ -f "$STATE/.refresh-failing" ] && touch "$STATE/.refresh-failing"
      RUN_H="$H"; bash -c "$CMD" & RUN_PID=$!
    fi
  fi
  echo "$H" > "$SEEN"
  book_tick
  # New code arrived with a git pull: start over as it, but never in the middle of a refresh.
  if [ -z "$RUN_PID" ] && [ -z "$BOOK_PID" ] && [ "$(sha1sum < "$SELF" 2>/dev/null | cut -d' ' -f1)" != "$SELF_HASH" ]; then
    LOG "lexicon-refresh-watch.sh changed — restarting as the new version"; trap - EXIT; exec bash "$SELF"
  fi
  sleep "$POLL_INTERVAL"
done
