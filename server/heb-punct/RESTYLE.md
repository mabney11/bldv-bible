# RESTYLE — pass 2: fieldy's light comma style, clear at a glance (2026-12-10)

fieldy: "the personal markings style 'KayYaQawam BaQarabak Nabayaa AwaChalam Chalawam, WaYaNathan Alayak Awath
AwaMawapath,' is something I want corpus-wide … make sure things read correctly and commas [aren't] forced
haphazardly — deep analysis should not be necessary, it should be clear at a glance".

Work in `$HOME/mnt/paleo-studio/server/heb-punct` (device_bash). Read the "Punctuation — fieldy's style" and
"Quotes" sections of GUIDE.md once. Then repeat, up to 15 slices:

1. `python3 status.py --claim-restyle 1` → `sNNNN …` (or `NONE LEFT` → stop).
2. `cat out/sNNNN.txt` — the slice's punctuated lines (you do NOT need slices/sNNNN.txt; open it only if a
   verse is unclear).
3. Read each line once, quickly, as a reader would. Fix only what is off:
   - a comma inside a clause (between a verb and its subject/object/place, inside "son of …", before an
     `Ashar…` phrase, between a number and its noun) → remove it;
   - a long run of clauses with no break where a new `Wa…` / `Kay…` / `Am…` clause starts → add one comma;
   - quotes: keep them; fix only a quote that plainly opens or closes on the wrong word.
   - commas between NAMES in a list (people, places, tribes) stay — leave them as they are.
   Leave a good line exactly as it is. Never change, add, drop or reorder a word (spelling stays exact).
4. Write the whole file back (python heredoc, keep curly quotes; any helper script goes in your OWN folder —
   `W=$(mktemp -d)` — never a fixed /tmp name: other workers share /tmp), `python3 check.py out/sNNNN.txt` until OK,
   then `python3 status.py --restyled sNNNN`.
5. Every 5 slices, and at the end: `python3 ingest.py` (verses fieldy saved himself are never overwritten).

Reply with: slices done and the totals line from `python3 status.py`. No git, no deletes, nothing outside out/.
The first version of every slice is kept in out/v1/.
