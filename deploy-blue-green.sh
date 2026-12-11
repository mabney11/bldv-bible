#!/bin/bash
# deploy.sh — zero-downtime blue/green deploy.
#
# Two containers alternate between ports 3000 and 3001. Caddy is configured
# (see WORKBOOK.md) to reverse_proxy to BOTH ports with its own active health
# check, so it only ever sends traffic to whichever one is actually healthy —
# no Caddy reload needed on every deploy, and no window where neither is up.
#
# This script pulls the latest built image (from GHCR, via GitHub Actions —
# see .github/workflows/build.yml), starts it on the currently-idle port,
# and waits for ITS OWN /health to pass before touching the old container at
# all. If the new one never becomes healthy (bad code, bad data, whatever),
# the old container is never stopped — you get a failed deploy, not an
# outage. This is the exact case that bit us: a container that fails its
# startup self-check (the no-eliding gate) used to mean `docker rm -f` had
# already destroyed the working container before the replacement was known
# to be good. Not anymore.
set -e
cd ~/paleo-studio
echo "==> Pulling latest code..."
# 2026-09-22: render-all.mjs regenerates a few tracked-but-derived files —
# english-baseline.jsonl, word-map.json, .no-eliding-verify-cache.json —
# wholesale on every full pipeline run (they're never hand-edited, same
# category as a lockfile). A pipeline run on this box (bare host or
# `docker exec` into a live container touching a bind-mounted checkout)
# can leave one of these modified-but-uncommitted here, which then makes a
# plain `git pull` abort with "local changes would be overwritten" — this
# bit us for real on 2026-09-22 (stray host-side apply-web-strongs.mjs
# output from an earlier failed attempt, hours before the actual deploy).
# These three are safe to discard unconditionally: whatever's incoming
# from origin is itself a full regeneration, never a hand-authored diff
# worth preserving. Do NOT extend this list to source files — an
# uncommitted local edit to a script or to corpus.db/translation.db (which
# aren't tracked at all, see .gitignore) should keep blocking the pull so
# it gets looked at, not silently discarded.
git checkout -- server/english-baseline.jsonl server/word-map.json server/.no-eliding-verify-cache.json 2>/dev/null || true
git pull

echo "==> Pulling built image from GHCR..."
# 2026-09-16: this used to be `docker build -t paleo-studio .` run right here
# on the box, sharing it with $OLD while $OLD was still serving live
# traffic. That caused two separate outages in one evening — first a memory
# cap (--memory/--memory-swap below on the data gates was the fix for that
# one), then a second outage from the SAME build's disk I/O (a plain COPY
# step) contending with $OLD's own SQLite reads against corpus.db /
# concordance.db, which no memory or CPU flag can fix. The actual problem
# was building on this box at all: it's a 2 vCPU / 1.9GB instance with no
# slack for a second workload, whatever resource that workload happens to
# lean on.
#
# The image is now built by .github/workflows/build.yml on GitHub's own
# runner (triggered on every push to main) and pushed to
# ghcr.io/mabney11/paleo-studio. This box only pulls the already-built
# layers — sequential downloads, nothing compiles here, nothing diffs a
# filesystem here — so there's nothing left on THIS box for a deploy to
# starve. `git pull` above still matters for entrypoint.sh, this script
# itself, and the bind-mounted server/lexicon/ (see the lexicon bind-mount
# note further down); it's just the multi-stage Docker BUILD that moved off
# this box.
#
# One-time setup this needed, done outside this script: `docker login
# ghcr.io` on this box with a GitHub personal access token that has
# read:packages scope (GHCR pulls need auth even for your own package
# unless you make it public).
#
# 2026-09-21: this used to pull `:latest`, which is whatever the last
# successful build happened to publish — it carries NO relationship to the
# commit `git pull` above just fetched. A deploy run before GitHub Actions
# finished (or after a push that never made it to origin at all) still
# found *some* `:latest` image sitting there, pulled it, and reported
# success — silently redeploying old code under a new commit's name. That's
# exactly what happened on 2026-09-21: a server.js fix was rebuilt against
# and tested locally, but never `git push`ed, so Actions never ran, so
# `:latest` was still last week's image, and this script cheerfully "deployed"
# it anyway with no error. build.yml tags every build with BOTH `:latest`
# and `:<git-sha>` (env.IMAGE_NAME:${{ github.sha }}) specifically so a
# deploy can demand the one that matches what's actually checked out here —
# pulling `:$SHA` instead of `:latest` turns "did the right image get built"
# from an invisible assumption into a hard requirement: if that tag doesn't
# exist yet on GHCR, the pull fails and the script stops, rather than
# quietly substituting whatever old image happened to be cached under
# `:latest`. The short poll loop below covers the ordinary case where you
# push and immediately deploy, and Actions (usually ~1-2 min) just hasn't
# finished publishing yet — it is NOT a workaround for missing/failed
# builds, it is a wait for one that is legitimately still in flight.
SHA="$(git rev-parse HEAD)"
IMAGE="ghcr.io/mabney11/paleo-studio:$SHA"
echo "==> Waiting for GitHub Actions to publish $IMAGE ..."
pulled=0
for i in $(seq 1 60); do
  if docker pull "$IMAGE" > /tmp/paleo-deploy-pull.log 2>&1; then
    pulled=1
    break
  fi
  if [ "$i" = 1 ]; then
    echo "    not published yet — normal for the ~1-2 minutes right after a push; polling every 10s (up to 10m)"
  fi
  sleep 10
