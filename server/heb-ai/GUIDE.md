# Reading the HEB edition word by word (fieldy, 2026-12-17)

"Use AI and scriptural context so my hebrew allows me to get a valid translation despite not being BHS … The generated
Hebrew should say the same things" as the KJV.

**2026-12-25 — never generate these.** A script that fits letters to roots is NOT a reading: `gen.py` (retired) did that to 260
chapters and made "Our Father" read "[I] Son" and "in heaven" read "who in who day". Start from the slice's `old:` number — it is
right about 9 times in 10 — and change it only when the Greek / KJV at that place says so. The Hebrew is read like the OT's
Hebrew: never an Aramaic Strong's number (fieldy), whatever Daniel or Ezra spell the same way. check.py refuses both.

For each verse of a slice (`slices/<canon>-<ch>.txt`) read the KJV, the WEB, the Greek (each word with its lemma, G-number
and parse) and the Ge'ez, then decide what EVERY Hebrew word is in THIS verse: its Strong's number and every prefix and
ending. The Hebrew letters are the text — never change, add or drop a letter. The old reading is often wrong; the "fits"
list is only the numbers whose root letters fit — use any Strong's number that is right, listed or not.

Write `slices/<canon>-<ch>.out.txt`, one line per Hebrew word, in order, every word of every verse:

    66:2:17 | 12 | 𐤀𐤀𐤊𐤉𐤋𐤍𐤅 | H398 | verb | 𐤀 I + 𐤀𐤊𐤉𐤋 ROOT + 𐤍 Emphatic + 𐤅 Him | I will feed him

- fields: ref | ordinal | the word exactly as listed | Strong's | part of speech | chips | its English in this verse
- part of speech: verb, subs (noun), adjv, nmpr (name), prep, conj, advb, nega, prps (pronoun), prde (demonstrative),
  inrg (question word), intj
- chips: the word's letters cut into pieces, joined with " + ", each "letters LABEL". All the pieces together must spell
  the word exactly. One piece is the word itself: ROOT (its Strong's root as WRITTEN here — dropped root letters are restored
  by the build), NAME (a proper name), or WORD (a whole word that is a particle, pronoun or preposition: 𐤀𐤔𐤓, 𐤆𐤅𐤋𐤕𐤉, 𐤋𐤀).
- every other piece takes a label from `labels.json` only:
  - before the root: And, The, In, To, As, From, Who (𐤔 "that"), Question (𐤄 asking);
    a verb's subject prefix: I, We, He/it, They, She/it, You, You (f), You all, They (f);
    One who (a participle's 𐤌); stems: Causing (𐤄 / hifil), Reflexive (𐤄𐤕 / hitpael), Passive (𐤍 / nifal)
  - after the root: Plural, Plural (f), Plural · of, Plural (f) · of, Dual, Feminine, Of, Toward, Emphatic (energic 𐤍,
    the 𐤄 of hemmah), Infinitive, Let me, Let us; a perfect's subject: -I, -We, -You, -You (f), -You all, -They, -She;
    after a subject prefix: -Plural, -Plural (f);
    a pronoun on a verb or preposition (object): Him, Her, Them, Them (f), Me, Us, You·obj, You (f)·obj, You all·obj;
    on a noun, participle or infinitive (owner): His, Her, Their, Their (f), My, Our, Your, Your (f), Your (pl)
  - OWN: a letter that is the word's own spelling and not a modification (the 𐤉 of 𐤀𐤋𐤉𐤅, a vowel letter)
- a bare preposition with a pronoun (𐤋𐤅 "to him", 𐤁𐤄 "in it") keeps its grammar code: 𐤋 H9005, 𐤁 H9003, 𐤊 H9004, 𐤌 H9006 —
  `𐤋 WORD + 𐤅 Him`.
- a name Strong's never numbered (Pilate, Caesar, Philip): Strong's `-` with the NAME piece. A word Strong's lacks
  (a later Hebrew word like 𐤂𐤍𐤅𐤆 "hidden"): the Strong's number of the same root that is closest in meaning, and a
  `ref | note | …` line saying so — the note must contain the word itself, or check.py refuses a root that does not fit.
- the English: what this word says here, in plain words, so the line can be read beside the KJV.
- A verse's words read in order must say what the KJV says. Where the Hebrew edition itself says something else (a word
  the KJV does not have, or lacks one), write the Hebrew's own meaning and add a line `66:2:17 | note | …`.
- Unsure between two numbers: choose by the Greek word at the same place; then the KJV; then the Ge'ez.

Then run `python check.py slices/<canon>-<ch>.out.txt` (fixes until it passes) and `python ingest.py <files>`.

## Worked example (Revelation 2:17, `slices/66-2.pilot.out.txt`)

    66:2:17 | 1 | 𐤌𐤉 | H4310 | inrg | 𐤌𐤉 WORD | he that (whoever)
    66:2:17 | 4 | 𐤋𐤅 | H9005 | prep | 𐤋 WORD + 𐤅 Him | to him (hath)
    66:2:17 | 5 | 𐤉𐤔𐤌𐤏 | H8085 | verb | 𐤉 He/it + 𐤔𐤌𐤏 ROOT | let him hear
    66:2:17 | 10 | 𐤋𐤒𐤄𐤋𐤅𐤕 | H6951 | subs | 𐤋 To + 𐤒𐤄𐤋 ROOT + 𐤅𐤕 Plural (f) | unto the churches
    66:2:17 | 11 | 𐤄𐤌𐤍𐤑𐤇 | H5329 | verb | 𐤄 The + 𐤌 One who + 𐤍𐤑𐤇 ROOT | to him that overcometh
    66:2:17 | 12 | 𐤀𐤀𐤊𐤉𐤋𐤍𐤅 | H398 | verb | 𐤀 I + 𐤀𐤊𐤉𐤋 ROOT + 𐤍 Emphatic + 𐤅 Him | will I give him to eat
    66:2:17 | 16 | 𐤅𐤍𐤕𐤕𐤉 | H5414 | verb | 𐤅 And + 𐤍𐤕 ROOT + 𐤕𐤉 -I | and I will give
    66:2:17 | 23 | 𐤔𐤌 | H8034 | subs | 𐤔𐤌 ROOT | a name
    66:2:17 | 27 | 𐤉𐤃𐤏𐤍𐤅 | H3045 | verb | 𐤉 He/it + 𐤃𐤏 ROOT + 𐤍 Emphatic + 𐤅 Him | knoweth it
    66:2:17 | 29 | 𐤆𐤅𐤋𐤕𐤉 | H2108 | prep | 𐤆𐤅𐤋 ROOT + 𐤕 Of + 𐤉 OWN | saving (except)

Pitfalls the old automatic readings fell into — check each word against the Greek word at the same place:
𐤔𐤌 is "name" (H8034) or "there" (H8033), not "hear"; 𐤌 at the start is "from" only when the Greek has ἀπό/ἐκ — after 𐤄
or on a verb it is the participle's [One who]; 𐤍𐤅 on a verb is "us" only when the Greek has ἡμᾶς/ἡμῖν, otherwise check for
the energic 𐤍 + 𐤅 [Him]; a perfect's ending (𐤕𐤉 -I, 𐤍𐤅 -We, 𐤕 -You) is the subject, not an owner.
