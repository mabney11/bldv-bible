# Hebrew punctuation + quotation pass (server/heb-punct)

fieldy, 2026-11-30: "I want my hebrew transliterated text to have appropriate punctuation marks and
quotation marks … these hebrew quotes to be my source of truth so I can look at them when making
translations into english. Every quote, if someone is saying it, it should be quoted correctly.
Set it up to run in slices like the hebrew backfill."

The Hebrew the reader shows (BHS for canon 1-39, the HEB edition for every other book) gets its own
commas / colons / periods / question marks and “quotes” around every direct speech, decided on the
HEBREW (the English is only a guide). 52,644 verses in 92 books → 1,098 slices (reader order).

## Files
| file | what |
|---|---|
| `GUIDE.md` | the rules a worker follows (format, quotation + punctuation rules) |
| `make_slices.py` | writes `slices/sNNNN.txt` (+ `.words.json`, `manifest.json`); whole chapters up to 60 verses, a long chapter cut only where no speech is open |
| `out/sNNNN.txt` | the punctuated Hebrew lines — **the hand work; keep it in git** |
| `check.py` | every verse present, HE words unchanged (notes a speech still open at the slice end) |
| `ingest.py` | checked outputs → `server/lexicon/heb-punctuation/<canon>.json` (marks per token ordinal) |
| `status.py` | progress; `--next N` = the next slices to hand out; `--prompt sNNNN` = the worker instruction |
| `dump_ot_site_map.cjs` | writes `ot-site-map.json` (Masoretic → English numbers) so OT sheets show the right WEB verse |

`slices/` is regenerated (gitignored). Re-make all: `python3 make_slices.py --fresh` (≈1 min).

## Running the slices
1. `python3 status.py --next 10` — pick slices.
2. Give each worker `python3 status.py --prompt sNNNN` (one slice per worker; any number in parallel —
   slices of one book only meet at their `# open` lines, which `check.py` compares once both exist).
3. `python3 check.py` (all outputs) → fix any failing slice.
4. `python3 ingest.py` → the book files in `server/lexicon/heb-punctuation/` change; lexicon-watch
   commits/pushes them and the box pulls them like any lexicon file. The server re-reads a book file when
   its mtime changes — no restart, no rebuild.

## How it shows
- server.js `punctMarksFor` / `installPunctMarks` (/api/tokens): stamps `word.punctBefore` /
  `word.punctAfter`, mapped through the same versification segments as the divine marks.
- Reader (Hebrew script, both "all Hebrew" and "with glosses"): `.hw-punct` spans around the words.
- Translation Studio: a punctuated Hebrew reading line above the Paleo Source blocks (only when the verse has marks).

## Pilot
`out/s0001.txt` + `out/s0002.txt` (Genesis 1–4) written by hand and ingested. Genesis 4:8 has no quote on purpose: the
Hebrew has "and Qayan said to Habal his brother" with no words spoken (the English supplies "Let's go into the field").