done

if [ "$pulled" != "1" ]; then
  echo "==> GAVE UP after 10m waiting for $IMAGE"
  echo "==> This means GitHub Actions hasn't built this commit — check:"
  echo "        https://github.com/mabney11/paleo-studio/actions"
  echo "==> Most likely cause: this commit was never pushed to origin/main."
  echo "        git log -1 --oneline   (confirm this box's HEAD)"
  echo "        git push origin main   (from your own machine, if it's unpushed)"
  echo "==> Nothing was touched — whichever container is currently live is still serving traffic."
  tail -20 /tmp/paleo-deploy-pull.log
  exit 1
fi

docker tag "$IMAGE" paleo-studio

# ── DATA GATES — run against the LIVE volume, before touching anything ──────
# corpus.db / translation.db / bible.db are NOT baked into the image (see
# .dockerignore) — they live on the host volume mounted at /data inside the
# container (paleo-data below). A code deploy can't fix bad data and a data
# fix (a re-ingest, a rebuild of load-english-baseline.js's output, etc.)
# doesn't go through this script at all today — so nothing was ever gating
# "does the data on disk actually render every verse" before traffic moved.
# That gap is exactly how 100 chapters / 181 verses across the Bible went
# blank/mislabeled in prod without a failed deploy ever flagging it (see the
# 2026-08-18 fix to load-english-baseline.js's alignChapter()).
#
# BUG FOUND 2026-08-18, same day this gate was added: it originally ran these
# two scripts directly on the HOST, before `docker build`. That crashed here
# — this host's system Node (confirmed v12.22.9) is far older than
# better-sqlite3 requires (20.x+), so neither verify script can even start
# outside a container; the app itself only works because its Docker image
# carries its own modern Node. Moved to run AFTER the build, via `docker run`
# against the image that was just built, which has a working Node + native
# binary already. This doesn't weaken the "never touch live containers with
# bad data" guarantee the original ordering was going for — building an
# image has no effect on what's actually serving traffic; only starting or
# swapping a container does, and that still only happens below, after both
# gates pass.
#
# PALEO_DATA_DIR: adjust if the volume isn't mounted at /mnt/paleo-data on
# this host — same path the `-v` flag below binds into the container as /data.
PALEO_DATA_DIR="${PALEO_DATA_DIR:-/mnt/paleo-data}"

