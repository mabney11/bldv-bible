# Translating Sefer HaYashar (Jasher) from its own Hebrew, one bracket per Hebrew word
Work in /home/claude/jasher. The owner approved chapter 1 (`out/001.txt`): READ IT FIRST and match its style exactly, both the readable line and the brackets.

`python3 show.py FROM TO` prints the Hebrew, ten words a row; the row's label is the number of its first word. Final letters are written as ordinary ones (מ for ם).
`python3 show.py eng CH` prints the usual old English of a chapter. Use it ONLY to see where each verse begins and ends and how names are said in English.

## Output: one file per chapter, out/NNN.txt (three digits)
    #from FIRSTWORD
    @2:1 LASTWORD
    Readable English, one line, names as {Cain}, {God}, {LORD}.
    bracket|bracket|bracket ...      (exactly one per Hebrew word, in Hebrew order; may run over several lines, about ten a line matching the rows helps)
A chapter starts at the word after the last chapter's end.

## Rules
1. Say what the HEBREW says, all of it. Never carry over something the old English has and the Hebrew lacks, and never drop Hebrew the old English skipped: it belongs to the verse it follows. Where the two disagree the Hebrew stands.
2. Brackets: the word's plain English in this verse, with its prefixes and endings: ויאמר "And said", אליו "to him", ולמנחתו "and to his gift". A construct takes "of" ("the mother of"). A verb with its subject written after it does not repeat "he": ויאמר קינ = And said|Cain.
   את is `~` (printed "the entirety of"), ואת is `And ~` / `and ~`. When את means "you" or "with", write that. Never `~` on any other word. Never leave a bracket empty; never put two words' English in one bracket.
   Capital only at the start of a sentence and in names. No `|`, `(`, `)` or `{}` inside a bracket. Names plain: `to Cain`.
3. Readable line: plain modern sentences close to the Hebrew's order; no thee/thou/unto/begat; “ ” for speech, ‘ ’ inside it. A quotation running over several verses opens once and closes once at its real end. Every person, people and place name in braces: {Cain}. God (אלהים, אלוקים, האלוקים) = {God}; the Name (יי, ה׳, יהוה) = {LORD}, and its bracket is `Yahawah`. A people is written {Esau}’s sons or the {Philistines}; for a name with no entry add one.
4. names.json (shared, do NOT edit) maps the English name to its Hebrew letters. Add names it lacks to YOUR file names/<ID>.json, same form: {"Bera":"ברע"}, spelled as this Hebrew spells it. Haran the man is {Haran}, the city {Haran-city} (bracket: Haran).
5. If the Hebrew has nothing for a verse, skip that number and add a line to notes/<ID>.txt: `MISSING 74:19 why`. If a verse's Hebrew stands in another order, keep the Hebrew's order and number by what it says, always rising.
6. A word you are unsure of: give its best sense and add `UNSURE ref word sense why` to notes/<ID>.txt.
7. Translate it yourself, reading each verse. No scripts, dictionaries or tables that produce brackets.

## Check after every chapter
`python3 build.py FIRSTCH LASTCH FROM TO` (your range; the "should end at" failure is normal until your last chapter). ✗ must be fixed: it prints the verse word by word so you can see where the brackets slipped. `!` lines are warnings: look at each, fix real slips.
Write each chapter to its file as soon as it is translated. When all is done, reread a few verses per chapter against the Hebrew for slipped brackets, names and lost words, then reply in under 120 words: chapters done, word range, final check line, missing verses, number of unsure words.
