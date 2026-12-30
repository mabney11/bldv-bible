#!/usr/bin/env bash
# rebake.sh — the widget's Rebake action, as one script with step headers so
# its log reads cleanly in the widget's log panel (fieldy, 2026-09-24).
#
#   1. node build-surface-index.js           rebuild surface-index.db from the
#                                            CURRENT local corpus.db + parser
#   2. corpus.db -> prod, ONLY if local is newer than prod's copy (it changes
#      when tokens_bhs is re-ingested — e.g. ingest-bhs-oshb.py — and the
#      surface index is only right against the corpus it was baked from).
#      ~1.4 GB, so it is skipped whenever prod already has it.
#   3. surface-index.db -> prod              (sync-corpus-to-prod.sh: WAL
#      checkpoint, prod backup, exact-size verify, atomic swap)
#   4. deploy-blue-green.sh on prod          zero-downtime swap so the running
#      containers pick up the new files
#
# Any failing step stops the rest (set -e). Run from the repo root.
set -euo pipefail
HOST="${PALEO_PROD_HOST:-paleo-prod}"
RREPO="${PALEO_PROD_REPO:-/root/paleo-studio}"
DATA="${PALEO_PROD_DATA_DIR:-/mnt/paleo-data}"
SSH="ssh -o BatchMode=yes -o ConnectTimeout=15 -o ControlMaster=no"
# Everything lives in main() and is only CALLED on the last line, so bash
# parses the whole file before running any of it. Without this, editing this
# file while a Rebake is running (e.g. a git pull mid-run) makes bash resume
# at a stale byte offset -- "syntax error near unexpected token" (2026-09-24).
main() {
  cd "$(dirname "${BASH_SOURCE[0]}")/.."
  step() { echo; echo "=== [$(date '+%H:%M:%S')] $* ==="; }

  step "1/5  surface-index.db: is the local bake current?"
  # Fresh = newer than both what it is baked FROM (corpus.db) and the parser
  # that bakes it (build-surface-index.js) -- same rule as the widget's Bake line.
  # Then there is nothing to rebuild; push the file as-is.
  SI_M=$(stat -c %Y server/surface-index.db 2>/dev/null || echo 0)
  CO_M=$(stat -c %Y server/corpus.db)
  # the builder, the passes it loads, and the reading lists it bakes (2026-12-25: a fix in heb-not-aramaic.cjs looked "current")
  BS_M=$(stat -c %Y server/build-surface-index.js server/heb-*.cjs server/heb-align.js server/grammar-labels.cjs \
    server/lexicon/heb-*.json server/lexicon/bhs-*.json server/lexicon/heb-ai-readings/*.json 2>/dev/null | sort -n | tail -1)
  # Divine titles (gold chips + Divine Titles tab) are baked into the same file;
  # a newer title list / matcher only needs that quick re-bake, not the full one.
  DT_M=$(stat -c %Y server/lexicon/divine-titles.json server/divine-titles.js server/build-divine-titles.js 2>/dev/null | sort -n | tail -1)
  if [ "$SI_M" -gt "$CO_M" ] && [ "$SI_M" -gt "$BS_M" ]; then
    if [ "${DT_M:-0}" -gt "$SI_M" ]; then
      echo "local surface-index.db is current, divine titles are not -> re-baking just those"
      if ! (cd server && node build-divine-titles.js); then
        echo "!! Divine-titles bake failed (stop the local server if the error is EBUSY/locked)."
        exit 1
      fi
    else
      echo "local surface-index.db is current -> no rebuild needed"
    fi
  else
    echo "local surface-index.db is stale -> rebuilding"
    if ! (cd server && node build-surface-index.js); then
      echo
      echo "!! Rebuild failed. If the error mentions EBUSY / EPERM / 'database is locked',"
      echo "!! the local server has surface-index.db open (Windows will not replace an open"
      echo "!! file). Stop the local server (Ctrl+C in its window), click Rebake again, then"
      echo "!! restart the server."
      exit 1
    fi
  fi

  # HEB-COVERAGE GATE (2026-09-26): never push a surface-index.db without the HEB
  # (NT/Apocrypha Hebrew) edition -- a BHS-only index makes every NT chapter live-parse
  # untagged tokens (prefixes fused into roots, no suffix chips). build-surface-index.js
  # now bakes HEB by default; this catches an index built with --no-heb or an old copy.
  if ! (cd server && node -e "
const db = new (require('better-sqlite3'))('surface-index.db', { readonly: true });
const n = db.prepare(\"SELECT COUNT(*) AS n FROM surface_occurrences WHERE source='HEB'\").get().n;
if (!n) { console.error('!! surface-index.db has NO HEB rows -- refusing to push it'); process.exit(1); }
console.log('surface-index.db HEB rows: ' + n);
"); then
    echo "!! Rebuild with: (cd server && node build-surface-index.js), then Rebake again."
    exit 1
  fi

  # DATA-LOSS GATE (2026-09-24): never push a corpus.db that has lost a canonical
  # book's English — that is how the whole NT went blank on prod. Every canon 1-66
  # must have ENG verses.
  if ! (cd server && node -e "
const db = new (require('better-sqlite3'))('corpus.db', { readonly: true });
const have = new Set(db.prepare(\"SELECT DISTINCT canon_id FROM verses WHERE corpus='ENG' AND canon_id BETWEEN 1 AND 66\").all().map(r => r.canon_id));
const miss = []; for (let c = 1; c <= 66; c++) if (!have.has(c)) miss.push(c);
if (miss.length) { console.error('!! corpus.db has NO English for canon ' + miss.join(',') + ' -- refusing to push it'); process.exit(1); }
console.log('corpus.db English present for all 66 canonical books');
"); then
    echo "!! Fix corpus.db first (server/restore-eng-from-backup.js), then Rebake again."
    exit 1
  fi

  # NO SQUARE SCRIPT GATE (2026-10-16, CLAUDE.md top rule): never push DBs or code that
  # would put square Hebrew in front of a reader. Fix with: (cd server && node verify-no-square-script.mjs --fix)
  if ! (cd server && node verify-no-square-script.mjs); then
    echo "!! NO SQUARE SCRIPT gate failed -- refusing to push. Run (cd server && node verify-no-square-script.mjs --fix), then Rebake again."
    exit 1
  fi

  # VERSE TOKENS GATE (2026-10-30, fieldy: "guarantee every row has tokens that matches its
  # corresponding verse"): never push an index whose tokens are not their verse's words.
  if ! (cd server && node verify-verse-tokens.mjs); then
    echo "!! VERSE TOKENS gate failed -- refusing to push. See server/verse-tokens-report.txt; rebuild with (cd server && node build-surface-index.js), then Rebake again."
    exit 1
  fi

  # SOURCES GATE (2026-10-30, fieldy: tokens consistent with other sources of the same texts): never push an index with
  # a NEW contradicted reading or a book whose unconfirmed share grew past lexicon/heb-source-baseline.json.
  if ! (cd server && node verify-heb-sources.mjs); then
    echo "!! SOURCES gate failed -- refusing to push. See server/heb-sources-report.txt and heb-source-review.txt; fix the readings (or, after review, node verify-heb-sources.mjs --update-baseline), then Rebake again."
    exit 1
  fi

  # PRESENTED GATE (2026-12-10, fieldy: "consistent English/Hebrew/Paleo no exceptions"): every verse a non-Masoretic book
  # shows has its Hebrew served (index = tokens_nt), and its gaps (English without Hebrew, Hebrew without English) may only shrink.
  if ! (cd server && node verify-presented-verses.mjs); then
    echo "!! PRESENTED gate failed -- refusing to push. See server/presented-verses-report.txt; Hebrew missing from tokens_nt: (cd server && node sync-heb-tokens.mjs --apply), then Rebake again."
    exit 1
  fi

  # INDEX GATES (2026-12-25): the deploy runs these two after the files are already on prod; run them here first.
  if ! (cd server && node verify-no-eliding.js && node verify-parallel-alignment.mjs); then
    echo "!! INDEX gates failed -- refusing to push. Rebuild with (cd server && node build-surface-index.js), then Rebake again."
    exit 1
  fi

  step "2/5  corpus.db: comparing local vs prod"
  LOCAL_M=$(stat -c %Y server/corpus.db)
  PROD_M=$($SSH "$HOST" "stat -c %Y $DATA/corpus.db" 2>/dev/null || echo 0)
  echo "local corpus.db mtime $(date -d @"$LOCAL_M" '+%F %T')  |  prod $( [ "$PROD_M" -gt 0 ] && date -d @"$PROD_M" '+%F %T' || echo unknown)"
  if [ "$LOCAL_M" -gt "$PROD_M" ]; then
    echo "local is newer -> pushing corpus.db (large; this is the slow step)"
    DB=corpus.db bash scripts/sync-corpus-to-prod.sh widget-rebake
  else
    echo "prod already has this corpus.db -> skipped"
  fi

  step "3/5  Pushing surface-index.db to prod"
  DB=surface-index.db bash scripts/sync-corpus-to-prod.sh widget-rebake

  step "4/5  Blue/green deploy on prod (containers pick up the new files)"
  $SSH "$HOST" "sudo -n bash -c 'cd $RREPO && ./deploy-blue-green.sh'"

  # 5/5 (2026-09-26): the reader's NT/Apocrypha text comes from translation.db, and
  # local translation.db is REPLACED by prod's on every server start
  # (sync-from-prod.cjs) — so a local render-all never reaches the reader. Re-seed
  # prod's translation.db in place from the corpus.db just pushed: untouched rows only
  # (status='none' AND rich_text=''), saved Studio work is never touched. Then
  # re-apply the name forms, as render-all does locally.
  # 2026-10-01: ALSO rebuild prod's auto-links (translation_links lang='HEB-auto') against
  # the surface-index.db just pushed. They point at HEB token ordinals, and a re-tokenised
  # bake (the 2026-09-30 maqaf fix moved ordinals in 11,673 verses) leaves prod's old
  # links on the wrong words. Derived rows only — hand-authored links (any other lang)
  # are untouched, so this is the in-place regeneration the prod-data rule allows.
  # Runs BEFORE fix-name-forms, which re-indexes link rows.
  # 2026-10-01: reseed now refreshes untouched OT rows too (they were frozen on prod), and
  # merge-modforms --saved REMOVED 2026-10-31: it rewrote fieldy's saved verses (John 4:14) — saved verses are his alone.
  # (was: merge-modforms --saved merged the modification forms into fieldy's saved verses)
  # (history row first; his wording kept).
  step "5/5  Rebuilding prod auto-links, then reseeding prod translation.db from the pushed corpus.db (untouched rows only)"
  $SSH "$HOST" "sudo -n bash -c 'docker run --rm -v $DATA:/data paleo-studio node build-align-links.mjs --db /data/corpus.db --index /data/surface-index.db --links /data/translation.db --out /tmp/align-report.txt --apply'"
  $SSH "$HOST" "sudo -n bash -c 'docker run --rm -v $DATA:/data paleo-studio node reseed-translations.mjs /data/corpus.db /data/translation.db && docker run --rm -v $DATA:/data paleo-studio node fix-divine-names.mjs /data/corpus.db /data/translation.db /data/surface-index.db && docker run --rm -v $DATA:/data paleo-studio node fix-name-forms.mjs /data/corpus.db /data/translation.db && docker run --rm -v $DATA:/data paleo-studio node fix-heading-names.mjs /data/translation.db && docker run --rm -v $DATA:/data paleo-studio node verify-reading-glosses.mjs /data/corpus.db /data/translation.db /data/surface-index.db --fix --review /tmp/gloss-gate-review.txt && docker run --rm -v $DATA:/data paleo-studio node verify-name-forms.mjs /data/corpus.db /data/translation.db && docker run --rm -v $DATA:/data paleo-studio node fix-divine-names.mjs /data/corpus.db /data/translation.db /data/surface-index.db --check && docker run --rm -v $DATA:/data paleo-studio node verify-no-square-script.mjs /data/corpus.db /data/translation.db /data/surface-index.db --fix && docker run --rm -v $DATA:/data paleo-studio node verify-site-verses.mjs /data/corpus.db /data/translation.db --report /tmp/site-verses-report.txt'"

  step "Rebake complete"
}
main "$@"