# Container resource caps for the main app container. These were originally
# hardcoded numbers tuned specifically for the Lightsail box's 2 vCPUs / ~2GB
# RAM. cluster.js spawns one worker PER CPU CORE it sees, so a bigger box
# spawns more workers automatically — cramming them into Lightsail-sized
# memory caps causes an OOM kill-and-respawn loop (found 2026-09-17 moving to
# a 6c/12t / 32GB OVH box: 12 workers repeatedly SIGKILLed under the old
# 1400m/1700m boot cap). Override these in ./deploy-tuning.env (gitignored,
# per-box) rather than editing this file — that keeps Lightsail's proven
# numbers as the default for everyone else.
[ -f ./deploy-tuning.env ] && source ./deploy-tuning.env
BOOT_CPUS="${BOOT_CPUS:-1}"
BOOT_MEM="${BOOT_MEM:-1400m}"
BOOT_MEM_SWAP="${BOOT_MEM_SWAP:-1700m}"
STABLE_CPUS="${STABLE_CPUS:-2}"
STABLE_MEM="${STABLE_MEM:-1800m}"
STABLE_MEM_SWAP="${STABLE_MEM_SWAP:-3800m}"
# Same --memory/--cpu-quota caps as the docker build above, and for the
# same reason: these gates all run against the live volume while $OLD is
# still serving traffic, so none of them should be able to starve it
# either. (The commented-out fix-name-forms.mjs example a few lines down
# is left uncapped since it is not something this script ever runs.)
echo "==> Verifying data on $PALEO_DATA_DIR (inside the freshly built image)..."
docker run --rm --memory="768m" --memory-swap="768m" --cpu-period=100000 --cpu-quota=100000 -v "$PALEO_DATA_DIR:/data" paleo-studio node verify-versification.mjs /data/corpus.db
docker run --rm --memory="768m" --memory-swap="768m" --cpu-period=100000 --cpu-quota=100000 -v "$PALEO_DATA_DIR:/data" paleo-studio node verify-verse-completeness.mjs /data/corpus.db /data/translation.db
# 2026-10-30 VERSE TOKENS gate: every Hebrew verse's tokens in the index are its words, in order,
# and the BHS index is tokens_bhs row for row (heb-settled.db is checked where it exists — it lives
# on fieldy's machine). set -e: a failure stops the deploy before $NEW is started.
docker run --rm --memory="1g" --memory-swap="1g" --cpu-period=100000 --cpu-quota=100000 -v "$PALEO_DATA_DIR:/data" paleo-studio node verify-verse-tokens.mjs /data/corpus.db /data/surface-index.db /data/heb-settled.db --report /tmp/verse-tokens-report.txt
# 2026-10-30 SOURCES gate: no new contradicted HEB reading, no book's unconfirmed share above lexicon/heb-source-baseline.json
docker run --rm --memory="768m" --memory-swap="768m" --cpu-period=100000 --cpu-quota=100000 -v "$PALEO_DATA_DIR:/data" paleo-studio node verify-heb-sources.mjs /data/surface-index.db --report /tmp/heb-sources-report.txt
# 2026-12-10 PRESENTED gate: every verse a non-Masoretic book shows has its Hebrew served and English + Hebrew both (gaps may only shrink)
docker run --rm --memory="1g" --memory-swap="1g" --cpu-period=100000 --cpu-quota=100000 -v "$PALEO_DATA_DIR:/data" paleo-studio node verify-presented-verses.mjs /data/corpus.db /data/surface-index.db /data/translation.db --report /tmp/presented-verses-report.txt

# 2026-09-09: prod rendered "Adam (Edom)" in Ezekiel 25 while the corpus on
# fieldy's machine said "Adawam (Edom)" everywhere — the volume's corpus.db was
# an older render and nothing compared live data to the app's own name rules.
# verify-name-forms.mjs locks the spellings in server/lexicon/name-form-rules.json
# (Edom is ALWAYS Adawam) and fails the deploy on any mismatch.
# The READER's text is translation.db, so both DBs are checked. On a failure:
#   docker run --rm -v "$PALEO_DATA_DIR:/data" paleo-studio node fix-name-forms.mjs /data/corpus.db /data/translation.db
# 2026-10-01: REPAIR before the gate. The fix used to be a manual step after a failed
# deploy, and rebake.sh only runs it AFTER the deploy (step 5) — so a rule that is new in
# this image (e.g. the retired "ashah" spelling for H802) could never be repaired before
# the gate that checks it. fix-name-forms only applies the deterministic name/spelling
# rules (history row for any hand-saved verse); the gate below still fails on anything left.
# 2026-10-06: Yahawah / Adanay in the English must be the verse's own Hebrew word (Matthew 1:20). Before
# the name-form repair so the gold "()" marker lands on the right name; --check closes it below.
docker run --rm --memory="1g" --memory-swap="1g" -v "$PALEO_DATA_DIR:/data" paleo-studio node fix-divine-names.mjs /data/corpus.db /data/translation.db /data/surface-index.db
docker run --rm --memory="768m" --memory-swap="768m" --cpu-period=100000 --cpu-quota=100000 -v "$PALEO_DATA_DIR:/data" paleo-studio node fix-name-forms.mjs /data/corpus.db /data/translation.db
docker run --rm --memory="768m" --memory-swap="768m" --cpu-period=100000 --cpu-quota=100000 -v "$PALEO_DATA_DIR:/data" paleo-studio node verify-name-forms.mjs /data/corpus.db /data/translation.db

