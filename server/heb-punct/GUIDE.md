# Hebrew punctuation + quotes — guide for one slice

Put punctuation and quotation marks into the **Hebrew reading line** of each verse, the way a careful
editor would punctuate the Hebrew itself. This is fieldy's source of truth for who is speaking and
where a sentence ends, so read the HEBREW. The English line only helps you see the sense.

## The sheet (slices/sNNNN.txt)
```
### GEN 1:3
EN: God said, "Let there be light," and there was light.
HE: WaYaAmar Alahayam YaHayah Awar WaYaHayah-Awar
GLOSS: WaYaAmar ([And] [He/it] said) · Alahayam (Alahayam) · …
```

## What you write (out/sNNNN.txt)
One line per verse: the reference, `|`, then the HE line copied exactly with your marks added.
```
GEN 1:3 | WaYaAmar Alahayam, “YaHayah Awar,” WaYaHayah-Awar.
GEN 1:5 | WaYaQaraa Alahayam LaAwar “Yawam,” WaLaChashak YaQaraa “Layalah.” WaYaHayah-Irab WaYaHayah-Baqar, Yawam Achad.
```
Don't change, add, drop or reorder a word. Marks: `, ; : . ? ! — …` and `“ ” ‘ ’`.

## Quotes
- **Everything someone says gets quotes**: God, angels, people, animals, a crowd, a prayer, a song,
  a letter read out, words said "in his heart", a scripture cited ("as it is written: “…”").
- **A name given** in a naming ("he called the light “Yawam”", "called his wife's name “Chawah”",
  "called his name “Shath”") gets quotes too.
- The word that introduces the speech stays outside: `WaYaAmar Alahayam, “…”`, `LaAmar: “…”`.
- A quote inside a quote uses `‘ ’`.
- A speech over several verses opens once and closes once (don't close and reopen each verse).
- Follow the Hebrew: if the English adds words the Hebrew doesn't say (Genesis 4:8 "Let's go into the
  field"), don't quote them; if the Hebrew has speech the English paraphrases, quote it.
- Poetry and prophecy: quote speech within them ("Thus says Yahawah: “…”"); a poet's own lines are not quoted.

## Punctuation — fieldy's style (2026-12-10): light, clear at a glance
His own marking of Deuteronomy 13:2 is the model:
```
DEUT 13:2 | KayYaQawam BaQarabak Nabayaa AwaChalam Chalawam, WaYaNathan Alayak Awath AwaMawapath,
```
- **A comma marks where a new clause starts** — usually right before a `Wa…` verb, a `Kay…` (for / because /
  when), `Am…` (if), `Pan…` (lest) or `LaMaan…` (so that) clause — and nowhere else inside a clause.
- **Never** between a verb and its subject, object or the place / person it goes to; never inside a
  construct chain ("son of …"), a name with its title, a noun with its "who / that" (`Ashar…`) phrase,
  or a number with what it counts.
- A short clause joined by `Wa` to the one before ("and he ate and he lived") can go without a comma.
- Lists: commas between the items only when each item is more than a word or two — **except names: a
  list of names keeps its commas** ("Raawaban, Shamaiwan, WaLaway, WaYahawadah"; fieldy: "i dont mind the commas between names").
- `.` `?` `!` end a sentence; a verse whose sentence runs on ends with `,` `;` `:` or nothing.
- `;` only between two whole sentences that belong together; `:` before a list or after `LaAmar` /
  "Thus says Yahawah".
- Don't copy the English's commas — read the Hebrew line and ask only "does a new clause start here?"

## Check
`python3 check.py out/sNNNN.txt` — it only checks that every verse is there with the HE words unchanged.
