# RUNBOOK — scheduled run of the Hebrew punctuation + quotes pass

Go as fast as possible: workers in parallel are welcome. Slices are handed out with
`python3 status.py --claim 1` (prints the next free slice and marks it taken, so two workers never
get the same one; `NONE LEFT` = all handed out).
Everything happens on fieldy's computer through device_bash in `$HOME/mnt/paleo-studio/server/heb-punct`.

1. `cd $HOME/mnt/paleo-studio/server/heb-punct && python3 status.py`
   - 0 slices left → everything is done: tell fieldy so, and that the scheduled task
     "Hebrew punctuation + quotes — next slices" can be deleted. Stop.
   - Otherwise start up to 10 workers in parallel (background), each told: "Follow the WORKER LOOP in
     server/heb-punct/RUNBOOK.md for up to 8 slices", then wait for them and finish with step 4.

WORKER LOOP — read `GUIDE.md` once (it is short). Then repeat: `python3 status.py --claim 1`, and for that slice:
   a. `cat slices/sNNNN.txt` (long slices: read it in parts with sed -n).
   b. Decide the punctuation and quotes from the HEBREW (the EN line is a guide). Quote everything
      someone says, and a name given in a naming ("called … “Yawam”").
   c. Write `out/sNNNN.txt` with a python or heredoc write — one line per verse:
      `CODE ch:v | <the HE line copied exactly, with marks added>`. Write it as soon as the slice is
      done (don't hold several slices in memory).
   d. `python3 check.py out/sNNNN.txt` — fix every ERROR until it prints OK.
   e. Any verse where the Hebrew and the English disagree about speech: append one line to
      `out/NOTES.txt` — `sNNNN CODE ch:v — what you did`.
   f. `python3 ingest.py` (writes server/lexicon/heb-punctuation/<book>.json — the lexicon watcher
   commits it; do not run git yourself).
   Stop after 8 slices or at `NONE LEFT`; reply with the slices done and any NOTES lines.

4. Finish with 2–3 lines: which slices were done (book + chapters), the status.py totals, and any
   NOTES lines added this run.

Rules
- Touch nothing outside `server/heb-punct/out/` and what ingest.py writes. No git, no deletes,
  never edit slices/ or the scripts.
- If a usage limit is near, stop after the slice you are on (its out file written, checked, ingested).
- If device_bash fails (computer asleep / app closed), send one short message saying the run
  couldn't reach his computer and stop.
- Show Hebrew only as the transliteration or Paleo letters — never square script.