# 2026-10-01: THE PARALLEL GATE (fieldy, Isaiah 4:1 "ashah (wife / individual woman)":
# "there should not be glossed words on the translated side that disagree with the token
# side"). Every `word (gloss)` the reader serves must be a Hebrew word in THAT verse's
# tokens (±2 only in chapters with known versification drift), and known misconceptions
# (lexicon/gloss-misconceptions.json + retired renumber spellings: ashah≠woman, bath≠
# daughter) fail everywhere. --fix first: machine rows are unwrapped to plain English,
# a misconception is removed even from a saved verse (history row kept); a mismatch in a
# verse fieldy saved himself is listed, not rewritten. Exit 1 on anything left. Bigger
# memory than the other gates: it loads the whole Hebrew index.
docker run --rm --memory="2g" --memory-swap="2g" -v "$PALEO_DATA_DIR:/data" paleo-studio node verify-reading-glosses.mjs /data/corpus.db /data/translation.db /data/surface-index.db --fix --review /tmp/gloss-gate-review.txt
docker run --rm --memory="1g" --memory-swap="1g" -v "$PALEO_DATA_DIR:/data" paleo-studio node fix-divine-names.mjs /data/corpus.db /data/translation.db /data/surface-index.db --check
# 2026-10-16 NO SQUARE SCRIPT (CLAUDE.md rule zero, no exceptions): fieldy — "as long as no square
# script is available to read on my web app" / "no wiggle room" / "no conversion at the site level, the
# conversions should already be baked". The site converts NOTHING, so this BAKES prod's data (--fix:
# every Hebrew-edition and English row, every machine translation row -> Paleo, punctuation kept) and
# fails on anything left: a verse he saved, square script in server.js, a stale strongs-hebrew-paleo.json,
# a square lexicon file. The LIVE half runs against $NEW below, before $OLD is retired.
docker run --rm --memory="1g" --memory-swap="1g" -v "$PALEO_DATA_DIR:/data" paleo-studio node verify-no-square-script.mjs /data/corpus.db /data/translation.db /data/surface-index.db --fix

# 2026-08-18: fieldy compared bldbible.com/parallel's Deuteronomy 13:3 against an
# external interlinear and found misaligned Hebrew — "I thought that's what the
# aligner scripts did but there are clearly major lapses." verify-no-eliding.js
# already ran as a BOOT-TIME self-check inside server.js (see the comment at the
# top of this file, "the no-eliding gate") — but only AFTER $NEW was already
# started, so a violation meant waiting out the full ~5-minute health-check retry
# loop below before the deploy was known to have failed, with no direct error
# message unless someone thought to run `docker logs $NEW`. Explicit pre-checks
# here fail in seconds with a clear message, same as the two gates above, and
# never even start a container against known-bad data — the boot-time check stays
# as a second line of defense, this doesn't replace it. verify-parallel-alignment.mjs
# is a NEW check (no gate of any kind existed for this before today): it confirms
# every word's stored prefix/root/suffix chip breakdown still reassembles to the
# exact word shown in the Parallel/Reader views, which is the specific class of
# drift the Deuteronomy 13:3 comparison surfaced. See both scripts' headers for
# what they do and don't check.
docker run --rm --memory="768m" --memory-swap="768m" --cpu-period=100000 --cpu-quota=100000 -v "$PALEO_DATA_DIR:/data" paleo-studio node verify-no-eliding.js /data/surface-index.db
docker run --rm --memory="768m" --memory-swap="768m" --cpu-period=100000 --cpu-quota=100000 -v "$PALEO_DATA_DIR:/data" paleo-studio node verify-parallel-alignment.mjs /data/surface-index.db

