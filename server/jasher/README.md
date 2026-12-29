# Sefer HaYashar (Jasher, canon 100) translated from its own Hebrew
fieldy, 2026-12-27: "translate the hebrew so i have a 1:1 english version of it, I may scrap the version I currently have".
His choices: the standard 91 chapters and verses; BOTH styles (word for word on the BLD side, readable English on the ≡ side); the printer's
preface included; the old English stays until he approves. NOTHING here is written to a database.

- `words.json` — the real Hebrew (the 308 sefaria-he passages of corpus.db) as one run of 88,198 numbered words (`export.py words`).
  The other 3,623 "Hebrew" verses of canon 100 were made from the old English (fill-from-transliteration.py): never translate those.
- `export.py show FROM TO [CH]` — the words, ten to a row, and the usual English of chapter CH. That English is used ONLY to see where a verse ends.
- `out/NNN.txt` — a chapter. First line `#from N` (its first word). A verse: `@c:v LAST` (number of its last word), the readable line, then one
  bracket per Hebrew word, parted by `|`.
- `names.json` — English name -> its Hebrew letters (final letters written as ordinary ones, as words.json shows them).
- `build.py` — fails a verse whose brackets are not one per word, and prints it word by word; writes jasher.json. Run it after every chapter.

## Rules
1. Say what the Hebrew says, all of it, in its order of thought; nothing from the old English that the Hebrew lacks. Where the two differ, the Hebrew stands.
2. Brackets: the word's own English in the verse, prefixes and endings included ("and to his gift"). `את` = `~` ("the entirety of"; `And ~` with a waw).
   Construct = "the mother of". Never empty, never two words' English in one bracket.
3. Readable line: plain sentences, no archaic English, “quotes” for speech (nested ‘ ’), names as `{Cain}`; `{God}` = Alahayam, `{LORD}` = Yahawah (also יי, ה׳).
4. Verse ends: the word where the old English verse ends. Hebrew the old English skipped goes with the verse it follows.
5. A word not understood is translated by its best sense and listed in `unsure.txt` (verse, word, why).
Chapter starts are found as you go (each chapter begins at the word after the last one's). The preface is words 0–1501, kept apart from chapter 1 (1502).

## Status (2026-12-28): in the app like every other book
- `bash scripts/install-jasher.sh` (local server stopped) puts it in; `server/import-jasher.py` also runs inside a full render-all.
- `app/` is what the app takes: verses.json (Hebrew + readable English), readings-<canon>.json (each word: Strong's, chips, English here), punct-<canon>.json. canon 100 = Jasher (3,910 verses), canon 221 = Preface to Jasher (73 verses).
- BLD side = the Hebrew words with their English in the verse; AIT side = the readable line; word table / Roots = the readings.
- The 41 verses the printed Hebrew lacks, and the lost parts of 19:5, 40:24 and 40:35, have Hebrew made from the English (missing-verses.txt), marked src paleo-studio:from-english where the whole verse is.
- Word abbreviations spelled out: the Name = Yahawah, the printer's alternate spelling of God = Alahayam.
- To change a word: out/NNN.txt (translation) or reading/ov2.txt, man.txt (Strong's / chips), then the scripts in reading/ rebuild app/. They ran in a separate folder with extracts of the databases (base.py lists them).
- Doubtful words: notes/*.txt. Chapters 2-9, 24-34, 46-64, 83-91 and the preface have not had a second read.
