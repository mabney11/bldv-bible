#!/usr/bin/env bash
# install-jasher.sh — Jasher from its own Hebrew into the app (local). Stop the local server first; then Rebake for the site.
# Run from anywhere:  bash scripts/install-jasher.sh
set -euo pipefail
cd "$(dirname "$0")/../server"
PY="${BOOKS_PYTHON:-python}"
step() { echo; echo "── $*"; }

# Windows will not replace a database another program has open (2026-12-28: the build failed at its very end with EBUSY).
# Who holds it: the local server, or the "bldbible lexicon watch" task, which refreshes the reading text after a lexicon
# file changes (~3 min) — and step 1 changes lexicon files. Try to rename the index; wait while that fails.
wait_free() {
  local n=0
  until node -e '
    const fs=require("fs"),f="surface-index.db",t=f+".locktest";
    if(!fs.existsSync(f)&&fs.existsSync(t))fs.renameSync(t,f);
    if(!fs.existsSync(f))process.exit(0);
    try{fs.renameSync(f,t)}catch(e){process.exit(1)}
    fs.renameSync(t,f)' ; do
    if [ $n = 0 ]; then
      echo "surface-index.db is open in another program — waiting up to 10 minutes. Node programs running now:"
      powershell.exe -NoProfile -Command "Get-CimInstance Win32_Process -Filter \"Name='node.exe'\" | ForEach-Object { '  pid ' + \$_.ProcessId + '  ' + \$_.CommandLine }" 2>/dev/null || true
      echo "  server.js = your local server: stop it.  refresh-lexicon-glosses.mjs = the lexicon watcher: it ends by itself."
    fi
    n=$((n+1)); if [ $n -ge 120 ]; then echo "Still open after 10 minutes. Close the program listed above and run this again."; exit 1; fi
    sleep 5
  done
}
wait_free
step "1/6  verses, readings, punctuation";            "$PY" import-jasher.py
sleep 10; wait_free   # the lexicon watcher may have started on the files step 1 wrote
step "2/6  the Hebrew index (Strong's, chips)";       node build-surface-index.js
step "3/6  the Studio's word table";                  node sync-heb-tokens.mjs --apply --out sync-apply.txt
step "4/6  BLD text + every gate";                    node render-all.mjs --surface
step "5/6  AIT text (versions.db)";                   "$PY" ../scripts/build-english-mirror.py
step "6/6  check";                                    "$PY" import-jasher.py --check
echo; echo "Done. To look at it here first: PALEO_NO_SYNC=1 npm start (a normal start takes prod's text back until Rebake). For the site: commit + push, then"
echo "  DB=versions.db bash scripts/sync-corpus-to-prod.sh mirror"
echo "and press Rebake."