# 2026-08-20: fieldy, after the BHS-authoritative versification note shipped:
# "I want my app to line up with what everyone will line up with in their
# bible. My Deuteronomy 12 has 31 verses instead of 32." Display authority for
# the ~23 non-Psalms OT books in versification-differences.json flipped from
# BHS/Masoretic to English/KJV-tradition numbering — server.js now ASSEMBLES
# some English chapters from two adjacent BHS chapters
# (resolveEnglishChapter/ENG_CHAPTER_SEGMENTS), real reflow logic rather than
# a lookup table, so a bad verse-range boundary could silently duplicate,
# drop, or misnumber verses site-wide. verify-english-versification.mjs checks
# that resolution is internally consistent (gap-free, non-duplicated, full
# BHS coverage) for every affected book before traffic swaps — see its header
# for exactly what it does and doesn't check.
docker run --rm --memory="768m" --memory-swap="768m" --cpu-period=100000 --cpu-quota=100000 -v "$PALEO_DATA_DIR:/data" paleo-studio node verify-english-versification.mjs /data/corpus.db

# Figure out what's currently live. Handles the one-time migration from the
# old single-container ("paleo") setup too — treat it as if it were paleo-a.
if docker ps --format '{{.Names}}' | grep -q '^paleo-b$'; then
  OLD=paleo-b; OLD_PORT=3001
  NEW=paleo-a; NEW_PORT=3000
elif docker ps --format '{{.Names}}' | grep -q '^paleo-a$'; then
  OLD=paleo-a; OLD_PORT=3000
  NEW=paleo-b; NEW_PORT=3001
elif docker ps --format '{{.Names}}' | grep -q '^paleo$'; then
  OLD=paleo; OLD_PORT=3000
  NEW=paleo-b; NEW_PORT=3001
else
  OLD=""; OLD_PORT=""
  NEW=paleo-a; NEW_PORT=3000
fi

echo "==> Currently live: ${OLD:-none} (port ${OLD_PORT:-n/a}). Starting $NEW on port $NEW_PORT..."
docker rm -f "$NEW" 2>/dev/null || true
# --cpus="1" caps $NEW to ONE core while it boots (see below for why). This
# box is 2 vCPUs / ~1.9GB RAM, and $NEW's startup (module load + in-memory
# nav-index build, once per worker) is genuinely heavy — with $OLD's own
# workers still fully live, the two together drove load average to 18-27
# during testing, locking up the host so badly even a fresh SSH session
# couldn't connect.
#
# --memory/--memory-swap were added after a SECOND lockup, once the --cpus
# cap alone turned out not to be enough: a swap file had just been added as
# a separate safety measure, and $NEW's UNCAPPED memory use apparently drove
# the box into heavy swap THRASHING instead of the cleaner OOM-kill behavior
# we'd seen before swap existed — thrashing on a virtualized disk is worse
# for responsiveness than an outright kill, and matches a second full
# connection-timeout lockup. Capping memory too, with --memory-swap equal to
# --memory (so this container gets NO extra swap headroom of its own), means
# if $NEW ever tries to exceed the cap it gets OOM-killed and cluster.js's
# existing worker-respawn-with-backoff handles it — a contained, visible
# failure instead of dragging the whole host into thrashing. 1000m leaves
# ~900MB for $OLD + OS + Caddy + sshd, based on $OLD's observed 670MB-1.1GB
# steady-state usage. Watch `docker stats` during the next deploy attempt to
# see real numbers and retune if $NEW is hitting this ceiling and failing to
# boot because of it rather than because of an actual bug.
#
# RETUNED 2026-08-12: 1000m/1000m turned out to be right at the edge — a real
# deploy failed with a worker SIGKILLed ~55s into boot (cluster.js spawns one
# worker PER CPU CORE regardless of the --cpus=1 boot-time throttle above, so
# TWO full workers, each independently opening corpus.db/concordance.db/
# surface-index.db and building the ~8,600-root nav index, were squeezed into
# 1000MB with no swap of their own at all). The host got a swap-size increase
# (2G -> 6G) the same day for an unrelated reason and has plenty of headroom
# now, so $NEW gets a little swap of its own this time too (300MB) instead of
# none — softens a transient spike into slowness rather than a hard kill,
# while still capping total memory+swap well short of the host's full 6GB so
# $OLD + OS + Caddy + sshd still have room during the overlap. Watch `docker
# stats` on the next attempt and retune again if this is still too tight.
# 2026-09-12: server/lexicon is bind-mounted FROM THIS GIT CHECKOUT (~/paleo-studio),
# not read from the image. fieldy: "there is never a reasonable scenario for prod and
# local to have different lexicons" — the lexicon is text files tracked in git, and
# git is the one copy. So an edit saved on /admin/lexicon lands in this working tree
# (lexicon-sync.sh commits and pushes it; see DEPLOY-LIGHTSAIL.md §10), and an edit
# made on fieldy's machine arrives with `git pull` — no rebuild, no restart: the
# server watches the folder and reloads. The image still carries a copy (the build
# needs compound-hyphenation.json) but at runtime the mount wins.
docker run -d \
  --name "$NEW" \
  --restart unless-stopped \
  --cpus="$BOOT_CPUS" \
  --memory="$BOOT_MEM" \
  --memory-swap="$BOOT_MEM_SWAP" \
  -p "$NEW_PORT:3000" \
  -v /mnt/paleo-data:/data \
  -v "$(pwd)/server/lexicon:/app/server/lexicon" \
  --env-file .env \
  -e NODE_ENV=production \
  paleo-studio

echo "==> Waiting for $NEW to pass its own health check..."
ok=0
# RETUNED 2026-08-13: was 60 tries * 2s sleep = ~2m. A real deploy hit the exact
# failure this was designed to avoid — $NEW recovered from a boot-time worker
# SIGKILL (cluster.js respawn-with-backoff) and was confirmed healthy/stable
# moments after the script gave up (curl against /health succeeded immediately
# once checked by hand) — the container was fine, the window was just too
# short for a rocky-but-recoverable boot. 150 tries * 2s sleep = ~5m gives a
# slow-but-recovering boot enough runway without changing anything else about
# the fail-fast behavior below.
for i in $(seq 1 150); do
  # --max-time bounds EACH probe. Without it, a container that's up but too
  # CPU-starved to respond makes curl hang indefinitely on a single try —
  # the whole retry budget never gets spent, it just gets stuck on try #1.
  # This is what actually happened during testing: the loop looked "frozen"
  # on the first status line for minutes past its intended ceiling, when what
  # was really needed was to fail fast and retry.
  if curl -sf --max-time 5 "http://localhost:$NEW_PORT/health" > /dev/null; then
    ok=1
    break
  fi
  sleep 2
done

if [ "$ok" != "1" ]; then
  echo "==> $NEW FAILED health check after 5m — NOT touching $OLD. Site is still served by $OLD."
  echo "==> Check what went wrong: docker logs $NEW --tail 80"
  echo "==> ($NEW is left running so you can inspect it. Clean up with: docker rm -f $NEW)"
  exit 1
fi

# NO SQUARE SCRIPT — LIVE half: the new container's actual responses (Hebrew-edition chapters
# stored square, Strong's anatomy, tokens, reader, prerendered pages) must carry no square
# Hebrew and keep their punctuation. Fails -> $NEW is removed and $OLD keeps serving.
if ! docker exec "$NEW" node verify-no-square-script.mjs --url http://localhost:3000; then
  echo "==> $NEW FAILED the NO SQUARE SCRIPT live gate — removing it. Site is still served by ${OLD:-nothing}."
  docker rm -f "$NEW" > /dev/null 2>&1 || true
  exit 1
fi

echo "==> $NEW is healthy. Restoring full CPU/memory (retiring $OLD next, no more need to share)..."
docker update --cpus="$STABLE_CPUS" --memory="$STABLE_MEM" --memory-swap="$STABLE_MEM_SWAP" "$NEW" > /dev/null

echo "==> Giving Caddy a moment to start routing to it..."
sleep 6   # >= Caddyfile's health_interval (5s), so Caddy has already marked it up

if [ -n "$OLD" ]; then
  echo "==> Retiring $OLD..."
  docker stop "$OLD" 2>/dev/null || true
  docker rm "$OLD" 2>/dev/null || true
fi

echo "==> Deploy OK — now serving from $NEW (port $NEW_PORT)"
