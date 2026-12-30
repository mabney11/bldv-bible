# CLAUDE.md — project rules for paleo-studio

## ⛔ RULE ZERO — NO SQUARE SCRIPT ON THE SITE, BAKED NOT CONVERTED. NO EXCEPTIONS. (fieldy, 2026-10-16)

"as long as no square script is available to read on my web app i dont care about the underlying data" /
"the maqaf should stay the maqaf -- all punctuation should stay" / "this is supposed to be project knowledge
that has no wiggle room. The claude.md should be aware with gates in my deploy pipeline" / "there needs to be
no conversion at the site level, the conversions should already be baked -- having conversions sounds like
wasted and unecessary processing".

**The rule.** Nothing a reader can see on bldbible.com — page text, API responses, prerendered HTML, titles,
tooltips, admin pages — contains square Hebrew: letters U+05D0–05EA (finals, ligatures U+05EF–05F2,
presentation forms U+FB1D–FB4F) or Hebrew points/accents. **Hebrew punctuation is NOT square script and is
kept exactly as written:** maqaf ־, paseq ׀, sof pasuq ׃, nun hafukha ׆, geresh ׳, gershayim ״.
**And the site converts NOTHING at request time or in the browser** (no response guard, no SQL view function,
no DOM observer, no square→Paleo call on a served string — fieldy's bake-static-data rule). Every string the
site serves is STORED Paleo; conversion happens once, offline, in the bake. A request-time converter was
built and REMOVED the same day — do not bring one back as a "safety net".

**The ONE converter** — `server/no-square-script.cjs` (`toPaleoDisplay`): square letters -> Paleo (finals
folded, presentation forms decomposed), points/cantillation dropped, punctuation kept, idempotent. Used only
by OFFLINE bakes. `fix-square-hebrew.js` is RETIRED (it dropped punctuation); `paleo-migrate.mjs` is history.

**What is baked, and where:**
- corpus.db: every HEB `text` row (22 translated books + Works Library docs were square — the ingests still
  write square; the pipeline bakes them) and ENG text; translation.db machine rows. Bake =
  `node verify-no-square-script.mjs --fix` (render-all, deploy). A verse fieldy SAVED in the Studio is never
  rewritten — it FAILS the gate until he fixes it.
- Strong's: `server/build-strongs-paleo.mjs` -> `server/strongs-hebrew-paleo.json` (lemma = Paleo parts,
  space-separated; strongs_def/derivation/kjv_def with Paleo Hebrew; CGJ/geresh stripped from lemmas). server.js
  reads ONLY that file (STRONGS_DICT); its anatomy/lookup code is Paleo-native (letters counted with [...s];
  matres 𐤅/𐤉). The square strongs-hebrew-expanded.json stays for the offline scripts. Re-run the build after the
  dictionary changes (the gate fails a stale file). Regression 2026-10-16: 8,674 numbers vs the old square code —
  identical except 6 fused names (H2185 H2582 H3224 H5960 H6765 H8070) now split where the square code missed a
  final-form letter (חן vs חנ); display unchanged unless allowlisted.
- Lexicon files (server/lexicon/*.json): Paleo, no square at all (compound-hyphenation, cross-lang-equivalents,
  name-map-decisions, strongs-renumber converted). hyphenate-compound-names.mjs writes Paleo only (its joining
  rule reads Paleo; same 436/271 result).
- Front end: src/lib/models/holyLand.js place names, TRIBE_HEBREW, PROSE_NAMES are Paleo in the source (no
  squareToPaleo; 695 city/region/tribe values verified identical to the original output); CheatsheetLong.js
  examples are Paleo. The only square strings allowed in src/ are the converters for what a USER TYPES into a
  search box (lib/sqToPaleo.js, lib/hebrewPaleo.js, lib/translit.js, pages/LexiconChips.jsx,
  pages/LexiconTable.jsx) — input, never served data.

**The gate** `server/verify-no-square-script.mjs` (exit 1 = stop; it never converts for the site):
CODE — server.js loads no converter and has no square script in code; src/ has no square string outside the
typed-input converters. STRONGS — strongs-hebrew-paleo.json present, current, Paleo. LEXICON — every
lexicon/*.json Paleo. DATA — corpus.db HEB+ENG, translation.db, surface-index.db chips Paleo (`--fix` bakes).
LIVE (`--url`) — the running server's responses carry no square script.
**Wired:** `render-all.mjs` (`--fix`, after verify-name-forms); `scripts/rebake.sh` (step 1 checks local DBs +
code and refuses to push; step 5 bakes prod after the reseed with `--fix`); `deploy-blue-green.sh` (data gate
`--fix` with the other gates — this bakes prod's corpus.db/translation.db; LIVE gate
`docker exec $NEW … --url http://localhost:3000` after the health check — on failure $NEW is removed and $OLD
keeps serving). Never remove or weaken a step. A new ingest, route, page or file that shows Hebrew must leave
Paleo in storage and pass the gate.
**2026-10-22:** the DATA gate also checks/bakes corpus.db ENG `text_src` and translation.db `original_text` — 147:2:12's
dagesh ("ּBal[aam]") lived in text_src, so every `render-all --surface` rendered it back into `text` after --fix and the
Rebake gate failed again.
**Measured 2026-10-16:** 17,156 HEB rows of 22 translated books + 33,347 Works Library rows stored square
(7,701 pointed) and /api/source/HEB/* served them raw; /api/strongs sent square lemmas and the Root page
rendered square `strongs_def`; ENG 147:2:12 held a stray dagesh; holyLand.js held 878 square characters and
CheatsheetLong.js 26. All baked (corpus rows by the pipeline's first `--fix` run).

## JASHER FROM ITS OWN HEBREW, IN THE APP LIKE EVERY BOOK — import-jasher.py (2026-12-28)
fieldy: "Jasher doesnt need its own html. I want the text available in my BLD reader and AIT" / "there shouldnt be any empty verses" /
"wrong roots should be fixed, but remember this is a part of my BLD bible reading experience, not something new".
- canon 100 = the usual 91 chapters (3,910 verses), Hebrew = the printed Hebrew cut into them (was 308 passages + Hebrew made from the old English);
  canon 221 "Preface to Jasher" (73 verses), placed before it. `bash scripts/install-jasher.sh` = import, index, sync-heb-tokens, render, mirror.
- lexicon/heb-ai-readings/<canon>.json with "baseline": true = a book translated word by word from its own Hebrew: its untouched BLD verses are written
  with each word's `en` (modform-lib withOwnEnglish; only when the words are the words read), not the lexicon gloss; the 92% Greek check skips it.
- Every word (89,125) has a reading: Strong's kept where it fits the word's English in its verse, else the number of that spelling / root that does.
- AIT = mirror source 'ai-heb' (corpus.db ENG text_src, src paleo-studio:jasher-from-hebrew).
- 41 verses the print lacks have Hebrew made from the English (src paleo-studio:from-english). server/jasher/README.md.
- heb-settled.db: import-jasher.py drops EVERY 100|/221| row; one etched word left makes heb-align skip the verse's other words.
- heb-align's tokens_nt fallback ignores rows projected from the index (sync-heb-tokens): they are the last build's output, so an index built
  after a sync differed from one built before it (Rebake stopped on two Josephus words). Two builds in a row are now identical.
Tested 2026-12-29 on a full copy of the HEB + ENG corpus: index, sync, all 17 render-all --surface steps, mirror, second build, Rebake and deploy gates. Not seen in a browser.

## ONE GLOSS PER WORD, EVERYWHERE — word-gloss.cjs; "↺ HEBREW BASELINE" IN THE STUDIO (2026-12-27)
fieldy (Numbers 24:20 𐤏𐤃𐤉 H5703 "Forever" in the reader, "ornament / adornment" on the Roots page): "things should be consistent everywhere".
- Cause: the Roots / Surfaces / Gloss Studio verse cards live-parsed every OT verse with their own gloss lookup (whole spelling 𐤏𐤃𐤉 = H5716), the
  reader's chips had a second lookup, the reading text a third. 27,446 OT words read differently on the Roots page than in the reader.
- `server/word-gloss.cjs` `wordGloss()` = THE order (never write a second copy): <letters>_H### -> <letters>_<particle pos> -> bare H### (not H9xxx; held
  back when it only repeats the transliteration) -> lexicon / hebrew-extra by the STRONG'S root, then the written letters unless they are another
  number's root (𐤉𐤅𐤎𐤐 H3254 is not Joseph) -> <letters>_noun / _verb / _qal … by the word's tags. Used by server.js `glossChip` (groupSurfaceTokens AND
  parseHebrewData) and merge-modforms `mechHead`. A gloss baked from another spelling no longer stays: the word shows its placeholder.
- `bhsVerseWords` serves the reader's baked rows through groupSurfaceTokens; live parse only when the index does not hold the verse word for word.
- Measured (377,426 non-name words, OT + NT): chip = sentence for all but 22. Reading text also fixed: "Ilayak (my _ over yours [you])" -> "(over [you])",
  "Bak (within him [you f])" -> "(in [you f])". Names are not in this: a chip shows the placeholder where the sentence has the verse's English name.
- Bare H### entries (13 differ from the lexicon: H7200 see/look vs saw, H6440, H2896 …) win over the lexicon, as on the Root page's Definition. A number's
  own `<letters>_H###` beats both.
fieldy (2 Esdras 15:4, an old English verse he had saved with one word changed): "my baseline is to have the hebrew text with placeholder glosses for me to fill in".
- Only saved verse still in English form. Studio: "↺ Hebrew baseline" beside History (owner) -> POST /api/translate/revert: saved version to History, then the
  verse = corpus.db's baseline, untouched again (was: original_text, the old English). studio-sync takes the same baseline for a verse handed back on the
  other side. No pipeline step rewrites a saved verse (2026-10-31 rule stands).
- Still English on purpose (Hebrew numbered differently): ~250 verses, nearly all Jasher, a few Tobit.
Tested with the real server code on his DBs read-only + a copy of translation.db; not seen in a browser.

## THE HEB EDITION SWEPT AND HARDENED — GENERATED "AI READINGS" REMOVED, HEBREW NEVER ARAMAIC, QUOTES IN THE BASELINE (2026-12-25)
fieldy (Luke 11:2 "ABan ([I] Son) ShaBaShaYawamam (who in who day)" for Our Father / which art in heaven): "this is a staple passage and
tokens should not disagree with the known translation. The prayer is not in quotes" / "The hebrew needs to be treated like my OT hebrew and
not the aramaic hebrew" / "i am certain luke 11 is not the only place this is an issue, my entire corpus needs to be swept and hardened".
- **Cause.** On 2026-12-20 heb-ai/gen.py (letters fitted to the commonest root, nothing else) wrote all 260 NT chapters into
  lexicon/heb-ai-readings, over the right settled readings AND over ~13,300 words really read on Dec 17-18. 'ai' counted as proof, so every
  gate showed 0.0% weak. Against the really-read words: settled readings 91-92% the same Strong's, gen.py 56%.
- **Data.** heb-ai-readings now holds ONLY really-read words (recovered from git): Matt 1 2 6 7 10 13 16 20 23 24 26 28, Mark 1 3 4 5 6 9 12
  14, Luke 1 4 7 + 11 (read 2026-12-25), Acts 10:1-17, Rev 2:17. Every other chapter falls back to heb-settled.db. gen.py and its output
  are in heb-ai/_to_delete/. NEVER generate readings with a script.
- **Hebrew, not Aramaic** — server/heb-not-aramaic.cjs + lexicon/heb-not-aramaic.json: an HEB word (never BHS) on an Aramaic number takes
  the Hebrew one (7,874 words: H3052->H3051, H6903->H6901 receive, H4437->H4438 …); the rest are in heb-aramaic-left.txt. H8160 "hour" has no
  Hebrew number and stays. grammar labels treat every HEB word as Hebrew.
- **Sweep by spelling** — heb-spelling-readings.cjs + lexicon/heb-spelling-readings.json ("word|wrong number" -> right reading, + books it does
  not hold for, + `occurrences`): 22,000+ words of 434 spellings (𐤁𐤏𐤅𐤋𐤌 Elam -> age, 𐤄𐤅𐤎𐤉𐤐𐤅 reed -> added, 𐤋𐤊 / 𐤔𐤋𐤄𐤌 / names that had
  nothing …), 𐤀𐤋 before a verb = "not" (1,553), 𐤌𐤌𐤍𐤅 "from him" where the English never says us (817). A new wrong spelling = one line here.
  About 1,100 of the commonest unverified spellings were looked at; the long tail was not.
- **Gates.** build-surface-index REFUSES an AI chapter that agrees with the Greek-confirmed readings under 92% (real ones 95.7-100%,
  gen.py 26-73%) and any Aramaic number; heb-ai/check.py the same before filing. verify-heb-sources.mjs (render-all, rebake, deploy) now also
  fails on an Aramaic number with a Hebrew counterpart, on a word of lexicon/heb-staples.json without its number (the Lord's Prayer, both places;
  add staples there), and on 𐤔𐤌𐤉𐤌 / 𐤀𐤁𐤉𐤍𐤅 read as anything else in the NT. The index of 2026-12-24 fails it 1,827 times.
- **Quotes.** The mechanical baseline (MF.mechanicalText) dropped lexicon/heb-punctuation: an untouched verse now carries its commas and
  “quotes” (MF.punctFor); marks stand around the pairs, so FORM is unchanged. Saved verses are not touched.
Tested on heb-settled.db through the real build block, loader, baseline and gate (node:sqlite, read only). NOT run: the full build / render-all.
Run: `node build-surface-index.js` (no --freeze: these corrections are applied on every build), `node render-all.mjs --surface`, restart, Rebake.

- **Proofread verse against verse (fieldy, same day: "you should only be confirming my hebrew is correct and correcting things that are
  blatantly incorrect ... at a 1:1 verse ratio"; not word by word; keep it simple).** Each NT verse's English names its roots; where the
  verse's Hebrew HAS those letters but read them as another word, or an ending the English calls "my / their / her" was labelled "of /
  plural / toward", the occurrence is corrected in lexicon/heb-spelling-readings.json `occurrences` ("book|ch|v|ord"). Where the Hebrew
  simply uses another word it is right and is left alone. Done for canon 40-66; the extra books only got the most common words
  (their Hebrew verse numbers do not line up with the English, so the check is unreliable there).
- **A NAME'S number never sits on an ordinary word (fieldy: "H6420 is the name, 6419 is the root word for pray ... the strongs #s must be
  relevant based on context").** The HEB words borrowed the Masoretic reading of their spelling, so 𐤐𐤋𐤋 "prayer" got the man Palal of Nehemiah 3.
  Every name-numbered word of canon 40+ was held against its verse's English: name not there (nor in the 2 verses around, nor the chapter
  when the English does not name the word) and an ordinary root of the same letters fits -> that number: 3,074 words, in
  heb-spelling-readings.json `occurrences`. heb-staples.json `names_not_here` = names no book from canon 40 on ever mentions;
  verify-heb-sources FAILS if one appears. About 2,500 words are still undecided (name not in the chapter's English, no clear ordinary word).

## "WaAm (And mother …)" FIXED FOR GOOD; MODIFIERS WINDOW IN TRANSLATION STUDIO (2026-12-24)
fieldy (Deut 22:20 "WaAm-Amath (And mother truth)" while the chip reads H518 "only"): "the 'am'->'mother' bug we resolved in the past has
made its way back ... needs a permanent fix".
- Cause: a particle that is a whole word has no `root` chip, and merge-modforms' homoOf then used ALL the word's letters as the key: bare
  𐤀𐤌 found "𐤀𐤌_H518", 𐤅𐤀𐤌 asked for "𐤅𐤀𐤌_H518", missed, and fell to lexicon 𐤀𐤌 "mother" (H517). Every prefixed particle was affected
  (WaIm "nation" for with, WaAcharay "other" for after, 𐤋𐤌𐤏𐤍, 𐤒𐤁𐤋 …).
- modform-lib `headOf` (the chip spelling the Strong's own root; else root chip; else the last non-suffix chip; a name chip still heads its
  word) + `makeHomographs(HOMO, ROOTS)` = the ONE homograph lookup, keyed by the head and the number's root, never the prefixes.
- Gate: verify-site-verses "HOMOGRAPHS" — every word of every untouched verse whose number has a homograph must get it (182,319 words, 0 miss;
  with the old lookup put back it fails). It checks the lookup, not the stored text.
- refresh-lexicon-glosses RULE_FILES now include merge-modforms.mjs / modform-lib.mjs / modifier-labels.cjs: a code fix rewrites every machine
  verse on the next refresh by itself. ~8,000 verses change this time.
fieldy, same day: "in Translation Studio, i want the ability to see and modify all potential modifications that my server may bake in".
- server/modifier-labels.cjs (ONE rule: keyOf / relabel; src/lib/modifierKey.js mirrors it) + lexicon/modifier-labels.json (his wording;
  key "css|baked label", or "css|letter" for 𐤅 𐤄 𐤁 𐤋 𐤊 𐤌 𐤔; no entry = baked label). The surface index is never changed.
- Applied: every /api/tokens response + Root/Surface verse words (chip `mod_from` = the baked label), and modform-lib chipLabel (the machine
  verses' glosses, before baseline-gloss-labels.json). A saved verse is never rewritten.
- server/modifier-inventory.json = the list shown, baked by build-modifier-inventory.mjs (render-all runs it; 228 modifications).
- GET/POST /api/admin/modifiers (owner; each save backs the file up). UI: components/ModifiersDialog.jsx, "✎ Modifiers" in the Studio's top bar.

## THE TOP BAR ON PHONES IS TWO ROWS (2026-12-13)
fieldy: "i love the way the bar looks and works on desktop but mobile must be reimagined" (BLD|≡ under Chapter, ⤓ under Verse).
Reader.css, end of file, `@media (max-width: 860px)` on .rd-bar-3 (Reader + Detailed Verse): row 1 = home + search ⌕ left, buttons
right; row 2 = Book ▾ (takes the rest) Chapter ▾ : Verse ▾ full width. Picker panels pinned at 112px under the bar on phones; Chapter/
Verse grids open leftward at 561-860px. Desktop (>860px) unchanged. Checked in Chromium on a static mock at 390/700/1270 px.

## BLD | ≡ — THE COMMON-ENGLISH MIRROR; CHAPTER TEXT + IMAGE EXPORTS (2026-12-13)
fieldy: "toggle between my authentic and ongoing bld translations on the left side, and on the right, just one option that has the
equivalent english verses and generated english (kjv-ish) translation" / "marked that this is not maintained or translated by the author
... only available as a cross reference" / exports in either text / "a chapter as an image ... Ezekiel 23 ... possible to be read even if
the reader must zoom in" / "raw copyable text that uses [1] verse numbers ... any chapter or verse or collection of verses".
- **Data:** `python scripts/build-english-mirror.py [server]` writes tables `mirror` (canon_id, chapter, verse, text, source) +
  `mirror_sources` INTO server/versions.db (build-compare-versions.py drops only its own tables — re-run the mirror after it). Site
  numbering. Per verse: KJV 1769 (+Apocrypha) for books 1-66; an Apocrypha chapter only when its loaded English shares words with the KJV
  verse (>=70% of verses); Letter of Jeremiah = KJV Baruch 6; else corpus.db ENG text_src cleaned back to English ("translit (English)"
  pairs unwrapped — every short pair in a book with >=1 pair per 3 verses —, transliterated names reversed through name-map-expanded.json
  with the KJV's spelling, older joined compounds "Achaab" too, term pins reversed); else lexicon/english-mirror-fill.json
  ({"verses": {"b:c:v": text}}, source 'claude'); else a gap, listed in server/english-mirror-gaps.txt.
  **2026-12-13, same day (fieldy: "yes, please do"):** all 1,201 gap verses written into english-mirror-fill.json by Claude from each
  verse's own Hebrew, KJV style (thee/thou, "the LORD" for the divine name); fragmentary Hebrew lines (2 Enoch, 2 Esdras 7, T. Job,
  Assumption of Moses) are translated as the fragments they are, and duplicated Hebrew verses (2 Esdras 7:90/91, 107/108 …) repeat their
  English. Rebuilt: 71,629 verses, 0 gaps. A new Hebrew-only verse -> add it to the fill file and re-run the bake.
  Measured: 70,428 verses (KJV 36,736 · loaded PD 18,932 · Whiston 12,422 · AI Ge'ez 1,389 · WEB 949), 1,201 gaps (Jubilees 453,
  2 Enoch 256, 2 Macc 105, Sirach 81, 2 Esdras 70, Judith 48, 1 Macc 40, T. Job 37, Assumption of Moses 33, Psalm 154 20, Ps Sol 17,
  Susanna 12, Psalm 151 10 …) — the Hebrew-only verses. Residue ~700 old spellings (Corah, Phraates …) and ~1k real or leftover
  parentheticals in Josephus.
- **Server:** GET /api/mirror/chapter?book&chapter -> {verses, missing (site verses with no mirror row), sources}; /api/mirror/book.
  noindex, cache 3600, read only. Deploy: `DB=versions.db bash scripts/sync-corpus-to-prod.sh mirror` + deploy (server.js).
- **Reader:** `BLD | ≡` after the picker (src/lib/edition.js: readEdition/saveEdition, localStorage reader-edition, ?ed=mirror — ignored
  by the canonical). ≡ = English script; Hebrew/Ge'ez read the BLD side. Every mirror chapter shows the notice (MIRROR_NOTICE), the
  sources used, and the verse numbers with no common English. Mirror text goes through `mirrorSafe` (a U+2060 before " (") so a real
  English aside never reads as a "root (gloss)" pair; stripJoiners for text output.
- **Exports:** ⤓ menu has a BLD / ≡ choice for everything; /print?…&ed=mirror (runhead + notice); verse image draws "COMMON ENGLISH ·
  CROSS-REFERENCE" (no 𐤌 mark). New components/PassageExportDialog.jsx: plain text "[n] …" (Copy / .txt; Both / Hebrew only / English
  only) or one big PNG (lib/chapterCard.js: Tall / Page / Poster columns, Night / Parchment / White, Standard / Sharp / Sharpest = 1 /
  1.5 / 2x; capped at 32,000 px a side / 120 Mpx). Opened from the ⤓ menu (this chapter, highlighted verses) and the search panel's
  "Text / image" (any set of references or found verses; dialog portals to <body>). Ezekiel 23 BLD, Page, Sharp = 5115 x 9464 px.
- Tested: mirror bake on fieldy's DBs, the routes in a harness on the real versions.db, plainText in node, chapterCard + the Reader /
  /print / search dialog in Chromium against a mock API (esbuild bundle). NOT run on his server; vite build not run (rollup binary).

## MODIFICATION LABELS COME FROM THE TAGS — grammar-labels.cjs (2026-12-12)
fieldy (Ezek 23:45 𐤄𐤌𐤄 "they" showed 𐤄 [Hers · feminine]): "I need all modifications to be correct otherwise how can I look at is as
a source of truth" / "all labels need to be double checked" / "yes lets fix the labels -- i see my earlier mistake". SUPERSEDES the
one-letter-one-meaning labels (applyFlatLabels, 2026-09-07) AND the list of his labels kept on 2026-12-12 ([His] on the plural 𐤅,
[Feminine] on the 2ms 𐤕, [My/Of] on an imperative 𐤉, [Hers · feminine] on any 𐤄) wherever a word carries Masoretic tags.
Audit before the change (server/audit-labels.py -> label-audit-report.txt): 36,584 of 121,226 BHS ending labels + ~9,800 prefixes
contradicted the tags (𐤅 [His] on "they" 9,910; 𐤕𐤉 [My/Of] on "I" 3,055; 𐤕 [Feminine] on "you" 1,914 …).
- server/grammar-labels.cjs (ONE copy): `grammarLabels(comps, tagsOf)` runs after applyFlatLabels, before aramaicLabels (Aramaic keeps
  its rules) in BOTH parsers (build-surface-index parseToken, server.js parseHebrewData flush), and as a builder pass over every surface
  (BHS + HEB, etched heb-settled records too) — log "labels from the tags: …". Verb prefix = the whole subject (He/it, She/it, They,
  They (f), You, You (f), You all, You all (f), I, We); after a prefix the ending = Plural / Plural (f) / Feminine, a lengthening 𐤄 =
  Emphatic; with no prefix (perfect, imperative) the ending = the subject; cohortative 𐤄 = Let me / Let us; a pronoun suffix on a verb
  or particle = object (Him, Her, Them, Me, Us, You …), on a noun / participle / infinitive = owner (His, Her, Their, My, Our, Your …);
  noun endings Plural / Plural (f) / Dual / Feminine / Of / Plural · of; an infinitive's ending = Infinitive; hemmah's 𐤄 = Emphatic.
- A letter that is the word's own (the 𐤉 of 𐤀𐤋𐤉𐤅 / 𐤀𐤇𐤓𐤉, of 𐤀𐤁𐤉𐤅 "his father", a verb's 𐤉 for a final 𐤄 before its ending
  𐤀𐤁𐤉𐤕𐤉, the 𐤄 of a masculine qasheh, endings inside names / adverbs) = css `nme-own`, no label, drawn in the root's colour
  (morphColors.css), not listed. A chip that only carries an ending on (𐤅𐤕 + 𐤉 + 𐤍𐤅 "our fathers") keeps its colour, no 2nd label.
- HEB words carry the tags of the BHS word they were read as, sometimes another form (𐤑𐤃𐤒𐤕𐤊𐤌 with "your (sg)" tags):
  `grammarLabelsChecked` relabels only when the chips agree (no label twice, nothing after the suffix, no ending on a 3ms perfect);
  else letter labels kept, listed in server/grammar-labels-kept.txt (2,445). Words with no tags keep letter labels.
- lexicon/baseline-gloss-labels.json: "nme-j|[Of]" of, "nme-j|[Plural · of]" [plural] of, "prs-1cs|[My]" my (old keys kept).
- Simulated on the current index (node:sqlite): 61,060 chips on 48,023 surfaces change. Known left: a 𐤄 / 𐤕 ending on a singular noun
  whose gender the tags leave unknown (~60) keeps its letter label; pronoun roots still restore the headword's letters (𐤀𐤕𐤌 attem shows
  𐤀𐤕𐤄 + 𐤌, 𐤄𐤉𐤀 "she" shows 𐤄𐤅𐤉𐤀) — a separate question, the gloss lookup is keyed on those letters.
Run: `node build-surface-index.js`, `node render-all.mjs --surface` (machine glosses use the chip labels), restart, Rebake, deploy.

## ARAMAIC "THE" (EMPHATIC 𐤀) CLOSES THE WORD BEFORE IT IN THE WORD DISPLAY (2026-12-12)
fieldy, Daniel 2:35 (reader "WaAbanaa (and the stone) Day-Machaath", word table "WaAban" + "ADayMachaath" with an unlabelled 𐤀 chip):
"Is the 'a' a suffix for 'aban' or prefix for the following word? ... I thought all modifiers were accounted for?" BHS writes an Aramaic
noun's emphatic state ("the") as its own row: 𐤀𐤁𐤍 (st=d) + 𐤀 (pos art). The reading text already joined it backwards (modform-lib,
nme-emph), but the display treated every bare article as a proclitic waiting for the NEXT word ("AWaKal", "AHawaath", "ADayMachaath").
server.js groupSurfaceTokens AND parseHebrewData (kept in sync): a bare 𐤀 art row is pushed onto the previous word (pending, or the last
block of the same verse) as `{paleo:'𐤀', css:'nme-emph', translation:'The (Aramaic)'}`, re-transliterated; else it falls through as
before. 812 rows in 253 verses (Daniel 629, Ezra 178, Jeremiah 10:11 5). Checked on Dan 2:35 through both functions (stubs for translit). Needs a restart only.

## THE ARAMAIC CHAPTERS READ AS ARAMAIC — every chip checked (2026-12-12)
fieldy: "my app needs to be correct -- there is no room for incorrect text anywhere" (+ "correct punctuation should be considered as well").
Scope: Gen 31:47, Jer 10:11, Ezra 4:8-6:18 + 7:12-26, Dan 2:4b-7:28 (7,834 tokens). Both parsers (build-surface-index parseToken, server.js
parseHebrewData) — kept in sync:
- `alephHeSwap(S, C)` (mergeRootDisplay, fullMergeRootDisplay, the "written letters never dropped" check): a root whose last letter is 𐤀
  written with 𐤄 (or 𐤄 written 𐤀; in an Aramaic token also 𐤄 written 𐤉) is that root's letter, not a modification: 𐤁𐤏𐤄 = 𐤉 + 𐤁𐤏𐤀,
  𐤀𐤍𐤄 = 𐤀𐤍𐤀, 𐤂𐤋𐤀 = 𐤂𐤋𐤄, Hebrew 𐤌𐤈𐤓𐤄 / 𐤋𐤄 "not" too (no more [Hers] / [The (Aramaic)] on a spelling variant).
- `aramaicLabels(comps, tags)` after applyFlatLabels, ONLY for an Aramaic Strong's (`isAramaicSN`: strongs-hebrew-paleo derivation/def says
  Aramaic) or st=d — Hebrew keeps his one-letter-one-meaning labels: determined plural 𐤉 [Plural]; f.pl 𐤍 [Plural (f)]; verbal 𐤅𐤍 [Plural];
  infinitive 𐤌 prefix and 𐤄 / 𐤅𐤕 / 𐤀 / 𐤉𐤄 ending [Infinitive]; final 𐤀 = [The (Aramaic)] (st=d) / [Feminine] / [Vowel letter]; 𐤍𐤄 "we" [Our];
  𐤉𐤕 "I" [My/Of]. Never a tagged pronoun suffix (prs=), never a particle chip. applyFlatLabels skips mod-dbl ([Doubled]).
- GRAMMAR_MAP.art 𐤀 = "The (Aramaic)"; parseHebrewData particles ask his Strong's-keyed homograph first and carry their sn (Daniel 4's
  live-parsed 𐤃𐤉 read "Plenty / more than enough"). baseline-gloss-labels: the Aramaic "the" reads "the" in a machine verse's gloss.
- Lexicon (his files; lexicon-watch pushed them): strongs-roots H1836 𐤃𐤍𐤄, H8536 𐤕𐤌𐤄, H412 𐤀𐤋𐤄, new H6211a 𐤏𐤔𐤁 "grass / herb"
  (location overrides Dan 4:12/22/29/30, 5:21 — was H6212 Hebrew "herb" spelled 𐤏𐤔𐤁); ~60 homographs for Aramaic numbers whose spelling
  carried a Hebrew word's gloss ("𐤃𐤍_H1836" this, not "Dan"; 𐤏𐤁𐤃_H5648 make / do, not servant; 𐤏𐤃𐤍_H5732 time, not Eden; 𐤀𐤌𐤓_H563 lamb;
  𐤍𐤇𐤔_H5174 bronze; 𐤔𐤍𐤀_H8133 change; 𐤀𐤔_H787 foundation …) and for the particles/pronouns that showed placeholders (𐤀𐤃𐤉𐤍 then, 𐤒𐤁𐤋
  before, 𐤀𐤍𐤀 I, 𐤀𐤍𐤕𐤄 you, 𐤄𐤌𐤅 they, 𐤌𐤄 what, 𐤊𐤏𐤍 now, 𐤀𐤉𐤕𐤉 there is …).
- Whole-Bible check (HEAD vs working parseToken on all 37,514 BHS word/morph combos): 335 combos / 646 tokens change; every Hebrew one read
  is a correction. NOT changed (his labels, asked): [Hers · feminine] on a feminine 𐤄 ending, [Feminine] on the 2ms perfect 𐤕, [His] on the
  plural 𐤅 / 𐤅𐤍, [My/Of] on an imperative 𐤉. Known left: the Shaphel 𐤔 inside the root chip (𐤔𐤊𐤋𐤋); placeholders still unglossed in
  these chapters (his worklist); Daniel 5:25 opens a “ the chapter never closes (machine text from the WEB).
Run: `node build-surface-index.js` (the labels are baked), `node render-all.mjs --surface`, restart, Rebake, deploy (server.js).

## PRINT BOOKS + COVERS FROM THE ADMIN DASHBOARD; THE PRINTED LEXICON GLOSSES EVERY ENTRY (2026-12-12)
fieldy: "this book needs to have glosses for every entry ... this shouldnt step on my existing lexicon expansions" / "lets make the book
and cover exports a part of the admin dashboard that way I dont have to run a local server ... including setting dimensions".
- **server/book-glosses.json** (BOOK ONLY — the site never reads it): `reviewed` (written by hand, kept) + `drafted` (from the Strong's
  dictionary by scripts/books/book_glosses.py `draft()`: names = their KJV English name, words = the dictionary's main sense in his style
  "Know / Perceive"). The printed lexicon uses HIS gloss first (homographs/lexicon/hebrew-extra, same as the Root page) and this file
  only where he has none (also the "Same letters" items); a number added later gets a fresh draft at export time. `--no-fill` turns it off.
  Measured 2026-12-12: 7,151 of 8,636 Root Explorer entries had no gloss of his; ~2,200 are names; 338 hand-reviewed (every non-name
  entry with >= ~150 occurrences + the drafts that came out garbled), the rest drafted. Redraft: `python scripts/books/book_glosses.py`.
- **/admin/books** (src/pages/BooksAdmin.jsx, linked from /admin-login) + **server/books-admin.js** (routes /api/admin/books/*, owner only):
  "editions" = named book settings + cover settings saved in <books>/profiles.json; Make the book / Make the cover run as ONE background
  job at a time (state in <books>/.jobs/*.json|.log|.exit, so any cluster worker answers; a deploy kills a running job -> "interrupted");
  files listed with Open / Download / remove; cover pictures uploaded to <books>/.assets. <books> = /data/books in the container (survives
  deploys), else <repo>/books. Locally set BOOKS_PYTHON (e.g. `py`) if `python` is not the one with reportlab.
- **export-book-cover.py** (new): full-wrap cover, vector, Alegreya + BLD Paleo, look of his 2026-12-12 covers (dark ground, gold frame,
  title lines, 𐤀𐤕 mark, arch picture, author Paleo + name, volume range/label read from the interior's /Subject, spine title + number,
  back series/text/site/closing, barcode box). Size = interior TrimBox + pages x caliper (0.002252" white/standard colour) or the spine
  typed from IngramSpark's template; paperback bleed or case wrap/hinge/board; --ingram = CMYK + PDF/X-1a + TrimBox; a -guides copy
  draws trim / folds / safe lines. Output <books>/covers/.
- export-corpus-books.py: BOOKS_ASSET_DIR / BOOKS_OUT_DIR, any `--trim WxH`, `--title`, `--no-fill`, uses the pre-bundled
  extract-corpus-lines.bundle.mjs when src/ is absent, writes the volume line to /Subject and a `@@result {json}` line per file.
- Dockerfile: frontend stage bundles scripts/books/extract-corpus-lines.mjs; runtime has /opt/bookenv (reportlab fonttools pypdf brotli
  pillow) and /app/bookexport (the two scripts, book_glosses.py, Alegreya woffs, BLD Paleo, morphColors.css). .dockerignore lets
  scripts/books in and keeps the root books/ out.
Tested in the device VM: cover maker on his Vol-1 and Lexicon PDFs (paperback + case, with a picture), lexicon fill on mock entries,
books-admin.js through a stub express app (state, cover job end to end, second job refused 409, profiles). esbuild of the page. NOT built
as an image, NOT seen in a browser, NOT run on the box.

## NOTHING STANDS UNGLOSSED; THE BASELINE JOINS WHAT THE HEBREW JOINS, NAMES TOO (2026-12-11)
fieldy (Deut 1:1 "Yashar-Al Balbar", "WaDay (And Day) Zahab ()"): "lets gloss every name including Yashar-Al (Israel)" / "zahab ...
this is a name possibly 'Dayazahab'" / "my baseline english to connect linked terms based on the underlying hebrew ... Al-Kal-Yashar-Al
(to every israel)" / "nothing should not be glossed, in fact lets also gloss Yahawah (Yahawah)".
- modform-lib mechanicalPairs: a particle / maqaf now joins a NAME too (the `!b.isName` stop is gone): "Al-Kal-Yashar-Al",
  "MawalaSawap", "Bayan-Paaran", "Hayakal-Yahawah". Words of ONE compound name written as two+ words (same Strong's, in
  compound-hyphenation.json, one of them a name) are one unit glossed once: "WaDay-Zahab (And Dizahab)", "Qadash-Baranai",
  "Bail-Chanan", "LaBayath-Al" (the unit is written as the first word's prefixes + the allowlist's `to`; the BHS chip of the
  first part already holds the whole restored name, "LaBayathaal" + "Al"). A word's compound name is hyphenated in place
  (`hyphenatedForm`) — the gate's hyphenRe cannot fire after a hyphen. "Yahawah Yahawah" (Ex 34:6, not in the allowlist) stays two.
- merge-modforms mechHead: the name key is the hyphenated / compound form (nameCands had "Yashar-Al", the head said
  "Yasharaal" -> no English); a candidate that is the name's own spelling is skipped ("Yashar-Al (Yashar-Al)" in John);
  a name with no English is glossed with ITSELF ("Mahayatab-Al (Mehetabel)" when known, else "Nabal (Nabal)"), never "()";
  a gloss that was only the transliteration keeps it instead of leaving "()".
- name-form-rules.json glossed: "Yahawah": "Yahawah" -> fix-name-forms writes "Yahawah (Yahawah)" on every row (saved verses
  with a history row, Gen 1-2 included); verify-name-forms fails a bare one.
- name-form-lib: selfGloss with no English keeps/writes "X (X)" (was: stripped to bare); dahRe skips the end of a joined word.
  divine-name-lib WORD_RE counts a divine name at the end of a joined word ("AthaYahawah", "Hayakal-Yahawah"), lead kept.
- merge-modforms `--show` (test aid) prints every mechanical verse written.
Tested dry (node:sqlite shim) on Exodus, Deuteronomy, Joshua, 2 Samuel, Ezekiel, John, Hebrews (5,940 verses): 0 empty "()",
checkText 0 violations, FORM heads = mechanical heads for all, divine check 0 rewrites; 1,313 names glossed with themselves
(1,255 Yahawah). Whole corpus not run (the VM disk filled). Run: `node render-all.mjs --surface`, restart, Rebake.
Not changed: the word-by-word table still shows Zahab's chip as "gold" / Gen 2:11 (a homograph "𐤆𐤄𐤁_H1774" would change it).

## CLOSE BUTTON IS A QUIET LIGHT PILL (2026-12-11)
fieldy: "less poppy -- I want a lighter color to draw eyes to know this will exit the menu ... make it more presentable".
styles/close-remove.css .x-close-btn: rounded pill, faint white wash + light hairline, cream text, "(close)" softer; hover
brightens; [data-theme="light"] gets the same pill in dark ink. Was solid white with black text (2026-12-10). Every close
button on the site uses it. Not seen in a browser.

## GOLD SAVE BUTTONS TAKE WHITE TEXT (2026-12-11)
fieldy: "I dont like having black text, the setting of homographs can have white text". RootAdminEdit.css .rae-btn-gold and
HebPunctEditor.css .hpe-save: white text (and white small line) on a deeper gold #a87b22 so it reads. Blue / green unchanged.

## SEARCH BOX: one field in the bar, "𐤉𐤋𐤊 (Go)" in an arrow (2026-12-11)
fieldy: "make the text white ... feel more integrated with the page" / "𐤉𐤋𐤊 Go within an arrow pointing right". PassageSearch.css:
the box + button are one field on the bar's dark surface (--pr-bg-raise, --pr-rule hairline, gold focus ring), white text; the
button is a right-pointing arrow (clip-path) with a faint gold fill. esbuild only; not seen in a browser.

## EVERY PRESENTED VERSE HAS ENGLISH, HEBREW AND PALEO — verify-presented-verses.mjs (2026-12-10)
fieldy (2 Adam and Eve's English written in Hebrew-word form while its Hebrew tab said "no Hebrew source text"; Book of
Melchizedek's verse page with no Hebrew/Paleo tabs): "If Im presenting it I need consistent English/Hebrew/Paleo no exceptions".
- Cause: 70 non-Masoretic books (the AI-backfill ones: 1/2 Adam and Eve, Testaments of the Twelve, Meqabyan, Pistis Sophia,
  Melchizedek works, Odes of Solomon … 12,669 verses) were BAKED into surface-index.db (their English was written from those
  words) but never copied into corpus.db tokens_nt, and /api/tokens admitted a non-Masoretic book only when tokens_nt had it.
- server.js /api/tokens: a book with HEB rows in the index (SURF_SOURCE_BOOKS) is served from it (`inIndex`). The Studio still
  reads tokens_nt -> `node sync-heb-tokens.mjs --apply` (tokens_nt = a copy of the index; whole corpus, links remapped).
- **Gate server/verify-presented-verses.mjs** [corpus.db] [surface-index.db] [translation.db]: for every listed non-Masoretic book,
  A (always fatal) every index verse is in tokens_nt; B every English verse (corpus ENG + translation.db rows with text) has Hebrew,
  every Hebrew verse has English, a listed book has text — counted per book in lexicon/presented-verses-baseline.json, which may
  only SHRINK (`--update-baseline` after fixing). Report server/presented-verses-report.txt. Names from book-order.json.
  Wired: render-all (after the SOURCES gate), rebake.sh step 1 (refuses to push), deploy-blue-green.sh data gates.
- Measured read-only on fieldy's DBs (node:sqlite shim, immutable): 126 non-Masoretic books; A 12,669; English without Hebrew 5,482
  (Jasher 3,623, 1 Enoch 1,025, Sirach 455, Tobit 168, Psalms of Solomon 58 incl. "verse 0" superscriptions …); Hebrew without
  English 1,223 (Jubilees 453, 2 Enoch 258, 2 Maccabees 105, Sirach 81, 2 Esdras 71 …); empty books 4 (Letter of Jeremiah 75,
  3 Maccabees 77, 4 Maccabees 78, Odes 82 — Greek/Syriac only). The B gaps are the worklist (Josephus-style Hebrew backfill,
  English for Hebrew-only verses, versification pairing).
- Seen, not fixed: Book of Melchizedek ch. 1 repeats the heading "The History of the Vase (written by Abaraham)" 14 times.
- **Filling the gaps MECHANICALLY (fieldy, same evening: "the new text should be very mechanical 1+1=2. Just give me the letters
  that the transliteration use")** — server/fill-from-transliteration.py [--apply | --undo]: English-only verse -> HEB row = the
  Paleo letters each "Word (gloss)" pair's word spells (rekey/translit_letters.py = exact reverse of server.js CHAR_MAP: consonant+'a'
  inside a word, bare consonant at its end, aleph 'a', ayin 'i'; each side of a hyphen a word of its own); Hebrew-only verse -> an
  EMPTY ENG row the mechanical baseline writes from its Hebrew. New rows only, recorded in corpus.db table fill_from_translit
  (src paleo-studio:from-transliteration / from-hebrew). Dry run on fieldy's DBs: +5,394 Hebrew verses (50,953 words), +1,223 English
  rows; 61 verses have no transliterated word (no letters to take), 173 pair words are English (skipped). Consequence: the FORM rule
  then rewrites those untouched English verses to their pairs only (text_src keeps the original). The word-level re-key aligner
  (server/rekey/align-heb-to-english.mjs, export-rekey-input.py) was built first and is NOT used — fieldy chose mechanical.
  Round-trip check of the reverse on every baked form: 89% exact; the rest are pronoun-suffix pieces spelled by sound ("ka" = 𐤊𐤄).
- **Second pass, same evening (fieldy):** "proper separation in the paleo at all levels so 𐤌𐤇𐤅𐤉-𐤀𐤋" — a hyphen in a transliteration stays a
  hyphen in the Paleo; and NO shorter English: "if a word exists the backwards translation should have caught it". So the Hebrew of an
  English-only verse is the BACKWARD TRANSLATION of its whole English (server/rekey/backward.py), word by word in English order:
  pair -> its letters; and/the/in/into/at/by/to/unto/as/like/from/than -> the app's prefix letters on the next word; my/his/her/its/our/
  your/their -> the suffix letter on the next word; me/him/her/it/us/them -> suffix on a waiting preposition (to him = 𐤋𐤅) else on 𐤀𐤕;
  a/an/of + helper verbs + verb particles (up, out, forth, away, down, let) -> no letter; a fixed table of small words (FIXED: with 𐤏𐤌,
  not 𐤋𐤀, for 𐤊𐤉, so 𐤊𐤍, then 𐤀𐤆, who/which/that 𐤀𐤔𐤓, we 𐤀𐤍𐤇𐤍𐤅, himself 𐤍𐤐𐤔𐤅 …); names via name-map-expanded.json; then HIS
  LEXICON (first word of each gloss alternative); then the Strong's kjv_def (one-word renderings, among a number's first three, corpus-
  attested numbers only), the Hebrew word the corpus uses most winning. A word with none is listed, never guessed. Dry run on fieldy's
  DBs: 5,455 verses / ~112,900 Hebrew words, 97.7% of English words resolved; ~4,500 left (names not in the name map — Raphael,
  Tobias, Africa — and words with no one-word rendering) and 926 dictionary-chosen roots his lexicon has no gloss for (the reading text
  shows his placeholder until he adds one) — both listed in fill-from-translit-report.txt as the worklist; after adding to the lexicon /
  name map: --undo then --apply.
- **The four empty books:** build-odes.py — Odes (82) copied verse by verse from its source passages (Exod 15, Deut 32, 1 Sam 2,
  Isa 5:1-9 + 26:9-20, Jonah 2:3-10 = English 2:2-9, Hab 3, Isa 38:10-20, Prayer of Manasseh, Azariah 1:3-22 / 1:29-65, Luke 1:46-55,
  2:29-32, 1:68-79; English from translation.db, Hebrew from corpus HEB); Ode 14 (morning hymn) translated from the Greek in the script,
  its Hebrew by the backward translation. ingest_web_extra.py — Letter of Jeremiah (75), 3 Maccabees (77), 4 Maccabees (78) English
  from the WEB USFM zip (server/sources/eng-web_usfm.zip, gitignored), Hebrew by the backward translation. Both record their rows in
  fill_from_translit (fill-from-transliteration.py --undo removes everything).

## THE CORPUS AS BOOKS — export-corpus-books.py (2026-12-10)
fieldy: "enable hardcopies and pdfs of the corpus … a book of all paleo hebrew transliterations alongside a book of raw paleo, and
naturally a book form of my lexicon that expands as lexicons grow". His choices: ONE master PDF per book (whole corpus, size doesn't
matter), COLOUR by default (black ink an option), lexicon = every Root Explorer root, Paleo-alphabetical, glossed or not, with root,
transliteration, Strong's number, his gloss, built from, first usage, and the other numbers spelled with the same letters.
- `py -3.12 export-corpus-books.py all|translit|paleo|lexicon [--ink black] [--base-url …] [--trim 6x9] [--books 1,40] [--reuse-lines]`
  -> books/BLD-Bible-Paleo-Hebrew-Transliteration.pdf, BLD-Bible-Paleo-Hebrew.pdf, BLD-Bible-Lexicon.pdf (-ink when black).
  Needs the server running (reads the API, changes nothing) and python reportlab + fonttools + pypdf. /books/ is gitignored.
- The lines are the SITE'S: src/lib/verseLines.js (hebrewLineWords / paleoLineWords) is what VersePage's Hebrew and Paleo tabs draw
  from, and scripts/books/extract-corpus-lines.mjs (bundled with esbuild by the python, run with node) writes every verse's two
  lines to books/.build/corpus-lines.jsonl. Change a reading line in verseLines.js and both the page and the books follow.
- Colours = morphColors.css's light-theme (paper) values, read from the CSS at run time. Fonts: Alegreya (node_modules/@fontsource,
  woff -> ttf) and BLD Paleo (public/fonts/BLDPaleo-Regular.ttf, committed beside the woff2 — build-paleo-font.py writes it; the
  script converts the woff2 if it is newer). A print copy of BLD Paleo adds maqaf / sof pasuq / paseq / geresh / gershayim glyphs
  (books/.fonts/BLDPaleo-Print.ttf) so the PDF carries the real marks.
- Each reader book is set separately (pages numbered through the volume, every book opens on a right-hand page), then joined with
  pypdf behind a title page + contents (roman folios), with bookmarks per book and chapter. Paleo is set right to left by RtlText
  (lines filled from the right, justified; a verse number stays with its first word). Lexicon: two columns, a big Paleo letter
  opens each letter, running head = first — last entry on the page; data from /api/root-explorer/list + /root + /api/strongs/:sn.
- The lexicon book makes itself: lexicon-refresh-watch.sh (fieldy's machine only, never the box) runs `export-corpus-books.py lexicon`
  when any server/lexicon/*.json changed and settled, at most every 15 min (PALEO_LEXBOOK_EVERY), only while localhost:3000 answers;
  PALEO_LEXBOOK=0 turns it off. Log ~/lexicon-book.log.
- Measured (synthetic 67,500-word book from real Genesis 1 data, VM): transliteration 322 pages in 29 s / 166 MB, Paleo 635 pages in
  14 s. Full corpus (~1.4M words) ≈ 6,500 transliteration pages and ≈ 13,000 Paleo pages, ~10 min each. Tested against a mock API
  serving real /api/tokens samples (Gen 1:1-3, John 4:1-2) and real root entries (H28, H517). NOT yet run on the real server.
- **Rate limit (same evening, first real run died on HTTP 429 at Numbers 34):** server.js's /api limiter (RATE_MAX 300/min/IP) now
  skips the owner (admin key/session) and a request from the server's own machine (loopback socket, no X-Forwarded-For /
  Forwarded — Caddy and ngrok always add one, so outside traffic is still limited). Both readers (extractor + lexicon fetch) wait
  out a 429 (Retry-After) instead of failing and send ADMIN_KEY from the env as x-admin-key. Needs a server restart.

**Printable set (2026-12-10, fieldy: "3-4 book groupings for practicality, but a huge master book to own as well"):** `--print` = US Letter,
two columns, 9.5 pt, Paleo glyphs 1.3x / line 1.4x (was 1.45 / 1.75), split by `--volumes reader4` = canon ids 1,84,40,220 (Genesis–2 Chronicles /
Prayer of Manasseh–Odes / Matthew–The Jewish War / Antiquities) -> `…-Vol-N-of-4.pdf`, each with its own title page ("Volume 2 of 4 · first – last")
and folios. Every flag still overrides (`--volumes 1,6,40,217`). `--columns`, `--paleo-scale`, `--paleo-leading`, `--out-suffix=-x` (use `=`; a test run
otherwise REPLACES the full book — happened once). MEASURED (full run 2026-12-11, split 1,84,40,220): translit 750/814/767/480,
Paleo 917/966/910/575, lexicon 370, masters translit 2,810 / Paleo 3,369. Vol 2 broke Lulu's 800, so the split is now 1,81,40,220 (Prayer of
Manasseh, Ezra, Nehemiah move to Vol 1: ~773/~792). The master = the same settings without --volumes (one PDF).
**IngramSpark (fieldy 2026-12-11, "lets do ingramspark instead"):** `--print` now defaults to `--volumes ingram3` = 1,20,202 (Genesis–Odes of
Solomon / Proverbs–Secret Book of John / Pistis Sophia I–Antiquities), the same three volumes for both books, inside margin 0.9". IngramSpark's
Standard Color on 50#/74gsm white takes up to 1,200 pages; measured translit ~926/968/915, Paleo ~1,126/1,150/1,092 (+front matter) — Paleo vol 2
has ~45 pages of room. The physical master = this set; the -Master PDF stays the one-file digital copy. `--volumes reader4` = the Lulu split.
`--ingram` (same day) makes the upload files `*-IngramSpark.pdf`
with no Ghostscript: every colour set as CMYK while drawing (reportlab's _PDFColorSetter patched; grey/black = K only; total ink <= 240 %),
page starting font = the embedded text face (reportlab otherwise lists unembedded Helvetica on every page), PDF/X-1a:2001 Info keys + /Trapped
/False + /ID + SWOP output intent (CGATS TR 001), header %PDF-1.3, 0.125" bleed on top/bottom/outside (MediaBox/BleedBox, TrimBox = page),
even page count. Checked on a test: 0 RGB/grey operators, every font embedded. Not run through a real preflight — IngramSpark's upload check
is the judge. Covers not made (need IngramSpark's cover template for the spine width).

## 𐤌 "FROM" + THEM READS Maham, NOT "m" (2026-12-10)
Found by the heb-punct restyle workers (Lev 25:44, 25:45, Deut 25:5, 28:55, Num 26:65 … a lone word "m"); fieldy: fix it.
tokens_bhs stores מֵהֶם as word_raw 𐤌 + prs=3mp (98× H9006, 1× H4480); the 3mp suffix is also 𐤌, so the parser peeled the
preposition's own letter off as the suffix — "from" kept no letter. build-surface-index.js parseToken + server.js parseHebrewData
(kept in sync): `_wholeIsSuffix` — a bare PREPOSITION whose whole letter equals the suffix is never peeled; 𐤌 + 3mp/3fp gets the
suffix as written after min, 𐤄𐤌 / 𐤄𐤍 → [𐤌 from] + [𐤄𐤌 Their] = "Maham" (suffix lowercase like every ending). Checked through the
real parser: H9006 → Ma + ham; H4480 (min with its nun restored) → Mana + ham.
**Then fieldy said yes to "to/in them" too — but the text does NOT spell them one way** (𐤁𐤄𐤌 154 vs 𐤁𐤌 125, 𐤋𐤄𐤌 624 vs 𐤋𐤌𐤅
42, Aramaic 𐤄𐤅𐤍 13), so no blanket 𐤄. `server/restore-prep-suffix-spelling.py [corpus.db] [--apply]` lines each verse's
tokens_bhs letters up with the HEB edition's verse text (same consonants; 17,013 verses differ only by these dropped suffix
letters) and records the ending the text writes after every 𐤋 𐤁 𐤊 𐤌 + 3mp/3fp token as `prsw=<Paleo letters>` in its morph
(whitelist: 3mp 𐤄𐤌 𐤌 𐤌𐤅 𐤄𐤅𐤍 𐤄𐤌𐤄, 3fp 𐤄𐤍 𐤄𐤍𐤄 𐤍). Dry run: 1,035 tokens (LaHam 624, BaHam 154, Bam 125, Lamaw 42, MaHam 42,
BaHan 17 …); 114 left on the default (no letters / odd alignment). Both parsers: a prep with `prsw` shows exactly that ending
(not reconstructed). Tested through parseToken. The token's morph changes, so it becomes its own surface.
RUN ORDER: `python restore-prep-suffix-spelling.py corpus.db --apply`, `node build-surface-index.js`, `node render-all.mjs --surface`
(machine reading text respells Lam → LaHam etc.; saved verses keep his spelling and may be listed by the gates), restart, Rebake
(pushes corpus.db + index). Other suffixed preps (𐤋𐤅, 𐤋𐤊 …) were left as they are — their default endings match the text.

## CLOSE IS "𐤎𐤂𐤓 (close)", REMOVE IS A RED MINUS — and the admin save buttons by colour (2026-12-10)
fieldy: "clear differentiators for 'close' vs 'remove' — lets not use a 'x' but a red minus for removing and close dialogues
have '𐤎𐤂𐤓 (close)'". components/CloseRemove.jsx (CloseLabel, RemoveMark) + styles/close-remove.css (global; the button
takes x-close-btn / x-remove-btn). Swept: the four admin editors' toggles (built from, set value ×2, edit name), every
dialog / card / sheet close (search results, verse image, root card, display panel, divine titles, translit guide, Gloss
Studio, Hebrew Viewer search, Holy Land map cards + panel, model / statue / globe cards and sheets, Reader sheets, Multi
Viewer, Studio chapter view) and every remove (built-from part, name echo, Studio word link, Strong's override parts/rows).
NOT changed: input "clear" ✕ (Lexicon/Models/Search/Hebrew Viewer), "✕ all" filters, presentation-mode exit, the Studio's
mobile ☰/✕ toggle, × as "times". A NEW close or remove uses these two. Save colours (RootAdminEdit.css): blue = built
from / name / surface value, gold = homograph (now FIRST — "i anticipate setting way more homographs"), green = main root.
Built-from rows wrap into small cards under 640px (the gloss field had no room on a phone).

## THE HEBREW CARRIES ITS OWN PUNCTUATION AND QUOTES — heb-punct pass (2026-11-30)
fieldy: "I want my hebrew transliterated text to have appropriate punctuation marks and quotation marks … these hebrew quotes
to be my source of truth so I can look at them when making translations into english. Every quote, if someone is saying it,
it should be quoted correctly. Set it up to run in slices like the hebrew backfill." Full notes: server/heb-punct/README.md.
- fieldy (same day): "im not looking to do this programatically. My texts will not change -- I want AI to correctly identify
  where quotes should be" + names given are quoted too (Gen 1:5 “Yawam” / “Layalah”, 3:20 “Chawah”). So: AI reads each slice
  and writes the HE line with marks — `GEN 1:3 | WaYaAmar Alahayam, “YaHayah Awar,” WaYaHayah-Awar.` Rules: heb-punct/GUIDE.md
  (kept short on purpose). check.py only checks every verse is there with the words unchanged. ingest.py →
  server/lexicon/heb-punctuation/<canon>.json (marks per token ordinal of the verse's own Hebrew). 1,098 slices / 52,644 verses.
- server.js punctMarksFor / installPunctMarks: /api/tokens words get punctBefore / punctAfter (same segment mapping as the
  divine marks; a store for another source is ignored). Read by mtime, nothing converted. Reader.jsx renderHebrewProseNodes +
  renderHebrewWordCells draw `.hw-punct`; Translate.jsx shows a punctuated Hebrew reading line above Paleo Source.
- **fieldy fixes punctuation himself (2026-12-10):** Translation Studio's punctuated line (components/HebPunctEditor.jsx) →
  "✎ Punctuation": a text box where any change to a word's letters is refused (only , ; : . ? ! — … “ ” ‘ ’ ( ) and spaces);
  "Save as final" → PUT /api/heb-punct/verse (owner only; site ords mapped back to the verse's own Hebrew through the
  versification segments; replaces that site verse's marks; stamps "by": "you"). ingest.py never overwrites a "by you"
  verse. GET /api/heb-punct/verse says whether a verse is final. Detailed Verse page shows the marks on its Hebrew tab and
  ends every verse with ׃ on its Paleo tab. All 1,098 slices were done and ingested by 2026-12-10.
- Done: Genesis 1–4 (s0001, s0002), ingested. Tested: check.py (good + broken files), ingest, the server block in a harness
  on the real store, esbuild. Not seen in a browser / on the live server.

## THE HEBREW'S PUNCTUATION IS READ FROM THE ENGLISH — src/lib/englishPunct.js (2026-12-10, later)
fieldy (Gen 3:3): "lets update the punctuations to be implied from the english transliteration … I dont have to make changes
in multiple places when I want to add or remove a comma" + "no need for the maqaf ending since we are using periods".
SUPERSEDES the heb-punct store as the source of the Hebrew line's marks wherever the English can be read.
`punctFromEnglish(words, english)`: the verse's "Word (gloss)" pairs are matched to its /api/tokens word blocks by letters
(case/hyphen ignored; one pair = several blocks "MawalaHaAlahayam"; several pairs = one block "Ath"+"Yahawah" = AthaYahawah);
a mark after a pair (, ; : . ? ! — … ” ’ ) ) -> after its word, an opening quote / bracket right before a pair -> before it;
English words outside pairs skipped. < 60% of pairs found -> null and the stored heb-punct marks stay. `withEnglishPunct` sets
punctBefore/punctAfter (+ punctFromEnglish). Used by VersePage (Hebrew tab; its line also drops sof pasuq ׃ / paseq — the Paleo
tab keeps ׃), Reader (Hebrew script, both modes), Translation Studio's line (HebPunctEditor `english` prop: shows "from the
English", no ✎ Punctuation button). Live from the reading text: a comma changed in the Studio shows on the next load.
Tested: Gen 3:3 -> `… HaGan, YaAmar Alahayam: “Laa … Baw, Pan-ThaMawathawan.”`; esbuild of the whole app. Not seen in a browser.
Server-side heb-punct (store, PUT route, ingest) left in place, now only the fallback.

## READER / DETAILED VERSE NAVIGATION + SEARCH; RENUMBERED GLOSSES REACH THE TEXT (2026-12-10)
fieldy: Root page "open in reader" -> the Detailed Verse; any verse reachable from the verse page; book / chapter / verse as
separate pulldowns (a book opens at its first chapter); a search box for "John 3:16", "John 1:1-10, Acts 1:3-4" and words; a
Paleo tab (English / Hebrew / Paleo); verse-page bar order ⤓, 📖 reader, ⇄ switcher.
- src/components/PassagePicker.jsx/.css — Book ▾ Chapter ▾ : Verse ▾ (one panel each; Escape / click outside closes). Used by
  Reader.jsx (books = master list, sections = level-2 headings, verses = the chapter's) and VersePage.jsx (books/chapters/verse
  counts from /api/translate/progress). The Reader's footer button still opens the old combined sheet.
- src/components/PassageSearch.jsx/.css + `GET /api/reader/search?q=&offset=` (server.js after /api/book-order): every comma /
  semicolon part a reference (book by name, "1 John"/"I John", a unique prefix, or RS_ALIAS short forms; "3:16", "3:16-18",
  "3:16-4:2", "3", a bare "14" after a verse = same chapter) -> kind 'refs'; a book's name alone -> its first chapter; else kind
  'words': translations.text LIKE (the reading text as served; site numbers), sorted by book order, 60 a page, per-book counts.
  One verse -> straight there; one chapter -> opens it; else a panel (runs of verses with "read in the reader" = ?verse=&verseEnd=).
  On phones the box folds to a ⌕ button. Matches lit by NovelText's new `markRe` (a matching "root (gloss)" pair lights whole).
  Reader go() now drops ?verseEnd=.
- VersePage "Paleo" tab: each word's components as the site's SVG glyphs, RTL, morpheme colours, marks kept; no glosses.
- **Renumbered Strong's in the reading text:** surface-index keeps the OLD number (H1330) while his gloss is keyed by the NEW one
  ("𐤁𐤍𐤕𐤅𐤋𐤄_H1151b": "Virgin"), so merge-modforms' homoOf never found it and Lev 21:14 read "(surely only 𐤁𐤍𐤕𐤅𐤋𐤄)".
  modform-lib verseWordsLoader now applies strongs-renumber.json (number + the root's true_root; letters unchanged);
  refresh-lexicon-glosses also looks up the old number / raw_root of a renumbered entry. Dry run on Lev 21:14: "(surely only Virgin)".
  Existing rows change only on a refresh: `node refresh-lexicon-glosses.mjs --all` (local), and on the box after deploy.
Verified: esbuild + vite build, reference parser unit-tested, merge-modforms --dry on Lev 21:14. Not seen in a browser.

## 𐤔𐤇𐤓𐤓 "SET FREE" = H2715a, AND THE CAUSATIVE 𐤔 STEM (Shaphel) IN ROOT STRIP (2026-11-24)
fieldy, Romans 6:22 𐤌𐤔𐤇𐤓𐤓𐤉𐤌 read as 𐤔 "who" + Charar H2788 "parched". It is Mishnaic meshuchrarim "ones set free": participle
𐤌 + causative stem 𐤔 + root 𐤇𐤓𐤓. His choices: a new number H2715a (like H3603a/H378a), the 𐤔 chip reads [Causing].
- Data: strongs-roots.json "H2715a": 𐤇𐤓𐤓; homographs.json "𐤇𐤓𐤓_H2715a": "Set free"; NEW lexicon/shaphel-stems.json (roots whose
  words carry a causative 𐤔 + the English a verse uses for them, so root strip knows a number the Strong's dictionary lacks);
  heb-occurrence-overrides.json: all 50 occurrences (Rom 6:18, 6:22, 8:2, 8:21; 1 Cor 7:22; Gal 5:1; 44 in Josephus — every verse
  read: free / freed / liberty / delivered; Ant 4:22 "relieve from slavery", 7:273 "release me", 20:215 "dismissed them").
- heb-align.js root strip: a 𐤔 between the preformative and a shaphel-stems root is a stem slot (chip 𐤔 [Causing], css vbs-hif —
  applyFlatLabels leaves vbs-hif alone); the proclitic-𐤔 reading of such a root is dropped. RS_VBE (perfect subject endings, from
  real BHS perfect verbs — the BHS never writes vbe=, the parser draws it from vt/ps/gn/nu) and RS_NOUN (noun/pronoun endings found by
  TAG) — USED ONLY FOR A CAUSATIVE-𐤔 WORD: perfect ending only on a verb with no preformative, no preposition, an exact (not plene)
  stem; never the directional 𐤄 on a verb. A hand occurrence override is the witness in root strip (word with no other reading).
- Probe (node:sqlite, SQLITE_TMPDIR=/tmp, vs the 2026-10-31 heb-align): family 50/50 H2715a (was 15, most "burn" or blank);
  other root-strip readings changed: NT 0, Apocrypha 0, Josephus 3 (the plene noun 𐤔𐤇𐤓𐤅𐤓 shichrur, now [Causing]).
- NOT done (found on the way): the same ending tables on EVERY root-strip word would fill ~100 NT blanks ("you received", "your
  prayers"), but composeWord then draws a doubled 𐤉 (𐤉𐤀𐤁𐤃𐤍𐤄 -> 𐤉+𐤉+𐤀𐤁𐤃) and a root as a conjunction (𐤒𐤁𐤋𐤕𐤊𐤌) — needs its own pass.
- fieldy's "big push" (6246462, 22:52) committed an intermediate heb-align.js that used the endings on every word; the working copy
  is the narrow version — commit it again.
Run: `node build-surface-index.js` (etched "burn" readings are re-decided by the overrides), `node render-all.mjs --surface`, restart, Rebake.

## 1 KINGS 4/5 AND ECCLESIASTES 4/5 NOW NUMBER THE ENGLISH WAY (2026-11-26)
fieldy, /roots?sn=H2449 "1 Kings 5:11": the card showed Hebrew 5:11 (Solomon wiser than Ethan) while Other versions showed KJV 5:11
(wheat for Hiram). versification-differences.json never listed these two shifts, so the whole site kept the Masoretic numbers there:
"11:5" Hebrew 5:1-14 = English 4:21-34, 5:15-32 = English 5:1-18; "21:4"/"21:5" Hebrew 4:17 = English 5:1, 5:1-19 = English 5:2-20.
No saved verse in either chapter.
**fieldy's rule, same day: "I dont want differences unless something is completely dropped -- if all the words are there, lets
use the modern numbers"** + a footer wherever the Hebrew numbering differs + the /paleo-hebrew-bible FAQ says why ("Why do some verse
numbers differ from a Hebrew Bible?"). Joel, Malachi and the merges were NEVER his choice (Claude had left them). DONE (all of it):
- **versification-differences.json** = the ONE table: Joel (Heb 3:1-5 = Eng 2:28-32, Heb 4 = Eng 3), Malachi (Heb 3:19-24 = Eng 4:1-6;
  Malachi 3 ends at 18), FOLDS `"merge": "end"|"start"` (1 Sam 21:1 -> 20:42, Num 25:19 -> start of 26:1, 1 Kgs 22:44 -> 22:43 and
  45-54 -> 44-53, 1 Chr 12:5 -> 12:4 and 6-41 -> 5-40), the SPLIT `"words"`+`"pairs"` (Isaiah 63:19 words 1-12 / reading-text pairs 0-7 =
  Eng 63:19, words 13-22 = Eng 64:1; 64:1-11 = 64:2-12), Nehemiah 7 (Heb 68-72 = Eng 69-73) and `"added"` 16:7:68 (not in the Hebrew —
  the same words as Ezra 2:66, linked; fieldy: not a red flag, "point out that it was added and link to the parallel").
- **eng-versification.cjs** (rewritten, the one reader): siteSources(site) = the Hebrew verses / word ranges a site verse shows, in order;
  mtToSite / siteToMt / moves / siteShows; composeText(site, textOf) = the site verse's text (fold = both texts, split = its pairs,
  added = the parallel's). Checked on the real corpus: every Hebrew verse shown exactly once (Ezra 2:66 also lends), site verse list = KJV's.
- **server.js** builds ENG_CHAPTER_SEGMENTS from it (segments carry ordFrom/ordTo/ordShift/fold/part; `segMapRow`); VERSIFICATION_MAP
  retired; DISPLAY_LAST_CHAPTER {39:4, 29:3}; canonChapters uses BOOK_META for OT books (book menu: Joel 3); resolveEnglishVerseParts
  (Studio verse tokens: a folded verse's words numbered 1..N straight through); englishBaseline composes; bhsToDisplayRef = mtToSite;
  displayVerseList (Studio chapter, /api/translate/book, the three verse sitemaps — they listed Hebrew numbers before); ENG_ADDED;
  /api/versification-points kinds start/merge/split/added/gap. Harness on the real corpus.db: 81 footer points all ✓; every folded/split
  verse's word ordinals 1..N with no gap or duplicate; every OT chapter's verse list = KJV's.
- Footer (VersificationFooter.jsx): "Hebrew chapter 5 starts at English 4:21 ✓", "Hebrew 21:1 is joined to the end of English 20:42 ✓",
  "Hebrew 63:19 is split: its first part is English 63:19 ✓", "English 7:68 is not in the Hebrew [added] … Compare Ezra 2:66 →".
- Writers compose: reseed-translations, load-english-baseline (also: a Hebrew verse the WEB folds gets an EMPTY corpus row so the
  mechanical baseline writes it — Num 25:19, 1 Kgs 22:54, 1 Chr 12:41 had no ENG row at all; clearStale never blanks a composed verse),
  refresh-lexicon-glosses. Gates: verify-site-verses (sources; split pairs checked against its word range; a row under a number the site
  no longer shows FAILS), verify-reading-glosses (a folded verse's other Hebrew counts), verify-versification + verify-english-versification
  (rewritten on eng-versification.cjs: chapters 1..N, every Hebrew verse once, split ranges cover every word once) — both pass on the corpus.
- **migrate-site-keys.mjs** [translation.db] [--apply] (one-time, marker table site_key_migrations; moves from site-key-moves-2026-11-26.json):
  saved verses re-keyed by UPDATE (author kept) with their history + hand links — today one: Joel 4:1 -> 3:1; headings listed in the file
  (Joel's two; 1 Kgs 5:1 "Preparations with Chayaram" and Eccl 5:1 "Vows" were already written for the English chapter and stay);
  135 machine rows under numbers the site no longer shows deleted. Tested on a copy: then reseed + verify-site-verses = 0 fail,
  FORM 0 of 52,204; verify-reading-glosses on the copies: only 4 pre-existing NT/Josephus label flags (render-all --fix repairs those).
- RUN ORDER (studio-sync would carry a saved verse between machines mid-move — stop it first): stop "bldbible studio sync watch";
  commit + push; deploy; on the box `docker run --rm -v /mnt/paleo-data:/data paleo-studio node migrate-site-keys.mjs /data/translation.db`
  (dry) then `--apply`; locally `node migrate-site-keys.mjs` then `--apply`; `node render-all.mjs` (FULL — load-english-baseline writes
  the 3 new rows); restart; Rebake; restart the sync task.

## THE READER FOLLOWS THE LEXICON BY ITSELF — refresh-lexicon-glosses.mjs + lexicon-refresh-watch.sh (2026-11-22)
fieldy: "automate my lexicon updates to populate raw paleo placeholders without my intervention -- i should only have to modify
the details and the reader correct itself over time" (Gen 29:35 still read "AYawadah ([I] 𐤉𐤃𐤄)" after he set 𐤉𐤃𐤄 "Confess").
- **Cause:** merge-modforms' mechHead took the chip gloss BAKED into surface-index.db before his live lexicon, so a placeholder
  (or an older gloss) baked at the last build-surface-index beat every later edit; hebrew-extra-lexicon.json values were never
  read at all. Now: his homograph (root_SN / root_pos, then bare "H###") → lexicon.json → hebrew-extra → chip (only a real
  gloss) → the root's paleo (placeholder). A full --all dry run (2026-11-22) found 30,062 machine verses behind his lexicon.
- **server/refresh-lexicon-glosses.mjs**: diff of the gloss files' VALUES against server/.lexicon-watch/refresh-state.json
  (a rule-file change / first run / --all = every verse) → the Hebrew verses carrying a changed root/SN (surface-index) →
  `merge-modforms --corpus --mechanical-only --only-heb FILE --jsonl` (new flags: only mechanical verses, only those keys) →
  corpus.db rows get fix-name-forms' corpus passes → translation.db UNTOUCHED rows (status none, no rich_text; site numbers via
  eng-versification) take the text with fix-name-forms' seeded-row passes. Saved verses never written. Then the headings'
  names (below). `--register` (fieldy's machine only): blank hebrew-extra keys for every Strong's root with no key anywhere
  (1,850 on 2026-11-22) — his worklist, never a value. Lock dir beside the state file. Measured (dry, node:sqlite shim): one
  root changed = 432 verses, 16 s; --all = 146 s.
- **lexicon-refresh-watch.sh** (repo root): hashes the gloss + rule files every 20 s; changed AND settled → runs the refresh in the
  background (nice). Started (and restarted if dead) by lexicon-watch.sh on fieldy's machine (`--register`) and by
  lexicon-pull-watch.sh on the box (PALEO_REFRESH_CMD = `docker run … paleo-studio node refresh-lexicon-glosses.mjs /data/… --state
  /data/.lexicon-refresh-state.json` with the checkout's server/lexicon + name-map-expanded.json mounted). Log ~/lexicon-refresh-watch.log.
- Needs: deploy (the image must carry the new scripts), restart lexicon-pull-watch.sh on the box and the "bldbible lexicon watch"
  task locally. The first run on each machine is the full catch-up.

## HEADINGS SPELL NAMES THE WAY THE READING TEXT DOES — fix-heading-names.mjs (2026-11-22)
fieldy (Ezekiel 36 "The Mountains of Yasharaal Restored"): "Yashar-Al should always be that in my app ... fix the subtitles across
the board". server/heading-names-lib.mjs (ONE rule): compound names (compound-hyphenation.json via name-form-lib, possessive "'s"
too), retired spellings, and an English name the reading text writes in Hebrew (name-map-expanded bare/phrases) when that spelling
stands >= 20 times in the reading text and lexicon/heading-names.json does not keep the word English (Temple, Sabbath, Satan,
gentilics …). `node fix-heading-names.mjs [translation.db] [--check|--dry] [--seed-files]`; each changed heading -> headings_history
first. Wired: rebake.sh step 5 (prod), refresh-lexicon-glosses step 5. Seed files fixed 2026-11-22 (544 strings). Measured on the
synced translation.db: 546 of 3,605 headings (Yasharaal→Yashar-Al 73, Israel→Yashar-Al 33, Herod→Hawaradawas 25, Jerusalem→
Yarawashalam 24, Mayakaal→Mayak-Al 21 …). Left for fieldy (heading spelling the text never uses): Satapan (text: Asatapanawas),
Mathusal (Mathawashalach), Bayathainayah (Bethany — the text mis-parses it as Bayath + HaYaNawaay), Sitis, Gabaiwanay.

## AN UNTOUCHED VERSE IS ITS HEBREW WORDS, GLOSSED FROM ITS OWN CHIPS — the mechanical baseline (2026-11-18)
fieldy, same day: "for untouched verses there should be verification that the english is exactly of the form of the hebrew
'WaHaShabathathay () Kal-Mashawashah () Chagah ()' -- lets keep only simple mathematical glosses WaHaShabathathay (And [causing]
rest of) that I should be able to easily pivot around" / "BaIthaw (grain in its time) -- grain has nothing to do with Ba Ith or the
w suffix -- my baseline should be improved so I only need minimal changes". SUPERSEDES the WEB-woven baseline (baseGloss / interlinear
"baseline" mode, 2026-10-22) for every machine verse from Genesis 3 that has Hebrew words; `merge-modforms --corpus --no-mechanical`
brings the old one back.
- **modform-lib `mechanicalPairs(words, headGloss)` / `mechanicalText`**: the verse's words (verseWordsLoader = what the display draws)
  in order; a particle (joinNext) or a maqaf (`maqafAfter`, new in the loader) joins the next word — "Kal-Mashawashah",
  "MawalaHaAlahayam" — never onto a NAME (Haggai 2:18 "Hayakal-Yahawah" became "Hayakal-Hayakal" in the name passes). A word's
  gloss = its chips in order: each modification via `chipLabel` (lexicon/**baseline-gloss-labels.json** "css|label" or "css" —
  HIS table to pivot; default: a particle as its chip reads ("And", "in", never bracketed), a grammar mark "[causing]",
  "[hers · feminine]", lower case, "[I]" kept, no round bracket inside: "[plural f]"), the head via merge-modforms `mechHead`:
  name-form rules' gloss (Alahayam -> God), a name's English as its verse says it (nameCands), else '' (gold "()");
  else his homograph / chip gloss / lexicon with the transliteration part dropped ("Shabath / Rest" -> "Rest"); else the root
  paleo = his placeholder. Then divineGlosses, nameGlosses, respellRetired, compound hyphens. Verse ends with ".".
- A verse the WEB leaves out (Luke 17:36, Acts 8:37) is written from its Hebrew too (rows with empty text are read).
  The 274 Hebrew-passage verses (Jasher …) keep their English (another versification); verses with no Hebrew keep theirs.
- joinedChains also lists every mechanical group (verify-reading-glosses accepts them); verify-reading-glosses accepts each word's
  form and its respellRetired form (a section numeral glued on, an Aramaic emphatic, MaAbanaw).
- fix-divine-names leaves a verse written from its tokens alone (`fromTokens`: every word a pair, nothing outside).
- **Gate verify-site-verses FORM**: every untouched translation row from Gen 3 whose verse has Hebrew words (shown on the site;
  not a Hebrew-passage verse) has exactly the mechanical heads — after respellRetired, renumber respelling + locked names
  (fix-name-forms' checkRenumbered + checkText) and compound hyphens — in order, and nothing outside a pair.
Measured on copies of fieldy's DBs (full chain: merge-modforms --corpus, reseed, fix-divine-names, fix-name-forms,
verify-reading-glosses --fix, verify-name-forms, fix-divine-names --check, verify-site-verses): 52,446 verses written, every gate
passes, FORM 0 of 52,234. Hosea 2:11 -> "WaHaShabathathay (And [causing] Rest of) Kal-Mashawashah (every 𐤌𐤔𐤅𐤔 [hers · feminine])
Chagah (feast / festival [hers · feminine]) …". **2026-11-24 (fieldy: "BaYahawah () and any other modification to a name, id like to see it ... BaYahawah (in Yahawah)"):**
a name that carries a modification and has no English of its own shows the name in its gloss — "BaYahawah (in Yahawah)",
"LaYahawah (to/towards Yahawah)" (586), "MaGath (from Gath)"; a name with English shows that ("LaDawad (to/towards David)");
a bare name with none keeps its gold "()" ("Yahawah ()"). All gates pass with it (copies of his DBs, full chain).
**Also 2026-11-24 (render-all stopped at step 10, "JOSEPHUS_LIFE 1:365 — no backup has this verse in English"):** a verse with
no English is now written from its Hebrew, and `render-corpus --reset-src` then snapshotted that as its English. --reset-src
gives a verse whose text is all pairs (written from its Hebrew) text_src '' ; restore-text-src treats a backup row with EMPTY
English as an answer ('' restored), not a missing verse. Only 217:1:365 was affected.
Known token mis-tags now visible as written: Luke 1:71 𐤌𐤀𐤉𐤁𐤉𐤍𐤅 "from our enemies"
tagged H1 (reads MaAbanaw "father"); Antiquities 11:65 𐤁𐤄𐤅𐤄 tagged H3068 (BaYahawah). FIXED 2026-12-12 (Rebake failed on it: the divine-name gate paired the English "BaYahawah" with the verse's 𐤀𐤃𐤍𐤉 and wanted BaAdanay — both wrong): heb-occurrence-overrides 220|11|65|13 -> H1933 "be", 78|3|21|9 (4 Macc 3:21 "fell into calamities") -> H1943 "ruin"; the old chips drew a 𐤉 the word does not have.

## THE SITE'S VERSE NUMBER IS THE ENGLISH ONE — translation.db follows it (2026-11-18)
fieldy, Hosea 2:11 (English showed 2:9's words "LaKan … Daganay … Tzamaray" over 2:13's Hebrew "WaHaShabathathay … Mashawashah"):
"I expect strictly the hebrew words with appropriate glosses in english for me to fill in ... I dont want to encounter it in other places".
Cause: the 2026-08-20 flip made the SITE (URL, /api/tokens, the Studio, links, translation.db) number OT verses the English way
(resolveEnglishChapter), and migrate-versification-translations.mjs moved translation.db once — but load-english-baseline +
reseed-translations kept writing corpus.db ENG's Masoretic numbers into translation.db on every render, so 777 machine rows in
22 books (843 moved verses: Gen 32, Exod 8, Lev 6, Num 17, Deut 13/23, 1-2 Sam, Kgs, Chr, Neh, Job 41, Eccl, Song, Isa, Jer, Ezek,
Dan, Hosea, Jonah, Micah, Nahum, Zech, Malachi 4) showed another verse's text. The ±2 drift tolerance in verify-reading-glosses hid it.
- **server/eng-versification.cjs (ONE copy)**: `mtToSite(b,c,v)` (site keys a Masoretic verse shows under; [] for a merge segment;
  Malachi 3:19-24 -> both 3:v and 4:v-18) / `siteToMt` / `moves`. Same rules as server.js ENG_CHAPTER_SEGMENTS + VERSIFICATION_MAP
  (KEEP IN SYNC). Round-trip checked on all 1,691 verses of the affected chapters, 0 collisions.
- corpus.db ENG + tokens stay Masoretic. Writers into translation.db map MT -> site: load-english-baseline (step 2/3),
  reseed-translations (OT refresh; seeds a moved key with no row). Readers that judge a translation.db row against Hebrew map
  site -> MT: merge-modforms --saved (Hebrew words, corpus text), verify-reading-glosses (check/freshen; web-strongs English is
  on the ENGLISH numbering — `engKey`), server.js englishBaseline (resolveEnglishVerse).
- Isaiah: Hebrew 63:19 = English 63:19 + 64:1, Hebrew 64:1-11 = English 64:2-12. load-english-baseline loaded 64 one verse behind its
  Hebrew; now shift [63,64,1] + join English 64:1 onto Hebrew 63:19. (The site's Isaiah 63 ends at 18; its 64:1 shows Hebrew 63:19.)
- **Gate verify-site-verses.mjs** (render-all after verify-name-forms; rebake.sh step 5 after the reseed chain): every OT machine
  row's Hebrew words (capitalised transliterations) are the Hebrew of the verse its site number shows (>= 50% both ways); FAILS
  on a machine row, lists a saved verse only when its words clearly belong to another verse. Report site-verses-report.txt.
  Measured: current translation.db 777 FAIL -> 0 after reseed on a copy; verify-reading-glosses passes on the copy.
- NOT touched: fieldy's saved Deut 12:32 holds English 13:1's words (the prophet / dreamer; Hebrew 12:32 = "whatever I command
  you") — move it in the Studio. Joel stays on the Masoretic chapters (site shows 4 chapters).
Run: `node render-all.mjs` (full — rebuilds corpus ENG with the Isaiah fix), restart, Rebake (step 5 re-keys prod's translation.db).

## A ROOT'S ADDRESS IS ITS STRONG'S NUMBER — /roots?sn=H1, never ?root=<paleo> (2026-11-10)
fieldy: "make the default be the strongs number and not paleo hebrew that people wont be able to change on their keyboard".
Lexicon.jsx `rootHref(sn, paleo)`: All Roots rows and homograph rows keyed `_H###` link by number; a lexicon row with no number still
links `?root=<letters>`. Root.jsx: a `?root=` visit is replaced by `?sn=<its number>` (ref kept) as soon as the root resolves.
prerender.js '/roots': canonical = `/roots?sn=…` for either form. A NEW link to a root must use the number.
**Surfaces (same day, fieldy: "yes"): /surfaces?sn=H1&form=abay.** `form` = the surface's transliteration, lowercase a-z (server.js
`surfForms()` / `surfFormSlug`: getTranslit, non-letters -> "-"; two spellings of one number that read alike get -2, -3 in index order;
built once per nav index). `surfWordFromQuery` resolves form+sn (then form with no number, then any number) or the old ?word=<paleo>;
/api/surface-explorer/list, /surface (incl. prev/next) return `form`; /surface and /verses accept either. Root.jsx `surfParams(s)` writes
sn+form for the sidebar, prev/next and the first-surface redirect; a ?word= visit (old links, the "surf" badges in WordBlock / Parallel /
Root verse blocks, which only know the letters) is replaced by sn+form once it loads. Lexicon.jsx All Surfaces rows link sn+form.
Form logic unit-tested on a mock index; not run on the real server. Needs restart + frontend build.
NOT changed: /concordance?corpus=…&word=|lemma= (Greek / Ge'ez / Latin words — no Strong's number to key on), /search?q= (whatever was typed).

## "ECCLESIASTICUS / SIRACH" (canon 70), like "2 Esdras / 4 Ezra" (2026-11-10)
Renamed in server/book-order.json, server.js BOOK_NAMES, src/lib/books.js. The slug becomes `ecclesiasticus-sirach`;
each half of an "A / B" name also resolves (`sirach`, `ecclesiasticus`, `2-esdras`, `4-ezra`) — src/lib/bookSlug.js
buildBookSlugs + prerender.js addPartAliases (both slug maps) — so old ?book=sirach and /sirach/1/1 links keep working.
Left alone: the LXX/multi table (server.js ~13620) and the doc-hint regex /Sirach/ (matches either way).

## SAVE AS PDF / VERSE IMAGE (2026-11-04)
fieldy: "every verse, chapter, and book to download as PDF -- keeping same style of my main reader" + "download an image with the
entire verse in it -- presented nicely with a bldbible.com marker".
- **PDF = `/print?book=<slug>[&chapter=N[&verse=V | &verses=1-3,9]]`** (src/pages/PrintView.jsx/.css, links built by
  src/lib/readerExport.js `printHref`). It is the reader itself laid out for paper: /api/translate/book text, the reader's book-wide
  quote scan (parseQuoteMarks/sliceQuoteTree/renderQuoteTree, splitScriptureQuote/renderScriptureQuote — exported from Reader.jsx),
  headings, /headings.json superscriptions + acrostics, the saved typeface and gloss mode. "Save as PDF" = window.print() → real text.
  Papers Parchment/Night/White (tokens copied from Reader.css — keep in sync), S/M/L size, gloss mode. A <table> whose thead/tfoot
  repeat per printed page gives the margins + running head ("Genesis · BLD Bible") + foot ("bldbible.com") with `@page { margin: 0 }`
  so the paper colour runs to the edge. Verse numbers: absolute in the gutter of each block verse (no runtime measuring).
- **Image = src/lib/verseCard.js (canvas) + src/components/VerseImageDialog.jsx**: book name in spaced gold caps, big ch:v, verse with
  gold roots, rule + bldbible.com; text auto-sized to fit; Square/Portrait/Story/Wide, Night/Parchment, left/centred, gloss mode;
  Download PNG / Share (Web Share with file) / Copy. Its GLOSS_RE is a copy of Reader.jsx's — keep identical.
- Entry points: ⤓ button in the Reader bar (chapter, book, highlighted verses → PDF; image of a highlighted / ?verse= verse) and in the
  Detailed Verse page bar (image, verse/chapter/book PDF).
- Verified in Chromium against a mock API (screens, page.pdf in all papers, both cards). Not seen against the real server.
- **"Hebrew (English) verified and proofread"** (fieldy, same day: "if I mark this, then we show the tag -- no need for 100%
  across all languages anymore"): `translations.verified_at` (NULL = not marked), a checkbox beside the status select in
  Translate.jsx → `PUT /api/translate/verified` (owner-only like every write; touches only verified_at, so the provenance
  triggers never relabel the text). Served as `verified`/`verified_at` by /api/translate/verse and /chapter; /api/translate/marked
  and the prerender count a verified verse as translated. Gold 𐤌 (verse page, verse image) = verified OR Done; silver = in progress.
  Done still means Gloss Studio's 100%. studio-sync.mjs carries verified_at (key only when set, so older snapshots still match).
  The verse image, only for a marked verse: a gold sun (16 long/short rays) with a brown 𐤌 alone in the upper right
  corner, and under BLDBIBLE.COM a small sun + "Hand translated by MaAratz" (fieldy's wording, 2026-11-04).
  Card foot: a full-width separator, then BLDBIBLE.COM and "Hand translated…" (same size) centred whatever the text alignment.
  Every shape is framed (gold band + fine inner line, rounded); the separator carries a small diamond; 𐤀𐤕 (the BLD Bible mark)
  sits bottom-right just above the frame's inner line on every card; the corner sun is small (rays included ~84 px on 1080);
  the verse text was made ~10% larger (tighter gaps, line height 1.5, cap 74 px) — the verse is what should pop.
  Verse text is set heavier (English 600, roots 800 — verseCard TEXT_WEIGHT/ROOT_WEIGHT; the dialog imports Alegreya 600/800 +
  Ysabeau 800). The corner sun sits in the frame's upper right corner, mirroring 𐤀𐤕 at the bottom right (same insets from the inner line; 2026-11-08). A Font select in the image dialog
  and in the /print toolbar picks any TYPEFACES face right there (remembered per tool: verse-card-prefs / print-prefs `font`;
  starts from the reader's choice).

## "PSALM 23", THE BOOK "PSALMS" — SITEWIDE (2026-11-04)
fieldy: "lets clean up the Proverb(s) / Psalm(s) sitewide"; his choice: only Psalms turns singular in a reference, Proverbs stays
"Proverbs 28:9". `src/lib/bookName.js` `chapterName(name)` ('Psalms' → 'Psalm') is used wherever "<book> <chapter>[:verse]" is
written: formatRef (page titles), Reader/PrintView/VersePage/HebrewViewer/Parallel/Translate/GlossStudio/Root/Search/Concordance/
Progress/Passage/StrongsOverrides/DivineTitles/Precepts/ModelKit, models refs.js + seo.js, the verse image. Server copies:
prerender.js `chapterName` (every heading/title/description) and server.js passage labels. Hand-written refs in holyLand.js /
JerusalemView.jsx now say "Psalm 48" (both ref parsers alias 'psalm'). Book-level labels (pickers, book lists, title pages) keep "Psalms".
A NEW place that writes a reference must use chapterName.

## ROOT PAGE CARD — Strong's number first, bigger type, and a trading-card image (2026-11-05)
fieldy: "lexicon values bigger and bolder like the main navigator shows" / "strongs number as a component ... before Root" /
"a download feature here ... (imagine pokemon cards) ... two sides one with the card info summarized ... the other side with the
first verse usage including the paleo". Root.css: definition clamp(30-38px) 800 like the Lexicon list's gloss; chips 17-18px bold;
verse links 20px; labels 12px; everything a step up. RootCard opens with a "Strong's number" row (.rc-sn-big) + "⤓ Card image".
`src/lib/rootCard.js` (canvas, 1080x1512 = 5:7): FRONT = SN chip + occurrences, the root in an "art" window, transliteration,
definition, first usage / this context / numbers sharing the letters, BLDBIBLE.COM, 𐤀𐤕; BACK = the verse (first listed occurrence,
or the one open on the page): ref, English with roots gold and the hit pair boxed (Root.jsx englishHitTest), the Paleo word blocks
right-to-left in the page's own morpheme colours (read from morphColors.css: --mc on Night, the darker --mb on Parchment, same
data-alt rule as RootWordBlock), the hit word framed; BOTH = side by side in one image. `src/components/RootCardDialog.jsx`:
Side (Card / First usage / Both) / Which / Paper / Font, Download / Share / Copy (prefs: localStorage root-card-prefs).
The back is ALWAYS a first usage (fieldy, same day: "keep first root usage for all roots" / "i should know whats the first usage
of h2027"): the root's first usage (first_by_letters) and the first usage of EVERY number sharing the letters (homographs[].first),
each fetched as its verse when the dialog opens (apiTokens word blocks of that verse + apiTransVerse English; the hit = the tokens
carrying that number). The front lists each sharing number with its own "first <ref>", and this number's own first usage when it
differs from the root's. Same frame/foot as the verse images.
Verified in Chromium against a mock root API (Gen 4:8 data shaped like /api/root-explorer/verses). Not seen on the live server.
**"This verse" side (2026-11-19, fieldy: "generate a card for Gen 2:23 for Ayashah ... another tab with 'this verse'"):** the dialog's Side row is Card / First usage / This verse / Both. This verse = the hit open on the page (Root.jsx `thisVerse`, built from cardBackVerses' 'here' entry, else the first listed), drawn as the back with the label "Usage"; Both pairs the card with whichever verse side was picked last (prefs `bothVerse`). esbuild only.

## COMPOUND NAMES IN THE WORD BLOCKS: "𐤄𐤓-𐤀𐤋" / "Har-Al", never "Haraal" (2026-11-05)
fieldy (Ezekiel 43:15 H2025): "in the display for the reader, Id like the dash between the resh and aleph and 'Har-Al' instead
of 'Haraal'". server.js `hyphenateCompoundWords(words)`: a component whose Strong's is allowlisted in
lexicon/compound-hyphenation.json (non-skip, its `paleo` has a dash) AND whose letters are exactly that name gets the entry's
dashed Paleo and its `to` spelling (first letter keeps the component's case); `paleo_plain` keeps the undashed letters,
`compound: true`. Applied to every /api/tokens response (installCompoundHyphens wraps res.json, like the divine marks) and to the
root/surface explorer verse lists. Letters are never changed. The Root page's Root row and the card image show the compound's
dashed Paleo (anatomy.paleo), and the card front has a BUILT FROM line: Har (Mountain [H2022]) + Al (Alahayam [H410]).
Needs a server restart; unit-tested against the real allowlist (WaHa + 𐤄𐤓𐤀𐤋 → 𐤄𐤓-𐤀𐤋 / Har-Al; non-compounds untouched).
Lexicon page All Roots / All Surfaces (Lexicon.jsx `compoundOf`, from src/lib/nameForms.js hyphenEntry): an allowlisted compound
whose letters ARE the name shows 𐤄𐤓-𐤀𐤋 (Har-Al) instead of Haraal; links and filtering still use the plain letters.

## WHO WROTE EACH VERSION — translations.updated_by / translation_history.saved_by (2026-10-31)
fieldy: "i dont like how differing versions have the same timestamp -- I want to know which texts I clearly was the one who saved it".
Scripts snapshotted the version they replaced with datetime('now'), so one pipeline run stamped his text and the script's
output with the same second. `server/translation-provenance.cjs` (ONE copy): `ensureProvenance(db)` adds
translations.updated_by + translation_history.saved_by and two triggers — any write that changes text/rich_text/status
without setting updated_by itself (and any new row) is labelled 'pipeline'. `historyWriter(db)`: a script's history row
keeps the replaced version's OWN updated_at and author. 'you' is set by server.js saveVerseWithHistory (Save, Restore) and
the revert-to-original route, AFTER the write (second statement; the triggers only watch text/rich_text/status).
studio-sync carries updated_by between machines the same way (excluded from the merge comparison; tolerates an image
without the module). Translate.jsx History: "Saved by you" (green) / "Written by a script" (amber) / "Author not recorded"
(rows before 2026-10-31), times in local time to the second, plus the current version's author.
ANY new script that writes translations needs nothing — the trigger labels it; to snapshot, use PROV.historyWriter.
Tested on an in-memory DB (node:sqlite): Studio save -> you, second Studio save -> you, script -> pipeline + history keeps
"you" and his time, no-op write leaves the label, new seeded row -> pipeline. esbuild + node --check. Not run on the real DBs.
Old rows: in a group sharing one time, the LOWEST (oldest) row is the version that stood before that run.

## A VERSE HE SAVED IS HIS ALONE — no pipeline step rewrites it (2026-10-31)
fieldy, John 4:14 rewritten after his save ("LaMaqawar (a fountain) Mayam (of Water)" -> "HaMayam (the of Water) Mayam (Waters)"):
"I do not expect verses I touch to be modified without me being the one doing it". Cause: Rebake step 5 ran
`merge-modforms --saved` on prod at 21:11:55 UTC (and 20:52:51 before it); it bound his "Mayam" pair to the verse's other
𐤄𐤌𐤉𐤌 (the one his "KayaHaMayam" already holds) and gave the real 𐤌𐤉𐤌 a gloss of its own. SUPERSEDES "merge-modforms --saved
runs on every saved verse" (2026-10-22) and the --saved merge in render-all / rebake.sh — both REMOVED.
verify-reading-glosses --fix no longer writes a saved verse (stale labels, nested glosses, misconceptions): they are listed in
gloss-gate-review.txt, fatal only with --saved-fatal. A saved verse = status != 'none' OR rich_text != ''.
Still writing saved rows (asked fieldy): fix-name-forms (divine glosses, compound hyphens, renumbered spellings) and the
gate verify-name-forms that fails on them.

## "Alayaw (Sir him)": LEFTOVER ENGLISH NEVER CROSSES INTO THE WRONG WORD (2026-10-29)

fieldy, John 4:15: "this 'sir him' is something ive had to fix more than once, i want it fixed everywhere it may occur
-- should be 'to him'". Cause (modform-lib interlinear): the WEB's "Sir" (Hebrew Adoni) had no pair; the gap rule that
gives leftover English to the unnamed Hebrew word between two words SKIPPED names, and Adoni carries H136 (BHS: nmpr), so
"Sir" fell to the nearest pair — Alayaw "(to him)" — and the baseline cleanup dropped "to". Fixed in interlinear():
- `TITLE_SN` (H113, H136): a title is a word, not a name — gapWord may give it the leftover English, written as the
  verse has it (no woven "my": "Adanayay (Sir)").
- English after an OPENING quotation mark waits for the next word (its comma travels with it) instead of joining the
  word before the quote: "Alayaw (to him Now)" -> "Lak (Now, go)". An opener before gap English is that word's lead.
  A comma held for a later word is stripped if the words end up attached backwards (flushTo 'suf').
Tested on reconstructed verses (John 4:15 -> "Alayaw (to him), HaAyashah (woman) “Adanayay (Sir), Nathanah (give) …"),
five other shapes unchanged or better. Not run on the real corpus (the device shell was down). Applies on the next
`node render-all.mjs --surface` (machine rows); his saved verses keep their wording.

## EVIDENCE-JUDGED READINGS — NO INFERRED TAG IS SHOWN AS IF THE SOURCE CARRIED IT (2026-10-29)

fieldy, after a day of per-word fixes (cubits/true, El, tzarikh/adversary): "we were supposed to harden so i dont
advertise tokens that arent there -- lets stop trying to hot fix and get a real solution". His choices: switch
automatically where the verse's English names another reading (with a report); MARK, don't hide, what the English
doesn't confirm (every Strong's stays visible and clickable — his 2026-10-14 rule).
**Why.** ~743k NT/Apocrypha Strong's are inferred from SPELLING (the HEB edition has no tags). Measured against each
verse's original English: 23.7% confirmed, 31.5% function words the English can't judge, 4.9% names, 2.7% no English,
**2.1% (15.6k) contradicted** (the English names another reading of the same spelling), **11.9% frequency guesses**
between homographs, 23.2% a sole reading the English never names.
- **`server/heb-evidence.cjs` (ONE copy)** — the English PROFILE of a Strong's = the WEB's own tagged OT English
  (web-strongs.jsonl, stems in >= 12% of its segments, run through his name map so "Lord"/"God" also count as
  "Adanay"/"Alahayam") + his lexicon/homograph gloss for its root + the app's own transliteration of it (from the readings
  the OT alignment built); kjv_def only for a number the WEB never uses. No learned table. Judged vs its BASE RATE over
  3,000 NT/Apocrypha verses. Stems: stemWord, trailing e dropped, 5 letters ("scribes"/"scribe", "faith"/"faithful").
  `judge(chosen, candidates, verseStems, spellingAgree)`:
  english | function (base >= 0.25, or the profile predicts its own OT tags < 50% — particles) | name | no-english |
  guess | unconfirmed, and `switchTo` = a non-name, judgeable candidate the verse names while not naming the chosen one,
  not a near-twin (profiles share >= 50%: shatah/shetah, qedem/qodam), AND whose spelling-level lift is >= 0.3 and >= 0.3
  above the chosen reading's (one verse alone is a coincidence) — OR the spelling is a TRUE HOMOGRAPH (both readings
  lift >= 0.2 over its verses) and the verse's own English decides. Added the same evening, fieldy, John 4:26 𐤄𐤌𐤃𐤁𐤓
  ha-medabber "the one who speaks" left as ha-midbar H4057 "wilderness" (badge "?H4057"): the margin test can never pass
  for a spelling whose two readings both genuinely occur. Not yet re-measured.
- **heb-align.js** (`evidence` option): every word no hand entry / pin covers is judged; a switch goes through the
  context-reading path (aligned reading -> BHS token of the same spelling -> root-built), so it can never invent a
  reading. Candidates = aligned readings' SNs + BHS tokens of the spelling (`bhsSpellIndex`, loaded once) + root-strip
  candidates (`rsCands(w, true)`), computed lazily. Every switch is in heb-context-switches.txt with `hand`/`auto`;
  `switchedKeys` returned. Then every NT/Apocrypha occurrence gets `evidence` (hand = his entry or pin).
- **surface-index.db `surface_occurrences.evidence`** (build-surface-index.js; '' for BHS; `--no-evidence` turns it off;
  build log "evidence: N readings switched …; english …, function …, guess …"). server.js `SURF_HAS_EVIDENCE`, SURF_ROWS
  selects it, `sourceTokens[].evidence`; a location override marks 'hand'.
- **Badges**: src/lib/snBadges.js `UNCONFIRMED` / `snEvidence` / `snTitle` + snBadges.css — guess/unconfirmed draw
  dashed, italic, with "?" and a tooltip saying why (WordBlock.jsx groups, Parallel.jsx SnBadges). Still a link.
- Hand entries (heb-context-readings.json, heb-occurrence-overrides.json) stay as overrides and always win. Function
  words are never judged, so El/"to" (𐤀𐤋) still needs his pins.
- **Measured (Matthew-Acts, probe on a /tmp copy):** 663 auto switches; a random 30 read ~26 right ("the good shepherd",
  "my sister", "cast a hook", "whoever I kiss", "the strangers", "pay them their wages"), ~2 wrong. Not yet run on the
  whole corpus, not seen in a browser. Run: `node build-surface-index.js`, `node render-all.mjs --surface`, Rebake,
  deploy (server.js + frontend changed). Read the build's evidence line and review heb-context-switches.txt `auto` rows.

## ROOT/SURFACE VERSE CARDS READ THE ENGLISH OF THE VERSE THEY SHOW (2026-11-18)
fieldy, /roots?sn=H781 Exodus 22:16: the English was 22:15's ("Am-Bailayaw … Imaw") over 22:16's Hebrew ("the hebrew texts dont
line up"). server.js bhsVersePage looked translation.db up with the tokens' MASORETIC numbers (MT 22:15) — but translation.db is keyed
by the SITE number (English 22:16). It now maps through bhsToDisplayRef first (not for forceSource 'HEB'). Every chapter that numbers
differently (the 22 books in eng-versification.cjs) was off by the same shift on the Roots, Surfaces and Gloss Studio root-verse cards.
node --check only; needs a restart.

## LINK CHAPTER — Auto-Link every verse of a chapter in one click (2026-11-18)
fieldy: "link for all verses in a chapter in one click ... all languages or default (hebrew), or a single one" / "no need for
previews, just write through is fine, I will address issues as they arise". Translate.jsx Word Links bar: "¶ Link Chapter ▾" ->
Hebrew / All languages / <current> only. Runs runAutoLinkForVerse (same matcher + writes as Link This Language) on every verse,
saving as it goes; the button shows "Linking… n/N"; one toast at the end (links made, verses touched, first error).
fetchLangTokensAndLinks takes a per-run chapter-token cache. esbuild only; not seen in a browser.

## OTHER ENGLISH VERSIONS IN TRANSLATION STUDIO — OWNER ONLY (2026-10-29)

fieldy: "a few english versions for verification -- all hidden from users ... every version better say the same
things in general because it is translating from a source that they did not create. I dont want my text to be in the
category of those that mistranslate" / "in translation studio i can see whats written in the different versions -- eg
KJV, NKJV, NLV".
- **Data `server/versions.db`** (gitignored; on the volume like precepts.db; entrypoint.sh DB_FILES includes it), built by
  `scripts/build-compare-versions.py <scrollmapper bible_databases formats/json dir>`: PUBLIC-DOMAIN only — KJV 1769
  (+Apocrypha, KJVA), ASV, YLT, Darby, DRC (Douay-Rheims Challoner), JPS 1917 (this edition writes "HaShem"/"G-d"), BBE,
  BSB (public domain 2023). Keyed (canon_id, chapter, verse) in KJV/WEB numbering. Chapters numbered unlike KJV, and all of
  DRC/JPS, are ALIGNED verse by verse to the KJV text (content-word Jaccard; same chapter ±4 or the whole neighbouring
  chapter; runs of 1-3 verses — Ps 51:1 = Heb 51:1-3, Mal 4:1 = Heb 3:19); below 0.18 (DRC Apocrypha 0.30) the verse is
  left out rather than shown under the wrong number. DRC Tobit/Judith left out (Vulgate form, verses do not pair).
  Source gaps: 19 blank JPS verses (Mal 3:19-24 = KJV 4:1-6 …).
- **NKJV / NLV are copyrighted: never stored.** The panel links them on BibleGateway (canon <= 66 only).
- **Route** `GET /api/admin/compare-versions?book=&chapter=&verse=` (server.js, before PRECEPTS): behind the /api/admin
  guard and its own isAdminRequest check (404 for anyone else; open on a server with no ADMIN_KEY), `Cache-Control:
  private, no-store`, `X-Robots-Tag: noindex`; each version carries `covers` (has this book at all). Nothing public reads
  versions.db — no page, prerender, sitemap, search. Keep it that way. **SUPERSEDED 2026-11-18** (fieldy: "include the other translations of the verse (for all users) -- make them available before the precepts"): the Detailed Verse page (VersePage.jsx) shows them to everyone via the public, cacheable `GET /api/versions` (same handler, sendCompareVersions; noindex; still no prerender/sitemap/search) — `<CompareVersions everyone title="Other translations">` right before Precepts.
- **Panel** `src/components/CompareVersions.jsx/.css`, in Translate.jsx between the translation box and the word links;
  renders nothing unless /admin/session says owner (or no key configured); collapsible (localStorage `tr-compare-open`).
- Verified: harness of the real route block on the real versions.db (owner 200 with all 8, visitor 404, bad input 400,
  Sirach covers KJV+DRC only), esbuild + full vite build. Not seen in a browser.
- **Also on the Root page** (2026-11-18, fieldy: "as admin, I want to also see the other translations ... for the same verse under the hebrew"): Root.jsx renders the same `<CompareVersions>` under the selected hit's word blocks (owner only; its label style is now repeated in CompareVersions.css so it does not depend on Translate.css). Open/closed state shared with the Studio (`tr-compare-open`).
- Deploy: `DB=versions.db bash scripts/sync-corpus-to-prod.sh versions`, then the normal deploy (server.js, entrypoint.sh,
  frontend changed).

## NT/APOCRYPHA TOKEN AUDIT — context readings now judged by the ORIGINAL English (2026-10-29)

fieldy, John 4:23 𐤄𐤀𐤌𐤕𐤉𐤌 "the true (worshipers)" read H520 "cubits": "go through my tokens so I dont confuse genuine
issues with something I need to work around in my translations -- my tokens must be sound and consistent".
Three resolver flaws fixed in heb-align.js (context-reading block), measured with buildHebSurfaces on a /tmp copy:
1. **Witness = text_src for EVERY entry** (was rendered text unless `"witness": "src"`). The rendered text carries the
   gloss of the reading under question, so it vouched for itself: 𐤃𐤅𐤌𐤄 stayed H1745 "silence" in 26 "is like" verses
   (Matt 13:24 …) because the render said "Dawamah (silence)". `"witness": "rendered"` opts an entry out. 239 tokens fixed
   (𐤀𐤁𐤋 aval "but" 124, 𐤋𐤁𐤍 Laban 49, 𐤊𐤁𐤓 kvar "already" 22 …).
2. **englishOnly()**: text_src of Josephus 217-220, 2 Esdras 139 and the Works Library 200-216 (15,800 verses) is an
   earlier render ("achar (next) yawam (day)") — corpus.db has no clean English for them (the 2026-09-21 backup has the
   same pairs). The witness keeps only the English of each "word (gloss)" pair. Same in audit-heb-vs-english.py.
3. **A target no aligned reading carries comes from the BHS token of the same spelling** (`bhsTokenFor`, tag
   nt_context_bhs; build log "N taken from the BHS token of the same spelling"). 69 entries had never applied (𐤔𐤃𐤉𐤌
   demons, 𐤌𐤀𐤌𐤉𐤍 believer, 𐤌𐤅𐤏𐤑𐤕 …) because the HEB edition's OT never aligned the word. Guard: prefix chips must open
   the word and suffix chips close it (a BHS prs= tag rebuilt 𐤀𐤌𐤔𐤊 as 𐤀𐤌𐤔𐤊𐤌 — retried with prs=absent); the root
   may restore letters (no-eliding). 1 miss left (𐤄𐤔𐤕𐤇𐤅𐤄).
Data: heb-context-readings.json +220 high-confidence (audit --write --min-occ 1) +74 review-tier rows checked by hand
(`"reviewed"`); NOT added: 𐤄𐤍 (Aramaic H2006), 𐤌𐤃𐤉𐤍𐤉𐤌 (Acts 24:5 "strife" is right), 𐤆𐤊𐤓𐤉𐤌, 𐤂𐤃𐤋𐤕𐤉. Hand entries
𐤄𐤀𐤌𐤕𐤉𐤌/𐤀𐤌𐤕𐤉𐤌 -> H571 (John 4:23, Rev 21:5, 22:6; Josephus Ant 3:139 keeps cubits).
heb-occurrence-overrides.json: 𐤀𐤋 -> H410 El at 58 occurrences — John 4:23 (𐤏𐤁𐤃𐤉 𐤀𐤋 𐤄𐤀𐤌𐤕𐤉𐤌), every NT/Apocrypha
𐤀𐤋 𐤏𐤋𐤉𐤅𐤍 El Elyon / 𐤀𐤋 𐤔𐤃𐤉 El Shaddai / 𐤀𐤋 𐤇𐤉 El Chai / 𐤀𐤋 𐤒𐤍𐤀, Baruch 4's "Everlasting" 𐤀𐤋 𐤏𐤅𐤋𐤌, Wis 9:1,
John 17:3 (BHS tags these H410 in the OT; the HEB edition had H413 "to"). Left: 𐤀𐤋 𐤀𐤋𐤄𐤉𐤌 / 𐤀𐤋 𐤉𐤔𐤓𐤀𐤋 ("to"),
2 Enoch 65:6 "into the great aeon", ambiguous 𐤓𐤇𐤅𐤌/𐤀𐤌𐤕/𐤄𐤊𐤁𐤅𐤃/𐤄𐤇𐤉 rows.
4. **Root-built fallback** (same day, John 4:24 𐤑𐤓𐤉𐤊𐤉𐤌 tzrikhim "must" read "Tzarayakayam (your oppressor)" H6862):
   when neither an aligned reading nor a BHS token carries the target, the word is built from the Strong's ROOT as root
   strip builds it (`rsCands(w, true)` — the internal-𐤅/𐤉 candidates included for the named Strong's; or the whole word
   = root + matres), tag nt_context_root, log "N built from the Strong's root". 21 hand entries (𐤑𐤓𐤉𐤊 𐤑𐤓𐤉𐤊𐤉𐤌 𐤄𐤑𐤓𐤊
   𐤋𐤑𐤓𐤊 𐤑𐤓𐤊𐤉𐤅 …) -> H6878 tzorekh "need" (2 Chr 2:15), vetoed where the original English speaks of an adversary/
   distress: probe 182 switch, 3 stay H6862. Known: 𐤑𐤓𐤉𐤊𐤄 (fem. "must") shows its 𐤄 as [Toward]; H6878 has no gloss in
   his lexicon yet (chip shows the 𐤑𐤓𐤊 placeholder).
Probe total vs the 2026-10-29 index: ~1,760 NT/Apocrypha tokens change Strong's (+182 for the 𐤑𐤓𐤊 family). server/heb-english-audit.txt
regenerated (B list = readings that never match their English with nothing better on offer — a review list).
NOT run on the real DBs: `cd server && node build-surface-index.js`, `node render-all.mjs --surface`, restart, Rebake.
Probe recipe (device sandbox, ~65 s): copy corpus.db to /tmp, better-sqlite3 -> node:sqlite shim via --require,
`PALEO_PARSE_ONLY=1` parseToken, `buildHebSurfaces({src, parseToken, ntMin:40, contextReadings, englishOf,
englishSrcOf, occurrenceOverrides})`.

## MODEL READING PACE + WHEEL SPEED CONTROL (added 2026-10-29)

fieldy: "re-calculate … a good speed (based on the # of words in the gloss + slight overhead for the transliteration) …
flow naturally for non-stop reading … speed controller … hovering it and using my scroll wheel … ± .1".
All in src/components/ModelKit.jsx (every model: Statue, ModelPage models, NationsGlobe):
- `holdFor(u)` = a reader's time at 1×: plain word READ_PLAIN 230 ms (+18/letter past 7); a "Word (gloss)" pair
  READ_TRANSLIT 330 ms (+18/letter past 8, max 520) + READ_WORD 250 ms per gloss word ("after/following" = 2) + a pause
  (comma 160, ; : — 240, . ! ? 380). Gen 10:1 = 9.7 s (was 14.9 s with the flat 1.24 s per glossed word).
- CanvasSubtitles: the pane runs at `factor = span / need` BOTH ways (was slower-only, ≤1), capped at FACTOR_MAX 2.5, so a
  pane lasts exactly its words' reading time — no blank stretch after the last word. usePlayer applies factor whenever ≠ 1.
- `SpeedControl` replaced the three speed <select>s: 0.1×–4.0× in 0.1 steps; hover + wheel (a notch = 0.1, touchpad deltas
  add up per 40 px, wheel up = faster, page doesn't scroll), − / + buttons, arrow keys, double-click = 1×. Remembered in
  localStorage `model-speed`. kit.js SPEEDS is no longer read by the pages.
Tune the pace by changing the READ_* / PAUSE_* constants only. Verified: esbuild compiles all four files; not run in a browser.

## WORLDLY ALLOTMENTS on the Holy Land map — today's lines (added 2026-10-28)

fieldy: "as a toggle under 'allotments' I want 'worldly allotments' and have geographical outlines of the different
modern peoples in the land including well known places like 'gaza strip' / places with conflicts".
⚙ → Allotments → "Worldly allotments" (`?worldly=1`). Data `src/lib/models/worldly.json` is BAKED by
`scripts/build-worldly-allotments.py` from Natural Earth 1:10m (map units + disputed areas, public domain, de facto
lines): Israel (Green Line), West Bank, East Jerusalem (+ the 1949-67 no man's land and Mount Scopus), Latrun salient,
Gaza Strip, Golan Heights, UNDOF buffer zone, Shebaa Farms, Lebanon, Syria, Jordan, Egypt (Sinai), Saudi Arabia, Iraq
(clipped to the Levant). Each entry: kind (state/territory solid line, disputed dashed, buffer dotted), colour, a
neutral `status` (who administers / who claims) and a dated `note` — re-check the notes when events move (written
2026-10-28: Gaza ceasefire since Oct 2025, Assad fell Dec 2024). Tap an area = `selectRegion('worldly', …)` (its card,
the cities inside, Joshua/Ezekiel at the tapped spot); "This spot" shows a "Today" row. The older purple nations
outline (Israel/West Bank/Gaza as one land) is untouched. Labels: kind 'wl' in fitRegionLabels (min 9 px once the
area is 14 px across). Verified with a vite build + Playwright (phone 390x844).

## THE NATIONS OF GENESIS — globe page /models/nations (added 2026-10-28)

fieldy: "a world map/globe with the full allotments from genesis"; chose a new page, a full partition, and every
genealogy as a view ("its the same earth at different times, they can be views"): Genesis 10, 11, 25, 36.
- Source: `scripts/nations-source.json` (edit this) — each entry has its Strong's number (the Paleo name comes from
  server/strongs-hebrew-paleo.json, read off the BHS tokens of Gen 10/11/25/36 — NO name typed by hand; the page shows
  translitOf(paleo)), parent, English, verses, and where a place has been proposed lon/lat + cert (known | probable |
  uncertain) + `place` (plain English — no hand-made transliterations). No proposed place = listed, no land.
- Bake: `python scripts/build-nations.py ne_50m_land.geojson ne_50m_lakes.geojson` → src/lib/models/nations.json
  (entries + paleo + family colour by line, a Voronoi-around-each-place partition clipped to land inside each view's
  frame, globe land with the big lakes removed). Gen 11 is a lineage + the road Ur → Haran → Shechem, not a partition.
- THE STORY (fieldy: "read the story (my translated scriptures) similar to how the interacted models do … animated … and
  interactive"): `stories` in nations-source.json — a pane per verse (group): caption `{{ref}}` (LIVE text, never a copy),
  CanvasTitle = the names it introduces, CanvasSubtitles word by word, ModelKit's usePlayer/Caption/PaceSelect; `show`
  lands rise at their pane and stay (feature prop `at`, setFilter), gold rim on the pane's own; camera fitBounds to
  `focus` (ids | frame | family:x | parent:x | stop:n); Genesis 11's road drawn by the clock in 11:31 and 12:4–6;
  dragging the globe pauses; before the first play or after "Show all lands" every land shows.
- Page: src/pages/NationsGlobe.jsx/.css (MapLibre globe projection, `?view=gen10|gen11|gen25|gen36&n=<id>`), listed in
  Models.jsx (thumb public/model-thumbs/nations.jpg), SEO in server/seo/models-seo.json.

## COMMUNITIES = WHERE THEY LIVE TODAY, ORIGINS IN THE CARD (2026-10-28, later the same day)

fieldy: "the communities I want marked relative to todays populations, where they originate from should be in their info
that I can get when i expand details"; "checking communities should bring up a list … and snap to their location"; and
"dont mark" the African Hebrew Israelites ("i hold that this group is a part of the allotment map of ezekiel and since its
not fulfilled yet and there is no established territory where they are subject to their own laws") — REMOVED, keep it so.
Toggle "Communities (where they live today)" → a pick list under it (`.hl-comm-list`, selectCity → zoom 9). Entries in
`COMMUNITIES`: Ashkenazim (emph), Sephardim, Mizrahim, Teimanim, Beta Israel, Palestinians (West Bank, Gaza), Arab citizens,
Bedouin, Druze, Circassians, Samaritans, Armenians, Arameans — each at a centre of where it lives now, with `selfMeans`,
`note` (today), `origin` (prose, in a <details> "Where they come from") and `from` [[lon,lat,label]] → dashed lines
(`communityRoutes(c)`) + origin markers while its card is open, and "Show the way here on the map" frames them all.

**Names — FINAL (fieldy, after a Paleo pass: "nah scrap trying to paleo-ize and just use everyones modern names pronounced
in english"):** communities show their MODERN ENGLISH names only (`label`: Ashkenazim, Sephardim, Mizrahim, Yemenite Jews,
Beta Israel, Palestinians, Arab Israelis, Bedouin, Druze, Circassians, Samaritans, Armenians, Arameans), no Paleo, and
their card text is plain English (no withNames there). This is the one place on the site where the English name leads.
Holy Portion inset: hidden as soon as any non-prince plot label is on the map (not only past INSET_HIDE_PX).

## PEOPLES IN THE LAND (replaced the diaspora Communities, 2026-10-28)## PEOPLES IN THE LAND (replaced the diaspora Communities, 2026-10-28)

fieldy: "im unsure how these people groups are relevant to the main map I render, I want to know which peoples are in the
land and what they proudly claim themselves to be". The ⚙ toggle is now "Peoples in the land" (`?communities=1`, data
still `COMMUNITIES` in holyLand.js): Jews (Yehudim, Paleo), Palestinians of the West Bank and of Gaza (Filastiniyyun),
Arab citizens of Israel, Negev Bedouin (Badw), Druze (al-Muwahhidun), Circassians (Adyghe), Samaritans (Shamerim, Paleo),
Armenians (Hay), Arameans (Aramaye), African Hebrew Israelites (Dimona) — each placed where it lives, `self` = its own
name (Paleo + transliteration when Hebrew, else romanized), `selfMeans`, a plain note, no population figures. The
diaspora markers and the Rhineland → Poland line are gone (COMMUNITY_ROUTES empty). The section below is history.

## COMMUNITIES layer on the Holy Land map + world land in the built-in base map (added 2026-10-28)

fieldy: "start with introducing communities into the map emphasizing ashkenazi jews". ⚙ → Places → Communities
(`?communities=1`), data `COMMUNITIES` in src/lib/models/holyLand.js: each Jewish diaspora community placed in the land
whose BIBLICAL name it carries (Ashakanaz → Rhineland and Poland-Lithuania, emphasized: larger ringed marker, always
labelled, dashed migration line; Tzarapath France; Saparad Spain; Babal, Paras, Thayaman (Yemen), Kawash (Ethiopia),
Yawan (Greece), Hadaw (India)). Cards: group, the verses where scripture names the land itself (none for Tzarapath, Saparad, Thayaman),
a note with NAMES AND PLACES ONLY — fieldy, same day: "I do not agree that this fulfills Obadiah 1:20, just remove all
'prophecy fulfillment' and give names and locations of the peoples" (no Obadiah, Isaiah 11:11, etc.). Also searchable and listed in the Cities tab. Notes stay factual — fieldy asked for the map to state
that today's inhabitants descend from Japheth rather than Shem; Claude declined to state that as fact (the name follows
the land of settlement, not descent; genetic studies show substantial Levantine ancestry) and offered to add his reading
labelled as his. Next step is his call.
Base map: `src/lib/models/world-land.json` (scripts/build-world-land.py, Natural Earth 1:50m) draws land OUTSIDE
levant-base.json's box (Europe, India…) and over two "covers" inside it (north of 42.7°N, and the Caucasus east of 40°E)
where the 1:10m extract's ring is broken (a sea-coloured wedge east of the Sea of Azov). The coast line skips cut edges.

## SAVED VERSES IN EXACT HEBREW ORDER, EVERY ENGLISH WORD IN A GLOSS (added 2026-10-22)

fieldy, Lev 24:11 (his saved verse, in_progress): "this is too much english not in glosses. I now want to have the
exact hebrew order and all and i will make the glosses work — the stray 'of, was, etc' should not be standalone
english words but appropriately contextually correctly consumed into a gloss". SUPERSEDES "a verse he rewrote /
formatted / linked / marked in_progress or done keeps his order" (2026-10-03).
**merge-modforms --saved** now runs `interlinear(…, { maxResidue: 99, saved: true })` on every saved verse from Gen 3
(Gen 1–2 untouched; `--keep-saved-order` turns it off): every Hebrew word in order; a word his English never named
shows his lexicon/homograph gloss (`savedGloss`, else chip, else paleo placeholder); NOTHING of his is dropped —
each English word goes into a gloss: "of" with the word BEFORE it (construct: "WaSham (And the name of) Amaw (his
mother was)"); English standing between two words with an unnamed Hebrew word between them goes to that word — the
one whose gloss it names ("afterwards" -> WaAcharay "after"), forced only when exactly one candidate; a verse-opening
aside ("And indeed,") to the unnamed word it names (WaGam); the rest to the word after it / its clause. A pair
written with other proclitics ("HaSham" for the verse's WaSham), a ≥80%-alike spelling ("dabarathay" /
Dabarahathay) or Paleo letters ("𐤀𐤕 (…)") is that Hebrew word, shown as its token form ("athaw" -> "Athaw").
Saved mode: a leading "but" stays (it carries the 𐤅: no "And but"), only ADJACENT repeats are trimmed. A sentence's
end mark (. ; : ? !) closes the last of its words in Hebrew order; an opening quote goes to an unnamed word right
before the quotation; an apostrophe inside a word ("Yahawah’s") is not a quotation mark. History row first; links
follow their words (`reorderMap`: same word nearest relative position, else the form holding it); `<div>`-only rich
text is re-wrapped around the new text. Dry run on his translation.db: 109 of 124 saved verses (Gen 3+) reordered,
0 English words lost (one doubled "the" trimmed, Ps 91:9), 0 lowercase English outside a gloss, 23 of them carry
his own links. Lev 24:11 -> "WaYaNaqab (And blasphemed / cursed) Ban (the son of) HaAyashah (the woman)
HaYasharaalayath (the Israelite) Ath (the entirety of) HaSham (The Name) WaYaQalal (and he cursed it). WaYaBawayaaw
(And then brought) Athaw (the entirety of his words) Al (to) Mashah (Moses). WaSham (And the name of) Amaw (his mother
was) Shalamayath (), Banath (daughter of) Dabaray (Debri) LaMatah (of the tribe) Dan ()."
Runs in render-all (after reseed) and Rebake step 5 on prod.

## A ROOT CHIP HOLDS THE STRONG'S ROOT: prefix / stem letters become chips, both editions (added 2026-10-22)

fieldy, on the ~1,400 occurrences left after the fallback peel: "yes they need to be fixed -- these are things that
should already be established as my baseline". **`server/stem-split.cjs` (`makeSplitter`)**, called by
build-surface-index.js right before `fixBareChipTranslits` on BHS (surfaceMap) AND HEB (hebResult) surfaces. A root
chip whose letters start BEFORE the Strong's root (lexicon/strongs-roots.json; the rest must still spell it, ≤4
leading letters) has those letters moved into chips with the FLAT_PREFIX labels:
- proclitics — HEB fallback readings only (not BHS, not tiers exact/plene/reconstructed, nothing split yet):
  𐤅 [And], 𐤔 [who] (also after a preposition: Mishnaic 𐤊𐤔 / 𐤌𐤔), 𐤁 in / 𐤋 to/towards / 𐤊 as / 𐤌 from (𐤌 right
  before a verb root is its participle instead), 𐤄 [The] on a noun/participle;
- verb prefixes / stems (pos verb or a "to …" Strong's): 𐤄𐤕 𐤀𐤕 [Reflexive]; 𐤉 𐤕 𐤀 𐤍 [He/it] [She/it] [I] [We]
  (imperfect-type vt, or no morphology), then a following 𐤕 [Reflexive] (infixed); 𐤌 [One who] (+𐤕); 𐤄 [Causing]
  (+𐤍 [We] — Nifal infinitive 𐤄𐤍); 𐤍 [We] (Nifal); after an existing prefix chip: 𐤕 [Reflexive] when the stem is
  hit/htpo/… (or HEB with no morphology), 𐤄 [Causing] when hif/haf.
- STAYS with the root: a vowel letter after the prefix (𐤀|𐤉𐤕𐤌𐤌, Hophal 𐤄|𐤅𐤇𐤃𐤃, 𐤉|𐤉𐤔𐤕𐤄), a noun's own spelling,
  names, Shaphel 𐤔, anything unrecognised; and — where no morphology vouches for the form — a chip whose opening
  letters spell ANOTHER non-name Strong's root (probable wrong tag upstream, listed in server/stem-split-mistags.txt).
New chips copy translit/colour from the index's most common chip of that kind; the root chip's translit is blanked
and re-spelled by fixBareChipTranslits (which now also spells a blank LAST chip). Letters never change: measured on
the current index — 593 surfaces / ~840 occurrences split, 0 words whose letters changed, 48 left whole as mis-tag
suspects (𐤌𐤔𐤇𐤉𐤕 H7843 = H4889 "destroyer", 𐤌𐤉𐤍𐤒𐤕 …). Top patterns: HEB 𐤅 [And] 194, 𐤅+𐤉 86, 𐤕 [Reflexive]
79 (Hitpolel 𐤉|𐤕|𐤁𐤅𐤔𐤔), 𐤅+𐤕 64, BHS 𐤀|𐤕|𐤒𐤅𐤈𐤈 38, 𐤄𐤏𐤋𐤕𐤅 [Causing] 26, BHS 𐤌𐤂𐤉𐤇𐤍 [One who], 𐤄𐤁𐤅𐤆 [Causing].
Known imperfect: 𐤊𐤓𐤎𐤌 (H7450, really H3765 kirsem) still splits 𐤊 [as] — 6 occurrences, a wrong tag.
Run: `node build-surface-index.js` (log line "stem letters: …"), `node render-all.mjs --surface`, restart, Rebake.

## PROCLITICS GLUED INTO A FALLBACK ROOT CHIP: "Wahathaqayapayam" -> "WaHaThaqayapayam" (added 2026-10-22)

fieldy, Revelation 6:15 𐤅𐤄𐤕𐤒𐤉𐤐𐤉𐤌 (H8630, root 𐤕𐤒𐤐 Thaqap): "I expect WaHaThaqayapayam as the word rendered".
Cause: tier `nt_tokens_nt_fallback` (heb-align.js, both paths) took the tokens_nt row's parse whole — ONE root
chip 𐤅𐤄𐤕𐤒𐤉𐤐, so formOf/transliterateBlock had no morpheme boundary to capitalise. **heb-align
`peelGluedProclitics(comp)`** (fallback tiers only): letters before the Strong's root's first letter
(lexicon/strongs-roots.json), ≤3, all proclitics in Hebrew order (𐤅, 𐤔, one of 𐤌𐤁𐤋𐤊, 𐤄), the rest still
spelling the root -> each becomes the chip the OT gives that letter (PROC_COMPS); the root chip keeps the rest with
a blank translit that build-surface-index `fixBareChipTranslits` now spells even when it is the word's last chip.
Never a name (mod-nmpr / pos nmpr). A verb's 𐤄 after a preposition is its infinitive's stem letter and stays with
the root (𐤁𐤄𐤈𐤁𐤋 -> [in] + 𐤄𐤈𐤁𐤋). Logged as "fallback readings: N root chips had glued proclitics peeled".
Measured on the current index: 459 HEB occurrences peeled (𐤅 170, 𐤄 98, 𐤋 53, 𐤁 43 …).
NOT touched, listed for later: 648 fallback occurrences whose leading letters are verb preformatives / stem
letters (𐤀𐤍𐤒𐤄 1cs, 𐤄𐤕 hitpael …) and ~870 OT-derived root chips that hold a stem letter (Niphal-infinitive 𐤄
𐤄𐤁𐤍𐤕, participle 𐤌 𐤌𐤂𐤉𐤇𐤍) — those want stem/preformative chips, not and/the.
**Capitalisation carries a dropped inner word** (fieldy: "'AHayah (I come to pass)' — lets make letter
capitalization the differentiator"): unnest() shape 2, when the inner word is the root at the END of the outer
word ("Ahayah (I hayah (come to pass))"), recases the outer at that boundary -> "AHayah (I come to pass)".
Run: `node build-surface-index.js`, `node render-all.mjs --surface`, restart, Rebake.

## NO GLOSS INSIDE A GLOSS (added 2026-10-22)

fieldy: "lets clean up the double nesting -- that stemmed from a previous design decision thats not necessary granted
the direction of my reader -- we can show english glosses instead of doubling the hebrew transliteration".
Measured: 271 corpus.db ENG + 274 translation.db rows (3 of them his saved verses: Exod 3:14, Ezek 43:15, Matt 5:1).
**modform-lib `unnest(text, origEnglish)`** (+ `hasNested`, `loadOrigEnglish(cdb, dir)` = text_src for canon 40+,
web-strongs.jsonl for the OT by `verses.code`):
1. the WEB's own "(" / ")" that the Hebrew-order pass carried around as punctuation and split apart ("Yaiqab
   (Jacob)): … (Matzarayam (…") — any bracket not right after a word, a ")" with nothing open, a "(" never
   closed — is dropped (`dropStrayBrackets`; indices are UTF-16 units: paleo letters are 2);
2. a group holding another, whose words match one of the WEB's parentheses or that follows another gloss, is the
   WEB's aside: its brackets go, each Hebrew word inside keeps its own gloss ("HaIyar (the city) HaGadawalah
   (between the great)", "Yahawah ThaYawashayainaw (don't save us) …");
3. otherwise it is a gloss holding a Hebrew word: the inner word shows its English only, the outer word is not
   repeated — "Thamayamam (complete / whole blemish)", "Ahayah (I come to pass)", "Yashar-Al (Israel)".
**Also (2026-10-22, render-all step 9 failed on Ezra 1:3):** a ONE-WORD or EMPTY bracket group that does not follow a word
— the WEB aside "(he is God)" left after Hebrew ordering as "Hawaa (…) (Alahayam)", or "()," at a verse start — counts as
stray (`hasNested`): its brackets go, so the word stands bare and fix-name-forms gives it "(God)". An English aside
("(I speak as one beside himself.)") is prose and stays. ~83 rows, mostly 1 Enoch's editorial "(and)" / "(which)".
merge-modforms --saved runs unnest too (before fix-name-forms; the gate's step-8 repair came after the name rule).
Wired: merge-modforms --corpus (every machine verse, after interlinear); verify-reading-glosses `stale()` FAILS a
nested gloss from Gen 3 on and `--fix` (render-all, rebake, deploy) repairs it via `freshen(text, key)` — his saved
verses get a translation_history row first (link indices are not remapped; 3 verses).
Verified on the real DBs (node:sqlite shim): 545 rows -> 0 still nested; every result's letters are an in-order
subset of the original (only brackets and a doubled outer word removed); merge-modforms --dry on the 271 corpus
verses -> 0 nested. NOT written to the real DBs: `cd server && node render-all.mjs --surface` (the OT baseline
from the earlier change is already in corpus.db), restart, Rebake.

## THE BASELINE GLOSS IS THE WORD'S OWN ENGLISH + ITS CHIPS (added 2026-10-22)

fieldy, Exodus 20:5 "ThaThaShachawah (you shall not bow yourself down to them) … WaLaa (And nOT) ThaIbadam (nor
serve them them for I your),,": "clean up the baseline translations to not try so much context, it should use only
the words and modifications that exist … ThaThaShachawah (you [reflexive] bow), ThaIbadam (you serve them), WaLaa
(And not) … my baseline can be improved so its ready for me to apply my modifications within the parens of properly
ordered hebrew words." Cause: the WEB tags English in CHUNKS ("to them, nor serve" -> H5647, "them, for I, Yahweh" ->
H3068) and interlinear() put every leftover English word into the nearest pair's brackets.
**modform-lib `baseGloss(word, gloss, verseEng)`**, used by `interlinear(…, { baseline: true })` (merge-modforms
--corpus = MACHINE text only; saved verses never go through it; Gen 1-2 untouched):
- keeps the chunk's content words — only those his lexicon gloss for the root names (4-letter stem match:
  visiting/visit, serve/servant) when any does, else all; a phrasal particle after a kept word stays ("bow down");
  a to/of inside one kept phrase stays ("came to pass");
- each chip vouches for ONE English word, its own label first (𐤌 keeps "from", never "of" too; 𐤋 only to/for);
  weave() then adds any chip English missing (and, the/who, in, his, them, "- plural");
- subject: the WEB's own pronoun before the verb, else the prefix's person — I / we / you (2or3f only when the verse's
  English has a 2nd-person word); never adds he/she/they;
- the stem chip: `[reflexive]` (vbs-hit), `[causing]` (vbs-hif), placed on the verb ("to [causing] wise");
- dropped: shall/will/am (from VERBS only — a noun's "might" stays), n't, a/the/of/on/not/nor no chip owns,
  pronouns no chip owns, "yourself", joiners (even though, whoever …), "- plural" left twice, doubled words;
- passes through unchanged: a gloss with "/" (his lexicon's "guilt/iniquity") or paleo (his placeholder);
- fallback when no content word survives: what the chips vouch for + do/have ("HaIshah (who does)").
interlinear baseline: a leftover LIGHT/aux English word is DROPPED, not put into a neighbour's brackets; ",," -> ",",
",." -> ".". `lowerFirst()`: an all-caps word is lowered whole ("And not", never "And nOT") in weave + leadAnd.
Measured (merge-modforms --corpus --dry, Exodus + Ps 1-30 + Matt 5-7, 1,611 verses changed; real DBs via a node:sqlite
shim): 0 ",,", 0 "nOT", 0 "who who" (was in many verses), 0 "plural - plural", 0 empty "()". Ex 20:5 -> "Laa (NOT)
ThaThaShachawah (you [reflexive] bow down), Lam (for them) WaLaa (And not) ThaIbadam (you serve them), Kay (surely)
Anakay (I) … Banayam (children), Il (over) Shalashayam (third - plural) … LaShanaay (hate me),". verify-reading-glosses'
hasLabel() does not count [reflexive]/[causing] (not modification-label atoms), unlabel() keeps them.
Known, not caused by this (same with baseline off): 4 of those verses carry nested parens (Exod 1:1 "Matzarayam (Egypt)
(Matzarayam (who came …"); Ruth 1:16 duplicates "WaAlahayam (and God)" and adds "Alahayamay (My alahayam)".
NOT run on the real DBs: fieldy runs `cd server && node render-all.mjs` (full: fresh WEB chunks), restart, Rebake.

## 𐤇𐤌𐤕 IS "WRATH" (H2534), NOT THE CITY HAMATH (H2574), OUTSIDE THE OT (added 2026-10-21)

fieldy, Revelation 6:16 "from the wrath of the Lamb" read "Chamath (Hamath)" H2574: "I want the text to be the
ruler ... use backward validation". The HEB edition writes 𐤇𐤌𐤕 chamath, the construct of chemah H2534 "heat /
wrath" — NOT 𐤀𐤐 af. Backward check: Gen 27:44 𐤇𐤌𐤕 𐤀𐤇𐤉 (H2534) + 27:45 𐤀𐤐 𐤀𐤇𐤉 (H639) are rendered by the LXX
together as "τὸν θυμὸν καὶ τὴν ὀργὴν" — both are wrath, and the Greek ὀργή does NOT decide which Hebrew word a
verse uses; the verse's own Hebrew does. BHS tags 𐤇𐤌𐤕 H2534 83x vs Hamath 34x, but in the HEB OT the BARE word
aligns Hamath 31 / wrath 20 (wrath mostly carries a suffix there), so bestOf's count gave every NT/Apocrypha
𐤇𐤌𐤕 to the city: 145 occurrences (Rev 6:16, 14:8/10/19, 15:7, 16:1/19, 18:3, 19:15, Heb 11:27, Rom 3:13
"poison", Acts 21:35, Apocrypha, Josephus "anger/indignation", 𐤌𐤇𐤌𐤕 "because of" …).
**Fix (data, not a special case in code):** 14 hand_added entries in lexicon/heb-context-readings.json (𐤇𐤌𐤕,
𐤌𐤇𐤌𐤕, 𐤅𐤇𐤌𐤕𐤌, 𐤁𐤇𐤌𐤕𐤌 …) -> H2534, from_agree 0 (switch unless the English names the place), and
`"witness": "src"` — new in heb-align.js: the entry is judged against the verse's ORIGINAL English (text_src),
because the rendered text already says "Chamath (Hamath)" and would vouch for the wrong reading. Dry run: 138
switch to H2534, 7 stay Hamath (Josephus Ant 1:138 Amathus, 3:303, 7:107-108, 9:206, 10:82). "amath" is not a
place word — text_src holds "amath (truth)" glosses. OT untouched (context readings run on canon 40+ only).
Gloss: homographs.json "𐤇𐤌𐤄_H2534": "wrath / heat" (Strong's-keyed; 𐤇𐤌𐤄 also spells H2535 "sun").
NOT run on the real DBs: `node build-surface-index.js` (log: context switches), `node render-all.mjs --surface`,
restart, Rebake.
**Why it slipped (fieldy: "that should be chamahath ... why did it slip"):** the no-eliding rule never failed —
every 𐤇𐤌𐤕 tagged H2534 already bakes as 𐤇𐤌𐤄 + 𐤕 [Feminine] = Chamahath (50+ OT verses). Tagged H2574, the root IS
𐤇𐤌𐤕, so there was no modification to expose. The safety net that should have caught the mis-tag,
audit-heb-vs-english.py, judged words against the RENDERED English, which already said "Chamath (Hamath)" — the
wrong reading vouched for itself. It now reads text_src (COALESCE(NULLIF(text_src,''),text)). Re-run 2026-10-21
(server/heb-english-audit.txt): 114 A rows not yet in heb-context-readings.json, 43 high-confidence (𐤀𐤎𐤐 Asaph ->
gather, 𐤉𐤓𐤇𐤌 Jeroham, 𐤉𐤀𐤉𐤓 Jair, 𐤎𐤊𐤅𐤕 Succoth -> huts, 𐤅𐤏𐤔𐤍 Ashan -> smoke, 𐤀𐤃𐤍𐤉𐤄 Adonijah …). NOT written —
ask fieldy before `--write` (it regenerates the file; hand_added entries are kept).

## A LEXICON SAVE NEVER TAKES THE SITE DOWN — rebuilds run in the background (added 2026-10-16)

fieldy: "I dont like how my app goes down when I make a change to a lex entry -- these updates should be
processed asynchronously and not affect the performance of my app" (saved an entry on /roots?sn=H1259,
went back to the verse -> "We'll be right back").
**Cause:** server.js's lexicon fs.watch made EVERY cluster worker (12 on OVH) null its nav index and run
`_buildNavIndexesUncached()` synchronously at the same instant — every event loop blocked for the whole
build (the same 12-at-once shape that OOM-killed a worker at boot, see the warm-up NOTE by app.listen).
And mostly wasted: the nav index never reads a gloss, yet lexicon.json/homographs.json were in its cache stamp.
**Now (server.js "HOT RELOAD" block):**
- GLOSS files (lexicon.json, homographs.json, hebrew-extra-lexicon.json, surface-strongs-overrides.json):
  a save only drops `_lexiconCache` + the two translit reverse indexes; the next request re-reads (ms).
  They are no longer nav-cache stamp inputs.
- INDEX files (strongs-roots.json, strongs-location-overrides.json, strongs-renumber.json) and the admin
  "rebuild indexes" / location-override routes: workers KEEP SERVING the current index;
  `refreshNavIndexesInBackground()` takes `nav-index.cache.json.lock` and ONE worker spawns
  `node server.js` with PALEO_NAV_BUILD_ONLY=1 (+PALEO_NO_SYNC=1, nice 10), which builds, writes
  nav-index.cache.json + `.stamp` sidecar, exits (never listens). Workers poll the sidecar every 2s and
  swap the new index in, staggered 0-3s. A failed build writes `.failed` (no retry for 5 min on that
  stamp); the old index keeps serving.
- Boot: a cache stale only by input mtimes (same NAV_BUILD_VERSION) is served at once and refreshed in
  the background; a NAV_BUILD_VERSION bump still builds synchronously (blue-green covers that).
- The cache is stamped with the inputs at the START of the build (a mid-build change used to mislabel it).
**Never put a synchronous buildNavIndexes() back on a request or watch path.**
Verified: node --check; the coordination block run in 4 simulated workers -> exactly 1 builder, all 4
swapped, event loops never blocked, lock removed; a gloss-only save starts no build. NOT run against the
real DBs/server (the shell to fieldy's machine was down): restart, edit a gloss on /roots, then load a
verse straight away — it must answer; the log says "glosses reloaded (no index rebuild needed)".

## COMPOUND NAMES ARE HYPHENATED IN THE CORPUS, -Al NAMES INCLUDED (added 2026-10-16)

fieldy: "I'd like hyphens between compound words such as Yaban-Al and Aray-Al -- I want it like this in my
corpus and not just the lexicon pages. Bayath-Al etc." Asked the scope, he chose "your full rule, minus the
-Al exception": every compound name the Strong's dictionary can split is hyphenated, EXCEPT a name whose
pieces a waw ties together (Yahawanathan, Yahawadah) or that ends in -yah (Yashaiyah). -Al names now
hyphenate (Aray-Al, Danay-Al, Shamaw-Al, Gabaray-Al) — the 2026-09-08 rule's -Al exception is gone.
- `lexicon/compound-hyphenation.json` stays the ONE source of truth (server.js nameTranslit/strongsAnatomy,
  apply-web-strongs, name-form-lib, holyLand.js). `hyphenate-compound-names.mjs --rule-apply` filled it:
  491 live numbers (was ~24 hand-picked). A piece that is itself a hyphenated name keeps its hyphen inside
  the longer one (H415 Al-Alahay-Yashar-Al). Hand decisions (✓/✗) are never overwritten.
- **Excluded with `{skip:true, why}` tombstones (24):** compounds that are ORDINARY WORDS, not names — the
  reading text would show them as if they were names: H6757 tzalmaveth "shadow of death", H1100 belial,
  H320 Aramaic "later" (same letters as H319 acharith), H375 "where?" (= H374 ephah), H305, H417, H510,
  H799, H808, H865, H1107, H1099, H2755, H1976, H3628, H6495, H6550 (= H6551 Parosh), H6574, H5524, H7915,
  H8333, H148; H5799 azazel "scapegoat" (ask before hyphenating); H1567 Galeed, because the same letters
  spell H1568 Gilead, which would have become "Gal-Id". hyphenRe rewrites by SPELLING, so before adding a
  number check that no other Strong's root transliterates to its joined form.
- name-map-expanded.json rewritten by `--apply` (1,503 values; the script now writes it as ONE line, as
  git keeps it). auto-gloss-words.json: the hyphenated form of each gold word added (52) so the gold "()"
  marker still lands (Ach-Ab, Abay-Shalawam …).
- name-form-lib `hyphenRe` (fix-name-forms repairs, verify-name-forms FAILS a survivor) now also matches the
  joined form behind glued proclitics: "WaBayathaal (and Bethel)" → "WaBayath-Al", "LaYasharaal" →
  "LaYashar-Al" — before, `\b` never fired inside a prefixed word, so those were invisible to the gate.
- Measured on english-baseline.jsonl + english-nt-baseline.jsonl: 2,194 of 39,061 verses carry a joined
  compound (Ban-Yamayan 158, Yashar-Al 156 — the Aramaic H3479 and NT ones —, Abay-Shalawam 110, Al-Izar
  106, Yarab-Im 103, Ach-Ab 91, Danay-Al 81 …). NOT run on the real DBs (the device shell was down this
  session). fieldy runs `cd server && node render-all.mjs` (apply-web-strongs writes the OT hyphenated;
  fix-name-forms rewrites corpus.db + translation.db, saved verses with a history row; verify-name-forms
  gates), restarts, then Rebake. Root pages/chips update as soon as the lexicon file syncs (hot-reloaded).
- To undo one: `node hyphenate-compound-names.mjs --remove H####`, --apply, re-render. The tombstone keeps
  its from/to, so name-form-lib (fix-name-forms; the gate fails a survivor) rewrites the hyphenated form
  BACK to the joined one, prefixes kept. First use, same day — fieldy: "lets keep Abayam": H38 Ab-Yam →
  Abayam (Abijam), name map's 4 values reverted, "Ab-Yam" dropped from auto-gloss-words.

## ROOT STRIP: NT/Apocrypha Hebrew words peeled down to a Strong's root (added 2026-10-16)

fieldy, Revelation 16:21 𐤅𐤉𐤂𐤃𐤐𐤅 showed no Strong's: "I literally just took off what looks like regular
prefixes and searched for the transliteration of what I assumed to be the root ... its a root that seems
obviously associated with the NT word. I want the NT tokens combed over again following this strategy and
tighten up my baseline."
**Why it was unresolved:** heb-align.js peels only 𐤅 𐤄 𐤁 𐤋 𐤊 𐤌 𐤔 (+ fused particles) and then needs the
stem to be a WHOLE word the OT spells that way. A verb's own preformative (𐤉 𐤕 𐤀 𐤍, 𐤄, 𐤄𐤕/𐤉𐤕/𐤕𐤕/𐤍𐤕/𐤌𐤕)
was never peeled, so 𐤅+𐤉+𐤂𐤃𐤐+𐤅 had no path. Measured: 40,667 NT/Apocrypha occurrences unresolved.
**`nt_rootstrip` tier (heb-align.js, block after SUF_3FS; data from build-surface-index.js `rootStrip`):**
runs ONLY on words every other tier + the tokens_nt fallbacks left unresolved — no existing reading changes.
Peel proclitics (in Hebrew order only: 𐤅, 𐤔, 𐤌, 𐤁/𐤋/𐤊, 𐤄 — 𐤋+𐤄+𐤔 is not Hebrew), a preformative, and a
SUF_COMPS tail (one piece, or noun ending 𐤉/𐤕/𐤅𐤕/𐤅𐤕𐤉 + a pronoun: "his disciples"); the stem must BE a
Strong's root (strongs-roots.json) or an OT-attested form of that Strong's (internal 𐤅/𐤉 ignored only when
nothing matches exactly, or every exact match is a name). Gates: a preformative only with a VERB Strong's
(strongs_def "to …"); an imperfect one never after a preposition; every chip is BHS evidence (PROC_COMPS,
SUF_COMPS, PFM_COMPS = parseToken of real BHS verbs: 𐤉 [He/it], 𐤕 [She/it], 𐤀 [I], 𐤍 [We], 𐤄 [Causing],
𐤄𐤕 [Reflexive] …); a name loses to an ordinary word when both fit. **Witness required:** the spelling's own
occurrences agree on one Strong's (>= 2 and >= 30% of them name it in their ORIGINAL English, text_src,
±1 verse in canon > 66) — then every occurrence takes it — else this verse's English must name it. English
known for a Strong's = kjv_def + strongs_def + HIS lexicon.json/homographs gloss, so a word left untagged
because the dictionary words differ (𐤕𐤋𐤌𐤉𐤃 talmid = "pupil/scholar" vs "disciples", 68x) is fixed by giving
the root a gloss in his lexicon — the next build tags it. No witness = NOT tagged, listed in
`server/heb-rootstrip-review.txt` (count, word, best split, SN, refs). Tagged list: `server/heb-rootstrip.txt`.
Without the witness the root-only guesses were ~50% right (Mishnaic גוף "body" -> H1479 "shut", מבטיח
"promise" -> "daubing"), so do not loosen it. `--no-root-strip` turns the tier off.
**Measured on a /tmp copy of corpus.db (node:sqlite shim, buildHebSurfaces only):** 8,613 occurrences /
3,902 spellings tagged (758 in the NT proper), unresolved 40,667 -> 32,054; sampled precision ~90% (misses:
Mishnaic words Strong's lacks). Rev 16:21 = [And] + [He/it] + Gadap H1442 + [His]. The build takes ~70 s
longer at most. NOT run on the real DBs (bridge can't write WAL): fieldy runs `node build-surface-index.js`,
`node render-all.mjs --surface`, restarts, then Rebake.
**𐤉𐤉 -> 𐤉𐤄 (fieldy, same day: "no tag, use 𐤉𐤄 -- im certain that 𐤉𐤉 is a mistranslation"):** the HEB
edition's printed abbreviation of the divine name is CORRECTED IN THE TEXT, not tagged —
`server/fix-yy-to-yah.py [corpus.db] [--apply]` rewrites whole-word 𐤉𐤉 (optional 𐤅 + one of 𐤋𐤁𐤌𐤊) to 𐤉𐤄 in
verses.text_paleo + text (square יי -> יה) for canon >= 40 / Works Library docs, and tokens_nt / tokens_nt_docs
word_raw. OT untouched (Gen 24:60 𐤄𐤉𐤉 "be", Ps 6:9 𐤁𐤊𐤉𐤉). Not words: 𐤔𐤁𐤅𐤉𐤉, 𐤁𐤁𐤋𐤉𐤉, 𐤇𐤉𐤉. Docs' 𐤉𐤉𐤉𐤉 not
touched (not asked). Tested on a /tmp copy: 626 verses / 796 words, 833 + 15 token rows, second run 0. The
resolver then reads 𐤉𐤄 as H3050 (exact form) and 𐤋𐤉𐤄/𐤌𐤉𐤄 as proclitic + Yah. Divine-title gold for a 2-letter
title only covers bare/𐤅-prefixed (divine-titles.js surfaceCarriesRoot — 𐤁𐤉𐤄 is also Aramaic "in it").

## YOUR LEXICON/HOMOGRAPHS ARE THE ONLY SOURCE OF TRUTH FOR A GLOSS — owner rule + learned table RETIRED (2026-10-14)

fieldy, after Genesis 4:1 WaThaAmar (H559) showed the placeholder although lexicon.json has "𐤀𐤌𐤓": "said":
"I never agreed for that stuff to be a source of truth affecting my corpus. What I put in my
lexicons/homographs are to be the source of truth." He chose: retire it AND drop the table's fill-ins.
**Never reintroduce a machine source (align-table.json, the Strong's dictionary, any learned model) that
decides, hides, resets or rewrites a gloss.** Machine evidence may only produce a REVIEW LIST.

- **lex-owner-lib.cjs: `fits()` is always true.** A spelling-keyed lexicon gloss applies to EVERY Strong's
  spelled with those letters; a Strong's-keyed homograph ("𐤀𐤌_H518") is how fieldy gives one number its own
  gloss. Callers (server.js reGlossOne/_lexMine, gloss-resolver.cjs, merge-modforms curatedOf/glossOf,
  render-corpus VG.lexOk) are unchanged and now never exclude. `review(lexicon, homographs)` lists spellings
  whose gloss the Strong's dictionary doesn't name for one of its numbers, minus numbers he already gave a
  homograph → `server/lexicon-owner-review.txt` (163 spellings / 283 numbers). Report only.
- Why it broke: the rule decided owners from align-table.json (gitignored, so absent on prod) + the
  dictionary. On prod "said" went to H561/H562 only (their definitions say "something said"; H559's says
  "say"), so every H559 chip was reset to the placeholder. A same-day patch copying the table into
  lexicon/owner-evidence.json was REVERTED and the file deleted.
- **verify-reading-glosses.mjs: the "owner:" rule and its --fix repair are gone** (OWNED is empty, the
  table is not read). That repair wrote the table's English into machine rows on 2026-10-13: corpus.db held
  "Am (if)" 1,785 verses, "Im (with)" 1,959, "Achar (after)" 208, "Baqar (cattle)" 82 … A FULL
  `node render-all.mjs` (not --surface) regenerates every machine row from the WEB text + his lexicon,
  which removes them. Expected consequence, accepted by fieldy: "Am (mother)" returns on H518 (and the other
  listed numbers read their spelling's gloss) until he adds a homograph.
- **merge-modforms.mjs: align-table.json is not read** (`TAB = null`): no English is assigned to a Hebrew
  word by the learned table (alignFill is a no-op), and a word with no English of its own gets HIS chip
  gloss or his placeholder (root paleo) — never "the WEB's likeliest English". NT/Apocrypha words that only
  the table explained now show the placeholder until he glosses them.
- Still built from the same learned model, NOT changed (asked fieldy): build-align-links.mjs's
  `lang='HEB-auto'` translation_links, which render-corpus applyLinks also stamps into NT reading text.
  build-align-links still writes align-table.json; nothing reads it for glosses.

## "𐤀𐤌_H518" ON THE SITE, "Am (mother)" IN THE TEXT; H518 WITH NO OT VERSES (2026-10-14)

fieldy: "I added an entry for H518 but the tokens are still getting 'mother' — also, the context should
not be Matthew, thats confusing". Three causes:
1. **His entry never reached this machine.** He saved `"𐤀𐤌_H518": "although - rhetorical"` on the site
   (Root page "set value"); the box committed it to GitHub, but lexicon-watch.sh only ever PUSHED — it
   pulled only when it had a local edit of its own — so the local render used the old lexicon (7 commits
   behind). lexicon-watch.sh now fast-forwards to origin when the remote moved and server/lexicon is clean
   (`git merge --ff-only`; refuses and logs if a file it would change has local edits).
2. **merge-modforms took his homographs only through the chip baked into surface-index.db**, which
   predates any entry added after the last index build. It now reads homographs.json itself on every run
   (`homoOf`: `<paleo>_H###`, then `<paleo>_<pos>` — reGlossOne's order) before the lexicon, in both
   curatedOf (curatePairs re-glosses every unmodified pair each run) and glossOf.
3. **The root page folded every conj/prep/art row into the next word** (`WORD_FOLD_POS`), but 41,612 BHS
   rows tagged conj/prep are WORDS with their own Strong's (אִם H518, כִּי H3588, אֵת H853, עַל H5921 …).
   Their occurrences were credited to the next word, so /roots?sn=H518 listed no OT verse and its
   occurrence list (and "This context", which falls back to the open hit) started at Matthew 4:3.
   server.js `isFoldRow`: only a grammar-code (H9000+) / no-Strong's / one-letter row folds.
   NAV_BUILD_VERSION → wordsurf-v12-particle-words. Hab 2:3 now folds to H3588 · … · H518 · H4102 · …

## EVERY TOKEN'S STRONG'S IS VISIBLE: per-token badges in Parallel (2026-10-14)

fieldy, Habakkuk 2:3: "There is no strongs link for 'Am' or 'kay' here. They must all be visible that way
I can modify any word within my app. I dont want to run into the blocker again". A display block can hold
several corpus tokens (a particle folded onto its host, a maqaf compound אִם־יִתְמַהְמַהּ / כִּי־בֹא); Parallel
drew ONE badge from the block's head `strongs`, so Am (H518) and Kay (H3588) had none.
**Rule: badges come from the block's `sourceTokens` (server: groupSurfaceTokens pendingSources), one per
Strong's, never from the head alone.** `src/lib/snBadges.js` (tokensOfComps — match by component
token_ordinal, not position; badgeSNs — every real Strong's, a H9xxx grammar code only when nothing else).
Parallel.jsx `SnBadges` renders them for every block and every maqaf half (the combined compound badge is
gone). components/WordBlock.jsx maqaf halves now take their tokens by ordinal too (src[i] by position gave a
conj+root half the conj's H9000). Needs a frontend rebuild + deploy. Live-parse fallback blocks with no
sourceTokens still show only the head badge.

## [RETIRED 2026-10-14 — see the entry above; kept for history] A SHARED SPELLING'S LEXICON GLOSS BELONGS TO ONE STRONG'S: "Am (mother)" on H518 (added 2026-10-13)

fieldy, Habakkuk 2:3 "Am (mother)" where the token is H518 'im "if/although": "I dont like the
incorrect usage of 'Am' being translated 'mother' despite my tokens disagreeing" / "this isnt the
only place I had to make the change, i need a general solution, not a hotfix".
**Cause:** lexicon/lexicon.json is keyed by SPELLING, and 173 spellings with a lexicon entry are
the root of 2+ Strong's (𐤀𐤌 = H517 mother + H518 if). merge-modforms `curatedOf` step 2 (and
render-corpus `lexHit`, gloss-resolver step 3, server.js reGlossOne / parseHebrewData) took the
spelling's gloss for whatever Strong's the token carried. Measured on the 2026-10-13 corpus.db:
5,697 reading-text pairs (2,705 "Am (mother)", only 29 with H517; "Im (nation / people)" on H5973
"with", "Sham (name)" on H8033 "there", "Achar (other)" on H310 "after", "Baqar (morning)" on
H1241 cattle, "Shash (six)" on linen, "Kalah (complete)" on "bride" ...).
**Rule — `server/lex-owner-lib.cjs` (ONE copy; .mjs is its ESM face):** the gloss belongs to every
owner whose own evidence names it — Strong's strongs_def + kjv_def and align-table.json's English
(p >= .05), related forms count (sin/sinner, complete/completed), a Capitalised coinage leading
the gloss that no owner's evidence knows ("Shabath / Rest", "Idan / Eden") counts for all. An
owner is excluded only when it has NO evidence while another does; no evidence anywhere = all keep
it (𐤀𐤕 "entirety"). An SN-keyed or pos-keyed homographs.json entry always wins — that is how to
give an excluded owner a gloss (e.g. `"𐤀𐤌_H518"`). `node -e "const L=require('./lex-owner-lib.cjs').shared();console.log(L.contested(require('./lexicon/lexicon.json')))"` lists them.
Wired: gloss-resolver.cjs (bake + Root Explorer), server.js reGlossOne (+ resets a chip baked with
another owner's gloss to the placeholder) and parseHebrewData (`_lexMine`), merge-modforms curatedOf
+ glossOf (a chip baked with another owner's gloss is not used; the WEB table answers),
render-corpus `VG.lexOk`. **Gate:** verify-reading-glosses "owner:" rule (per verse by Strong's
NUMBER, not spelling): fatal on machine rows, listed for saved verses, NOT unwrapped by --fix
("Am (mother)" -> "mother" would be worse) — the re-render writes the right gloss.
Verified on scratch copies: OT re-render of the 1,552 flagged verses — "Am (mother)" 747 -> 0,
Gen 3:20 (real H517) keeps "Am (mother)", every one of the 1,258 changed verses changed only an
owner pair (Am -> "if"/"only / if only", Im -> "with" …); NT Matt 4:3/4:6 "Am (If)", 2:11
"Im (with)". NOT run on the real DBs (bridge can't write WAL). fieldy runs `node render-all.mjs
--surface` (+ `node build-surface-index.js` so baked chips like H1836 "Dan" clear), restart, Rebake.
Hab 2:3's Am reads his homograph "(rhetorical) only / if only" (tidied to "only / if only").
**Follow-up, same day — fieldy's first run stopped at step 8 (4,915 failures, all OT):** `render-all
--surface` never re-renders the OT, and merge-modforms skips a verse already in full form, so the OT
kept its old pairs. The gate's `--fix` now REPAIRS an owner violation in place on machine rows
(corpus.db + seeded translation.db): the wrong owner's words inside the gloss are replaced by that
Strong's own English — homographs `"<paleo>_H###"` first, else align-table's likeliest content word
(H518 "if", H5973 "with", H310 "after", H1241 "cattle", H2007 "they", "fine linen"), else its kjv_def —
woven words kept ("WaAchar (and other)" -> "(and after)"), case kept, link indices shifted. An owner
with no English of its own (H2581, a name) is unwrapped like any unsupported gloss. The verse's OWN
Hebrew decides when it has any (Exod 21:19's H518 is not excused by 21:17's H517); ±2 only for a
verse with none. Measured on a copy of fieldy's DBs as step 8 left them: 4,905 + 668 repaired, gate
passes, second run changes nothing. Remaining "Am (mother)": 93 real H517, 255 Apocrypha with no
Hebrew (English "mother"), ~37 whose verse has neither word — not decidable by the gate.

## No bare consonant chips: "MaAbanaw", never "MAbanaw" (added 2026-10-13)

fieldy, on build-surface-index's "reading forms: … → MAbanaw, LAbanaw": "MaAbanaw is what my
transliteration would be. No standalone 'M' or 'L' should be in my corpus". Cause: HEB-edition chips
for a proclitic are copied from a STANDALONE BHS row (𐤌 H9006 alone is a whole word, so its letter
took the FINAL form "M"); glued in front of a root they kept it. ~46k HEB chips read W/B/L/H/M/K/Sh
in surface-index.db (BHS: 0). server.js transliterateBlock fixed it at request time, so the reader
looked right, but anything reading the index raw (this log, gates, Root Explorer) saw "M".
Fix: build-surface-index.js `fixBareChipTranslits` (right after the reading-form rules): any chip that
is not the word's last and whose translit has no vowel is re-transliterated in its word (medial
forms), prefix capitalised / suffix lowercase; prints `chip translits: N …`. Tested on a 2,799-row
sample of the real index: 1,280 chips fixed, 0 bare left, 0 BHS rows changed. Reading text
(corpus.db ENG + translation.db) scanned: 0 bare-consonant prefixes. Rebuild the index to apply.

## GE'EZ-ONLY BOOKS GET HEBREW + ENGLISH: 1/2/3 Meqabyan + the Melchizedek works (added 2026-10-12)

fieldy: "using the same backfill technique as getting hebrew Josephus, I want to backfill the meqabyan
and whatever other texts only exist in ge'ez ... for every word there will be an instance that exists
that also has hebrew text in my corpus". Ge'ez-only canon ids (GEZ and nothing else): 143 1 Meqabyan
(762 rows), 87 2 Meqabyan (433), 88 3 Meqabyan (209), 212-215 Melchizedek works (8). Not covered:
75 Epistle of Jeremiah (GEZ+LXX+SYR, no HEB/ENG) and 89 4 Baruch (ENG + 15 GEZ rows) — ask first.

**`server/geez-heb-backfill/`** (all of it is the reproducible pipeline):
- `build_table.py` — Ge'ez -> Hebrew word table learned from the corpus's OWN parallels: every verse in
  both GEZ and HEB (31,274 pairs, chapter/verse keys normalised — NT HEB rows are "1.0"), keyed by the
  Ge'ez full form / form without ወ+ለ/በ/ከ/ዘ/እም / consonant skeleton (fidel -> 1st order), counted
  against Hebrew words and their proclitic-peeled stems (a peel counts only if it is itself an attested
  word), Dice score. Writes geez_heb_table.json and heb_attested.json (every Hebrew word of the corpus,
  EXCLUDING conf='ai-generated-corpus-terminology' rows, so AI Hebrew never attests AI Hebrew).
- `make_sheets.py` — 48 batch sheets: each verse's Ge'ez + per word the attested Hebrew candidates
  (+ geez-lexicon.json gloss). `GUIDE.md` — the shared translation guide (divine names: እግዚአብሔር ->
  יהוה "the LORD", አምላክ -> אלהים "God"; fixed names מקביס Meqabis, צירוצידן Tsirutsaydan; split
  Ge'ez rows with one verse number -> one merged row).
- `check_heb.py` — THE GATE: every Hebrew word is an attested corpus word, whole or after <=3 proclitics
  (ו ה ב ל כ מ ש); only names a batch listed are exempt. All 1,393 verses: 0 unattested.
- `out/batch_NNN.json` (agent output, incl. per-batch names + unclear-verse notes in the session),
  `geez_heb_import.json` (normalised: Sebelyanos/Meqabis/Seela/Pantos unified; LIT texts "Son of God").
**`server/ingest_geez_heb_backfill.py [--dry]`** inserts HEB (square text + text_paleo,
src paleo-studio:ai-original-translation, conf ai-generated-corpus-terminology — same tag as Josephus
9-20) and ENG (conf ai-from-heb-backfill, text_src = text) rows, 14 books, one transaction, refuses to
run twice. assign-canon-ids.py registry lists HEB/ENG for 143/87/88/212-215. Tested on a /tmp copy of
corpus.db (2,786 rows, second run refused). NOT run on the real corpus.db (bridge can't write WAL DBs).

fieldy runs, in server/:
```
python ingest_geez_heb_backfill.py --dry
python ingest_geez_heb_backfill.py
node build-surface-index.js          # bakes the new HEB rows (canon > 40 is in the HEB edition)
node render-all.mjs --surface        # reset-src picks up the new ENG; merge-modforms weaves Hebrew forms
```
restart, check /bible?book=1-meqabyan&chapter=1&script=english, then Rebake (pushes corpus.db + index).
**2026-10-14:** these books are younger than every corpus.db.bak*, so when a snapshot captured their
rendered text (4 Melchizedek verses, canon 212/213/215) restore-text-src had no backup and stopped
render-all at step 10. It now restores them first from `geez-heb-backfill/geez_heb_import.json` ("eng").
Known: the source Ge'ez is fragmentary in places (cut-off verses, "))" for lost numbers); those
translations end where the Ge'ez ends — nothing invented.

## DIVINE NAMES FOLLOW THE VERSE'S OWN HEBREW: Yahawah vs Adanay (added 2026-10-06)

fieldy, Matthew 1:20: the word-by-word table reads 𐤉𐤄𐤅𐤄 Yahawah (H3068) while the reading text said
"a Malaak (angel / messenger of Yah) of the Adanay YaNaRaah". "new testament has usage of Yahawah that
should be in my text appropriately. I dont want to have to be the one who finds this mismatched tokens."

**Cause.** english-nt-baseline.jsonl already holds every "the Lord" as "the Adanay" (sanitize-english's theonym
`Lord -> Adanay`; only uppercase `LORD` -> Yahawah), so render-corpus never saw a "Lord" to consult the Hebrew
about, and the parallel gate skips names/theonyms by design. Nothing compared the English divine name with the
verse's own Hebrew word.

**`server/divine-name-lib.mjs` + `server/fix-divine-names.mjs`: repair AND gate.** Canon >= 40. Hebrew divine
words come from tokens_nt by SPELLING (up to 3 proclitic letters + 𐤉𐤄𐤅𐤄 = Y, + 𐤀𐤃𐤍𐤉 = A), NOT the Strong's
tag (the HEB edition's tags are inferred; a tagged 𐤁𐤄𐤅𐤄 exists). English: Yahawah / Adanay at depth 0 (never
inside a "(gloss)"), with glued proclitics (WaAdanay) and a straight-quote `'s`. Per verse: same Y/A multiset = fine;
same COUNT = the n-th English word takes the n-th Hebrew word's name; Hebrew has Y and no A = every Adanay is
Yahawah; English names that are all names the Hebrew has = fine; anything else is listed in
`server/divine-name-review.txt`, never rewritten.
"the Adanay" -> "Yahawah" DROPS the article (as THEONYMS does for "the LORD"; Adanay keeps the NT's "the
Adanay"), and translation_links english_indices are re-indexed (a link on the dropped "the" moves onto the name).
Yahawah -> Adanay only in canon <= 66 (Rom 9:28: the HEB edition has only 𐤀𐤃𐤍𐤉); the Apocrypha's Hebrew is a
retranslation, so a Y->A there is listed. Chapters with versification drift (surface-index heb_offsets != 0) are skipped.
Default = repair corpus.db ENG + SEEDED translation.db rows (status 'none', no rich_text). fieldy's SAVED verses are
listed, not touched, unless `--saved` (history row first). `--check` = the gate (writes nothing, exit 1 on any
machine row that disagrees).
Wired: render-all (right after merge-modforms --corpus; `--check` after verify-name-forms), rebake.sh step 5 (before
fix-name-forms, `--check` at the end), deploy-blue-green.sh (before fix-name-forms; `--check` after the parallel
gate). It runs BEFORE fix-name-forms so the gold "()" marker lands on the right name.

**Measured on a scratch copy of the 2026-10-06 corpus.db + translation.db:** 185 verses repaired (194 Adanay ->
Yahawah: Matt 1:20/22/24, 2:13/15/19, 3:3, 4:7/10, 21:9/42, 22:37/44, Mark 12, Acts 2:34, 11:21, 15:17 ...; Rom 9:28
Yahawah -> Adanay), 0 saved verses affected, 6 listed as undecidable, idempotent (second run 0, `--check` exit 0),
40 link rows re-indexed. NOT run on the real corpus.db / prod (the device bridge cannot write WAL databases on the
Windows mount). fieldy runs `node render-all.mjs --surface` (or just `node fix-divine-names.mjs`), restarts the
server, then Rebake.
Known limit, not touched: 772 NT verses say Adanay where the HEB edition has NO 𐤀𐤃𐤍𐤉/𐤉𐤄𐤅𐤄 word at all (Jesus as
"Lord": the edition often uses another word). Ask before deciding what those should read.

## READABLE GLOSSES, HEBREW ORDER FOR UNREWRITTEN SAVES, "Abanaw" (added 2026-10-03)

fieldy, on bldbible.com/parallel/isaiah/4 — "Shabai (seven) NaAyashahayam (wife / individual woman
[Emphatic·Plural]) shall WaHaChazayaqaw (take [and]) qabal (hold) …": "I want readable glosses unless
it is purely contextual so 'WaHaChazayaqaw (and take hold)' instead of 'WaHaChazayaqaw (take [and])'" /
"this verse isnt keeping the order of the hebrew, WaHaChazayaqaw before Shabai and NaAyashahayam" /
"corpus wide i want 'our father' to be 'Abanaw' - not 'Abayanaw' which means 'my&our' the my particle
is a token that does not add context. So the Prayer from Matt 6 and every other case should be Abanaw".

**Why Isaiah 4:1 still looked like that:** corpus.db already read "WaHaChazayaqaw (And shall take
hold) Shabai (seven) NaAyashahayam (women - emphatic) …". translation.db's row counted as SAVED
(status 'none', rich_text set — saved in the Studio 2026-08-18 with the WEB's wording), so only
merge-modforms --saved ever touched it: once, before weave() existed (hence the [labels]), in English
order (his wording is kept), and never again (a word already in full form is skipped).

- **No [label] a reader has to decode** — modform-lib `unlabel(text, words)`: every
  "Form (english [and·His])" becomes woven English — from the word's own modifications (weave) when
  the verse has that word, else from the label itself (`weaveAtoms`): and / the / in / from / as / who /
  toward / his in front; "- plural", "- emphatic" behind (the only "purely contextual" marks left).
  A leading word the English right before already says is not repeated ("who HaImadayam (stand -
  plural)"). A bracket that is not a modification label ("[...]") is never touched. Runs in
  merge-modforms --corpus (first thing, every verse) and --saved (text AND rich_text). `hasLabel()` is
  the gate's test: verify-reading-glosses fails a machine row with a label (`--fix` weaves it).
- **A save that never rewrote the English goes back to the machine text** (merge-modforms --saved):
  status 'none', plain rich_text (no markup), no translation_links of his (lang not %auto%), and its
  words >= 90% the same as original_text (glosses unwrapped, LCS) → history row, then
  text = corpus.db ENG, rich_text = '' — so it is in Hebrew word order and every later render reaches
  it. A verse he REWROTE, formatted, linked, or marked in_progress/done keeps his order (labels woven
  only); those with English outside the brackets are listed on every run. `--keep-saved-order` turns
  the hand-back off; `--same-wording 0.9` is the threshold. Measured on the 2026-10-02 copy of prod:
  36 handed back (Isa 4:1, Lev 23 ×14, …), 79 labels woven in 54 kept verses, idempotent.
  "Claude outputs/saved-verses-2026-10-03.txt" has every before/after.
- **"Abanaw" — lexicon/reading-form-rules.json** (`{sn, root, drop, before, retired, form}`). His
  follow-up the same morning, shown the 𐤉 kept as a silent letter: "i want the yod removed from the
  tokens for the word, not just the transliteraton. The letters need to be 𐤀𐤁𐤍𐤅 (father [our])".
  So the rule REMOVES the component: 𐤉 nme-j [My/Of] standing between root 𐤀𐤁 (H1) and 𐤍𐤅 prs-1cp
  [Our] is dropped — tokens 𐤀𐤁 + 𐤍𐤅, letters 𐤀𐤁𐤍𐤅, chip gloss "father [Our]", reads Abanaw. A
  DELIBERATE EXCEPTION to "no eliding" (his word, his spelling — do not "restore" the yod, and do
  not let coverLetters put it back: the rule runs after it on purpose). Three copies of one small
  rule, KEEP IN SYNC: modform-lib `applyFormRules` (reading text, gate; the loader applies it to an
  index baked before the rule), build-surface-index.js `applyReadingFormRules` (baked chips +
  rendered_paleo, right after coverLetters), server.js `applyReadingFormRules` (live parser + the
  /api/tokens flush, for an old index). There is no `silent` flag any more. The word must SPELL
  root+𐤉 (𐤌𐤀𐤉𐤁𐤉𐤍𐤅 "from our enemies" is tagged H1 by the HEB parse — not touched; that mis-tag is
  still open). NOT rewritten: the corpus's own word_raw (tokens_bhs 𐤀𐤁𐤉 / tokens_nt 𐤀𐤁𐤉𐤍𐤅 — the
  surface explorer's key, WordBlock's sourceTokens, /api/search), the Root Explorer's surface-forms
  list, and the HEB edition's verse text — ask before touching those (𐤀𐤁𐤍𐤅 is also the written
  word "his stone", H68: one surface key would merge the two). `respellRetired()` rewrites
  "(Wa|La|Ma…)Abayanaw" in existing text (corpus pass, saved pass, gate --fix); the gate fails a
  survivor. 5 surfaces (BHS 𐤀𐤁𐤉+[Our]; HEB 𐤀𐤁𐤉𐤍𐤅, 𐤋-, 𐤌-, 𐤅𐤋-), 147 HEB + 25 BHS occurrences
  (Matt 6:9, Gen 19:32, Isa 63:16 …). NOT covered (he named only "our father"): Abawathayanaw
  "our fathers", Abayak / Abayaw / Achayaw (the same 𐤉) — ask before dropping it there.
- **The source of 12,108 labelled verses was a feedback loop, not weaving** — Josephus (217-220) and
  2 Esdras (139) are reloaded by NO render-all step, so `render-corpus --reset-src` snapshotted their
  previous RENDER as the next run's English (text_src held "WaYaSair (And my spirit was sore [and])";
  later runs added ",,,,," and glosses that swallowed half a verse). Fixes: (1) --reset-src decides per
  BOOK — a book whose text carries modification forms was not reloaded and keeps its text_src;
  (2) **server/restore-text-src.mjs** (render-all, first surface step; no-op when clean) puts
  text_src back from the newest corpus.db.bak* whose copy of the verse is still English
  (corpus.db.bak-uvf of 2026-09-21 has all 13,240) and exits 1 if rendered text remains with no
  backup — KEEP THAT BACKUP until a full render-all has run. Measured: the five books re-render
  with 0 labels, 193,890 Hebrew words.
- **verify-reading-glosses unwrap never leaves a bare name**: "ChaWahawaradawas (Him that Herod)"
  (a section numeral glued onto the word, War 1:212) → "Him that Hawaradawas (Herod)", not "Him that
  Herod" (verify-name-forms then failed the pipeline).
- Verified on scratch copies (corpus ENG + prod's translation.db + surface-index): restore →
  render-corpus (5 books) → merge-modforms --corpus → reseed → --saved → fix-name-forms → both gates
  pass, 0 reader rows with a label, a second --saved run changes nothing. NOT run on the real
  corpus.db / prod (the device bridge cannot write WAL databases on the Windows mount): fieldy runs
  `node render-all.mjs`, pushes corpus.db, Rebake.
- Device-bridge notes for the next session: better-sqlite3 in server/node_modules is the Windows
  build — `npm i better-sqlite3 --cache /tmp/npmcache` in /tmp and copy the scripts there; read the
  repo's DBs with python `file:…?immutable=1`; TMPDIR=/tmp (the session disk is full); a plain
  `git status` leaves .git/index.lock it cannot unlink — use `GIT_OPTIONAL_LOCKS=0 git …`.

## MODIFICATION FORMS in the reading text, Genesis 3 onward (added 2026-10-01)

fieldy: "introduce modifications into my translated texts so my translated text would get
'NaAyashahayam (Woman [emphatic plural]) .. NaAkal (we will eat) lachamanaw (our own bread)' —
perhaps the existing filler text can be shifted into their corresponding modification glosses …
lets do this from Gen 3 onward throughout the corpus. I like that my chapters 1 and 2 ease readers
into this Hebrew oriented bible." His choices: the gloss is the English phrase, a [label] ONLY for
a modification no English word in it expresses; his saved verses are MERGED, not skipped.
This replaces "reading text = bare Strong's root" from Genesis 3 on. Genesis 1–2 are unchanged.

- **server/modform-lib.mjs** — one WORD = what a Parallel chip draws: the token's components
  with BHS's separate proclitic rows (H9000–H9009, a BARE letter only — בּוֹ / לִי / לָהֶם are
  words of their own) folded in. FORM = chip spelling (capital at each morpheme boundary before
  the root, suffixes lowercase). Labels: Emphatic, Toward, Plural (if the English isn't plural),
  possessive suffix (My/Our/His…), prep, conj, article — each only when the English lacks it.
  Never labelled: 𐤋 (to/for/infinitive by context), verb subject markers, gender, construct,
  stems. HEB-edition words (NT/Apoc, no morphology): a final-yod "My" is never labelled (it is
  as often the construct plural, Matt 5:3 עֲנִיֵּי).
- **OT machine text** — apply-web-strongs.mjs: the WEB segment of the head word becomes the
  gloss ("BaYawam (In that day)"), trimmed to the CLAUSE holding the head word ("fruit,
  WaThaAkal (and ate)"). Pairs are held between U+E000/U+E001 markers while restoreWebQuotes()
  runs (it aligns on plain English words), then folded; a quote at a span edge stays outside the
  parentheses. A lost marker FAILS the run. `--no-modforms` disables. Measured: 166,589
  segments, quotes unaligned 33 (46 before).
- **NT/Apocrypha** — merge-modforms.mjs --corpus (render-all, after render-corpus): every
  "word (gloss)" whose word is one of the verse's HEB roots becomes the full form; its gloss
  takes in the English to its left its prefixes/subject account for ("he will shalam (render)"
  → "YaShalam (he will render)") and an object pronoun to its right. Names: see "Names take their proclitics" below
  (the first run wrote Josephus "WaYaYawasap (and Joseph)" and verify-name-forms stopped render-all).
  Measured: 23,769 verses / 106,175 words.
- **NT/Apocrypha follow the OT (fieldy, same day: "I want the new testament and apocrypha to
  also adhere to the hebrew focused translation").** merge-modforms.mjs --corpus now (1) writes
  EVERY pair whose word is in the verse's Hebrew as its full form (mod-less too: "Kasap
  (money)"), matching by the HEB word's own root OR its Strong's root ("yalad (begat)" is
  HEB הוֹלִיד); (2) gives every remaining Hebrew word the plain English it best explains, from
  server/align-table.json — p(english|Strong's) that build-align-links.mjs learns from the WEB's
  tagged OT and writes on EVERY run (so build-align-links must run before render-all; a
  missing table is fatal). Floors: p >= 0.03, 2x likelier than corpus-wide, within 0.3 of the
  Hebrew word's relative position; a function word ("for", "him") only for a Hebrew word whose
  own top-3 English it is at p >= 0.2. One contiguous run per Hebrew word. NT words with English
  of their own: 40% -> 52% (Hebrew-tagged HEB tokens). Both gates pass on the result.
- **Names take their proclitics** (fieldy: "the whole Wa...(and ...) is a common hebrew pattern
  so it makes sense that it exists across my corpus regardless of the writing period"):
  "and Yawasap (Joseph)" -> "WaYawasap (and Joseph)", in every book from Gen 3 (the --corpus pass
  covers the OT's names too). Only and/the/prepositions attach and the name keeps its own
  spelling — the HEB parse reads Yosef's yod as a verb prefix ("WaYaYawasap").
- The parallel gate also accepts the block reading of a word (formOf), not only its chips'
  components joined: HEB-edition components read "W"+"Ya"+"Bawayaa"+"w".
- **HEBREW WORD ORDER, woven glosses (fieldy, same day, after seeing Matt 5 / 2 Kgs 5).** His
  saved Gen 2:7 is the model: every Hebrew word in order, English only inside its brackets —
  "WaYaShalach (And sent) Alayaw (to him) Alayashai (Elisha) Malaak (a messenger) LaAmar
  (saying)". His choices: Hebrew order (not English order); names keep their English gloss;
  "i dont want any text in brackets unless thats the only context it provides" → the [label]s
  are gone: modform-lib weave() writes the modification INTO the English — prefixes in front
  ("And sent", "in the house", "his nostrils"; article on a verb = "who"), a pronoun suffix on a
  verb or preposition is its object ("to him"), plural/emphatic follow " - " ("who mourn -
  plural"). Gen 1-2 unchanged.
  merge-modforms.mjs --corpus does it for every machine verse from Gen 3 (OT from
  apply-web-strongs' output, NT/Apocrypha from render-corpus'): pairs → their Hebrew word
  (marker \uE002ord\uE003 / form / root), the table fills more (OT too), then interlinear():
  pairs sorted by Hebrew ordinal; English no pair holds goes into the nearest pair's brackets
  in its clause (never a name's); a Hebrew word with no English gets its CHIP gloss (fieldy's
  curated lexicon, else the WEB's likeliest English for its Strong's, else his placeholder =
  root paleo); a quotation opens on the first of its words in Hebrew order and closes on the
  last. A verse keeps English order (still woven) when its quotation marks would change order,
  or when most of its CONTENT words found no Hebrew word (free paraphrase). Measured on a copy:
  NT 4,816 of 7,958 in Hebrew order (968 quote-order, 2,137 paraphrase); Apocrypha 5,171
  (14,534 paraphrase — Josephus etc.); OT ~all. Both gates pass.
  NT concepts the OT names (lexicon/reading-concepts.json, his words): genealogy →
  Thawaladahawath, repent → Nacham, baptize → Rachatz — written where the verse's Hebrew has
  שׁוּב / טָבַל (tagged or not); the parallel gate accepts them there. NT/Apocrypha only.
- **Follow-ups (fieldy, same day):**
  - "let 'Wa' lead all context its used in" — modform-lib leadAnd(): a word with 𐤅 starts its
    English with "and"/"And" ("WaYaBawaa (And so came)"); a later "and" moves to the front, a
    leading "but" gives way.
  - "gloss Alahayam (God), Yashawai (Jesus) Mashayach (Christ / Anointed One)" —
    lexicon/name-form-rules.json "glossed"; name-form-lib divineGlosses() (bare or gold "()" →
    glossed, link indices shifted); fix-name-forms writes it on EVERY row (saved ones with a
    history row), verify-name-forms fails a survivor, merge-modforms writes it first so
    prefixes join ("WaAlahayam (and God)").
  - Matthew 5:5 "Hamah (great uproar)": server.js applyLiveGloss re-glossed by SPELLING
    (𐤄𐤌𐤄 = H1993) over H1992 "they". It now only re-glosses Genesis 1-2; from Gen 3 the baked
    text is authoritative and merge-modforms bakes an unmodified word's curated gloss per
    Strong's (MF.curatePairs + curatedOf: homograph chip gloss → the word's own lexicon spelling
    unless that spelling is another common Strong's root → the root's lexicon gloss only when
    no other Strong's shares the root → else the verse's English). English left before a comma
    goes to the Hebrew word right after the previous one when the English named none
    ("Asharay (He who) HaInawayam (are the gentle - plural)").
- **"I shouldnt see single letters, the tokens shuld be validated aganst the tokens"** (Matt 6:9
  "L (To) Kah (thus) Palal (Pray like this)"). Three causes, three fixes:
  1. The HEB parse of 𐤋𐤊𐤍 (lakhen) kept only the chip 𐤋 — 1,162 HEB surfaces (7,749
     occurrences) whose chips spell only the START of the word. build-surface-index.js
     coverLetters() gives the missing letters back (root, or a suffix piece if there is a root)
     before writing token_surfaces, and reports it; modform-lib's loader repairs an index baked
     before that. (9,589 HEB surfaces whose chips RESPELL a letter — 𐤄𐤅 suffix → 𐤅 — are by
     design and only counted.)
  2. Lone letters in the word list: the interrogative 𐤄 (no Strong's, pos inrg) was not folded
     like the H9000-H9009 proclitics ("H (the)" 1,606x in the OT); the Aramaic emphatic 𐤀 (pos
     art) now closes the word BEFORE it; any other lone letter joins the next word. After the
     loader: 0 single-letter words corpus-wide.
  3. A pair written as its bare root ("palal (Pray)") is shown as the verse's TOKEN form
     (ThaThaPalalaw), modifications woven; a pair bound to no token word ("qadash (holy)" whose
     word YaThaQadashaw already stands) is not shown as Hebrew — its English joins its
     neighbours. ("Palal" was also taken for the name of Nehemiah 3: a name now needs an
     English name gloss or a name-tagged token.) The 𐤔 chip "[𐤔]" reads "who".
  The parallel gate fails any single-letter word.
- **fieldy's saved verses** — merge-modforms.mjs --saved (render-all after reseed; Rebake
  step 5 on prod): same merge, his wording kept; translation_history row first, rich_text
  merged the same way, translation_links english_indices re-mapped (LCS + the head word into
  its form). Idempotent (a word already in full form takes its Hebrew word). Measured on a
  copy of prod: 110 of 121 Gen-3+ saved verses, 463 words; the parallel gate still passes.
- **reseed-translations.mjs now refreshes untouched OT rows** (status='none' AND rich_text='')
  from corpus.db ENG. Before, only load-english-baseline.js did — in the LOCAL translation.db,
  which prod's replaces — so prod's OT reader rows were frozen snapshots and no OT render change
  could ever reach the reader.

## The PARALLEL GATE — no glossed word may disagree with its verse's Hebrew (added 2026-10-01)

fieldy, Isaiah 4:1 "Shabai (seven) ashah (wife / individual woman)": "the 'ashah' regression crept
back … the gate must be harder. Ashah = 'fire of'. Ayashah = 'individual woman / wife'" / "there
should be a 'parallel' gate for every verse and common misconceptions like this should be tried" /
"there should not be glossed words on the translated side that disagree with the token side."

**Why it came back:** not the render (corpus.db said "ayashah (women)"). translation.db's Isaiah 4:1
row held August text — the spelling the app used before the Ayashah fix — in `rich_text`; the 2026-09-11
clobber repair (restore-clobbered-translations.mjs) restored text from rich_text, and since then the row
counted as hand-saved, so nothing touched it. audit-reading-glosses.mjs DID flag it — but was
report-only and in no pipeline.

**`server/verify-reading-glosses.mjs [corpus.db] [translation.db] [surface-index.db] [--fix]`** — the gate.
Every `word (gloss)` in translation.db (what the reader serves) and corpus.db ENG must be a Hebrew word
of THAT verse — OT: the BHS chips as the bake renders them (surface-index components, joined, plus runs
of 2-3 adjacent rows: tokens_bhs alone strips pronoun suffixes, בוֹ is the row 𐤁); NT/Apocrypha: HEB
surface rows. Prefix peeling is exhaustive (wa-ya-hayah), root family either way (rab↔rabah). ±2 verses
ONLY in drift chapters (versification-differences.json, Malachi 4, Joel, heb_offsets ≠ 0) and canon 67+
(render-corpus aligns those to neighbouring verses). Not a gloss: a word in the verse's ORIGINAL English
(text_src / web-strongs.jsonl — "though (they were)"), or a name pair. **Misconceptions**
(`lexicon/gloss-misconceptions.json` + every strongs-renumber entry with raw_root+gloss_words) are tried on
every verse, Hebrew or not. `--fix`: machine rows (status 'none' AND rich_text '') unwrap to plain English
("fig-nathan (leaves)" → "fig-leaves"), link indices shift down; a misconception is removed even from a
saved verse (history row). A non-misconception mismatch in fieldy's saved verse is NEVER rewritten:
listed in `server/gloss-gate-review.txt`, fatal only with `--saved-fatal` / PALEO_GLOSS_SAVED_FATAL=1;
sign-offs go in `lexicon/gloss-gate-accepted.json` ("ref|pair": "why").
Wired: render-all (after fix-name-forms), rebake.sh step 5 (prod, --fix), deploy-blue-green.sh (--fix, 2g).

**Retired renumber spellings — `server/renumber-forms-lib.mjs`**, used by fix-name-forms (respell,
saved verses too: "ashah (wife…)" → "ayashah (wife…)") and verify-name-forms (fail). Derived from
strongs-renumber.json `raw_root` + new `gloss_words`: translit(raw_root) is legal only where the verse's
Hebrew has a Strong's that still owns raw_root (𐤀𐤔𐤄 = H800/H801 fire) and the gloss is not the
renumbered word's meaning.

**Measured (copy of prod's translation.db, 2026-10-01):** 244 reader verses repaired, 4 saved verses had a
misconception removed (Isa 4:1 respelled; Ps 1:4, Mal 4:2 "hamah (like)", Acts 24:14 "man (according)"),
41 saved-verse items for fieldy's review. Not yet run on prod — Rebake step 5 does it.

**Also found, not fixed:** 7,322 OT + 3,313 NT verses never saved in the Studio are served as frozen
snapshots: fix-name-forms' gold "()" markers make text ≠ original_text, so isUntouchedBaselineDraft()
treats them as user overrides (no live regloss). The parallel gate now catches any wrong gloss in them.

## "Son of Ayash (man)" — maqaf pairs fused in text_paleo, aligner borrowed Strong's from elsewhere in the verse (fixed 2026-09-30)

fieldy, Matthew 16:27: "son of Ayash is never prophetic verbiage … Ban-HaAdam should be whatever
tokens are used in Ezekiel for 'Son of Man'". His call when told the cause: "these are bugs that
must be fixed, not negotiable tradeoffs."

**Root cause.** `verses.text_paleo` (HEB edition) was ingested with every maqaf DELETED, not
turned into a space: בֶּן־הָאָדָם → one word 𐤁𐤍𐤄𐤀𐤃𐤌. `verses.text` kept the boundary. heb-align.js's
`wordsOf()` preferred text_paleo, so the rule `splitWords()` already states ("maqaf is a
tokenisation BOUNDARY") never fired. Measured: the two columns differ ONLY by these joins —
23,950 fused words / 11,673 verses (every NT book, Enoch, Josephus…). A fused pair resolved only
if the same pair sat adjacent in the OT (`adjacent` tier); ben-ha'adam never does, so it got no
Strong's, and build-align-links gave English "Man" the only man-word left in the verse — 𐤀𐤉𐤔
H376 from "to every man" at the END of the Hebrew. The 46 `H1121＋H430` "Ben+HaElohim" entries in
strongs-location-overrides.json (generate-ben-elohim-overrides.cjs) were hand patches for this
same bug.

**Fixes:**
- heb-align.js `wordsOf()`: when `text` spells the same letters as text_paleo, its word
  boundaries win. build-surface-index prints `maqaf: N verses tokenised at their maqaf boundaries`.
  **Every token after a fused pair moves to a higher token_ordinal** in those verses.
- `server/remap-maqaf-ordinals.py [--apply]` — one-time migration of ordinal-keyed lexicon files:
  heb-occurrence-overrides.json (Heb 1:13 right-hand pin 58|1|13|6 → 58|1|13|8) and
  strongs-location-overrides.json (all 46 Ben+Elohim patches RETIRED into
  `_retired_maqaf_2026-09-30` in the same file — each half now resolves on its own). Refuses to
  run twice. Do NOT re-run generate-ben-elohim-overrides.cjs.
- server.js `locOverrideWordMatches()`: a location override applies only if its `word_raw` (paleo
  letters) matches the row's — a stale key can no longer relabel whatever word now sits there.
- build-align-links.mjs: (1) POSITION GUARD — a token is eligible only within 0.4 of the
  English word's relative position or 2 tokens of it (`--max-rel-dist`, `--max-tok-dist`);
  3,300 far candidates refused (John 11:27 "come to believe" → "he who comes into the world").
  (2) CONSTRUCT CHAIN — "X of [the] Y" with X on token k takes token k+1 for Y (590 picks: Son of
  Man, kingdom of heaven, Mount of Olives, book of life…). (3) LOSER FALLBACK / no ride-along —
  a word that loses its token, or rides in a neighbour's span while a better-fitting token of its
  own is free, takes that token (only if it is one of the token's top-3 learned words AND
  p ≥ 0.5 × the token it leaves: "son" moves 𐤉𐤇𐤉𐤃→𐤁𐤍, "out" does NOT move 𐤉𐤑𐤀→𐤋𐤔𐤊𐤓 "hire").
  (4) "only" removed from ENGLISH_STOP (𐤉𐤇𐤉𐤃 / 𐤓𐤒 are real words). (5) A Hebrew NAME token
  (pos nmpr) answers only a Capitalised English word (Luke 3 "yashay (son) of Yashay").
- render-corpus.mjs `hebTrNear`: the pin gate now uses the verse pickAlignedTokens matched, else
  the verse's own Hebrew; ±2 only when the verse has none. Five verses of Hebrew always contain
  𐤌𐤍 min, so `according → man` passed in verses with no min. Pin removed from term-forms.txt
  (H4481 is Aramaic "from"). The rest of that auto-generated block (saw→mashawar, children→tap,
  chief→abay, able→yad …) is still suspect — the narrowed gate now blocks most of its misfires.
- lexicon/heb-context-readings.json: hand entry `𐤋𐤁𐤍` → H1121 (le-ben, spelled like Laban H3837),
  switches only where the verse's English says son/sons/children. audit-heb-vs-english.py `--write`
  now always keeps `hand_added` entries.

**Verified against the real corpus** (device sandbox: node:sqlite shim for better-sqlite3, bake
from a /tmp COPY of corpus.db — the mounted folder can't open SQLite's -shm, `disk I/O error` —
and every process must finish inside one 3-minute call; detached processes are killed):
NT unresolved HEB tokens 8,797 → 7,145; Matt 16:27 tokens `𐤁𐤍 H1121 | 𐤄𐤀𐤃𐤌 H120` (= Ezek 2:1);
all 84 NT "Son of Man" → "Ban (Son) of Adam (Man)" (was 51 bare, 15 "Son of Ayash (Man)", Napash/
Rai/Bail/Yalad variants); all 41 "Son of God" → "Ban (Son)"; "(son)" glossed ban 155 → 420, non-ben
"(son)" 22 → 3; "man (according)" 16 → 0; HEB-auto links 23,263 → 28,047, multi-word spans 492 → 584.
Matt 16:27 renders: "For the Ban (Son) of Adam (Man) will bawaa (come) in the kabawad (glory) of
his Ab (Father) with his malaak (angels), and then he will shalam (render) to everyone according
to his maishah (deeds)."

**Run, in order (fieldy's machine) — remap and rebake back to back:** lexicon/ auto-syncs to
prod within ~30 s, and prod hot-reloads strongs-location-overrides.json, so between `--apply`
and the Rebake prod's 46 Son-of-God verses show the fused word again.
```
cd server
python remap-maqaf-ordinals.py            # dry run: 1 re-key, 46 retired
python remap-maqaf-ordinals.py --apply
node build-surface-index.js               # check the "maqaf: 11,673 verses" line
node sync-heb-tokens.mjs --check --out sync-check.txt   # then --apply
node build-align-links.mjs --out align-report.txt --apply
node render-all.mjs --surface
```
Restart the server, check /matthew/16/27 and /john/3/16, then Rebake (pushes surface-index.db +
corpus.db) and deploy (server.js changed).

## NT/Apocrypha Hebrew went missing from surface-index.db — Rebake built BHS-only (fixed 2026-09-26)

fieldy, same session, four symptoms: Rev 21:18 𐤅𐤁𐤍𐤉𐤍 read "Wabanaayan" (𐤅 fused into the root,
no [And] chip); 𐤃𐤅𐤌𐤄 in Rev 21:18 absent from the Root Explorer ("something wonky with my NT
and Apocrypha roots"); Rev 21:14 𐤔𐤋𐤉𐤇𐤉 read as chayah; "hamah (great uproar)" in place of "like".

**Root cause of the first two:** `build-surface-index.js` only baked the HEB edition with
`--heb`, and `scripts/rebake.sh` (= the widget's Rebake button) ran the bare command. The
2026-09-24 Rebake therefore rebuilt a BHS-only index (local surface_occurrences: 490,052
rows, 0 with source='HEB') and pushed it. With no HEB rows: /api/tokens live-parses
untagged tokens_nt for every NT/Apocrypha chapter (prefixes fused, suffixes lost), and the
Root Explorer (`hebNavIterate` reads ONLY surface_occurrences source='HEB') loses every
NT/Apocrypha occurrence. **Fix:** HEB is now baked by DEFAULT (`--no-heb` opts out,
`--heb` is a no-op); rebake.sh refuses to push a surface-index.db with zero HEB rows.
Verified by running heb-align against the real corpus (node:sqlite shim — set
`SQLITE_TMPDIR=/tmp` in the device sandbox, its /sessions disk is full and SQLite's GROUP BY
temp files otherwise fail as "database or disk is full", silently emptying SUF_COMPS):
𐤅𐤁𐤍𐤉𐤍 → [𐤅 And] + 𐤁𐤍𐤀 Banaa "Construction / Building" + [𐤉𐤍 Plural] = WaBanaayan.

**𐤔𐤋𐤉𐤇𐤉 (apostles of):** was 𐤔 + 𐤋 + 𐤉𐤇𐤉 (jussive of chayah). Two fixes in heb-align.js:
(1) SUF_COMPS' evidence query had `LIMIT 30`; since the 2026-09-07 "component must BE the
suffix" gate, the top 30 rows are mostly root-final letters, so only 4/38 tails ever found
evidence and the whole suffix/affixed tier was effectively off. Now `LIMIT 400` (10/38) —
**this re-enables suffix splits corpus-wide; run verify-parallel-alignment after the bake.**
(2) New `lexicon/heb-forced-readings.json` (word_raw → forms[]), read by
build-surface-index.js as `forcedReadings`: picks a reading only if resolveAll() itself
proposed it; misses are printed with what WAS offered. 𐤔𐤋𐤉𐤇𐤉 now = 𐤔𐤋𐤉𐤇 Shalayach
(H7972, lexicon "Apostle") + 𐤉 [My/Of], in 8 occurrences incl. 𐤋/𐤊/𐤅𐤋 prefixed. Not covered:
Josephus 𐤔𐤋𐤉𐤇𐤉𐤅 (tail 𐤉𐤅 has no attested evidence yet).

**"hamah (like)":** term-forms.txt pinned `like → hamah # H1992` (auto-generated from kjv_def;
H1992 is "they/them"). 1,938 NT/Apocrypha "like"s; the live re-gloss then showed lexicon
𐤄𐤌𐤄 (H1993) "great uproar". Pin removed; render-corpus VG_ROOT_NOT also bars 𐤄𐤌 from
like/such/so. Other auto-generated pins in that block look equally suspect (e.g. `every →
nashay # H802`, `himself → gap`) — worth a review pass.

**Sweep (same session, fieldy: "find and fix these regressions"):**
- **Jasper** 𐤉𐤔𐤐𐤄 (Rev 21:18, 12 NT occ.) was `adjacent`: 𐤉𐤔 "there is" + 𐤐𐤄 "here" (H6311),
  because its 3 OT verses never aligned. heb-forced-readings.json now also takes a LEXICON
  shape `{sn,pos,morph}` — accepted by build-surface-index.js only when the Strong's
  dictionary lemma's consonants spell the word exactly. Jasper → H3471, Melchizedek
  𐤌𐤋𐤊𐤉𐤑𐤃𐤒 → H4442 (was malk + [My/Of] + tzedek).
- **Lexicon over a locative-𐤄 split** (heb-align.js, automatic): a `suffix` reading whose
  tail is bare 𐤄 "[Toward]" on a word that is itself an unambiguous NON-NAME Strong's lemma
  (≥4 letters) now takes the lemma: 𐤕𐤇𐤋𐤄 tehillah (was 𐤕 + chalal + [Toward]), 𐤐𐤒𐤃𐤄,
  𐤕𐤔𐤅𐤁𐤄, 𐤍𐤇𐤌𐤄, 𐤁𐤈𐤇𐤄 … 50 words / 281 occurrences in the probe. Glosses for these
  lemmas are uncurated (show paleo) until fieldy adds them.
- `server/heb-lemma-conflicts.txt` — 576 more NT words resolved by splitting/gluing although
  the whole word is a dictionary lemma, with refs. NOT auto-fixed (many splits are right:
  𐤏𐤋𐤌𐤄 al-mah "why" vs almah, 𐤊𐤀𐤁 "like a father") — review list for forced readings.
- **Reading-text gloss audit:** `node audit-reading-glosses.mjs [--canon 66] [--out f]` flags
  every `word (gloss)` whose word is no root in its verse's Hebrew (names skipped). Baseline
  run (before the rebuild): 387k flagged pairs / 5,918 distinct — `server/reading-gloss-audit.txt`.
  Top: achad (one) 9,225, matham (men), ishah (did), kabad (great), shairay (city),
  hamah (like) … Most come from render-corpus step 5c: a word the verse's Hebrew could not
  answer for got its GLOBAL pin anyway. **5c is now gated** — the pin fires only if its
  transliteration is a root in that verse's Hebrew; otherwise the English stays plain. And
  with no HEB rows in the index, render-corpus saw NO Hebrew for any NT verse, so every
  NT word went through the blanket pins — rebuild first, then render, then re-run the audit.
- **First real run (fieldy, same day):** audit only fell 387k → 363k. render-corpus reported
  "9,884 verses glossed from their Hebrew, 35,237 rejected (Hebrew disagrees with the English —
  pins only)": for rejected verses `vgSns` is null, so STEP 5 (not just 5c) applied every pin
  blind. Step 5 now also requires the pin's transliteration to be a root in the verse's Hebrew
  (±2 verses) whenever the verse has any Hebrew at all (`pinInHebrew`). Books with no Hebrew
  keep the old fallback.
- **Second run: 363k → 350k, still high. Two more causes:** (a) the audit compared against
  tokens_nt (the other tagger) — it now reads surface-index.db's HEB rows, the same Hebrew the
  reader and render use, and counts ±2-verse matches separately (versification drift). That
  alone: 237k. (b) 16,504 `text_src` rows (Josephus 217-220 = 11.8k, 2 Esdras, Works Library)
  were captured AFTER a render, so the "pristine" English already holds "shairay (city)",
  "sadar (order)" …, and step 2 guards existing glosses, so no rebuild could ever remove them.
  render-corpus --from-src now unwraps `known-translit (English)` pairs (Strong's root
  translits, TERM/AUTO_TERM values; names excluded; gloss ≤3 words) back to English before
  rendering, and logs how many.
- sync-heb-tokens --check: 100% identical tokenization, 5,342 SN disagreements (0.5%). Sampled
  ones show the INDEX is worse in places (𐤀𐤕𐤔𐤋𐤌𐤅𐤍 Salmon → H853, 𐤅𐤉𐤔𐤉 Jesse → H3426,
  𐤅𐤌𐤕𐤍 Matthan → H4191) — the head-picker lets a particle/common word win. Hold --apply
  until that's fixed; the reader and Root Explorer read the index, not tokens_nt.

**Also:** HebrewViewer prev/next arrows + ArrowLeft/Right were dead on every HEB-only book
(`meta` came from the BHS book list → undefined → sideNav returned). Now falls back to the
master dropdown entry.

**Run, in order (fieldy's machine), then restart the server:**
```
cd server
node build-surface-index.js          # HEB now included; check the "forced readings" line
node sync-heb-tokens.mjs --check --out sync-check.txt   # then --apply if the report is clean
node render-all.mjs --surface        # like→hamah gone; reseeds translation.db
node audit-reading-glosses.mjs       # should be far below the 387k baseline
```
Then Rebake (pushes surface-index.db + corpus.db).

## NT English wiped from corpus.db and pushed to prod — load-english-baseline.js now refuses a partial baseline (2026-09-24)

fieldy: bldbible.com/parallel/luke/1-32 showed no English — "something happened that should not
be allowed. my text is gone". Cause, found by comparing corpus.db with corpus.db.bak-uvf
(2026-09-21): ALL 7,958 ENG rows for canon 40-66 were gone (OT and every other corpus intact;
translation.db intact — Luke 1:32's text is still there, but /api/translate/chapter lists verses
from corpus.db's ENG rows, so no row = no verse). english-baseline.jsonl had been regenerated
OT-only at 14:37 (apply-web-strongs.mjs writes 39 books; the NT only comes back via render-all's
merge-baseline.mjs), then load-english-baseline.js ran: its step 1 did `DELETE ... canon_id
BETWEEN 1 AND 66` and re-inserted only what the file carried. Rebake's "local corpus.db is
newer → push" step then shipped it to prod.

Fixed: load-english-baseline.js dies if the baseline lacks any of the 66 books (override
`--allow-partial`, which also scopes the DELETE to the books the file carries); rebake.sh
refuses to push a corpus.db missing English for any canon 1-66. Repair tool:
`node server/restore-eng-from-backup.js [backup.db] [--apply]` (default backup
corpus.db.bak-uvf) — ADDS rows only, only for books with zero ENG rows now. Recovery steps:
stop the server → dry run → `--apply` → restart → verify Luke 1:32 locally → Rebake (pushes
corpus.db). The NT rows come back as of 2026-09-21's render.

## Divine names & titles of Yah: gold chips + "Divine Titles" tab on /lexicon-page (added 2026-09-24)

fieldy: "lets make Alahayam and all honorific titles of Yah golden like His name ...
identify all divine titles of Yah with their verse references ... group them in their
own tab ... instances throughout the entire corpus." His calls when asked: exclude clear
false-god uses (listed separately, not gold), and the full compound set.

- **Data: `server/lexicon/divine-titles.json`** (edit this, not code; it's in
  `server/lexicon/` so `lexicon-watch` auto-commits it). `singles` (every occurrence of
  H3068/H3069, H3050, H430, H410, H433, H426, H136, H7706, H5945, H5943/H5946, H3071),
  `compounds` (Strong's sequences of consecutive words, e.g. H410+H7706 Al Shaday,
  H3068+H6635 Yahawah Tzabaawath, H6918+H3478 Qadawash Yasharal; `gold` = which members
  paint gold, `only_refs` for pairs that are ordinary words elsewhere, e.g. Yahawah Yireh
  = Gen 22:14 only), and `false_god` rules (H430/H410/H426/H433 before acher/zar/nekar/
  chadash/masekah/pesel, or in a bare construct — st=c, no suffix — before idol metals/
  nations/"the peoples", or after a named idol; plural El/Elah) + `exclude_refs`/
  `include_refs` hand overrides keyed `book:chapter:verse:H###` in the TOKENS' own (BHS)
  numbering. No transliteration is typed anywhere: labels are `nameTranslit(sn,
  getCanonicalRoot(sn))`; `en` is only an English caption.
- **Matcher: `server/divine-titles.js`** (`detectVerse`). BHS tags are trusted as-is. HEB-
  edition tokens (tokens_nt canon > 39, tokens_nt_docs) are `inferred`: their SN only
  counts if the written word (after ≤3 proclitics) starts with the root (found real junk:
  "ha-knesiyot" tagged H3071, "sho'alim" tagged H410), and the construct false-god rule is
  off for them (the NT's "God of this people Israel" is Yah).
- **Gold**: `/api/tokens` runs the matcher on the chapter's raw rows (per versification
  segment, keyed in the response's English verse space like the homograph guard) and
  wraps `res.json` to stamp `comp.divine = <title id>` on the head component of each hit
  token — every exit path (fast path, live-parse fallbacks, doc mode) gets it. Client:
  `divineCss(comp)` (WordBlock.jsx, also used by Parallel.jsx's own renderer) adds
  `divine-title` to the RENDER class only (comp.css untouched, so `css === 'root'` rules
  still work); `lib/morphColors.css` paints it the same gold as `.mod-nmpr` (Yahawah).
- **Tab**: `/lexicon-page?tab=divine` → `src/components/DivineTitles.jsx`, fed by
  `GET /api/divine-titles` (summary) + `GET /api/divine-titles/refs?id=` (per-book verse
  lists). BHS refs are converted to display numbering (`bhsToDisplayRef`, inverse of
  `resolveEnglishChapter`: Malachi 3:19 → 4:1). Index built once (~3 s full scan of
  tokens_bhs + tokens_nt + tokens_nt_docs), cached in memory and
  `server/divine-titles.cache.json` (gitignored), rebuilt when corpus.db,
  divine-titles.json or strongs-roots.json changes.

**Round 7 — highlight by baked form, not spelling.** fieldy: 𐤄𐤏𐤋𐤉𐤅𐤍 "isnt highlighting in the
verse" (Jubilees 7:27 — the display merges the separate 𐤀𐤕 token into "AthaHallayawan", so
matching the verse's word spellings against the form missed it). `divine_hits` now has a row for
EVERY title word (title_id = gold title, '' for other-gods words) with `forms_json` = {title id:
form}; /api/tokens stamps `comp.divineForms`; the tab highlights a word when
`divineForms[title] ∈ forms in view`. Raw-spelling matching removed from DivineTitles.jsx. Old
bakes have no forms_json → no marks at all until `node build-divine-titles.js` is re-run.

**Round 6 — Novel English colouring app-wide.** fieldy: "ensure glosses are properly colored
like my novel reader (this should be the case app-wide)". New `src/components/NovelText.jsx`
(`NovelText` + `novelNodes(text)`): "root (gloss)" → root in the Reader's gold (.novel-root =
Reader.css --pr-accent-dim), gloss plain, EMPTY gloss drops its parens ("Yahawah ()" →
"Yahawah"), Paleo head words drawn as glyphs — same GLOSS_RE as Reader.jsx. Wired into the
Divine Titles verse panel, Root explorer (3 verse-translation spots), Holy Land map passages,
Gloss Studio's English line, and PassageRefs.glossNodes (models/passages — was gold but kept
"()"). Reader/VersePage keep renderVerseNodesWithQuotes (whole-passage quote layout).
Concordance's verse text is source-language, not Novel English — untouched. Any NEW place that
shows translation text should render it through NovelText, never as a bare string.

**Round 5, same day.** (1) Form chips were raw BHS tokens — ETCBC-segmented, so "elohay"
(my God) read 𐤀𐤋𐤄 "Alah", like Aramaic. Forms are now the rendered word from token_surfaces
(𐤀𐤋𐤄𐤉𐤌𐤉), labels built per morpheme in fieldy's casing ("LaYahawah", "HaAlahayam",
"Alahayamay" — forms_json `words` parts → server `formLabel` via transliterateBlock), `raws`
keep highlighting working. (2) Gen 31:30/32 (Laban's teraphim) → exclude_refs. (3) One verse
open page-wide; picking a form collapses all books and opens that form's FIRST verse. (4)
applyFlatLabels (both parsers) now skips proclitic particles (mod-prep/conj/art/inrg): a fused
HEB-edition 𐤋 read "[He/it]" (FLAT_PREFIX's Aramaic imperfect) — fieldy: lamad "is supposed to
be 'to/towards'"; GRAMMAR_MAP.prep 𐤋 gloss is now "to/towards" (BHS chips need a
surface-index rebuild to show it; HEB live-parsed words show it on restart).

**Round 4, same day — the tab stays on the page.** fieldy: pick a written variant ("if i
click 'Yahaw' only those will show"), a chapter:verse loads IN the page with that word
highlighted, with an option to go to the verse; main-reader books first, other works behind
an expander. `divine_refs` now carries `form` (the hit's written word(s)); the refs endpoint
returns `[c, v, n, {form: count}]`; `forms_json` keeps up to 60 forms. DivineTitles.jsx: form
chips filter the refs; a ref opens a VersePanel (apiTokens / apiDocTokens + apiTransChapter,
cached per chapter) rendering WordBlocks, the focus word = carries a gold mark (comp.divine)
AND its source token's word_raw is one of the selected forms ("other gods" match on spelling
alone) → `.dt-focus`; "Open verse →" links out. Books: `apiBookOrder()` = what the main reader
lists (in its order); everything else (Works Library docs, unlisted books) under "More works".
Needs a re-bake (`node build-divine-titles.js`) — the old tables have no `form` column.

**Round 3, same day — BAKED, no runtime crunching.** fieldy: "this is something that'll be
baked into a database/index, my server doesnt need to be crunching for data that doesnt
change." The first version ran the matcher live (a ~3 s full-corpus scan on first tab load,
plus a per-chapter detection pass inside /api/tokens). Now `server/build-divine-titles.js`
bakes `divine_hits` (one row per gold word, tokens' own numbering, src BHS/HEB/DOC),
`divine_refs`, `divine_titles`, `divine_meta` INTO `surface-index.db`; it runs at the end of
`build-surface-index.js` and standalone (`node build-divine-titles.js`, ~30 s). `rebake.sh`
re-bakes just these tables when `lexicon/divine-titles.json` / `divine-titles.js` /
`build-divine-titles.js` is newer than the index, then pushes surface-index.db as usual.
server.js only reads (an indexed lookup per chapter for gold; the tab's summary is memoized;
BHS refs converted to display numbering on read). An index without these tables → no gold,
503 on the tab. Also tightened HEB-edition/DSS 2-letter titles (Yah, Al): the word must BE
the root, optionally after 𐤅 — Megillat Ta'anit's Aramaic 𐤁𐤉𐤄 "in it" was being counted as Yah.
Verified by baking into a scratch db with a node:sqlite shim for better-sqlite3 (this
sandbox's native binding can't load) and reading it through the real server.js block.
Hand-curation stays in divine-titles.json (`only_refs`, `exclude_refs`, `include_refs`).

**Round 2, same day** — fieldy: "ilayawan (most high) ... Yahawah-YaRaah ... AHayah Ashar
AHayah ... Yah ... can you think of others". (Ilayawan 327, Yah 67, Yahawah Yireh were already
in round 1.) Added 47 more, evidence-checked against the corpus: Ahayah Ashar Ahayah + the
second "Ahayah sent me" (Ex 3:14), Imanawal (H6005), ha-Shaym (Lev 24:11/16), Shaym Yahawah
(108), Yahawah Yahawah (Ex 34:6), Yah Yahawah, Halalaw-Yah, the Isaiah 9:5 names, Pachad
Yatzachaq, Malak HaKabawad (Ps 24), Adawan / Shapat Kal HaAratz, Natzach / Maqawah / Raah /
Abayn Yasharal, Qadawash Yaiqab, ten Al- and Alahay- epithets (faithfulness, knowledge,
vengeance, glory, of old, everlasting, truth, justice, spirits of all flesh ...), Ruach
Yahawah / Alahayam / HaQadash, and five Aramaic (Alah Ilaya, Mara Malkayn, Malak Shamaya ...).
Pairs that are ordinary adjacent words elsewhere are pinned with `only_refs` after reading
their hits (e.g. "Alahay Iwalam" hit Ps 45:6 "your throne, O God, is forever" — pinned to
Isa 40:28 + Rom 16:26). Matcher change: compound titles may now CHAIN through a shared word
("Shaym Yahawah" + "Yahawah Alahay Yasharal"); only a title wholly inside another is dropped.

**Verified** (device sandbox, no better-sqlite3): the matcher + the whole server block run
against every real BHS/HEB row piped in via python sqlite3 — 53 titles, e.g. Yahawah
7,133, Alahayam 6,369, Al Shaday 11 (Gen 17:1 … Ezek 10:5 + 4 HEB-edition books),
Yahawah Tzabaawath 248, 180 "other gods"; Gen 17:1 marks come out right (Al + Shaday =
al-shaday, Yahawah = yahawah, verbs untouched). `node --check` + esbuild on every edited
file. **Not run live** — restart the server and rebuild the frontend, then check Genesis
3:1 in Parallel (Alahayam glyphs/translit gold like Yahawah) and /lexicon-page → Divine
Titles. Known limits: rules miss some false-god uses (e.g. "gods" said by pagans with no
tell-tale neighbour — add them to `exclude_refs`), and the Reader's reading-text column
is unchanged (already gold for every transliteration).

## Widget didn't pop up after the scheduled-task restart -- added logging, still unconfirmed (added 2026-09-24)

fieldy re-ran `setup-observability-task.ps1` (it registered cleanly, printed its normal
success output), then restarted the `'bldbible observability widget'` task from Task
Scheduler's own UI -- and nothing appeared. No error, no window, nothing.

**Most likely cause, not yet confirmed**: `observability-widget.ps1`'s own single-instance
mutex (`Global\PaleoStudioObservabilityWidget`, added 2026-09-22 for exactly this class of
"two copies running" problem). fieldy had been running the widget "directly" in a visible
console earlier this same day (to verify the bake-freshness fix, per my own instructions in
the entry above) -- if that instance is STILL alive in the background (minimized, or just
never actually closed, since the widget's own "x" only hides to tray rather than quitting),
it's still holding the mutex, so the Task-Scheduler-launched copy hits the guard and exits
immediately and completely silently. Should show as an already-present crowned-lion icon in
the system tray (possibly in the hidden/overflow icons) that a click would bring back into
view -- or, if that process actually crashed after acquiring the mutex but before creating
its tray icon, as a leftover `powershell.exe` in Task Manager with no visible icon anywhere,
which would need to be ended by hand to free the mutex.

**A real, separate bug this surfaced**: BOTH the mutex-refusal exit in
`observability-widget.ps1` and any failure inside the new `observability-widget-hidden.vbs`
launcher (added earlier today) were completely silent -- no trace in any log, anywhere,
making "did this even run" and "why didn't it show up" both unanswerable from the outside.
Fixed:
- `observability-widget-hidden.vbs` now writes one line to `~\observability.log` on every
  single invocation attempt (what it's about to launch), and explicit, logged failures if
  `powershell.exe` or `observability-widget.ps1` itself can't be found -- mirroring the
  defensive `fso.FileExists` checks `observability-collector-hidden.vbs` already does for
  `bash.exe`.
- `observability-widget.ps1`'s single-instance mutex check now also logs to the same
  `~\observability.log` before its silent `exit 0`, spelling out exactly what to check
  (tray icon vs. Task Manager) rather than just disappearing.

**Not resolved yet** -- this only makes the NEXT occurrence diagnosable; it doesn't tell us
which of the above actually happened this time, since neither logging addition existed yet
when fieldy hit this. fieldy: please check (in this order, cheapest first) (1) the system
tray, including hidden/overflow icons, for an existing crowned-lion icon and click it; (2)
Task Manager for a `powershell.exe` process to end if no tray icon turns up; (3) after
pulling this fix and restarting the widget task again, `Get-Content ~\observability.log
-Tail 20` -- it should now show either a normal "launching ..." line followed by the window
actually appearing, or the specific reason it didn't (mutex held / file not found).

## Rebake button + no-console widget launch + Bake ToolTip (added 2026-09-24)

fieldy's follow-up after the "0 behind GitHub" bake-freshness entry above went live and
he restarted the widget to check it, verbatim: "its running now but its launching a
terminal window that must stay open, i dont like that -- also how do I know the corpus
status? id like a button in the widget for syncing the databases." Three separate small
asks, all handled in `scripts/observability-widget.ps1` (plus one new file and one
updated setup script):

**1. No more console window.** He'd run `observability-widget.ps1` "directly" (that
file's own dev/debug instructions, which I'd pointed him at to verify the previous fix)
-- that opens a normal visible PowerShell console the WPF window is a child of, so
closing it kills the widget. Fix: added `scripts/observability-widget-hidden.vbs`, the
same `wscript.exe` + `WshShell.Run(cmd, 0, False)` pattern this project already uses for
`observability-collector-hidden.vbs`/`lexicon-watch-hidden.vbs`/
`studio-sync-watch-hidden.vbs` -- genuinely hides the launched process's own window,
which is more reliable than trusting `powershell.exe -WindowStyle Hidden` by itself (the
scheduled task's PREVIOUS widget registration relied on exactly that flag, which is
apparently what let a console show through here). Updated
`scripts/setup-observability-task.ps1` so the `'bldbible observability widget'`
scheduled task now launches through this vbs too (via `wscript.exe`, matching the
collector's own registration), and removed the now-dead `$PowershellExe` lookup that
registration no longer needs. fieldy can either re-run that setup script (elevated, as
before) so this takes effect at next logon, or just double-click
`scripts\observability-widget-hidden.vbs` directly right now -- no elevation needed for
that, it's a plain `.vbs` double-click like the other watchers already use.

**2. "How do I know the corpus status?"** The Bake line only ever said OK/STALE, no
timestamps. Added a `ToolTip` on `$BakeText` built from the exact fields
`observability-status.mjs`'s `localBakeFreshness()`/`parseProdBakeStat()` already collect
-- hovering the Bake line now shows local `surface-index.db`/`corpus.db`/
`build-surface-index.js` mtimes and prod's `surface-index.db`/`corpus.db` mtimes (or "no
bake data" / "unreachable via ssh" when a side isn't known), no new data collection
needed, just surfacing what was already being polled.

**3. "A button... for syncing the databases."** New "Rebake" Action button, same 2-click
arm/confirm safety pattern as Deploy (it also ends in a prod container swap). Deliberately
does NOT invent new remote logic -- it chains three scripts this project already has and
already trusts, in the exact order this file's own "not run this session" instructions
have been telling fieldy to run by hand after every stale-bake diagnosis:
```
node build-surface-index.js                                        (rebuild locally)
DB=surface-index.db bash scripts/sync-corpus-to-prod.sh widget-rebake  (push to prod)
ssh paleo-prod "sudo -n bash -c 'cd /root/paleo-studio && ./deploy-blue-green.sh'"
```
Found `scripts/sync-corpus-to-prod.sh` while researching this (wasn't previously in this
file's own text) -- it's the SAME script the `feedback_prod-data-direction` project note
already documents as the accepted way to push a batch-built DB like `surface-index.db`
local-to-prod (checkpoints both copies' WAL, backs up prod's current file, uploads,
verifies the byte size matches EXACTLY before touching anything live, atomic swap,
prunes old backups) -- reusing it here instead of writing a new raw-ssh-rebuild path
means Rebake inherits all of that script's existing safety for free. The final
`deploy-blue-green.sh` step (same remote command the Deploy button already runs) is what
makes the running containers actually pick up the freshly-pushed file via prod's existing
zero-downtime swap, instead of a raw `docker restart` that would cause a real, if brief,
outage. All three steps run in one chained `&&` command so a failure at any step stops
the rest (a bad local rebuild never gets pushed; a bad push never gets deployed), logged
to a new `rebake.log` (mentioned in the Logs button's own comment alongside the other
per-action log files).

**Verified**: XAML re-parsed clean with the same standalone-file + `xml.etree.ElementTree`
method used to catch and fix the earlier `--`-in-a-comment bug (see the CORRECTION entry
above) -- this round's edits added zero new `<!-- -->` comments, only PowerShell `#`
comments (outside the XAML block, unaffected by that rule) plus new `$window.FindName`
wiring and click-handler code, so the main risk here was a different one: this session's
device-bridge sandbox ran out of local disk mid-edit (a SEPARATE, shared, already-nearly-
full filesystem on fieldy's own machine used for Claude's shell access there -- NOT
`paleo-studio`'s own disk or repo, nothing to clean up in this project over it) and its
shell access broke entirely partway through ("Failed to create bridge sockets"). Finished
this session's remaining edits by staging files through the (still-working) file-transfer
side of the bridge instead of the broken shell side, editing/verifying them in Claude's
own separate cloud workspace, and committing the results back -- same end result, just a
different path to it. Confirmed no duplicate XAML `Name`s, balanced braces/parens across
the whole script, and `RebakeBtn`'s `FindName` wiring + all its click-handler references
resolve consistently. **Could not actually run PowerShell** to confirm the button/tooltip
work end to end (same standing constraint as every widget change this session) -- fieldy,
please confirm: the widget opens with no console window at all when launched via the new
vbs or a fresh scheduled-task run, hovering Bake shows real timestamps, and Rebake's
"Confirm?" flow does what the log (`~\rebake.log`) says it did.

## Observability widget now watches surface-index.db bake freshness, not just git sync (added 2026-09-23)

fieldy, after the Badagahath/Mawath entries above sent him to check bldbible.com and it
was STILL showing the pre-fix output there even though the widget's "Prod: 0 behind
GitHub" line said prod was fully caught up: "the fact prod doesnt have it is the
problem, i thought my environments were synced. thats something that should be known
in my observability widget." He's right that this is a real, previously-unwatched gap,
not user error: git-sync status and bake freshness are two completely different axes.
`surface-index.db` is a **gitignored, per-box build artifact** — `entrypoint.sh`
symlinks it (along with `corpus.db` and the rest of `DB_FILES`) from the persistent
`/data` volume into the running container at boot, and nothing in the automated
`deploy-blue-green.sh` flow ever runs `node build-surface-index.js` — that's always been
a manual step (see the Badagahath entry's "Not run this session" instructions above). So
a box can show "0 behind GitHub" — meaning its CODE is current — while still serving a
`surface-index.db` baked before the latest `corpus.db` content or the latest parser fix
landed, exactly what happened here. Git sync literally cannot see this; it was never
going to self-report as "behind" on anything.

**What changed, concretely:**

- `scripts/observability-status.mjs`: added `localBakeFreshness()` (new consts
  `SURFACE_INDEX_PATH`/`CORPUS_DB_PATH`/`BUILD_SCRIPT_PATH`, all under `server/`) — plain
  `fs.statSync` mtime comparison, stale if `surface-index.db` predates EITHER
  `corpus.db` (new source data) or `build-surface-index.js` itself (a parser fix that
  hasn't been re-baked yet, which is exactly the Badagahath/Mawath shape). Returns
  `{known, surface_index_mtime, corpus_db_mtime, build_script_mtime, stale, stale_vs}` —
  `known: false` (distinct from `stale: false`) when either file is simply missing, so a
  fresh checkout with no bake yet reads as "no data," not a false "OK."
- `checkProd()` gained one more `ssh` call (`stat -c '%Y' <dir>/surface-index.db
  <dir>/corpus.db`, no `sudo` needed since `PALEO_PROD_DATA_DIR`, default
  `/mnt/paleo-data`, is the world-readable host path bind-mounted to `/data` — unlike
  `RREPO`'s root-owned checkout, which is why the git/docker checks above it DO need
  `sudo -n bash -c '...'`) — parsed by the new `parseProdBakeStat()` into the same
  `{known, surface_index_mtime, corpus_db_mtime, stale}` shape, attached as
  `prod.surface_index`. New env var: `PALEO_PROD_DATA_DIR` (default `/mnt/paleo-data`),
  same override pattern as `PALEO_PROD_HOST`/`PALEO_PROD_REPO`.
- `status.local.surface_index` and `status.prod.surface_index` both land in
  `status.json`; `pollOnce()`'s `problems[]` array gets two new lines
  (`local surface-index.db stale (older than ...)` / `prod surface-index.db stale
  (older than corpus.db)`) so this shows up in the collector's own console log the same
  way every other drift already does.
- `scripts/observability-widget.ps1`: one new XAML row (`BakeText`, row 7, right under
  Site — pushed Actions/AutoFix+LastChecked/Pending-files/Commit-box down one row each,
  window height 540→560) reading `"Bake: local <OK|STALE|?> / prod <OK|STALE|?>"`,
  color-coded via the existing `Get-Brush` helper: red if either side is known-stale,
  green only if both are known-fresh, gray (the "?" case) whenever either side is
  unknown — file missing locally, or prod unreachable so its own `stat` never ran.
  `Set-Waiting` also blanks `$BakeText.Text` now, same as every other status line.

**Verified**: `node --check scripts/observability-status.mjs` passes. Could NOT run
`scripts/observability-widget.ps1` itself this session — no PowerShell in this
device-bridge sandbox's Linux VM (same standing constraint documented throughout this
file for anything Windows-only) — so the XAML/row-shift edits were made surgically with
exact anchor-string matches (the same method used for `tests/extract-parse.cjs` and this
file's own splices above) and re-verified by `grep`-ing every `Grid.Row="N"` back out
afterward to confirm 0 through 11 are each used exactly once with no gaps or
duplicates, but **fieldy should actually open the widget once after pulling this** to
confirm the new row renders and doesn't clip at the bottom of the window before trusting
it unattended.

**Not done here, deliberately**: no auto-resolve for a stale bake — same reasoning this
file's "Auto-resolve — deliberately narrow" note already gives for uncommitted local
changes: running `node build-surface-index.js` (and, on prod, restarting the container
afterward) is not something that should ever fire unattended off a poll loop; the widget
surfaces it, fieldy decides when to rebake. Also didn't wire a one-click "Rebake" Action
button this session (the widget already has a whole Actions panel this would fit
naturally into, same pattern as Pull/Push/Deploy) — flagging as an obvious, low-risk
follow-up if fieldy wants it, but out of scope for what was actually asked ("that's
something that should be known" — visibility first).

Left in the connected folder, safe to delete: `_claude_scratch_bake_freshness_section.md`
(this session's own scratch file used only to splice the section above into this file —
same delete-permission wall as every other stray file already flagged in this session's
other entries; `rm` failed with `Operation not permitted`, not a new issue).

**CORRECTION, same day — the widget I shipped above broke on first run, and here's why:**
fieldy pasted back a wall of PowerShell errors — every single status line
(`$LocalGitText.Text`, `$ProdText.Foreground`, `$FileChecklistPanel.Children.Clear()`, etc,
not just the new `$BakeText` one) failing with "The property 'X' cannot be found on this
object" or "You cannot call a method on a null-valued expression." That pattern — literally
EVERY control null, not just the new one — means `$window` itself never got built:
`[xml]$xaml = @"..."@` (the PowerShell cast of the whole XAML heredoc to an `[xml]` object)
must have thrown, which left `$window` uninitialized, which makes every later
`$window.FindName(...)` return `$null` (a non-terminating error in PowerShell, so the script
keeps running its 5s timer forever, silently broken, rather than crashing outright — that's
why the SAME wall of errors repeats every 5 seconds in fieldy's paste instead of appearing
once).

**Root cause, found by re-parsing the XAML block standalone**: the NEW XML comment I added
for the BakeText row contained a literal `--` (two consecutive hyphens) in its body: `"...vs.
corpus.db / build-surface-index.js -- the drift..."`. **XML comments cannot contain `--`
anywhere in their content** — that's a hard rule of the XML spec, not a WPF quirk — and
`[xml]` in PowerShell is a strict `System.Xml.XmlDocument.LoadXml` cast that enforces it. My
own writing habit of using `--` as an em-dash stand-in (visible all over this very file's `#`
comments, which are outside the XAML block and totally unaffected) is exactly the wrong habit
to bring INSIDE an `<!-- -->` XAML comment. The three pre-existing XAML comments in this file
(Row 0, the Actions panel, the pending-files block) all happened to use single hyphens or
spelled words instead — so this bug was original to my edit, not a pre-existing landmine.

**Fixed**: reworded that one comment to use `:` instead of `--` (`"...build-surface-index.js:
the drift..."`) — no functional change, XML-comment text only. **Verified properly this
time**, not just by eyeballing it: extracted the XAML block (lines between `[xml]$xaml = @"`
and the closing `"@`) into its own file and ran it through a real XML parser
(`xml.etree.ElementTree.parse`) — confirms clean parse — and separately regex-scanned every
`<!--...-->` comment body in that block for a literal `--` — zero matches, all four comments
clean. Re-confirmed `Grid.Row="0"` through `Grid.Row="11"` still each appear exactly once with
no gaps. **Could not go further than that**: still no PowerShell in this sandbox to actually
run `[Windows.Markup.XamlReader]::Load` itself, so this is "provably valid XML with the right
row numbering," not "confirmed to run" — fieldy, please restart the widget (kill it from Task
Manager or `taskkill /F /IM powershell.exe` if the tray icon's Exit doesn't fully clear the
single-instance mutex, then re-launch via the scheduled task or directly) and confirm the
window actually opens with real status text again before trusting this.

**Lesson for future Claude edits to this file specifically**: any text going INSIDE an
`<!-- -->` block in `observability-widget.ps1`'s XAML heredoc must never contain `--`, and
should be spot-checked with an XML parser (not just `node --check`, which only validates
JavaScript — this file has zero JS in it — and not just visual inspection, which is exactly
what missed this the first time) before calling a XAML edit to this file done. This class of
bug is nasty specifically because it fails SILENTLY into a "wall of nulls" every-5-seconds
loop rather than a clean crash, so it looks like a deep structural problem when it's actually
one bad character in a comment.

## Genesis 3:3's "temutun" (H4191, "die/death") root not shining — ALREADY FIXED in code; local `surface-index.db` looks fresh, production (bldbible.com) is the one still stale (found 2026-09-23)

fieldy flagged a screenshot of Genesis 3:3 in Parallel (BHS, bldbible.com): the word tagged
H4191 shows "ThaMathaw" (gloss "death `[She/it·His]`") — fieldy, verbatim: "the true root
'mawath' is not shining in the tokens. should be ThaMawathaw". He's right about the target
spelling: H4191's canonical root (`strongs-roots.json["H4191"]` — same value in both the
live `server/lexicon/strongs-roots.json` and the stale top-level duplicate, so that's not the
culprit here either) is 𐤌𐤅𐤕, Mem-Vav-Tav, "Mawath" — but the Hebrew word in question,
תְּמֻתֽוּ/ן ("temutun", Qal imperfect 2mp of מות "die" — OSHB `lemma="4191"
morph="HVqi2mp/Sn"`, Gen.3.3, confirmed straight from the OSHB/morphhb WLC XML fetched fresh
from GitHub, same source + same no-DB-access method as the Badagahath entry above), is a
classic Ayin-Vav "hollow root" verb: the imperfect stem regularly drops the root's own MIDDLE
letter (the Vav), so the actually-written consonants are only Taw(prefix)-Mem-Tav-Vav(2mp
ending) — the root's own Vav never appears in the surface at all, just like Psalm 119:33's
long-standing "Known open case" (הוֹרֵנִי, a Pe-Yod root substituting Vav for its own Yod) —
same general class of gap (a canonical root letter absent from a weak-verb's written form),
different specific shape (missing MIDDLE letter here, not a substituted one).

**Verified against the CURRENT code, and it's already correct — this looks like the same
"stale bake" shape as the Badagahath entry above, not a live bug.** Built the token exactly
as OSHB tags it (`sp=verb|pdp=verb|vs=qal|vt=impf|ps=p2|gn=m|nu=pl|pfm=T=|...`, surface
𐤕𐤌𐤕𐤅 — Taw-Mem-Tav-Vav) and ran it through BOTH parsers with their real, current logic:
- `build-surface-index.js`'s `parseToken` (`PALEO_PARSE_ONLY=1` harness): root component
  comes back as the FULL restored 𐤌𐤅𐤕 (translit "Mawatha", `true_root`/`lemmaTranslit`
  both "Mawath", gloss "death") — the middle Vav is already being added back in, not
  dropped. Whole rendered word: 𐤕𐤌𐤅𐤕𐤅 = Tha + Mawath + w = "ThaMawathaw", exactly what
  fieldy expects.
- `server.js`'s `parseHebrewData` (via the now-fixed `tests/extract-parse.cjs`/
  `parse-extract.cjs` — see the Badagahath entry above for that fix): same result,
  `display_root` shows the raw defective surface (𐤌𐤕) was correctly recognized as an
  under-attested spelling of the FULL canonical root 𐤌𐤅𐤕, which is what actually renders.
  Only one token/one row is involved here (no standalone-prefix-token merging like
  Badagahath needed), so there's no extra `groupSurfaceTokens`/`WordBlock.jsx` layer to
  second-guess — whatever the bake says is what ships.

So the root-restoration logic for THIS shape of hollow-root defective spelling is already
solid in the code sitting in the connected folder. (The 𐤕 prefix chip reads "[She/it]" and
the 𐤅 suffix chip reads "[His]" — both look semantically odd for a 2mp verb, but that's the
FLAT_PREFIX/FLAT_SUFFIX "one letter, one meaning" system working exactly as designed
elsewhere in this file: bare 𐤕 always says "She/it", bare 𐤅 always says "His", regardless of
the real person/number — not a bug, not what fieldy flagged.)

**Timestamps point at production lag, not a code gap, but with a wrinkle worth fieldy's own
check.** `server/surface-index.db` on this dev machine is now dated **2026-09-22 15:38:44
UTC** — AFTER `server/corpus.db` (2026-09-21 23:55) and AFTER `build-surface-index.js` itself
(2026-09-21 18:12) — i.e. someone (presumably fieldy, following the Badagahath entry's
instructions) already reran `node build-surface-index.js` locally since that entry was
written. Since that rebuild used the exact same `build-surface-index.js` I just tested above,
**Genesis 3:3 should already read correctly on fieldy's own local server** if the running
process has been restarted since 15:38:44 UTC yesterday to pick up the fresh file. The
bldbible.com screenshot is production, a separate deploy (see "Production deployment" below)
that lags the local rebuild by definition — same standing gap as Badagahath, not a new one.
**Worth fieldy explicitly confirming, though**: check this exact verse against his own local
dev server (not bldbible.com) before assuming a rebuild+redeploy alone fixes it — if it's
STILL wrong locally despite the fresh bake, that would mean the local server process itself
hasn't been restarted since the rebuild (nothing here can tell the two apart without him
looking), not that the code is wrong.

**Separate, unconfirmed side-finding — flagging, not asserting:** OSHB tags this word's
morph as `Vqi2mp/Sn` — the trailing `Sn` segment is the paragogic Nun (the ן that makes
"temutun" rather than plain "temutu"), NOT a pronominal suffix. `server/ingest-bhs-oshb.py`'s
suffix-splitting block only recognizes a trailing morph segment starting with "Sp" (pattern
`Sp(\d)([mfbc])?([sp])?`) as a real pronominal suffix; `"Sn".startsWith("S")` still enters
that branch, `mm` fails to match, `prs_code` stays unset, but the code UNCONDITIONALLY does
`seg_morphs = seg_morphs[:-1]` and `seg_texts = seg_texts[:-1]` regardless of whether `mm`
matched — silently dropping the paragogic Nun's own morph AND its own text segment (the
literal ן letter) from the row that gets ingested, rather than keeping it as its own token or
folding it into the verb's own `nme`/`vbe`. **This was traced only in `ingest-bhs-oshb.py`
directly (line-read, no DB access) — I could not confirm whether this script is actually what
populated the real `corpus.db`/`tokens_bhs` currently on disk, or whether some earlier/
different ingestion path handled `Sn` correctly and this script (written to "reproduce the
exact format," per its own header) simply has its own bug that was never exercised on a
paragogic-Nun word before.** If it IS the real gap, the symptom would be a MISSING final
Nun letter on every paragogic-Nun form in the corpus (2mp/3mp imperfect emphatic forms) —
its own "no eliding" violation, independent of the root-restoration question fieldy actually
asked about. Not fixed or touched this session — flagging for fieldy to check against the
real `tokens_bhs` row for this exact word (`SELECT word_raw, morph FROM tokens_bhs WHERE
book_id=1 AND chapter=3 AND verse=3 AND strongs='H4191'`, from a machine that can actually
open `corpus.db`) before deciding whether it needs a fix at all.

**Not run this session** (same standing DB-access constraint as every entry above/below).
Nothing to rebuild for the root-restoration finding itself — the code was already right;
just confirm locally, then make sure production has the same `build-surface-index.js` rebuild
+ restart that Badagahath already needed. If fieldy's own `tokens_bhs` check above finds the
paragogic Nun really is missing corpus-wide, that's a new, separate ingestion fix — not
attempted here since it couldn't be verified against the real data.

## Badagahath (H1710, "fish", Genesis 1:28 Parallel/Hebrew-extra) missing its prefix/suffix chips — STALE `surface-index.db`, not a code bug (found 2026-09-22)

fieldy flagged a screenshot of Genesis 1:28 in Parallel (Hebrew extra, bldbible.com): every
other prefixed/suffixed word in the verse shows its modification bracket (WaBalwap "flying
thing `[And·in]`", IlaHaAratz "Earth/land `[over·Causing]`", HaRamashath "creep/move about
`[Causing·Feminine]`") but Badagahath (H1710, "fish") shows bare "fish" with NO bracket at
all — fieldy, verbatim: "Badagahath has modifications that are not emphasized, ba(in)
th(feminie)". He's right about what the word IS: בִּ/דְגַ֤ת = Bet preposition "in" (its own
OSHB token) + H1710's construct-state feminine singular noun, whose ATTESTED spelling ends
in Tav (the construct fem ending) where the canonical root (`strongs-roots.json["H1710"]` =
𐤃𐤂𐤄, "Dagah") ends in He — exactly the class of construct-state ending-mutation this file's
"no eliding" rule and the H6310 Peh/Pahay fix (see "No eliding regressions in Leviticus 24"
below) already cover for other roots.

**Traced with no DB access** (same standing sandbox constraint documented throughout this
file — this device-bridge sandbox's `better-sqlite3` binding is `invalid ELF header` through
this bridge too; confirmed again this session, and deliberately NOT worked around by
`npm rebuild`-ing a Linux-native binding in place, since `server/node_modules` lives in the
connected folder shared with fieldy's real Windows/MINGW64 checkout and overwriting the
working Windows binary there would break his actual dev environment for a diagnostic-only
need). Got the REAL morphology for this exact occurrence not by guessing but by fetching the
actual OSHB/morphhb WLC Genesis XML directly from GitHub (`raw.githubusercontent.com/
openscriptures/morphhb/master/wlc/Gen.xml` — the same public source `server/ingest-bhs-
oshb.py` itself pulls from) and reading Gen.1.28 straight out of it: `<w lemma="b/1710"
morph="HR/Ncfsc">בִּ/דְגַ֤ת</w>` — one OSHB `<w>` element, "/"-split (per `ingest-bhs-oshb.py`'s
own splitting logic) into TWO token rows: a standalone `prep` token (word_raw=𐤁, strongs
synthesized H9003) and an H1710 `subs` token tagged `gn=f|nu=sg|st=c` whose surface is the
construct spelling 𐤃𐤂𐤕 (Dalet-Gimel-**Tav**), not the root's own 𐤃𐤂**𐤄**.

**Verified the CURRENT code against this real data, two independent ways, and both are
already correct:**
- `build-surface-index.js`'s `parseToken` (the actual OFFLINE BAKER that writes
  `surface-index.db`'s `components_json` — confirmed by reading its call site,
  `components_json: JSON.stringify(components)` written verbatim with no post-filtering),
  run via the file's own `PALEO_PARSE_ONLY=1` harness against the H1710 token alone: returns
  the FULL restored root (𐤃𐤂𐤄, translit "Dagaha", gloss "fish") plus a SEPARATE suffix
  component (`{paleo:'𐤕', translit:'th', translation:'[Feminine]', css:'nme-f',
  bakedSplit:true}`) — exactly right, no eliding, modification visible.
- `server.js`'s `parseHebrewData` (the live-parse reference path) against BOTH tokens
  together, via `tests/extract-parse.cjs`/`tests/parse-extract.cjs`. **This extractor was
  itself broken** — it never sliced `nameTranslit` (added to `server.js` well after the
  extractor's 1500-line `parseHebrewData` window, for the Har-Al/Yashar-Al hyphenated-name
  spelling), so any word with a resolved root threw `nameTranslit is not defined` the moment
  it ran standalone. Fixed `tests/extract-parse.cjs` to also slice `nameTranslit` +
  `hyphenAllowlist`/`HYPHEN_ALLOW_PATH`/`_hyphenAllow` + `normSn`, the same targeted
  find-the-function-and-its-close pattern the file already uses for `loadLexicons` — this is
  a real, general fix to the test tooling (every future use of this extractor needed it, not
  just this diagnosis), not a one-off hack. Regenerated `tests/parse-extract.cjs` clean
  (`node tests/extract-parse.cjs`) and re-ran `tests/index-builder-consistency.test.cjs` —
  still passes. With the extractor fixed, `parseHebrewData` on the real two-token input
  correctly produces THREE components for one merged word block: prep "In" (`mod-prep`),
  root "fish" (full 𐤃𐤂𐤄 restored), suffix "[Feminine]" (`nme-f`) — confirming
  `groupSurfaceTokens` (the `/api/tokens` fast-path function that folds baked
  `surface-index.db` rows into displayed word blocks — traced it too: it correctly
  accumulates a standalone `prep`-pos row into `pending` without flushing, same as
  `parseHebrewData`'s `pendingComponents`/`flushWordBlock`) and `WordBlock.jsx`'s
  `computeWordParts` (the client-side bracket builder — strips `[...]` from each non-root
  component's `translation`, drops it only if empty or identical to its own transliteration,
  otherwise joins every surviving one with `·` inside one bracket) both already handle this
  combination — prefix-only standalone token immediately followed by a construct-state
  feminine noun — correctly. Nothing in the current code needed a change for this specific
  word.

**So why does production show nothing?** File-mtime evidence on fieldy's own dev machine
(not proof of production's exact state, but the same mechanism): `server/surface-index.db`
was last built **2026-09-21 18:24:38 UTC**, but `server/corpus.db` was modified **later the
same day, 23:55:21 UTC**, and `server/server.js` was edited later too (19:02:26 UTC) — i.e.
the surface index driving the Parallel/Reader chip display on fieldy's own machine already
predates both the current code and the current `corpus.db` content it should have been baked
from, before production (a separate, further-behind deploy — see "Production deployment"
below) even enters the picture. This is the identical "stale bake, not a live code bug"
failure mode as the Shanahayam entry directly below this one and the Leviticus 24 Nathan/
"YaThan" case — same file, same standing lesson: a correct code fix is invisible until
`surface-index.db` is actually rebuilt from it.

**Not run this session** (same standing DB-access constraint). Before calling this fixed:
```
node build-surface-index.js
```
then restart the server (this is the CHIP/component-breakdown surface — unlike the
Shanahayam entry below, this does NOT need the `apply-web-strongs.mjs` → `load-english-
baseline.js` → `render-all.mjs --surface` reading-text pipeline, since Badagahath's reading-
text prose was never the complaint; only `build-surface-index.js`, which reads straight from
the CURRENT `corpus.db` + CURRENT parser code and rewrites `surface-index.db`). Verify:
Genesis 1:28 in Parallel (Hebrew extra) — Badagahath's chip should read "fish `[in·Feminine]`"
(exact wording per the flat-label system: `GRAMMAR_MAP.prep['𐤁']`="in", `FLAT_SUFFIX['𐤕']`=
"Feminine"), matching the bracket style already showing correctly on WaBalwap/IlaHaAratz/
HaRamashath in the same verse. Then repeat the standard deploy step for production
(`git push` + `~/deploy.sh`/`pexec node build-surface-index.js` against the box's own
`corpus.db`, per "Production deployment" below) — fieldy's own machine being stale doesn't
by itself prove production needs the identical rebuild, but nothing suggests production is
AHEAD of fieldy's own dev checkout either, so treat both as needing the rebuild until
verified otherwise.

Left in the connected folder, safe to delete: `_diag_badagahath.cjs`, `_diag_badagahath2.cjs`
(this session's scratch verification scripts) and `tests/.tmp-index-builder-parseToken.cjs`
(a stray temp file `tests/index-builder-consistency.test.cjs`'s own cleanup step left behind
— its `unlinkSync` hit the same delete-permission wall this sandbox always hits inside the
connected folder, not a new bug in that test). `tests/extract-parse.cjs`'s fix and the freshly
regenerated `tests/parse-extract.cjs` are real, kept changes, not scratch.

## Shanahayam (H8141, "year") rendering as Shanayam/"two" in the reading text — STALE BAKE, not a live code bug; already fixed in code 2026-09-12, never rebaked (found 2026-09-21)

fieldy flagged Leviticus 25:8 in Parallel (BHS): every chip correctly reads "Shanahayam
[Year] [Plural]" tagged H8141, but the reading-text ("Novel English") surface shows "shanayam
(two)" for the identical words — "pretty much every occurrence that should be Shanahayam
(year) is getting shanayam (two) — need this fixed across the corpus."

**Traced with no DB access (same standing sandbox constraint — this device-bridge sandbox's
`better-sqlite3` binding is `invalid ELF header` through this bridge too, not just the
Windows-native one referenced elsewhere in this file) purely from git history, file mtimes,
and direct execution of the real functions against hand-built inputs — no guessing.**

**The two symptoms are two different bugs stacked on each other, both already understood:**

1. **The wrong TRANSLITERATION ("shanayam" instead of "Shanahayam") is baked into
   `server/english-baseline.jsonl` itself, and predates the code that would render it
   correctly.** `web-strongs.jsonl` tags every "years"/"year" segment in Lev 25:8 correctly as
   H8141 (confirmed by direct grep — this was never a WEB-vs-OSHB SN clash, ROOTS["H8141"] is
   correctly `Shin-Nun-He` "Shanah" in both `lexicon/strongs-roots.json` and the stale top-level
   `server/strongs-roots.json` copy — see the flag about that duplicate file below). The
   ACTUAL cause: `english-baseline.jsonl`'s mtime is **2026-09-11 22:59 UTC**;
   `apply-web-strongs.mjs`'s plene-plural fix (commit `3dc2f8e`, "apply-web-strongs: head-word
   aliases, 'so' -> kan, plene plurals, noun-only plurals") landed **2026-09-12 20:41 UTC** —
   nine hours AFTER the currently-baked file was generated. Before that commit, the plural-
   surface line read `drawPaleo = pl.w` — the raw ATTESTED Masoretic spelling, used as-is, no
   restoration. Leviticus 25:8's real written plural of "year" is the 4-letter Shin-Nun-Yod-Mem
   spelling — the He of Shanah is elided before the plural ending, completely normal Hebrew
   orthography — and that 4-letter elided spelling is BYTE-FOR-BYTE IDENTICAL to H8147's own
   canonical root (Shin-Nun-Yod-Mem, "two" — a genuine, well-known consonantal homograph:
   unpointed Hebrew is either "years" or "two" depending on vowels/context). The pre-fix code
   rendered that raw elided spelling directly, which happens to transliterate to "Shanayam" —
   indistinguishable from "two"'s own transliteration. **This is exactly the "no-eliding"
   violation this file has a standing rule against** — the same class of bug as the Genesis
   1:14/1:15 mem-alef-resh-taw ("maarath"/"maawarath") inconsistency that MOTIVATED the
   2026-09-12 fix in the first place (see that commit's own message).
   The CURRENT code (`plenePlural(pl.w, rootPaleo)`, unchanged since 3dc2f8e — verified this
   is still the tip of `git log -- server/apply-web-strongs.mjs`) is provably correct for this
   exact case: ran the real function standalone against `ROOTS["H8141"]` and `ROOTS["H8147"]`'s
   own codepoints (`plenePlural(shnayim_letters, shanah_root)` restores the He), `translit()`
   of the result gives **"Shanahayam"**, matching the chip exactly. **The fix already shipped
   nine days before fieldy hit this — it just has never been baked.**

2. **The wrong GLOSS ("(two)" instead of "(years)") is a live-server symptom of the SAME stale
   spelling, not a second independent bug.** The currently-baked `english-baseline.jsonl`
   actually still says `"shanayam (years)"` (checked directly) — the gloss text itself was
   fine in the bake (it falls back to the plural English word verbatim,
   `bare.toLowerCase()`, when `pluralHit` fires, never mind that the transliteration in front
   of it was wrong). But Lev 25:8 has certainly never been hand-edited in Translation Studio,
   so it's an "untouched baseline draft" and `applyLiveGloss()`/`isUntouchedBaselineDraft()`
   (server.js) re-derives its gloss LIVE, at request time, from the CURRENT `lexicon.json`.
   `applyLiveGloss`'s regex matches `word (gloss)` pairs and looks up `_translitGlossIndex`
   keyed by the WORD'S OWN transliteration, lowercased — i.e. it looks up `"shanayam"`, not
   H8141. `lexicon.json` legitimately has an entry for H8147's own root mapping to "two" and,
   until this session, had NO entry at all for H8141's bare singular root — so the live
   regloss found a real match under H8147's spelling and overwrote the baked "(years)" with
   "(two)". `applyLiveGloss` is doing exactly what it's designed to do; it's just operating on
   the wrong (stale, unrestored) spelling, which is why re-baking alone should also fix this
   half.

**Scope — this is corpus-wide, not H8141-specific, matching fieldy's own report.** The
pre-3dc2f8e `drawPaleo = pl.w` bug affects EVERY plural noun anywhere OSHB's attested plural
spelling elides a root letter (assimilated nun, dropped weak radical, etc.) — Shanah/Shanayim
is just the most visually confusing instance because the elided form happens to collide with
an unrelated, real Strong's number's own root. Re-baking fixes all of them in one pass, same
as it will fix Genesis 1:14/1:15's original elided-mem case that motivated the commit.

**Fixed this session (safe, additive, no live-DB access needed):**
- `server/lexicon/lexicon.json` — added the missing entry for H8141's bare root -> "year"
  (H8141's bare root had NO gloss at all before this; `strongs-hebrew-expanded.json`'s own
  `strongs_def` for H8141 is literally "a year (as a revolution of time)", so this is
  evidence-sourced, not guessed). This is real but minor: it only ever mattered for a
  SINGULAR, non-plural occurrence of "year" (curatedGloss falls back to the bare English word
  anyway when the lexicon has no entry, so nothing was rendering wrong from this gap — it just
  means a singular "year" now gets a proper curated-lexicon gloss like every other common
  noun, instead of always falling through to the plain English word).
- **Not fixed, only flagged**: `server/strongs-roots.json` (a second, stale, top-level copy of
  the lexicon's roots file, distinct from `server/lexicon/strongs-roots.json` — confirmed by
  diff to be missing `H378a`/`H1151a`/`H429z` and several other letter-restoration entries from
  fixes later than 2026-08-22, so it predates several sessions' worth of fixes documented
  elsewhere in this file). It agrees with the current file for H8141/H8147/H8140 specifically,
  so it is NOT the cause of this bug, but every script that does
  `['./lexicon/strongs-roots.json','./strongs-roots.json'].find(existsSync)` (apply-web-
  strongs.mjs and at least 14 other scripts grep confirms reference a bare `strongs-
  roots.json` path) silently falls back to this stale copy if `lexicon/strongs-roots.json`
  ever goes missing. Left untouched (didn't want to delete a file in the connected folder
  without asking — this sandbox needs the user's own approval to delete anything there
  anyway) — worth fieldy's call on whether it should be deleted outright or is kept
  deliberately for some reason not visible from this session.

**Nothing else needed a code change** — `apply-web-strongs.mjs`'s plural-restoration logic,
the OSHB reconciliation block, and `plenePlural()` itself are all already correct as of
commit `3dc2f8e` (verified by literally executing all three against real root data pulled
from this checkout, not by reading the code and assuming).

**Not run this session** (same standing DB-access constraint via this bridge). Before calling
this fixed, run the full pipeline, in order, then restart the server — same sequence this file
already documents elsewhere for "any change to apply-web-strongs.mjs, render-corpus.mjs, or
the CHAR_MAP/transliteration logic":
```
node apply-web-strongs.mjs
node load-english-baseline.js --reset-baseline
node render-all.mjs --surface
node verify-no-eliding.js
```
then restart the server (this also busts `_translitGlossIndex`/`_translitRenumberIndex` and
picks up the new `lexicon.json` entry). Verify: Leviticus 25:8 in `/bible` and `/parallel`
should read "Shanahayam (years)" (plural occurrences) and the chip/reading-text should agree
letter-for-letter with each other, not just glossed the same. Then spot-check Genesis 1:14/
1:15 (the original elided-mem case that motivated the 2026-09-12 commit) and a few other
plural nouns corpus-wide with `verify-no-eliding.js`'s own report — that script exists
specifically to catch this class of regression and should show a real count of what the stale
bake was hiding for over a week.


## STANDING RULE: a 3ms PERFECT verb's "he" subject is a synthesized Yod PREFIX, not an invisible suffix — explicit override of Hebrew grammar (fieldy, 2026-09-21)

Follow-up to the section directly below this one, same session. fieldy, on being told
the empty "[He did]" chip already existed in the data for H6213 Asah (Lev 24:19,
"כַּאֲשֶׁר עָשָׂה") but only showed up folded into a combined gloss string, verbatim:

> "we are not following 'hebrew grammar' thats what got me in this situation in the
> first place. We are exposing all modifications. it makes sense to have the exact
> behavior of the other words in relation to the subject. This becomes a 'yod
> prefix' and it should work how I requested `KaYaAsharaIshah`, any other 'he did'
> will also have a yod prefix"

**This is a deliberate, permanent policy decision, not a one-word patch — read it
before touching `pfm`/`vbe`/subject-marking logic anywhere in this app again.**
Real Biblical Hebrew grammar marks a Qal (or any binyan's) PERFECT 3ms verb with
**zero** letters — "𐤏𐤔𐤄" already means "he did/made" via the bare form, no subject
prefix or suffix at all, unlike every OTHER person/gender/number combination in the
perfect paradigm (which DO write a real suffix: 𐤕𐤉 "I did", 𐤕 "you/she did", 𐤍𐤅 "we
did", etc.) and unlike the IMPERFECT paradigm (which marks 3ms with a real, written
Yod PREFIX — 𐤉, "he/it," pfm='J', css `pfm-3ms`). This app's OWN longstanding rule
("no eliding, ever" — every modification visible, root or otherwise) had already
been extended to this exact gap once before (see "The 3ms perfect... adds no letter
at all, so it had no chip: emit an empty one" note in `git blame`/earlier in this
file's history) — but an EMPTY chip, however correctly it existed in the component
data, still visually disappears into a combined gloss parenthetical with nothing to
anchor it, and reads as inconsistent next to an imperfect verb's real, visible Yod.
fieldy's call: stop trying to be faithful to which forms Hebrew orthography marks
and which it doesn't — mark EVERY 3ms subject the same way, always, with the same
letter, in the same position, with the same styling. Grammatical accuracy on this
one narrow point is explicitly NOT the goal here.

**Fix, in both `server.js` and `build-surface-index.js`**: removed the old
empty-paleo `vbe-3ms` SUFFIX chip entirely (`{paleo:'', translation:'[He did]',
css:'vbe-3ms'}`, appended after the root) and replaced it with a synthesized
PREFIX — placed in the exact same `pfmObj` slot a REAL imperfect 3ms Yod occupies
(`{paleo:'𐤉', translation:'[He did]', css:'pfm-3ms'}`), guarded by `!pfmObj` (so it
never overrides a genuine tagged prefix) and the same person/gender/number/no-object
-suffix conditions the old rule used (`vt` perf or weqt, `ps`=p3, `nu`!=pl, `gn`!=f,
no `prs`). Because it reuses `pfm-3ms` — the identical css class a real imperfect
Yod gets — `applyFlatLabels`'s ordinary `FLAT_PREFIX` pass relabels it to `[He/it]`
automatically, same as every other 3ms subject marker in the corpus. **This means
the perfect/imperfect TENSE distinction is no longer visible on this chip at all —
confirmed, and understood to be intentional** ("the exact behavior of the other
words"), not an oversight; the root's own gloss is what still carries "did" vs.
"does/will do" if that matters in context. Deliberately does NOT touch
`paleoArray` — there is no real surface letter to remove, same as the vbs-hif
empty-paleo Hiphil-participle fix directly below.

Verified via the `PALEO_PARSE_ONLY` harness (see below): H6213 Asah, Qal perfect
3ms, now renders `𐤉𐤏𐤔𐤄` ("YaIshah" — Yod prefix + root), labeled `[He/it]`, in the
FIRST component slot exactly like an imperfect verb. Sanity-checked for
non-regression: an imperfect 3ms verb (Natan) is untouched (`!pfmObj` guard — the
real tagged prefix already wins, so this never double-fires); a perfect 3FS verb
(different gender) is untouched (still gets its own real `vbe-3fs` suffix,
unaffected by this new prefix rule, since `gn==='f'` excludes it).

**Not yet baked or verified live** — same standing constraint (this sandbox's
`better-sqlite3` binding still can't load `corpus.db`; verification here is limited
to the `parseToken`/`parseHebrewData` unit-level harness described in the section
below). Run `node build-surface-index.js` and restart the server (already covered
by the same rebuild instruction and `NAV_BUILD_VERSION` bump the section below
calls for — no separate rebuild needed for this on top of that one). After that,
Leviticus 24:19's "כַּאֲשֶׁר עָשָׂה" chip should show a real, visible Yod-prefixed
"He/it" ahead of the root wherever the perfect 3ms subject was previously invisible
— check that specific word again, since this session could not confirm what the
final rendered form of that particular multi-particle-chain word (Ka + Asher +
Asah all folded into one display block) looks like end-to-end without live DB
access; if the Asher-to-Asah letter boundary still looks garbled after this and the
rebuild below, that's a separate, so-far-unconfirmed bug worth reporting back with
the verse reference.

## "No eliding" regressions in Leviticus 24 — two real code bugs found and fixed, one turned out to be a stale bake (fixed 2026-09-21)

fieldy flagged three Parallel-view (BHS) words in Leviticus 24 that broke "let the
true root shine with all modifications visible": H5414 Nathan showing as "YaThan"
(missing the assimilated Nun), Lev 24:18's Hiphil participle of Nakah (H5221,
"WaManakah") combining 3 grammatical modifications into a label but showing only 2
visible chips, and Lev 24:12's construct of Peh/"mouth" (H6310) showing "Pay"
where it should show "Pahay" (root Peh-He + the construct Yod kept, not swapped in
for the root's own elided He). His ask, verbatim: "i dont want to have to go
looking for other instances" — so this pass looked for the SHARED mechanism behind
each, not a per-word patch, per this file's own standing rule ("Exception lists
like NME_EXCLUSIONS are artifacts, not the design," below).

**New tool for future sessions in this sandbox: a real, DB-free way to test
`parseToken` changes.** `build-surface-index.js` already has a `PALEO_PARSE_ONLY=1`
early-return (right before it opens `corpus.db`) that exports `{ parseToken,
GRAMMAR_MAP, isRootSubsequence, strongsRoots }` — built for `audit-modifications.cjs`
— but the file still unconditionally `require('better-sqlite3')`s at the top, which
throws immediately in this device-bridge sandbox (`invalid ELF header` — the native
binding is Windows-built, this sandbox is a Linux VM; same constraint documented
throughout this file for corpus.db access). Fix: a tiny Node `--require` preload
that monkey-patches `Module._load` to hand back a no-op fake constructor ONLY for
the string `'better-sqlite3'`, leaving every other require untouched:
```js
const Module = require('module');
const orig = Module._load;
Module._load = function(request, parent, isMain) {
  if (request === 'better-sqlite3') {
    return function FakeDatabase() { return { prepare(){return{all:()=>[],get:()=>null,run:()=>({changes:0})};}, pragma(){}, exec(){} }; };
  }
  return orig.apply(this, arguments);
};
```
Then `PALEO_PARSE_ONLY=1 node --require preload.js -e "const {parseToken} =
require('./build-surface-index.js'); ..."` runs the REAL current parser against a
hand-built `(word_raw, pos, morph, strongs)` tuple with zero DB dependency — the
early-return fires before `new Database(...)` is ever called, so the fake never
even needs to do anything. This is how every diagnosis and fix below was actually
verified against the real code, not just `node --check`'d.

**Bug 1 — H6310 Peh, and every other 2-letter canonical root: `mergeRootDisplay`'s
overlap guard made elision-restoration structurally impossible.** The function's
null-guard was `if (lcs < 2 || lcs < n - 1 || (m - lcs) > 2) return null;` — three
conditions meant to read as "at most one radical elided, a real overlap, few
surface additions." But for a 2-letter canonical root (n=2), "at most one elided"
(`lcs >= n-1` = `lcs >= 1`) and "a real overlap" (`lcs >= 2`) are mutually
exclusive: losing 1 of 2 letters can never leave more than 1 behind. So the
`lcs < 2` clause is a silent no-op for every root of 3+ letters (there `lcs >=
n-1` is already `>= 2` and dominates) and is EXCLUSIVELY the thing that made
elision-restoration dead code for every 2-letter root. Confirmed via the harness:
`mergeRootDisplay([Peh,Yod], [Peh,He])` (construct "pi" dropping its root He)
returned `null` under the old guard. When it returns null, the caller's fallback
(`_canonTrusted` branch, since `_canonMissing<=2` trivially passes for a 1-letter
gap) does `rootDisplay = _canonicalRoot` — the bare canonical root ALONE, silently
DROPPING the construct Yod rather than keeping it as a surface addition. So this
was a double violation of "root + all modifications, nothing dropped": the elided
He never came back, and the attested Yod vanished too. **Fix**: `lcs < 2` ->
`lcs < 1` (requires at least one real letter of overlap, same protection level the
`m - lcs <= 2` / `_canonTrusted` upstream gates already provide against a wrong
Strong's number). This is a no-op for every 3+ letter root — verified against
H378a Ayashah's own known defective-spelling case (𐤀𐤔𐤄 -> restores to 𐤀𐤉𐤔𐤄
exactly as before) and against `tests/index-builder-consistency.test.cjs`'s
existing H3878-vs-unrelated-root rejection test (still passes — that guard fires
on a 3-letter canonical root, `lcs < n-1` alone already covers it, untouched by
this change). Verified fixed: `parseToken('𐤐𐤉', 'subs', 'st=c|...', '6310')` now
renders `𐤐𐤄𐤉` — root 𐤐𐤄 (Pah) restored in full, PLUS the construct Yod kept as
its own `nme-j` chip (the existing "HARDEN: NO BAKED MODIFICATION MAY LOOK LIKE A
BARE ROOT" splice already does this correctly once `mergeRootDisplay` actually
succeeds) — "Pahay," exactly the spelling asked for.

**Bug 2 — Hiphil (and likely Hofal) PARTICIPLES: OSHB never tags `vbs`, so the
causative modification had no chip at all — not even the empty "unwritten letter"
kind this codebase already has a working convention for.** This is the same shape
of bug as the already-fixed "participle Mem preformative" gap earlier in this file
(OSHB bakes the stem into the binyan pattern rather than tagging it, so a working
`GRAMMAR_MAP` entry + a whole "PARTICIPLE FALLBACK" branch in `extractPrefix`
already existed for exactly this case — but both are gated behind `attributes['vbs']`
actually being SET, and OSHB leaves it `absent` for a Hiphil participle the same
way it leaves `pfm` untagged there (no separate causative letter is written in
מַכֶּה makeh, only the Mem preformative + internal pattern). Confirmed via the
harness: `vbs=absent` on a Hiphil active participle of Nakah (H5221) produced a
SINGLE chip (Mem prefix folded away since `pfm` also needed its own synthesis,
root only) with the causative sense nowhere visible; forcing `vbs=H` correctly
triggered the pre-existing empty-paleo `[Causing]` chip. **Fix**: added a
synthesis rule right next to the existing Hishtaphel one (`vbs=hsht -> HT`):
`if ((!attributes['vbs']||absent) && pos==='verb' && vt.startsWith('ptc') &&
vs==='hif') attributes['vbs']='H';` — in both `server.js` and
`build-surface-index.js`. Verified: Lev 24:18's word now parses to 3 real
components — Mem "[One who]", empty "[Causing]" (vbs-hif), root "strike / kill" —
matching what fieldy expected to see. **Not covered, deliberately**: Hofal
(passive-causative participle, vt=ptcp). `GRAMMAR_MAP.vbs` has no entry for it at
all yet, and per this file's own evidence-only rule, I did not invent one — flag
to fieldy if a Hofal participle turns up showing the same "modification with no
chip" symptom; it needs its own `GRAMMAR_MAP.vbs` label decided by him, not a
guessed reuse of `'N'` (which currently means Nifal, a different binyan).

**Bug 3 — H5414 Nathan / "YaThan" did NOT reproduce against current code.**
`parseToken('𐤉𐤕𐤍', 'verb', 'vt=impf|pfm=J|...', '5414')` — the ordinary Qal
imperfect 3ms case (assimilated first Nun, the classic Pe-Nun elision) — correctly
returned `𐤉𐤍𐤕𐤍` ("YaNathan," full root restored) on the FIRST try, no code change
needed, against both the pre- and post-fix guard (n=3 here, so Bug 1's fix is a
no-op for this word specifically). Every other 3-letter-root elision case checked
the same way (H378a) also already works. This means Bug 3 is almost certainly a
STALE BAKE, not a live code defect — production is very likely serving an old
`surface-index.db` (or the server's own in-memory `nav-index.cache.json`, see the
`NAV_BUILD_VERSION` mechanism elsewhere in this file) from before whatever earlier
session last touched this exact path, not something this session can fully rule
out without corpus.db access. Only the reading-text/chip-breakdown SURFACE could
be re-verified here; the nav-index/root-explorer surface (which reads a separately
cached `nav-index.cache.json`) is even more likely to be showing pre-fix data
since it survives independently of a `surface-index.db` rebuild — see the
`NAV_BUILD_VERSION` bump below.

**Bumped `NAV_BUILD_VERSION`** (`server.js`, root explorer's in-memory cache)
`wordsurf-v10-first-by-sn` -> `wordsurf-v11-merge-guard-vbs-ptc` — Bug 1 and Bug 2
are both LOGIC changes to the same parsing path `buildNavIndexes()` shares with
the reader, so a v10 cache built under the old logic would keep both bugs alive
in the Root Explorer specifically even after this fix, per this file's own
established rule ("bump the version whenever buildNavIndexes' LOGIC changes, not
just when an input changes").

**Also kept in sync (same `lcs < 2` -> `lcs < 1` edit only — NOT the vbs/participle
fix, see below)**: `tests/parse-extract.cjs`, `tests/build-parseToken.cjs`. These
two are standalone test-fixture copies of the parsers, already visibly stale
relative to `server.js`/`build-surface-index.js` (neither had the Hishtaphel `vbs`
synthesis this session found sitting right next to the code it's patching, despite
comments elsewhere claiming everything is "kept in sync") — I did not try to thread
the participle-`vbs` fix through them without being able to verify it against
their already-drifted surrounding code. `tests/surface-overrides.test.cjs`
independently FAILS on this checkout (`H3878` canonical-root-mismatch guard not
rejecting an unrelated root) — confirmed via direct analysis (H3878's canonical
root is 3 letters, so Bug 1's fix is provably a no-op there) that this is a
PRE-EXISTING failure unrelated to anything in this session, not a regression from
this fix — worth a look separately.

**Also noticed, not touched**: a stale `.git/index.lock` blocked `git stash` in
this session's sandbox the same way this file's own "Desktop observability
widget" section (2026-09-18) describes — confirms that failure mode is still live
if it resurfaces; the widget's auto-resolve (removes a lock file once it's >2 min
old) should still clear it on its own on fieldy's machine.

**Not run against a live server this session** (same standing sandbox
constraint — this device-bridge sandbox's `better-sqlite3` binding is
Windows-built and can't load here at all, `invalid ELF header`, so the ONLY
verification possible was the new `PALEO_PARSE_ONLY` harness above plus
`node --check` on both edited files, both clean). Before calling this fixed:
```
node build-surface-index.js
```
(rebuilds `surface-index.db` fresh — picks up Bug 1 + Bug 2 automatically, no
flag needed) then restart the server (loads the new `NAV_BUILD_VERSION`, forcing
`nav-index.cache.json` to rebuild too). Then check, in the Parallel/BHS view:
Leviticus 24:12's Peh chip should read "Pahay" with a separate Yod modifier chip,
not bare "Pay"; Leviticus 24:18's Hiphil participle of Nakah should show 3 visible
chips (And / One who / Causing) before the root, not 2; and Leviticus 24:19's
Nathan should already be showing "YaNathan" correctly even before the rebuild —
if it's STILL "YaThan" after restart, that's new information (means this really
is a live code path this session's synthetic `parseToken` calls didn't reach) and
worth flagging back rather than assuming the rebuild alone fixed it.

## The widget runs commands on the box — "ON THE BOX" (2026-12-10)
fieldy: "I shouldnt have to ssh into the box to run commands on it -- lets make it possible with my widget".
scripts/observability_widget.pyw (the Tk widget that actually runs; observability-widget.ps1 is the older one) has an
ON THE BOX section under Actions: a command box + Run (Enter; Up/Down = history in ~/.paleo-box-history) and presets
Status / Site log / Refresh glosses (= the box watcher's refresh-lexicon-glosses.mjs with --all; armed, click twice).
Each run writes the script to %TEMP% and sends it as `ssh paleo-prod 'sudo -n bash -s' < file` (no quoting to escape),
in /root/paleo-studio, body run with stdin closed. Helpers: `live` (live container name), `app <cmd>` (docker exec in
/app/server of the live container — what pexec did), $DATA (/mnt/paleo-data). Output -> the LOG panel + ~/box.log;
the dot goes red on a non-zero exit. Tested here with a stand-in docker (quotes, cat, exit code, refresh command).

## Desktop observability widget (added 2026-09-18)

fieldy, 2026-09-18, after a lexicon-sync stall sat unnoticed for hours — first a
stale `.git/index.lock` (my own diagnostic `git status`/`git fetch` calls from
the device-bridge sandbox created it and couldn't clean it up), then separately
my own uncommitted edits to `studio-sync.sh`/`studio-sync-watch.sh`/`CLAUDE.md`/
`DEPLOY-LIGHTSAIL.md` blocking `lexicon-sync.sh`'s `git pull --rebase` step —
and a near-identical silent stall on 2026-09-16 (a day and a half, per
`notify.sh`'s own header comment): "the observability of my app needs to be
improved" — wants a way to SEE the moment local/prod come out of sync or back
into sync, general app "upness", and safe auto-resolution where possible.

**What it is**: two Windows Scheduled Tasks (registered together by
`scripts/setup-observability-task.ps1`, run as Administrator):
- `bldbible observability collector` — hidden, runs
  `scripts/observability-status.mjs` forever via the same hidden-VBS pattern
  as the lexicon/studio watchers (`observability-collector-hidden.vbs`). Polls
  every ~20s: local git ahead/behind `origin/main`, the `lexicon-watch`/
  `studio-sync` `.failing` marker files, `bldbible.com/health` (reachability +
  latency + uptime, from `server/production.js`'s existing public `/health`
  route — no ssh needed for this part), and via `ssh paleo-prod`: the box's own
  git HEAD vs `origin/main`, running docker containers, and whether
  `lexicon-pull-watch.sh`'s pid is still alive. Writes the whole picture to
  `server/.observability/status.json` (write-then-rename, so the widget never
  reads a half-written file; directory is gitignored, per-machine only).
- `bldbible observability widget` — visible (that's the point): a small
  always-on-top WPF window (`scripts/observability-widget.ps1`, top-right of
  the screen) that polls `status.json` every 5s and color-codes each line
  (green = fine, orange = drift/failure, gray = no data yet). Its own
  PowerShell console is hidden; the WPF window itself is not a console and
  stays visible — separate from the collector so a widget crash/close never
  stops the underlying polling+auto-resolve.

**Auto-resolve — deliberately narrow, fieldy's own choice (asked directly,
picked "retry safe, idempotent operations" over the wider "auto-restart the
app" option)**: the collector auto-removes a `.git/index.lock` once it's
>2 minutes old (well past anything a real git process would legitimately hold
it for) — the exact failure that jammed things for the first stretch of the
2026-09-18 incident. Deliberately NOT auto-fixed, surfaced in the widget
instead:
- `lexicon-watch.sh`/`studio-sync-watch.sh` already retry every ~15s on their
  own poll loop regardless of `.failing` — that flag is a notify.sh status
  signal, not a gate blocking retries, so there's no "stuck and not retrying"
  state to kick them out of.
- Uncommitted local file changes blocking `git pull --rebase` (the SECOND,
  bigger cause of the 2026-09-18 stall) are NOT auto-committed — deciding what
  an unknown local change should become is fieldy's call, not a safe/
  idempotent operation. `git add`+commit is still Claude's job when Claude is
  the one who left files uncommitted (see the existing "he pushes" workflow
  rule elsewhere in this file) — just not something the widget does blindly.

**Setup** (one-time, on fieldy's machine): `Register-ScheduledTask` needs an
elevated PowerShell —
```
powershell -ExecutionPolicy Bypass -File scripts\setup-observability-task.ps1
```
— then either log off/on or `Start-ScheduledTask` both tasks by name (the
script prints the exact commands). Safe to re-run any time.

**Gotcha for future Claude sessions**: `PALEO_PROD_HOST`/`PALEO_PROD_REPO` env
vars work the same as in `studio-sync.sh` (default `paleo-prod` /
`/root/paleo-studio`). The `ssh`/`docker`/`git` calls to prod run through
`node`'s `child_process.execFile` directly (array-of-args, no local shell
involved) specifically so the `sudo -n bash -c '...'` remote-command strings
never need double-escaping — don't "simplify" this into a shell string without
re-testing the quoting. The collector cannot be smoke-tested end-to-end from
the device-bridge sandbox: `bldbible.com` and the `paleo-prod` SSH alias both
only resolve from fieldy's actual machine (confirmed working there
2026-09-18), so those two checks showed "unreachable" in-sandbox purely from
network/DNS scoping, not a bug — don't re-diagnose that as a real problem
without first confirming it fails on fieldy's own machine too.

## Moved off AWS Lightsail to OVH (added 2026-09-17)

fieldy moved production off the Lightsail box to a new OVH box — confirmed from
`deploy-blue-green.sh`'s own tuning comment (2026-09-17): "found 2026-09-17 moving to a
6c/12t / 32GB OVH box: 12 workers repeatedly SIGKILLed under the old 1400m/1700m boot cap."
A `deploy-tuning.env` (gitignored, per-box) override was already added there for the new
box's bigger CPU/RAM specs — this section is about everything ELSE in this file and
DEPLOY-LIGHTSAIL.md that still assumes Lightsail and hasn't caught up yet.

**Resolved same day:** fieldy confirmed the new box is `ubuntu@15.204.220.73`
(`ssh ubuntu@15.204.220.73` already works from his machine — no new key needed) and chose
a NEW alias, `paleo-prod`, rather than reusing `paleo-lightsail` — so `~/.ssh/config` on
his machine needs a `Host paleo-prod` block pointing at that IP/user (this session can't
write that file — outside the mounted folder — so fieldy adds it by hand). `studio-sync.sh`'s
`HOST="${PALEO_PROD_HOST:-paleo-lightsail}"` default, `studio-sync-watch.sh`'s identical
default, and DEPLOY-LIGHTSAIL.md's `ssh paleo-lightsail` instructions were all updated to
`paleo-prod` in the same session. **`paleo-lightsail` as an alias name is now dead
everywhere in this repo** — if it resurfaces in a future edit or a stale branch, that's
the OLD box, not the current one.

**Correction #2, same day — the SSH server itself settles this:** direct root login
is REJECTED. `ssh paleo-prod` (then aliased to `User root`) got back a hard refusal from
sshd itself: `Please login as the user "ubuntu" rather than the user "root". Connection
closed.` So the `~/.ssh/config` block must use **`User ubuntu`**, not `User root` — that
earlier "Correction" paragraph above was wrong and is superseded by this one.

Reconciling this with the terminal paste that showed `root@ns1020995:~/paleo-studio#`,
`/root/.ssh/bldbible_deploy`, and `/root/paleo-studio`: that session must have logged in
as `ubuntu` and then elevated (`sudo -i` or similar) before running the
`lightsail-lexicon-sync-setup.sh` setup commands — sshd blocking root doesn't stop a
logged-in user from `sudo`-ing to root once connected. So the real state of the box is:
SSH access is `ubuntu`-only, but the actual checkout, deploy key, and registered
cron/`@reboot` jobs all live under **`/root`**, not `/home/ubuntu`.

This matters for automation: any *scripted* remote command that connects as `ubuntu` and
runs something like `ssh paleo-prod "cd ~/paleo-studio && ..."` will fail, because `~`
resolves to `/home/ubuntu` for that user, not `/root` — and `/home/ubuntu` likely has no
checkout in it at all. `studio-sync.sh`/`studio-sync-watch.sh` (which do exactly this
pattern) have NOT yet been verified to work against the OVH box for this reason.
**Not yet confirmed:** whether `ubuntu` has passwordless sudo (which would let scripted
commands do `ssh paleo-prod "sudo bash -c 'cd /root/paleo-studio && ...'"`
non-interactively), or whether the intent is instead to move the checkout/deploy
key/cron jobs to live under `/home/ubuntu` so no sudo is needed for automation at all.
Ask fieldy before assuming either way — don't guess a workaround into `studio-sync.sh`
until this is settled.

**Resolved same day — confirmed on the box:**
- `sudo -i` as `ubuntu` drops straight into a root shell, no password prompt — `ubuntu`
  has passwordless sudo. Confirmed.
- `/home/ubuntu/paleo-studio` does not exist at all. `/root/paleo-studio` is the real
  (and only) checkout, readable only via `sudo` (parent dir `/root` is `drwx------`).
- `/mnt/paleo-data` (the docker data volume — `translation.db` lives here) is
  `drwxr-xr-x root root` with world-readable files inside, so it does NOT need sudo —
  `ubuntu` can `stat`/read it directly.

`studio-sync.sh` has been patched accordingly:
- `RREPO` default changed from `/home/ubuntu/paleo-studio` to `/root/paleo-studio`.
- The `test -f $RREPO/server/studio-sync.mjs` existence check and both `$RDOCKER`
  invocations (export and restore — each bind-mounts `$RREPO/server/studio-sync.mjs`)
  now run as `sudo -n bash -c '...'` over the ssh call, so they can actually reach
  `/root`. `-n` (non-interactive) makes a misconfigured/missing sudo fail fast with a
  clear error instead of hanging a script or the watcher loop.
- The export step's `mkdir -p /tmp/studio-sync/export` (now running as root via sudo)
  also does `chmod 777 /tmp/studio-sync` in the same call — needed so that the LATER
  `mkdir -p /tmp/studio-sync/merged` (intentionally left un-sudo'd, since `scp` uploads
  into it next as plain `ubuntu`) can still create a sibling directory there. Without
  this, `/tmp/studio-sync` would end up root-owned `755` from the export step and block
  `ubuntu` from writing into it at all for the upload half of the round trip.
- `studio-sync-watch.sh` needed NO changes — its only remote read is
  `stat $RDATA/translation.db` under `/mnt/paleo-data`, which `ubuntu` can already read
  directly (see above).

**Not yet live-tested end-to-end against the OVH box** (no way to SSH from this
session) — run `./studio-sync.sh` manually once and watch its `LOG` output before
trusting `studio-sync-watch.sh` to run it unattended in the background.

**Update, same day — the sudo/path fix was correct, but a separate bug surfaced behind
it:** running `./studio-sync.sh` manually hit
`mux_client_request_session: read from master failed: Connection reset by peer` /
`Failed to connect to new control master`, even right after `rm -f ~/.ssh/cm-studio-*`
and with `bldbible studio sync watch` confirmed NOT running (Task Scheduler showed it
`Ready`, not `Running` — so this wasn't a race with the watcher). Direct `ssh paleo-prod`
calls with no ControlMaster options worked fine (`sudo -n true` exited 0, the file
existence check passed) — the failure was specific to `SSH_OPTS`'s
`-o ControlMaster=auto -o ControlPersist=120s -o ControlPath=...` multiplexing setup.
Conclusion: Windows/Git-Bash's OpenSSH does not reliably support UNIX-domain-socket
ControlMaster multiplexing — a platform limitation, unrelated to the OVH move, the
`/root` path, or sudo. **Fix: ControlMaster disabled outright** in both
`studio-sync.sh` and `studio-sync-watch.sh` (`-o ControlMaster=no`, no `ControlPath`) —
every ssh/scp call now opens its own fresh connection. Slower per call (a full
handshake instead of a reused one, meaningful for the watcher's 15s polling loop) but
it actually works. If fieldy ever runs these scripts from a real Linux/macOS shell
instead of Windows, ControlMaster there is expected to be reliable and could be
re-enabled — but don't do this speculatively; only if asked. **Confirmed working end-to-end 2026-09-18**: a manual `./studio-sync.sh` run against the OVH box succeeded (exported 102 verses from prod, merged 14 changes in, logged to git) after this fix.

**What does NOT need fixing for this move — already host-agnostic by design:** the
lexicon git-sync mechanism (`lexicon-sync.sh` / `lexicon-watch.sh` / `lexicon-pull-
watch.sh`, DEPLOY-LIGHTSAIL.md §10/§10a) never hardcodes a host at all — it only ever
talks to `origin` (GitHub) over plain `git`. Getting it running "trigger style" on the new
box is the exact same one-time setup DEPLOY-LIGHTSAIL.md §10 already documents, run ON
the box, unchanged:
```bash
cd ~/paleo-studio && git pull && bash scripts/lightsail-lexicon-sync-setup.sh
./deploy-blue-green.sh        # so the container mounts server/lexicon from this checkout
```
(the script's FILENAME still says "lightsail" but its contents don't — it registers a
fresh GitHub deploy key for whatever box it's run on, and starts `lexicon-pull-watch.sh`,
which polls `git ls-remote origin main` every 15s and pulls within seconds of a push —
same as it did on Lightsail.) If this one-time setup hasn't been run yet on the OVH box,
that alone fully explains "the lexicon watch isn't working": fieldy's own machine
(`lexicon-watch.sh`) still pushes lexicon edits to GitHub fine — that half is local-only
and unaffected by the box move — the box just isn't pulling them because nothing there has
ever registered a deploy key or started the watcher on this box.

Not renamed/rewritten in this pass: the file is still literally called
DEPLOY-LIGHTSAIL.md and its prose says "AWS Lightsail" throughout. Leaving that alone for
now — renaming it is a bigger call (breaks any existing links/bookmarks to it, and it's
not clear what fieldy wants it called) than this addendum's scope.

## Lexicon curation: NEVER invent a transliteration — always pull it from the pre-existing BHS tokens / translation (added 2026-09-17)

fieldy, verbatim, correcting a Genesis 1:15 lexicon-curation session that fabricated "Hayir"
for 𐤄𐤀𐤉𐤓 (H215, hiphil infinitive "to give light"): "using my paleo hebrew transliterations
are required. 'Hayir' will never exist in my corpus... The only options we have for other
languages -- choose a full pre-existing transliteration from the pre-existing BHS tokens and
translation, make the rest of the lexicons conform around this translation and tokens." He
also separately confirmed "Hayu" (guessed for 𐤄𐤉𐤅 the same session, by analogy off the
existing "Hayah / let it be" entry for singular 𐤉𐤄𐤉) was likewise wrong — his own finished
Genesis 1:15 English already spells this word "WaYahayahaw", so the bare word is
"Yahayahaw", not a fresh guess. Both got corrected to match what his own translation already
uses: 𐤄𐤀𐤉𐤓 → "Awayar / shine", 𐤄𐤉𐤅 → "Yahayahaw / let them be".

**Rule for the standing verse-by-verse lexicon-curation project (see project memory's
lexicon-verse-by-verse note): when a Hebrew word in the verse being curated has no lexicon
entry yet, do NOT derive its transliteration from the paleo letters by pattern/analogy.**
Get the real one first, in this order:
1. Check whether Translation Studio's saved text for that verse (`translation.db`,
   `translations.text` — even an in-progress draft, not only `status='done'`) already spells
   this word out. If it does, copy that EXACT spelling, verbatim — do not "clean it up" or
   normalize its casing.
2. If not there, grep/jq the lexicon JSONs for another occurrence of the SAME Strong's number
   or root elsewhere in the corpus and reuse that spelling.
3. If genuinely nothing exists anywhere yet, that word is not safe to curate unsupervised —
   flag it to fieldy and ask, rather than fabricate a spelling. A made-up transliteration is
   worse than leaving the lexicon stub empty: it silently defeats Auto-Link (see "Non-Hebrew
   lexicon entries must embed the Hebrew-root translit" below) with a string that will never
   appear anywhere else in the corpus, and it plants a spelling fieldy never chose into files
   that auto-commit/auto-push (see the section directly below this one).

**For the other four languages (Greek/Latin/Ge'ez/Syriac):** the cognate translit embedded in
each of THEIR lexicon entries must be copied from that same already-established Hebrew
transliteration (step 1/2 above), never independently re-derived. The whole point of the
Auto-Link convention is that all five languages converge on ONE spelling per underlying
Hebrew word — five independent guesses defeats it even if each guess is individually
plausible-looking.

**Also: Translation Studio's saved wording (English) is fieldy's, not an agent's, to draft.**
If a verse already has translated text there — even in-progress — an agent's job in this
project is curating the LEXICON entries to conform to it, never proposing alternate English
phrasing for it "to review." Only propose English wording when a verse has no translation at
all yet and fieldy actually asks for a draft.

**2026-09-17 follow-up — casing convention, and "attempt it even if imperfect."** A first
pass at this rule copied "Yahayahaw" (single capital, at the start only) into new lexicon
entries for 𐤄𐤉𐤅, matching the literal current spelling of Genesis 1:15's own translation
text. fieldy's correction: **internal capitalization marks morpheme boundaries, and that's
the preferred house style** — "Yahayah sounds like one word, YaHayah looks like multiple
words coming together and that's what I prefer." This matches the multi-cap style already
used elsewhere in the corpus for the exact same root (Genesis 1:7/1:12/1:13's "WaYaHayah",
vs. 1:11's "WaYahayah" / 1:8-9's "WaHayah" — three different existing spellings for one
root, evidence the corpus was never fully consistent here even before any agent touched it).
So when copying a transliteration from the existing translation/BHS tokens (the rule above),
don't just copy the FIRST or MOST RECENT spelling byte-for-byte if the corpus already shows
multiple variants for the same root — prefer whichever variant carries capital letters at
real morpheme boundaries (prefix / root / suffix), since that's fieldy's stated preference,
and apply it consistently to every lexicon entry (all 5 languages) built around that root.

fieldy, in the same message: **"I don't mind inconsistency... I can easily edit a lexicon
file to correct them. What I don't want is a lack of an attempt when a clear target
exists."** Concretely: don't skip curating/correcting a shared root just because it also
appears in other, already-"done" verses — a small, well-evidenced casing fix (adding a
capital letter to an existing transliteration prefix, leaving the gloss text alone) is low-
risk and worth doing across every occurrence in the verse being worked, even the ones
belonging to an older, differently-cased entry (this session also fixed 𐤉𐤄𐤉's "Hayah / let
it be" → "YaHayah / let it be" this same way, plus its Greek/Latin/Ge'ez/Syriac siblings for
Genesis 1:15, even though 𐤉𐤄𐤉 is shared with roughly ten other already-completed verses).
An imperfect-but-attempted fix, flagged clearly, beats silently leaving a known-bad spelling
in place because "it's used elsewhere too."

## Local lexicon edits now auto-commit and auto-push — `lexicon-watch.sh` (added 2026-09-15)

fieldy, after a Gen 1:8 lexicon-fill session sat uncommitted and had to be manually pushed:
"I really just want the lexicon files saved and automatically updated... this is a fill+check
scenario, there shouldn't be much need for back and forth... I don't need you making the push,
my computer should do it." He does NOT want this for bigger features — scoped explicitly to
`server/lexicon/*.json` only, same as [[lexicon-sync]]'s existing scope.

**What existed before this:** `lexicon-sync.sh` (commit+pull-rebase+push, see the standing
[[lexicon-sync]] project note) already ran on the Lightsail box under a 5-minute cron. Nothing
equivalent ran locally — a lexicon edit made in this checkout (by fieldy or an agent working in
it) just sat as an uncommitted diff until he remembered `git push` himself. That's the gap this
closes, mirroring the exact pattern `studio-sync-watch.sh` already established for
`translation.db` on 2026-09-15 earlier the same day: a cheap local trigger layer on top of the
existing worker script, not a replacement for it.

**New pieces:**
- `scripts/lexicon-diff-summary.mjs` — real JSON-value diff (old = `git show HEAD:<path>`, new =
  the working-tree file), not a line-based grep. A line-based diff falsely flags the LAST key
  before a closing brace as "changed" every time a new entry is appended after it (only a
  trailing comma differs) — this compares actual parsed string values, so that case correctly
  reports nothing for that key. Outputs a compact `file (+n ~n -n)` line per file for the commit
  subject, then the same lines with capped added/removed/changed key-name lists for the body.
  Verified directly (scratch edit + revert, not committed): correctly reported one added key,
  one changed key, and did NOT flag the pre-existing last key that only picked up a trailing
  comma.
- `lexicon-sync.sh` — unchanged commit/pull-rebase/push logic, but now builds its commit message
  from the script above (`lexicon: <file summaries>` subject + added/removed/changed detail
  body), falling back to the old generic "edits from `<host>`, `<date>`" message if `node` isn't
  on PATH or the summary comes back empty — still has to be safe to run unattended (box cron,
  local watcher) either way.
- `lexicon-watch.sh` (new, repo root) — the local trigger. Polls `git status --porcelain --
  server/lexicon` every `PALEO_LEXWATCH_INTERVAL` seconds (default 15, same env-var naming
  convention as `studio-sync-watch.sh`'s `PALEO_WATCH_INTERVAL`). Unlike that script there's no
  remote box to poll — the signal is this checkout's own working tree, so it's plain local git,
  no ssh round trip. A one-poll debounce (the dirty-state hash — `git status --porcelain` +
  `git diff`, both scoped to `server/lexicon` — has to be IDENTICAL across two consecutive polls)
  guards against catching a lexicon file mid-write (an editor autosave, or an agent still
  appending entries) and shipping invalid JSON; worst case this adds one poll interval of latency
  before a settled edit gets synced.
- `scripts/lexicon-watch-hidden.vbs` + `scripts/setup-lexicon-watch-task.ps1` — same
  wscript.exe-hidden-window Windows Scheduled Task pattern as `studio-sync-watch-hidden.vbs` /
  `setup-studio-sync-watch-task.ps1` (task name `bldbible lexicon watch`, starts at logon,
  restarts on failure, logs to `~/lexicon-watch.log`). Same install step, same caveat: must be
  registered from an ELEVATED PowerShell —
  `powershell -ExecutionPolicy Bypass -File scripts\setup-lexicon-watch-task.ps1` — this session
  could write the files but cannot register a Scheduled Task itself (no elevation available from
  the device-bridge sandbox). Box-side cron and `studio-sync-watch` are untouched by this.

**A real bootstrapping gap, not yet resolved:** the device-bridge sandbox that edits this
checkout has no GitHub credentials — no `.netrc`, `.git-credentials`, or SSH key — because it's a
separate Linux VM (`hostname claude`) that only mounts fieldy's folder, distinct from his actual
MINGW64 environment where `git push` already works. So this session committed the Gen 1:8
lexicon-fill work locally but could not push it (confirmed: `git ls-remote origin` — read —
succeeds; `git push` fails with "could not read Username for 'https://github.com'"). That first
push, and this automation's own first push, both need fieldy to run `git push origin main` once
by hand; `lexicon-watch.sh` only takes over from the commit AFTER that point forward. If this
recurs and matters enough to fix, the fix is the same shape as the box's own deploy key — drop a
GitHub PAT or deploy key into the sandbox's git credential store — not attempted here since
fieldy scoped this request to "my computer should do it," not the agent.

**Not yet verified end-to-end** (would need a live push, which this session can't do — see
above): `lexicon-diff-summary.mjs`'s core diff logic WAS verified directly (scratch edit against
`greek-lexicon.json`, reverted, not committed — see above). The full `lexicon-watch.sh` polling
loop, the Scheduled Task registration, and a real commit-message-in-the-wild have not been run.
After fieldy runs the one bootstrap push and registers the task (elevated PowerShell, see above):
edit any `server/lexicon/*.json` file, wait ~30s (one settle poll + one sync poll), and confirm
`git log -1` shows a real added/removed/changed summary instead of the old generic message, and
that it actually reached GitHub.

## GSC "Alternate page with proper canonical tag" / "Page with redirect" — the client mutated the URL after hydration and the canonical tag blindly followed it (fixed 2026-09-07)

fieldy got a Search Console email flagging these two NEW reasons blocking pages from being
indexed, on top of "why doesn't a plain verse search ever surface bldbible.com the way it
does for other bible sites." Investigated live against production (WebFetch + the browser
pane, before touching any code) rather than guessing from the source alone.

**What was actually happening, confirmed live, three separate bugs sharing one root cause:**
this app's crawlability work (see the "indexability project" phases 1-3, 2026-08-15/16/17/18
entries further down this file) is genuinely solid — `server/prerender.js` snapshots real
per-verse content, `src/App.jsx`'s `SelfCanonical` keeps `<link rel="canonical">` pointed at
`location` on every route change, and robots.txt correctly lists all five sitemaps. But in
three places, something running AFTER hydration silently changed `window.location` (via
`history`/React Router, not a real HTTP redirect) to a URL that DISAGREED with what
`prerender.js` had just served and what the relevant sitemap had just submitted — and
`SelfCanonical` naively mirrored whatever `location` happened to be at that later moment
into the canonical tag, instead of staying anchored to the URL it was actually loaded at.
Confirmed each one by opening the live page in a real browser and reading
`document.getElementById('canonical-link').href` a few seconds after load, compared against
what `WebFetch`ing the bare URL (no JS) returned:

- **`/parallel?book=..&chapter=..[&verse=..]`** (sitemap-chapters.xml, ~1,454 URLs) — Parallel.jsx's
  own "URL sync" `useEffect` (added 2026-08-18 alongside the `/parallel/<slug>/<chapter>[-<verse>]`
  clean-path route) unconditionally calls `navigate(parallelHref(...), {replace:true})` on
  EVERY load, verse or not. So the prerendered snapshot Google's first crawl sees says "index
  this URL," then its JS-rendering pass sees the address bar silently jump to a totally
  different, un-sitemapped URL — textbook "Page with redirect."
- **`/bible?book=..&chapter=..&verse=..`** (sitemap-verses.xml, ~31,000 URLs) — Reader.jsx
  persists its Hebrew/English script toggle into the URL on mount (`?script=hebrew|english`)
  even when the loaded URL never had it, and `SelfCanonical` mirrored that addition straight
  into the canonical tag — so the hydrated canonical read `...&verse=1&script=english`, a
  different URL than the one actually crawled/submitted, on every single verse page.
- **`/translate?book=..&chapter=..&verse=..`** — two independent things compounding: (1)
  `VERSE_AGNOSTIC_ROUTES` in `src/App.jsx` still listed `/translate` (and `/parallel`),
  stripping `verse` from the hydrated canonical — stale since the 2026-08-16 phase-2 work gave
  `translateVerseRoute`/`parallelVerseRoute` their own genuine self-referencing per-verse
  canonicals (the exact reason `/bible` was already removed from that same Set on 2026-08-15,
  just never mirrored to the other two). (2) Translate's `setUrl` rewrote the numeric `book`
  query param to a SLUG (`bookToParam`) on every load — `server/prerender.js`'s `validBook()`
  only ever parses a plain integer, so `?book=genesis` doesn't even match the route that's
  supposed to own that canonical. Live-confirmed hydrated canonical:
  `/translate?book=genesis&chapter=1` for a URL sitemap-chapters.xml submits (and
  `translateVerseRoute` self-canonicalizes) as `/translate?book=1&chapter=1&verse=1`.

**Separately, a real duplicate-content architecture issue, not a bug exactly:** `sitemap-verses.xml`
(`/bible?book=..&verse=..`, ~31,000 URLs) and `sitemap-verse-pages.xml` (`/genesis/1/1`, the
SAME ~31,000 verses) were BOTH submitting a full URL set for identical rendered content
(confirmed live — byte-identical title/description/body for the same verse under both forms),
each self-canonicalizing independently since the clean-path route was added
"deliberately additive, not a canonical swap" (2026-08-18's own comment, explicitly flagging
"fully consolidating canonical/sitemap signal onto the path form... is a separate, deliberate
decision for later, not made here"). fieldy's call this session: the clean path is canonical.

**Fix, all four files:**
- `src/App.jsx`: added `'script'` to `IGNORED_PARAMS` (so `SelfCanonical` never mirrors it into
  the canonical tag); emptied `VERSE_AGNOSTIC_ROUTES` (both remaining entries retired — see
  each route's own fix below for why neither is stale anymore).
- `src/pages/Translate.jsx`: `setUrl` now writes `book` as a plain string of the numeric id,
  never the slug — matches what `translateVerseRoute`'s `validBook()` actually accepts.
- `server/prerender.js`: `englishVerseRoute`'s `canonicalPath` now points at the clean
  `/:bookSlug/:chapter/:verse` path (via `ensureProgressSlugMaps`, the SAME slug source
  `VersePage.jsx`'s own route already resolves against) instead of self — this is the "clean
  path is canonical" decision. New `parallelChapterRoute()` (factored out of the inline
  `englishChapterRoute(...)` call `ROUTES['/parallel']` and `parallelVerseRoute`'s own fallback
  both used) and `parallelVerseRoute` now both canonicalize onto
  `/parallel/<slug>/<chapter>[-<verse>]` — the exact URL Parallel.jsx's own client-side redirect
  already lands on, so prerendered and hydrated states finally agree instead of contradicting
  each other.
- `server/server.js`: new `GET /sitemap-parallel-pages.xml`, mirroring `sitemap-verse-pages.xml`
  exactly (same OT-only scope, same `sitemapSlugify(canonName(...))` slug — no collision risk,
  same reasoning as that route's own comment) but listing `/parallel/<slug>/<chapter>-<verse>` —
  the new canonical target needs to be directly discoverable, not just inferable from a
  canonical tag. `public/robots.txt` gained a matching `Sitemap:` line (`server/public/` is
  gitignored, regenerated at build/deploy — did not touch it directly).

**Also worth flagging, not fixed this session (out of scope for a canonical/redirect bug fix):**
`/bible/1/1`'s meta description embeds raw Paleo-Hebrew glyph characters and an empty-gloss
artifact ("Alahayam ()") straight into the `<meta name="description">` — cosmetic in a search
snippet, not an indexing blocker, but worth a look separately. And the deeper, non-technical
part of fieldy's original complaint — a plain `"genesis 1:1"` search not surfacing bldbible.com
at all, while BibleHub/ESV.org/BibleStudyTools/JW.org/BibleRef dominate that query — is normal
competitive reality against decades-old, high-authority reference sites for a generic query;
no code change here moves that needle. The site's OWN transliterated wording ("raashayath"
for "beginning", "Alahayam" for "God") also means the page's actual text doesn't literally
contain the phrasing most people search with, which likely holds back relevance matching even
once these pages get indexed cleanly — a content/wording tradeoff against the whole point of
the app, not something to auto-fix.

**Not run against a live server this session** (device-bridge sandbox reasons don't apply here —
this was investigated directly against PRODUCTION via WebFetch + a real browser, not this repo's
local dev server) — `node --check` (prerender.js, server.js) and `esbuild` (App.jsx,
Translate.jsx, since `node --check` can't parse JSX) both pass clean, but none of this was
exercised against a running server/rebuilt frontend. Before calling this actually fixed: `npm
run build` (or `vite build`) the frontend, restart the Node server, then verify live —
`/parallel?book=1&chapter=1&verse=1` should hydrate to a canonical of
`/parallel/genesis/1-1` (matching where it already redirects); `/bible?book=1&chapter=1&verse=1`
should hydrate to canonical `/genesis/1/1` with NO `?script=`; `/translate?book=1&chapter=1&verse=1`
should hydrate to canonical `/translate?book=1&chapter=1&verse=1` (numeric, verse intact);
`https://www.bldbible.com/sitemap-parallel-pages.xml` should return real `<url>` entries. Then
resubmit `sitemap-parallel-pages.xml` in Search Console (Sitemaps panel) and give Google a few
days/weeks — none of this makes existing "not indexed" pages jump to indexed instantly, it just
stops the app from actively contradicting its own sitemaps.


## The REAL reason NT reading text never live-reglosses — "untouched draft" only recognized OT's source_origin tag (fixed 2026-08-24)

Follow-up to the "ashah regression" section below, which I got half right and half
wrong. After the token-level fix (section above this one) shipped, fieldy confirmed
the word-by-word table now correctly shows Ayashah — but the READING TEXT still
said "ashah", and critically: "I never edited these verses in translation studio."
That directly disproved my "maybe it's a reviewed/frozen genuine translation"
hypothesis from the section below — fieldy would know, and he's saying it isn't.
That sent me back to find the REAL cause instead of resting on the earlier guess.

**Root cause.** `resolveChapterVerseTexts()` (and five other call sites — see
below) decide whether a verse is safe to live-reglossed with a 4-line check:
status must be 'none', text must still equal its own original_text snapshot, AND
`source_origin` must be exactly `'web-passthrough'`. That third condition is the
bug: `'web-passthrough'` is the tag ONLY `load-english-baseline.js` (the OT
loader) writes. `restore-nt-baseline.mjs` (the NT loader, canon_id 40-66) writes
`'web-en'`. `reseed-translations.mjs` (Apocrypha/Works Library, canon_id>66)
writes `'corpus-reseed'`. All three tags mean the identical thing — "auto-
imported, nobody has ever touched this verse" — but the check only ever
recognized one of them. So EVERY NT verse (Revelation included) and every
Apocrypha verse was being treated as `isUserOverride = true` — a frozen, "genuine"
translation — regardless of whether a human had ever actually saved anything for
it. This is why it looked exactly like a reviewed/frozen verse (my earlier guess)
while actually being nothing of the sort.

**Scale of it**: this exact 4-line check was copy-pasted into SIX separate route
handlers — `/api/translate/chapter` (what fieldy was looking at),
`/api/translate/verse` (Translation Studio's own editor prefill — meaning a
translator opening an untouched NT verse to review it was ALSO shown the stale
word, risking a human approving/saving text that only looked right because it was
frozen), `/api/parallel/verse`, and three `/api/admin/gloss-studio/*` routes. Every
one of them had to be fixed, or the same complaint would just resurface on a
different page.

**Fix**: consolidated into one function, `isUntouchedBaselineDraft(saved)`, right
after `applyLiveGloss` in server.js, backed by `UNTOUCHED_BASELINE_ORIGINS = new
Set(['web-passthrough', 'web-en', 'corpus-reseed'])`. All six call sites now call
this one function instead of repeating the check. A future 4th baseline-loader
(if one's ever added) only needs to add its tag to this one set, not hunt down six
copies again.

**Not run or tested this session** — same standing constraint, `node --check`
only. Verify after restart: Revelation 17:4's reading text (and any other
untouched NT verse using this word) should now read "Ayashah (woman)", not "ashah
(woman)" — and Translation Studio's editor, opened on an untouched NT verse,
should prefill with the live-reglossed text too, not the frozen baseline.

## The actual "378a is not ashah/fire" bug — the renumber fix patched the badge NUMBER but never the baked ROOT SPELLING (fixed 2026-08-24)

fieldy deployed and re-ran after the section directly below, then reported from
Revelation 17:4's word-by-word table: the STRONGS# badge correctly read H378a, but
the ROOT column, DEFINITION ("fire / offering made by fire" — H800/H801's post-
split gloss, not H378a's), TRANSLITERATION ("WaHaAshah", no Yod), and ROOT FIRST
APPEARANCE (Exodus 29:18 — the fire root's real first appearance, not Ayashah's)
all still showed the OLD 3-letter fire root's data. "378a is not ashah/fire.
whatever changes were made to the OT also needs to be made here [the NT/HEB
edition]." This is a DIFFERENT bug from the two sections below it (both of which
were real and are still correctly fixed) — this is the actual reason NT/HEB words
looked broken, not a missing OT-vs-NT code path.

**Root cause.** `applyLocOverrideToSurfRow`'s renumber-splice block (added earlier
today) patched `comps[idx].sn` — the root component's number, which is all the
STRONGS# badge reads — but never touched `comps[idx].paleo`, the baked ROOT
SPELLING that surface-index.db shipped with. Every OTHER display field is derived
from `.paleo`, not `.sn`, at render time: `reGlossOne` looks up the definition by
`paleo` (and `paleo_H<sn>`) in lexicon/homographs; `transliterateBlock` re-
transliterates from `.paleo` on every render; and the frontend's own root-first-
appearance lookup (`apiRootFirstByLetters`) is called with whatever paleo string
the component carries. So the badge got relabeled while everything describing the
WORD itself kept reading H800/H801's old, unrenumbered root (𐤀𐤔𐤄, "fire") — which,
after today's Phase 1 split, correctly resolves to fire's OWN new gloss ("fire /
offering made by fire") rather than raising an error, which is exactly what made
this look so plausible/silent instead of obviously broken.

This affected BOTH editions equally — it was never OT-vs-NT-specific code, just
that the OT (BHS) fast path happened to already have a CURRENT `.paleo` baked into
its surface-index (rebuilt during Phase 1's pipeline run), while the NT/HEB
edition's surface-index bake is older and still carries the pre-fix root — so the
exact same bug was invisible on Genesis 2:24 and visible on Revelation 17:4 purely
by coincidence of which surface-index happened to be fresher, not because the code
treated them differently.

**Fix**, in the same renumber block in `applyLocOverrideToSurfRow`: after setting
`comps[idx].sn`, also set `comps[idx].paleo = getCanonicalRoot(renamed, comps[idx].paleo) || comps[idx].paleo`.
Everything downstream (`reGlossOne`'s definition lookup, `transliterateBlock`'s
retransliteration, the frontend's first-appearance call) already recomputes fresh
from `.paleo` on every render — none of those needed their own separate patch,
this one field feeds all of them. Idempotent for rows that already had the correct
`.paleo` (e.g. BHS, most of the time) — `getCanonicalRoot` just returns the same
value back.

**Not run or tested this session** — same standing constraint. `node --check`
only. Verify after restart: Revelation 17:4's word-by-word table should now show
root 𐤀𐤉𐤔𐤄, "WaHaAyashah" (or similar, with the Yod), gloss "wife / individual
woman", and a first-appearance in the Ayashah cluster (not Exodus 29:18) — same
check for any other NT/HEB occurrence of this word, not just this one verse.

## "ashah" regression in the Revelation 17:3 reading text — NOT caused by anything today, and only partly fixable from here (found 2026-08-24)

fieldy reported bldbible.com's Revelation 17:3 reading text still showing "an ashah
(woman)" — old spelling, no Yod — with a screenshot from the normal reading view
(`/bible?book=...`), not the word-by-word table or Root Explorer this whole day's
work has been about.

**This is not a regression from anything in this session.** None of today's edits
(server.js route patches, lexicon files, strongs-renumber.json) touch the reading-
text rendering path at all. Tracing it down:

- `/bible?book=` reads verse text from `resolveChapterVerseTexts()` ->
  `translation.db`'s saved `text` column, falling back to `englishBaseline()` ->
  `applyLiveGloss()` only for an UNTOUCHED baseline draft (status='none', text still
  equal to its own original_text snapshot). A verse that's been reviewed/saved in
  Translation Studio is shown VERBATIM, frozen, and is deliberately never rewritten
  by anything — that's an intentional safety guarantee protecting real translation
  work (see the "BUG FOUND 2026-07-27" comment in restore-nt-baseline.mjs, which
  gates its own destructive reseed behind `--force` for the identical reason).
- Even where live-reglossing DOES run, `applyLiveGloss` (before today) only ever
  rewrote the GLOSS inside the parentheses — "ashah (**woman**)" -> "ashah
  (**current lexicon gloss for 'ashah'**)" — never the word "ashah" itself. Proof
  this session never touched this verse at all: if live-reglossing HAD run against
  the current lexicon.json, "ashah (woman)" would now read "ashah (fire / offering
  made by fire)" (H800/H801's new post-split gloss) — it doesn't, so this text is
  100% untouched by anything from today or from Phase 1.
- **The deeper finding**: the NT/HEB edition's English baseline
  (`english-nt-baseline.jsonl`) is a STATIC file with no generator script anywhere
  in this codebase (`grep -rl "english-nt-baseline.jsonl" *.mjs *.js` finds only
  READERS: merge-baseline.mjs, render-all.mjs, restore-nt-baseline.mjs,
  backfill-name-map.js — nothing writes it). Unlike the OT, whose baseline
  (`apply-web-strongs.mjs` -> `english-baseline.jsonl`) is regenerated from
  `web-strongs.jsonl` + CURRENT `strongs-roots.json` on every full `render-all.mjs`
  run, the NT baseline text was produced once (or hand-maintained) and nothing
  re-derives it from `strongs-roots.json` today. Confirmed empirically:
  `web-strongs.jsonl`'s `code` field only ever contains OT book codes (GEN...ZEP,
  zero NT codes) — the OT pipeline literally cannot reach Revelation. This means
  **even a full `render-all.mjs` run would NOT fix "ashah" in Revelation** — step 2
  (`merge-baseline.mjs`) pulls the NT portion from that same static file verbatim,
  root fix or no root fix. This is a real, pre-existing architectural gap between
  the OT and NT rendering pipelines, not something introduced this session.

**What I fixed, bounded to what's safe from here:** extended `applyLiveGloss`
(server.js) to also swap the WORD itself for a renumbered root, reusing the SAME
`raw_root` field the Root Explorer surface-splice reads (see the section below) —
a new `_translitRenumberIndex` maps the OLD transliteration ("ashah") to the NEW
canonical root's transliteration ("Ayashah"), checked before the existing
gloss-only swap, so both the word AND its gloss update together. This is correct
and safe, but **only reaches verses still in the "untouched draft" state** — the
exact same limitation `applyLiveGloss` already had for gloss-only swaps, just now
also covering the word. Whether this fixes Revelation 17:3 specifically depends on
whether the app's translation.db has that verse marked reviewed/saved (frozen,
untouched by this) or still an untouched pass-through draft (this fix reaches it) —
I can't check that from this sandbox (broken DB binding, same as everything else
today).

**What this does NOT fix, and would need real follow-up work if wanted:**
- A "genuine translation" verse frozen in translation.db needs a manual re-touch or
  revert-to-baseline (Translate Studio's existing history/revert feature — see
  `apiTransRevertToHistory` in `src/lib/api.js`) to pick up ANY lexicon/root change,
  today's or any prior one. That's existing, intentional behavior, not a gap.
- The static `english-nt-baseline.jsonl` itself has no code path that regenerates
  it from `tokens_nt`'s Strong's tags + current `strongs-roots.json` the way the OT
  baseline does. Building that (an NT-equivalent of `apply-web-strongs.mjs`) is a
  real, separate project — I did not attempt it: too large a change to make and
  ship untested in one pass, and I have no way to verify its output against real NT
  verses in this sandbox.

**Verify after restart:** find an NT/HEB-edition verse containing this word that is
STILL an untouched draft (not yet reviewed in Translate Studio) and confirm it now
reads "Ayashah (woman)". If Revelation 17:3 itself is the reviewed/frozen kind,
that's expected to still read "ashah (woman)" until someone touches it in Studio —
not evidence this fix failed.

## Every H378a surface form now shows the canonical Yod, not just the root header — new `raw_root` splice mechanism (added 2026-08-24)

Follow-up to the two sections directly below (same day). Once those shipped,
`/roots?sn=H378a` correctly showed real occurrence counts, real by-book tallies, and
a working per-book drill-down — but the 106 entries in "SURFACE FORMS" still showed
the literal ATTESTED spelling (no Yod), while the page's own header showed the
reconstructed canonical root (with Yod). fieldy: "I want the occurrences of the
other surfaces to have the yod as well. Treat this word as the source of truth
despite its usage."

**Why this was showing the attested spelling at all.** This is intentional,
existing behavior working as designed — just not what's wanted for a
deliberately-reconstructed root. The reading-text prose and the word-by-word
component breakdown (Reader, VersePage, Parallel) already substitute the canonical
root at render time — that's the existing "Two display surfaces" rule elsewhere in
this doc. But the Root Explorer's Surface Forms list, and the underlying nav-index
`_surfNavIndex`/`bySurface` build it's sourced from (`foldRowsToWords()` in
server.js, plus its HEB-edition twin in `buildNavIndexes()`), work directly off
each token's raw `word_raw` — the literal written word, by design, so that a
surface is "the actual written word" for every OTHER (non-reconstructed) root in
the corpus, which is the correct default. H378a is the first root where that
default and the desired behavior diverge.

**New mechanism, general-purpose (not H378a-specific code):**
- `strongs-renumber.json` entries gained an optional `raw_root` field — the OLD,
  actually-attested root spelling that the new canonical root (`strongs-roots.json
  [to]`) is replacing. Set for H802: `raw_root: "𐤀𐤔𐤄"` (confirmed by diffing
  against H800/H801, which still carry this exact 3-codepoint spelling unchanged —
  H378a's canonical root is that same string with one Yod, U+10909, inserted after
  the Aleph). Omitting `raw_root` on a future renumber entry opts out of this
  entirely — a pure relabeling with no root respelling involved leaves surfaces
  untouched, which is the right default for most renumbers.
- New helper `canonicalizeRootSurface(rawPaleo, sn, snRenumber)` in server.js: if
  `rawPaleo` starts with a `raw_root` whose renumber entry targets `sn`, swap that
  LEADING SPAN for the canonical root and keep everything after it (a suffix, a
  construct-state ending, whatever) exactly as attested. Deliberately a plain
  leading-substring swap, not a real morphological re-parse — see the code comment
  for why (can't test against every real form in this sandbox, so a missed splice
  is the acceptable failure mode, not a wrong one).
- Applied at the ONE place both the nav-index build and every occurrence-lookup
  path share: `foldRowsToWords()`'s content-morpheme row (BHS), and the equivalent
  single-row HEB paths in `buildNavIndexes()`'s `hebSurf` loop and
  `findWordOccurrences()`'s two HEB branches. Because `foldRowsToWords` is the same
  function `buildNavIndexes()` (nav index) AND `findWordOccurrences()` (occurrence
  lookups, incl. `/api/surface-explorer/surface`'s `w.surface === word` match) both
  call, canonicalizing it in ONE place keeps every consumer self-consistent — no
  separate reverse-lookup needed the way the SN-aliasing fix below required, since
  both sides of every surface-string comparison are now built the same way.
- `NAV_BUILD_VERSION` bumped to `wordsurf-v8-canonical-surfaces` to force a
  disk-cache rebuild (a cache built before this existed has surfaces baked with the
  old spelling).

**Scope check — what this does NOT touch:** `Search.jsx`'s `/api/search` route
queries `tokens_bhs.word_raw` directly via SQL, never through `_surfNavIndex`, so
literal-text search is unaffected either way. `getCanonicalRoot()` / the root
header / reading-text prose / word-table breakdown were already correct before
this and are unchanged.

**Not run or tested this session** — same standing constraint (broken
`better-sqlite3` binding). `node --check` only. After restarting with all three
fixes from today: confirm the Surface Forms list under H378a visibly contains the
Yod in every entry, that clicking one drills into real verses (not "not in text"),
and — importantly — spot-check a construct-state form if the text has one (e.g.
"wife of X") to see whether the leading-substring match missed it (expected,
documented limitation) rather than mangling it (would be a real bug to report
back).

## H378a's own Root Explorer page: occurrence drill-down returned "0 of 0 hits" — raw SQL was still searching for the old H802 tag (fixed 2026-08-24)

Follow-up to the `/api/tokens` fix directly below. Once that shipped, `/roots?sn=H378a`
correctly showed the header (Ayashah, 1,612 occurrences, right prev/next neighbours)
and correct-looking per-book counts (Genesis 151, Jasher 319, etc.) — but clicking
into any book ("BY BOOK — TAP TO FILTER") returned "0 of 0 hits" / "No occurrences
found" for every one of them. fieldy: "I see 378a, this happens when I click on the
number, the surface forms are off, and the matches within books dont hit."

**Root cause — a second, different flavor of the same class of bug.** The header/
by-book COUNTS come from the in-memory nav index (`buildNavIndexes()`'s
`_surfNavIndex`/`_wordBySn`), which the renumber fix from below already reaches — so
those numbers were right. But clicking a book calls `GET /api/root-explorer/verses`,
which calls `findWordOccurrences(entry.sn, ...)`, which builds a **raw SQL** query
(`strongWhere`) binding `entry.sn` — now `"H378a"` — directly against
`tokens_bhs.strongs`. That column is never physically rewritten by a renumber; it
still only ever contains `"H802"`. So the query legitimately matched zero rows.
Same story one level down in `hebOccForSN` (the token_surfaces/HEB-edition
equivalent), used for the HEB books BHS doesn't cover.

**Fix, in `server/server.js`:**
- New helper `rawSnAliasesFor(sn, snRenumber)`, the reverse of `applySnRenumber` —
  given a (possibly-new) SN, returns every OLD SN whose `snRenumber` entry points to
  it, plus the SN itself unchanged. For the overwhelmingly common case (a number
  that was never renumbered) this is just `[sn]` — zero behavior change.
- `findWordOccurrences()` now builds its `strongWhere` clause from
  `rawSnAliasesFor(sn, snRenumber)` instead of the bare requested `sn` — so a
  request for H378a searches tokens_bhs for H802 (what's actually stored), and the
  ALREADY-renumbered row data downstream (`applyLocOverridesToRawRows` still runs
  on every matched row) is what gets compared against `entry.sn` in the caller's
  `match()` predicate, so the equality check (`w.sn === entry.sn`, both now
  `"H378a"`) still holds.
- `hebOccForSN()` does the same: loops over every alias, queries
  `token_surfaces.strongs` for each, and merges/dedupes the results by
  book/chapter/verse/token_ordinal (normally one alias, one query, no behavior
  change).

**Re: "the surface forms are off"** — I could not reproduce or disprove this one
directly (same broken-`better-sqlite3`-binding constraint as everything else this
session), so treat this as a hypothesis, not a confirmed second bug. The SURFACE
FORMS list under a root entry shows the word's actual ATTESTED spelling as written
in the text (`word_raw` — a real Masoretic consonantal form), not the reconstructed
canonical root shown in the page header. H378a's canonical root was deliberately
respelled to `𐤀𐤉𐤔𐤄` (Ayashah, WITH a Yod) per the H802→H378a reasoning below — but
the actual Biblical Hebrew consonantal text for "wife/woman" essentially never
carries that Yod (the standard spelling is the 3-letter `𐤀𐤔𐤄`, doubled Shin). If
that's what's being seen, every surface form listed will visually look like it's
"missing" the header's Yod — which is the expected, deliberate consequence of the
root reconstruction, not a data bug. Please check, after restarting with the fix
above: do the 106 listed surface forms actually belong to wife/woman occurrences
(click through a couple — same book/verse coordinates the by-book counts now
correctly resolve to), or are they showing spellings that don't belong to this word
at all? The former is expected-but-worth-a-UI-note; the latter would be a real,
different bug I haven't found yet and would need to dig into `getSurfacesForSN`/
`_wordBySn` construction specifically.

**Not run or tested this session** — same standing constraint. `node --check`
only, on both the local edit and the copy pushed to the device. Verify after
restart: `/roots?sn=H378a` → click Genesis in "BY BOOK" → should show 151 real
verse cards, not "No occurrences found"; same for at least one more book in the
list to be sure it's not a Genesis-specific coincidence.

## The H378a renumber wasn't reaching the reader/Parallel STRONGS# link — `/api/tokens` never called the renumber helper (fixed 2026-08-23)

Follow-up to the H802 -> H378a renumber below. fieldy reported the STRONGS# badge in
the word-by-word table (e.g. `/genesis/2/24`) was still reading `H802` and still
linking to `/roots?sn=H802` — which now correctly 410s, but that's a dead end for a
reader clicking through from the text. Ask was: "build front end, i expect the numer
i can click on to point to the new permanent number."

**There is no frontend renumber logic to build.** Every `<a>`/`<Link>` in the app
that points at `/roots?sn=...` (VersePage.jsx, Reader.jsx via WordBlock.jsx,
Parallel.jsx, Root.jsx itself) just echoes back whatever SN string the API handed
it — `t.strongs`, `word.strongs`, `g.strongs`, `l.sn`, etc. There's no separate
place on the client where "H802" gets typed in or looked up. So the fix has to be
100% server-side: make sure every API response that carries a token's Strong's
number has already run it through `applySnRenumber` before it goes out. Once that's
true, every link in every one of those components is correct for free.

**The actual gap:** the renumber helper (`applySnRenumber`, wired into
`applyLocOverridesToRawRows` / `applyLocOverrideToSurfRow` per the section below)
was reachable from `buildNavIndexes()` (root explorer) and `bhsVerseWords()` (roots
page verse breakdown) — but NOT from `GET /api/tokens`, which is the actual endpoint
`apiTokens()` in `src/lib/api.js` hits, and which `VersePage.jsx`, `Reader.jsx`,
`HebrewViewer.jsx`, and `Parallel.jsx` *all* call for their word-by-word data. That
route's fast path (the one serving ~99.9% of requests, per its own comment) only
called `applyLocOverrideToSurfRow` when `hasLocOverrides` was true — i.e. only when
`strongs-location-overrides.json` had at least one entry. Since the H802 fix used
the separate blanket-alias file (`strongs-renumber.json`), not a location override,
that gate never opened, so the renumber never ran on this path. The two live-parse
fallback branches in the same route (empty-surface-index-cache and
drift/override/homograph-detected) had the same gap in a different shape: they
build raw text lines straight from `tokenQueryFor(...)` rows and hand them to
`parseHebrewData`, without ever calling `applyLocOverridesToRawRows` on those rows
first — so a live-parsed chapter would carry the old SN even though the fast-path
render (for a chapter without that drift) wouldn't.

**Fix, all in `server/server.js`'s `GET /api/tokens` handler:**
- `hasLocOverrides` gate → now `hasLocOverrides || hasSnRenumber`, where
  `hasSnRenumber = snRenumber && Object.keys(snRenumber).length`. The fast path now
  runs `applyLocOverrideToSurfRow` (which already applies the renumber
  unconditionally, see below) whenever a renumber table exists, not only when a
  location override does.
- Both live-parse fallback branches now call
  `applyLocOverridesToRawRows(mappedRows, {}, bookId, chapter)` on the merged raw
  rows before `rowsToLines(...)` — empty `{}` for `locationOverrides` deliberately,
  since these fallbacks never applied per-occurrence overrides before either and
  that's not this fix's job; only the renumber pass is new here.

Not touched: `/api/raw` (raw pipe-delimited token viewer, not used to render any
`/roots?sn=` link anywhere in the app) and `/api/root-explorer/*` /
`/api/surface-explorer/*` (already correct — they're built from
`buildNavIndexes()`, which was already patched in the section below).

**Not run or tested this session** — same constraint as the H378a work below: this
sandbox's `better-sqlite3` binding is broken here (`invalid ELF header`), so I could
only `node --check` the file, not exercise `/api/tokens` against a live server.
fieldy, after restarting the server (a route-logic change like this needs a full
process restart, not just the lexicon hot-reload), please check:
- `/genesis/2/24` (or any verse with the old Ayashah word) — the STRONGS# badge
  should read `H378a`, not `H802`, and clicking it should land on `/roots?sn=H378a`
  with no 410.
- Same for `/genesis/2/23` in the Parallel viewer and in HebrewViewer.
- `/roots?sn=H802` directly typed into the address bar should still 410 with the
  moved payload — that tombstone path is unaffected by this change.

## H802 renumbered to H378a, with a tombstone at the old number — data move + code, not just data (added 2026-08-22)

fieldy confirmed bldbible.com IS this app (renamed paleo-studio) and scoped this precisely: "Just
tombstone and API" — no new numeric-browse UI, just make the old number redirect/explain itself
and make the display number correct everywhere the app already shows one. Verified live against
production with Claude in Chrome before and after writing any code (see below) — this is not a
blind change.

**What was verified live, before touching code:** `/roots?sn=H377` on bldbible.com confirmed the
root explorer sorts **alphabetically by root spelling** ("roots, Hebrew-alphabetical" — visible in
the page itself), NOT by ascending Strong's number — fieldy: "the strongs #s are supposed to be
alphabetical by default... starting at H377 the next word is the next lexically ordered word."
That means the H802 root fix from earlier today (repointing it to derive from H376/Ayash instead
of colliding with H800/H801's fire-root) was, by itself, already enough to fix WHERE the word
shows up in that alphabetical list — no separate browse-ordering feature needed, which simplified
this from what I'd originally scoped as "build a new sequential-by-number browse mode." Confirmed
live at `/roots?sn=H802` (bldbible.com had already been redeployed with the earlier root fix by
this point): the sidebar showed H376 Ayash, H377 Ayash, H378 Ayashabashath, **H802 Ayashah** —
already sitting exactly between H378 and H379 (Ayashahawad), purely from the alphabetical sort.
fieldy's "378a" placement (from the H802-move session earlier today) is exactly right, confirmed
by what the live app already does, not a guess.

Also discovered live: the Reader's own word-by-word table ("STRONGS #" column, linking to
"Explore root H###" -> `/roots?sn=H###`) was STILL showing the old pre-fix data ("Ashah — fire /
offering made by fire") even though `/roots?sn=H802` itself showed the corrected "Ayashah — wife /
individual woman." That's `_strongsRootsCache` (strongs-roots.json) not being hot-reloaded — see
the earlier H802 entry in this file — production had the new FILES but hadn't been restarted yet.
Not something to fix in code; just confirms (again) that a restart is load-bearing here, not
optional.

**What "renumbered to H378a" actually means, mechanically:** the raw per-token Strong's number in
`tokens_bhs`/the HEB-edition surface index stays `H802` — that's ground-truth ingested data from
the source Hebrew morphology, ~1,614 occurrences corpus-wide, not something to rewrite in place.
Instead, added a new, small **blanket alias registry**, `server/lexicon/strongs-renumber.json`
(`{"H802": {"to": "H378a", "reason": "...", "date": "..."}}`), loaded via `loadLexicons()` in
`server.js` and applied by a new `applySnRenumber(sn, snRenumber)` helper. This is deliberately a
DIFFERENT mechanism from `strongs-location-overrides.json`: that file is for a handful of
individual mis-tagged OCCURRENCES (keyed by book:chapter:verse:token_ordinal, a real homograph
split at one specific spot); `strongs-renumber.json` is for renumbering a WHOLE Strong's number,
uniformly, everywhere — using the per-occurrence file for this would have meant generating ~1,614
individual entries for something that's actually a single, uniform fact ("H802 is now H378a"),
bloating a file meant to stay small and surgical. Also: this session's device-bridge sandbox can't
open `corpus.db` here (`better-sqlite3`'s native binding gives "invalid ELF header" through this
bridge, confirmed again this session), so a script that had to enumerate 1,614 individual
occurrences couldn't have been run or checked from here anyway — the blanket-alias design avoids
needing that enumeration at all, which matters given the sandbox limitation, not just for tidiness.

**Where the alias gets applied** (server.js): `applyLocOverridesToRawRows` and
`applyLocOverrideToSurfRow` — already the documented "every choke point that reads a token's
strongs value for display" for the reader/Parallel/Hebrew-Viewer live rendering — now apply
`applySnRenumber` unconditionally, before their existing per-occurrence override logic, so H802
displays as H378a (badge + `/roots?sn=` link) wherever a word's Strong's # is shown outside the
Root Explorer. Inside `buildNavIndexes()` (the Root Explorer's own index — `/api/root-explorer/*`,
`/sitemap-roots.xml`), the SAME alias is applied directly in the three raw-SN-reading loops that
don't go through those two shared functions: the BHS `snRows`/`bySn` loop, the HEB
`hebNavIterate()` loop, and the BHS `allRows` first-appearance loop. Net effect: after a rebuild,
`_rootNavIndex` has NO entry at all under `H802` any more — every occurrence folds into `H378a`
from the moment the index is built, so the Root Explorer, its sidebar list, and its sitemap all
just show H378a natively, with no separate patch needed in any of those three.

**The nav-index disk cache (`nav-index.cache.json`) would have silently shadowed all of this** —
its staleness check (`_navCacheStamp()`) hashes a fixed list of input file mtimes plus a
`NAV_BUILD_VERSION` string, and `strongs-renumber.json` wasn't in that list. Added it to the input
list AND bumped `NAV_BUILD_VERSION` (`wordsurf-v6-sn-scoped-surfaces` ->
`wordsurf-v7-sn-renumber`), per this file's own established rule: bump the version whenever
buildNavIndexes' LOGIC changes, not just when an input changes — this is a logic change (three new
call sites), and belt-and-suspenders with the input-list addition means a stale cache genuinely
cannot survive this deploy.

**The tombstone** (fieldy: "someone scanning 801->802->803 should allow a landing on 802 with a
message for my changing the strongs number and location of it"): `GET /api/root-explorer/root`
now checks `strongs-renumber.json` for the requested `?sn=` BEFORE calling `resolveRootIdx` (which
would otherwise just 404 it, since H802 has no nav-index entry any more after the change above).
A renumbered old number returns HTTP 410 Gone with `{ moved: true, from: "H802", to: "H378a",
reason, date }` instead of the normal root payload or a bare 404. This is the "just tombstone and
API" fieldy asked for — the FRONTEND (Root.jsx) doesn't yet render anything special for a 410 with
this shape; it'll show whatever its generic error-state does today. Rendering an actual "this
number moved, here's why, click through to H378a" UI is a follow-up if fieldy wants it — out of
scope for this pass on purpose.

**strongs-roots.json**: added `"H378a": "𐤀𐤉𐤔𐤄"` alongside the existing `"H802": "𐤀𐤉𐤔𐤄"` (same
value, both keys) — H802 has to stay mapped correctly too, because `apply-web-strongs.mjs` (the
Reader's baked-English-prose pipeline) reads the raw `tokens_bhs.strongs` value directly and knows
nothing about `strongs-renumber.json` — it never got wired into that offline path, only the live
server. That's deliberate for this pass, not an oversight: the baked Reader prose already renders
correctly as "Ayashah" today (from the H802 entry, done earlier this session) with no dependency
on the renumbering feature at all.

**Not run or tested this session** — same limitation as the earlier H802 fix: this device-bridge
sandbox's `better-sqlite3` binding can't open `corpus.db` here, so none of this was exercised
against a running server. `node --check` passed on the edited `server.js` (syntax only). Please
run the usual pipeline (`apply-web-strongs.mjs` -> `load-english-baseline.js` -> `render-all.mjs
--surface` -> `verify-no-eliding.js`), restart the server, and specifically check: `/roots?sn=H802`
should now return a 410 with the moved payload (or whatever the frontend shows for that status);
`/roots?sn=H378a` should show the Ayashah entry with correct prev/next neighbours (H378
Ayashabashath / H379 Ayashahawad); and the Reader/Parallel word-by-word table's STRONGS# badge for
any Ayashah occurrence (e.g. Genesis 2:23) should read H378a and link to `/roots?sn=H378a`.

## Reader.jsx's quote parser never closed a curly ‘ opened-single-quote if the source closed it with a straight ' — one runaway nested block per occurrence (added 2026-08-23)

**Follow-on to the entry directly below this one** — after the OT re-render, fieldy screenshotted
Genesis 2 and 3 live: verse 23's quote correctly opened and closed in the DATA (verified directly
against the regenerated `english-baseline.jsonl`: `"zaath (this) is...out of ayash (husband...)."`
— clean pair, both straight `"`), but verses 24 and 25 still rendered indented as if still inside
a quotation, and the closing `"` rendered stranded alone on its own line. Chapter 3 showed the
same shape one verse earlier.

**Root cause was in `src/pages/Reader.jsx`'s `parseQuoteMarks`, not the data.** `PLAIN_QUOTE_RE`
only ever matched `" “ ” ‘ ’` — a plain straight `'` was completely invisible to the parser, never
even considered as a candidate mark. Genesis 2:23's actual text has a NESTED single quote that
**opens with a real curly `‘`** ("She will be called `‘ayashah...,") **but closes with a plain
`'`** instead of a curly `’` — confirmed as a scrape artifact of `web-strongs.jsonl` specifically:
`english-web-raw.jsonl` (the clean WEB source) has the correctly-paired curly close in the exact
same spot. Since the parser couldn't see that `'` at all, the curly1 node it opened NEVER closed —
it just silently absorbed everything after it, including the verse's own OUTER closing `"` right
next to it (which then got misread as a brand-new unclosed straight-quote OPEN, since the parser's
`top` was still the never-closed curly1 node, not the straight one). Both of those bogus
still-open nodes then swallowed verse 24, verse 25, and everything else in the chapter after them
as their "content" — exactly the runaway-indent symptom in the screenshot. This is a data-format
mismatch the parser's own straight-quote design didn't anticipate: the big comment above
`dissolveOverlongQuotes` already explains at length why STRAIGHT quotes get capped/dissolved but
curly ones are trusted at any length — this bug is the flip side of that same fragility, just
triggered by a curly *open* meeting a straight *close* instead of two straight quotes drifting out
of sync.

**Fix:** `PLAIN_QUOTE_RE` now also matches a bare `'`, but it is deliberately never allowed to be
an OPENER (far too common as an ordinary apostrophe/possessive — Jacob's, wife's, don't — for that
to be safe) and never closes anything except a currently-open `curly1` (‘) node specifically. Every
other position a `'` appears in — no curly1 open, or already closed — falls through exactly as
before this change (inert, rendered as plain text), so this is additive: nothing that rendered
correctly before can regress from it. Verified standalone (extracted just `parseQuoteMarks` into a
throwaway Node script, no JSX/build tooling needed) against the live Genesis 2:22-25 and 3:1-3 text
pulled straight from the regenerated `english-baseline.jsonl` — both nested quotes now close inside
their own verse, and verses 24/25 (Genesis 2) and verse 2 (Genesis 3) render as plain, unindented
narrative the way they should. Full-file syntax verified with `esbuild` (no `--loader` flag needed
for a `.jsx` extension) since `node --check` can't parse JSX.

**Not yet re-verified live** — this was fixed and pushed to `src/pages/Reader.jsx` without a
browser in this loop; fieldy needs to reload the Reader (no pipeline rerun needed, this is a
front-end-only fix — the data was already correct) and re-check Genesis 2 and 3 look right now,
plus spot-check a few more chapters where a nested ‘…’ appears, since `web-strongs.jsonl`'s
curly-open/straight-close pattern is not unique to Genesis.

## OT English quotation marks: a single regex was stripping the closing quote off ~2,465 verses (added 2026-08-22)

**The ask:** corpus-wide English quotation consistency — "who said what," with the Reader's
existing nested-quote indentation actually showing up. Genesis 2:16-18 (Yah's speech to Adam)
was the reported example: no quote marks anywhere, even though verse 18 is a textbook direct
quotation ("It is not good that the man should be alone...").

**Important, checked first: the Reader-side feature already exists and is mature.** `src/pages/
Reader.jsx` (`parseQuoteMarks`, `sliceQuoteTree`, `dissolveOverlongQuotes`, `renderQuoteTree`,
~line 305-546) already parses quote characters out of the raw verse text, tracks nesting depth
across a whole chapter (so a quote opened in one verse and closed three verses later still
renders as one block), and renders each depth as its own indented `<span class="rd-quote-d1..4">`
(`Reader.css` ~line 833-940 has the full depth/margin/highlight styling, including the
`!important`-safe overrides the WordBlock.css section of this file warns about). None of that
needed to be built — Genesis 1:9's multi-verse "Let the waters..." quote is even cited in the
Reader.jsx comments as a working example. **This was entirely a data problem**: the OT English
baseline verse text itself had almost no quote marks in it, so the parser had nothing to find.

**Root cause #1 (the big one) — `server/apply-web-strongs.mjs`'s final text-cleanup chain ended
with `.replace(/\s*"\s*$/,'')`, commented "stray trailing quote from the page".** This
unconditionally deletes a `"` if it's the LAST character of a verse's assembled text — which is
exactly where a huge fraction of Biblical direct speech ends, since dialogue very often closes
right at the verse boundary. Measured directly against `web-strongs.jsonl` (the actual input this
script reads): **2,465 verses across 38 of the 39 OT books** end in a quote mark that this one
line was silently deleting on every rebuild. Genesis 2:17 ("...you will surely die.\"") and 2:18
("...I will make him a helper suitable for him.\"") are both this exact bug. No evidence was ever
left for why this line existed (squashed "Initial commit" repo, no prior blame to check) and no
comment anywhere names a real scraping artifact it was protecting against — given the measured
harm and zero found benefit, **removed outright**, replaced with a comment explaining why, should
anyone be tempted to re-add a blanket strip like it later.

**Root cause #2 (smaller, still systemic) — `web-strongs.jsonl` itself (scraped from an
interlinear/study-bible page, not the clean WEB text) is regularly missing the OPENING quote
mark before direct speech**, even though the corresponding close is present later. Measured: 178
of 1,674 `said,`/`saying,`/`answered,`/`spoke,`/`commanded,`/etc. constructs across the OT are
followed immediately by a capitalized word with NO quote mark — e.g. Numbers 36:6 ("saying, Let
them be married...") and Judges 2:3 (which already HAD its closing quote — "...snare to you.\"" —
just not the matching open). Fixed with a new evidence-gated regex, `SPEECH_VERBS_RE` (defined
just above the main verse loop in `apply-web-strongs.mjs`, applied in the same place the old
strip used to run): only fires when the very next non-space character after the comma is a
capital letter with **no** quote mark already there, so it can never double-insert and never
touches the common indirect-speech case ("he said, however, that...").

**Verified before handoff, without touching the DB:** wrote a standalone reproduction of just the
quote-handling half of the regex chain (no Strong's/OSHB lookup needed — word-level Hebrew
substitution doesn't add or remove quote characters, so this is a valid way to test quote
correctness in isolation) and ran it against `web-strongs.jsonl` directly. Genesis 2 and 3, Exodus
3, 1 Samuel 3, Job 1, and Judges 2 all came out correctly quoted and correctly nested (Exodus
3:14-18 in particular has a genuine THREE-level nest — outer "you shall tell..." containing 'Yahweh
has sent me...' containing "I have surely visited you..." — and it renders exactly right).

**Known residual gap, NOT fixed here, flagged for manual review:** `web-strongs.jsonl` has a small
number of verses with a genuinely MISPLACED quote mark (not missing — misplaced), where a stray
`"` sits right before a narrator tag ("He said," / "They said,") with nothing legitimate to its
left to close. Genesis 45:4 is the clean example: "...They came near. \"He said, I am Joseph,
your brother..." — that opening `"` has no reason to be there (the previous sentence is plain
narration, not dialogue), and with fix #2 above it now collides with the newly-inserted real
opening quote right after "He said,", producing a double-open. This is NOT something either fix
above can safely auto-correct — it requires knowing the mark is spurious, not just missing, which
a local regex can't distinguish from the very common and completely correct "...?\" He said,
\"..." exchange pattern (verified: a naive "quote directly before a narrator tag" detector flags
~250 instances, and all but a literal handful of them are normal, correctly-formed dialogue
exchanges). A proper sequential quote-depth scan (mirroring Reader.jsx's own `parseQuoteMarks`,
run chapter-wide) narrowed real candidates down to single digits (Genesis 45, Numbers 20, 1 Samuel
10, 2 Samuel 12, 1 Kings 18 ×2, 2 Kings 2) — small enough for a human pass, not safe to blanket-fix
by pattern. The Reader's own `MAX_QUOTE_CHARS` dissolve-on-overlong safety net (straight-quote
spans only, see the big comment above it in Reader.jsx) already limits how far any one of these
can visually cascade, so nothing breaks catastrophically in the meantime.

**NT (Matthew–Revelation) needed none of this.** `server/english-nt-baseline.jsonl` is loaded
verbatim (see the "Two display surfaces" section below on why NT bypasses this whole script) and
already carries correct, fully-nested curly quotes straight from source — spot-checked John 4:7-15
(the woman at the well) and it was already exactly right, including a correctly nested `'Give me a
drink,'` inside the surrounding `"..."`. Deuterocanon/pseudepigrapha/Nag Hammadi texts were not
audited this pass (different, much messier per-source ingestion — see the "Ingestion checklist"
section below) — out of scope for this fix, flagged here so it isn't assumed covered.

**Still needs, in order, before this is live anywhere** — same blocker as the H802 fix directly
below: **this session's sandbox has the identical broken/mismatched `better-sqlite3` native
binding reached through the desktop bridge** (`invalid ELF header` on `server/node_modules/
better-sqlite3/build/Release/better_sqlite3.node`), and `apply-web-strongs.mjs` needs a real DB
connection for its OSHB reconciliation step — so per the "Execution environment preference" rule,
nothing DB-touching was run. The code change itself (`server/apply-web-strongs.mjs`) is done and
was verified standalone as described above. fieldy needs to run, in order, on his own machine:
```
node apply-web-strongs.mjs
node load-english-baseline.js --reset-baseline
node render-all.mjs --surface
node verify-no-eliding.js
```
then restart the server. Three small scratch verification scripts were left in `server/`
(`test-quote-fix.mjs`, `scan-double-straight.mjs`, `scan-double-straight2.mjs`) — safe to delete,
kept only because this sandbox can't `rm` inside the mounted folder; not part of the pipeline.

## H802 no longer shares its root with H800/H801 — "Ashah" now means fire, never woman (added 2026-08-22)

**fieldy's call, and it matches Strong's own derivation field:** `strongs-hebrew-expanded.json`'s
own entry for H802 already says `"derivation": "feminine of H376 (איש) or H582..."` — the dictionary has always known H802 (אשה, "woman/wife") is the feminine of H376 (איש, "man/ish"), the app's own root data just never reflected it. `𐤀𐤔` ("Ash", Aleph-Shin, "fire") is a real 2-letter root (see H784 אש, "fire") but has nothing to do with "woman" — the ה that follows it in the old root does not turn "fire" into "woman" by itself. fieldy: "the word derives from 376 and should be ayashah... 'ash' is a strong 2 letter root and the 'hey suffix does not make sense to modify it to woman... by fire is the official use of אשה."

**What was actually wrong, found 2026-08-22:** `server/lexicon/strongs-roots.json` had **H800
("fire", correctly "the same as" a fire-word), H801 ("offering...by fire"), and H802 ("woman")
all three pointing at the identical root 𐤀𐤔𐤄** (Ash+He, translit "Ashah").
Because the "Two display surfaces" rule (see below in this file) makes the READING-TEXT surface
always `translit(ROOTS[sn])` with zero suffix reconstruction, every H802 occurrence anywhere in
the corpus rendered as bare "Ashah" — identical to H800/H801, no distinction at all. Worse, because
`server/lexicon/lexicon.json`'s gloss lookup is keyed by the PALEO ROOT STRING, not by Strong's
number (confirmed: `reGlossOne` in `server.js` checks `lexicon[paleo]` before ever looking at the
SN), all three shared the ONE gloss entry `"𐤀𐤔𐤄": "wife / individual
woman"` — which is why the Leviticus 23:13 Parallel screenshot that started this shows H801
("an offering made by fire") mislabeled with the chip gloss "wife / individual woman". H801 was
never wrong in the DB tagging; it was borrowing H802's gloss because they collided on root spelling.

**Fix: give H802 its own, distinct root, derived additively (never subtracted) from H376 +
the feminine ה** — exactly the "additive-only" pattern already used for H8010 Shelomoh/Solomon
(root `𐤁𐤓𐤐𐤄`, i.e. the full name spelled out as the "root" so the bare
reading-text surface renders the whole word with no suffix layer needed). Concretely:
- `server/lexicon/strongs-roots.json`: `"H802"` changed from `𐤀𐤔𐤄` to
  `𐤀𐤉𐤔𐤄` (H376's `𐤀𐤉𐤔` "Ayash" + ה)—
  confirmed via `translit()` this renders **Ayashah**, not "Ashah". H800 and H801 keep the old
  root `𐤀𐤔𐤄` ("Ashah") — unchanged, and now unambiguous since H802 no longer
  shares it.
- `server/lexicon/lexicon.json`: the old shared entry `"𐤀𐤔𐤄": "wife /
  individual woman"` was split in two — that key now reads `"fire / offering made by fire"`
  (correct for H800/H801), and a NEW key `"𐤀𐤉𐤔𐤄": "wife / individual
  woman"` carries the meaning forward for H802 alone.
- Nothing else referenced the old shared root string (checked `homographs.json`,
  `strongs-location-overrides.json`, `heb-occurrence-overrides.json`, `MUTATED_ROOTS` in both
  `server.js`/`build-surface-index.js`, and the hardcoded paleo-string literals across
  `server.js`/`apply-web-strongs.mjs`/`render-corpus.mjs` — zero hits besides the two files above),
  and `𐤀𐤉𐤔𐤄` collided with no other Strong's number in
  `strongs-roots.json` before this change, so this is a clean, isolated repoint.

**Still needs, in order, before this is live anywhere** (per the "translation.db can silently
freeze" rule elsewhere in this file — editing the JSON alone is not enough for the baked Reader/
Parallel/Studio prose):
```
node apply-web-strongs.mjs
node load-english-baseline.js
node render-all.mjs --surface
node verify-no-eliding.js
```
then restart the server. **The live Parallel/Hebrew-Viewer chip view (the screenshot's own
source) is served straight off `server.js`'s in-memory `_strongsRootsCache` and `lexicon.json`
via `loadLexicons()`** — `lexicon.json` IS hot-reloaded (it's in the `fs.watch` list at
`server.js` ~line 3302) so that half updates itself within ~300ms of the file write with no
restart, but `strongs-roots.json` is **not** on that watch list (`_strongsRootsCache` is loaded
once at startup only — see the comment at `server.js` ~line 3352) — so a plain server restart
is required at minimum even before the full bake above, or the chip view will show the new
gloss next to the OLD "Ashah" transliteration until restarted.

**Not run yet from this session** — this session's sandbox has a broken/mismatched
`better-sqlite3` native binding when reached through the desktop bridge (`invalid ELF header`
on `server/node_modules/better-sqlite3/build/Release/better_sqlite3.node`; `corpus.db
unavailable — lemma forms only`), so per the "Execution environment preference" rule below,
the pipeline commands above were handed to fieldy to run on his own machine rather than risk
writing degraded output through a broken binding. (One such degraded run of
`apply-web-strongs.mjs` briefly overwrote `server/english-baseline.jsonl` with lemma-only,
corpus.db-less output before this was caught — reverted immediately via
`git show HEAD:server/english-baseline.jsonl > server/english-baseline.jsonl`, confirmed clean
by `git status`. No pipeline stage past that point was ever run, so `translation.db`/`corpus.db`
were never touched.)

**Known adjacent gaps, not addressed by this fix, flagged for later:**
- `server/term-forms.txt` line 60 pins `every -> nashay # H802` — this is the irregular
  suppletive plural (נָשִׁים nashim / construct נְשֵׁי neshei, completely different
  consonants, Nun-Shin-Yod(-Mem)) that Hebrew uses for "women" instead of a regular plural of
  אִשָׁה. It is untouched by this change (different root entirely, keyed by its own spelling,
  not by H802's `strongs-roots.json` entry) and was already correct before this fix — noted only
  so a future reader doesn't assume this pin needs updating too.
- The chip/component breakdown (`MUTATED_ROOTS`, `mergeRootDisplay`) has no entry handling the
  same נשים irregular-plural surface form mapping back to H802's root at all (checked — no
  hollow-root or mutation entry for it in either `server.js` or `build-surface-index.js`). Not
  something this fix introduced or was asked to address, but worth knowing if "women" (plural)
  chip breakdowns still look wrong after the pipeline rerun above — that would be this
  pre-existing gap, not a regression from the H802 root change.

## `components/WordBlock.css`'s `!important` card-reset beats any new highlight rule that doesn't also use `!important` (added 2026-08-17)

`WordBlock.css` has a `body .word-block .visible-text, body .multi-word-block
.visible-text { background: transparent !important; padding: 0 !important; ... }`
block (search "NO WORD CARDS") that strips the grey card background EVERY
`.paleo`/`.visible-text` element would otherwise get from a bare `.paleo{…}`
rule, across every reader page. Its own comment says the fix for a NEW
highlight state that needs to survive it is to add a MORE specific selector,
ALSO marked `!important`, placed after it — and shows the pattern with `body
.clickable-comp.hl`. That existing exception only covers `.hl` sitting
directly on the glyph span itself. **A new page that puts `.hl` (or `.lnk`,
or any state class) on an ANCESTOR wrapper instead — as Parallel.jsx's
`.par-mwb-wrap.hl` does, so the click-to-link hover doesn't fight
MultiWordBlock's own internal markup — needs its OWN `body`-prefixed,
`!important` re-assert rule.** A plain, non-important rule (even with high
class-selector specificity) silently loses to the reset regardless of
specificity math, because `!important` always wins over non-important
regardless of selector weight. Found 2026-08-17: Parallel.css's `.par-mwb-wrap.hl
.multi-word-block .visible-text { background: color-mix(...) }` (no
`!important`) had the class correctly toggling on hover (confirmed via
`getComputedStyle` + `element.className` inspection) but painted nothing —
`background-color` computed to fully transparent every time. Any FUTURE
background/border/padding/box-shadow treatment added to `.paleo`/
`.visible-text`/`.multi-word-block` anywhere in the app needs the same
`body`-prefix + `!important` treatment or it will look identical: class
present, state correct, nothing visibly different on screen.

## Non-Hebrew lexicon entries must embed the Hebrew-root translit, or Auto-Link silently no-ops (added 2026-08-17)

**Rule, fieldy verbatim: "hebrew roots should be cast into other language lexicons for
matching."** Every `server/lexicon/{latin,syriac,geez,greek,hebrew-extra}-lexicon.json`
entry is a flat `{word: value}` map, and `value` does double duty — it's BOTH the literal
gloss text shown under the word in the Reader/Parallel/Studio views AND the only source
Auto-Link (`lexTranslitCandidates` in `src/pages/Translate.jsx`/`Parallel.jsx`) has to
find a Hebrew-cognate transliteration to match against the English column's
`translit (gloss)` pairs. If `value` is just a plain English gloss with no Hebrew
transliteration in it (e.g. `"in the beginning"`), Auto-Link has NOTHING to match against
that word ever — not a bug that throws, just a silent zero-match, indistinguishable from
"this word genuinely has no English counterpart" unless you go looking.

**Do not confuse this with the automatic per-word transliteration line.** Every word block
(`MultiWordBlock.jsx`'s `.mwb-translit`) already shows an auto-computed phonetic
transliteration of the word in ITS OWN script (Ge'ez ወምድረ → "Wamdra", Syriac ܒܪܫܝܬ →
"Barashayath") via `transliterate()` in `src/lib/translit.js` — this happens for every
word for free and needs no lexicon change. That is NOT the same string Auto-Link needs.
Auto-Link needs the word's Hebrew COGNATE's translit (Aratz, Raashayath, Shamayam, Alahayam,
etc.) — the same transliteration the English column already renders — which only a human
curating the lexicon can supply; nothing in this codebase can derive it automatically from
the word's own spelling.

**Convention (already used for most correctly-linking entries):** put the Hebrew-cognate
translit FIRST, then a separator (`/` or ` - `, either is parsed — see
`lexTranslitCandidates`), then the plain English gloss, e.g. `"Raashayath / in the
beginning"`, `"Aratz / earth"`, `"Baraa - created"`. The whole string still displays as-is
to readers, so this is not a display regression — `"Shamayam / heavens"` already reads
fine as prose gloss AND gives Auto-Link "shamayam" to match against the English word
"Shamayam" in `"the Shamayam (Heavens)"`.

**Found and fixed 2026-08-17 (Genesis 1:1, surfaced by live testing across Ge'ez/Syriac/
Latin/Greek Parallel views):** `geez-lexicon.json`'s `"በቀዳሚ": "in the beginning"`,
`"ወምድረ": "and the earth"`, and `"ምድር": "earth / land"`, plus `syriac-lexicon.json`'s
`"ܒܪܫܝܬ": "in the beginning"` — all plain English, all silently unmatchable — while their
sibling entries in the SAME files (`"ወምድርሰ": "and the aratz / earth"`, `"ገብረ": "baraa -
created"`) already had it right. Latin's `terram`/`principio` and Greek's `ΑΡΧΗ`/`γῆν`
already carried the translit for this verse and matched fine — this is exactly why the
Greek/Latin side of Genesis 1:1 partially worked while Ge'ez/Syriac didn't: it's a
per-entry data gap, not a code path difference between languages.

**Known outstanding gap, not yet audited:** `geez-lexicon.json` (likely `latin-lexicon.json`/
`syriac-lexicon.json`/`greek-lexicon.json` too) has hundreds of entries beyond Genesis 1
— mostly prose from other books/homilies — that are plain English glosses with NO embedded
Hebrew-root translit at all. Auto-Link will silently zero-match every one of those words
until someone goes through and adds the cognate translit, the same way this session did for
the four Genesis 1:1 entries above. Treat "Auto-Link found 0 matches" or "this word never
lights up gold" as a lexicon-data question first, not a code bug — check whether the
word's lexicon `value` actually contains the matching Hebrew translit before assuming
anything in `Translate.jsx`/`Parallel.jsx`/`server.js` is broken.

## Production deployment: AWS Lightsail, NOT Fly.io (added 2026-08-11)

**fly.toml and the Fly-Volume assumptions in entrypoint.sh's comments are stale.** The
project was migrated off Fly.io to an AWS Lightsail instance — this was hammered out in a
separate "Fly.io web app deployment" chat and never carried over into this file, which
caused a real time-waste (2026-08-11: spent a round-trip handing fieldy `fly deploy`
commands for an app that isn't on Fly anymore). Don't trust fly.toml/Fly-Volume framing
in code comments at face value — verify against what's below, and if they visibly
diverge further, fix the comments too.

**Actual deploy flow, confirmed 2026-08-11 by watching a real `~/deploy.sh` run:**
**[SUPERSEDED 2026-09-17 — see "Moved off AWS Lightsail to OVH" at the top of this file.
The box, alias, and IP below are the OLD ones; the box itself is gone. Current alias is
`paleo-prod` (`ubuntu@15.204.220.73`). Everything else in this historical section —
`~/deploy.sh`, the blue/green swap, `pexec`, the `/data` bind mount — still describes how
the CURRENT box works too, just reached under the new alias.]**
- Lightsail Ubuntu box, reached via `ssh paleo-lightsail` (an SSH config alias — see
  `~/.ssh/config` on fieldy's machine; resolves to `ubuntu@<lightsail-ip>`). Holds a
  `~/paleo-studio` checkout of `https://github.com/mabney11/bldv-bible`, branch `main`.
- Deploying is `~/deploy.sh` on that box (not a repo file — lives in fieldy's home dir
  there, not mirrored here). It: `git pull`, `docker build` (this repo's `Dockerfile`,
  legacy builder, not yet on buildx), then a blue/green swap between two containers
  named `paleo-a`/`paleo-b` on ports 3000/3001 behind Caddy — builds the new one on the
  free port, health-checks it, cuts Caddy over, retires the old one. No Fly-specific
  tooling anywhere in this path.
- Getting a change live = commit + `git push origin main` from wherever fieldy's GitHub
  credentials already are (his own dev machine, not necessarily wherever an agent's
  sandbox is), then `~/deploy.sh` on the Lightsail box.
- **`~/deploy.sh` used to be a plain file, not a symlink — this caused a real bug, fixed
  2026-08-14.** Because `~/deploy.sh` lives outside the `~/paleo-studio` git checkout,
  `git pull` (the first step deploy.sh itself runs) never updated it. `deploy-blue-green.sh`
  in the repo was retuned 2026-08-13 (health-check retry budget: 60 tries*2s=~2m ->
  150 tries*2s=~5m, see the RETUNED comment in that file for why), but a real deploy on
  2026-08-14 still failed at ~2m — `~/deploy.sh` was a stale manual copy predating that
  fix. **Fixed by replacing `~/deploy.sh` with a symlink to `~/paleo-studio/deploy-blue-green.sh`**,
  so every future edit to the repo file takes effect on the box the moment `git pull`
  runs, with no separate manual copy step to forget. If `~/deploy.sh` is ever NOT a
  symlink again (e.g. someone recreates it by hand), assume it can silently drift out of
  date the same way — check `ls -la ~/deploy.sh` before trusting its behavior matches
  what's in this repo.
- **One-off data-maintenance commands against production (e.g. a `better-sqlite3`
  script touching `corpus.db`) go through `pexec`, not a hand-built `docker exec
  <name> ...`.** `pexec` is an existing helper on the Lightsail box (fieldy's own —
  not yet inspected its actual definition/location, e.g. `~/.bashrc` alias or a
  script, so don't assume details about it beyond usage) that already resolves
  whichever container is currently live and runs the command inside it. Correct
  form, confirmed by fieldy 2026-08-15:
  ```
  pexec node -e "
  const Database = require('better-sqlite3');
  const db = new Database('corpus.db', { readonly: true });
  ...
  "
  ```
  i.e. just `pexec <command>`, no container name, no `docker exec` at all — and the
  script addresses `corpus.db` with a plain relative path (`pexec` apparently runs
  with the right working directory already).
  **Why this matters — real failure, found the same day:** there IS no fixed "the
  live container name" to hardcode either — `deploy-blue-green.sh` swaps which of
  `paleo-a`/`paleo-b` is live on every deploy (whichever port was idle becomes the
  new live one, the old one is `docker rm`'d). A hand-built `docker exec paleo-a
  ...` command 404'd with "No such container: paleo-a" the first time this was
  tried, because `paleo-b` happened to be the one actually up. `pexec` exists
  specifically so this class of command doesn't need to know or guess the live
  name at all — use it instead of reconstructing the docker-exec/container-name
  dance by hand. (If `pexec` is ever unavailable for some reason, the fallback is
  `docker ps --format '{{.Names}}'` to find the one actually running, then target
  that name explicitly — never assume `paleo-a`.)
- **DB persistence, confirmed 2026-08-11 from `deploy-blue-green.sh` (checked into this
  repo — this IS what `~/deploy.sh` on the box runs):** `docker run ... -v
  /mnt/paleo-data:/data ...` — a plain bind mount from a host directory into every
  container, `paleo-a` and `paleo-b` alike. `entrypoint.sh` symlinks `corpus.db`,
  `translation.db`, `bible.db`, `concordance.db`, `surface-index.db`, `morph-grc.db` out of
  `$DATA_DIR` (defaults to `/data`) into `/app/server/` at boot. Because it's a bind mount
  (not a copy baked into the image), anything written to `translation.db` — every
  Translation Studio save (`PUT /api/translate/verse`, `POST`/`PUT /api/translate/link`,
  all via `translationDb.stmts`, i.e. real SQLite writes) — lands on
  `/mnt/paleo-data/translation.db` on the HOST, independent of which container is
  currently running. A redeploy rebuilds the image and swaps containers, but the new
  container mounts the same host directory and sees the same file. **So: yes, Translation
  Studio edits persist across deploys**, no manual step needed — don't confuse this with
  the DIFFERENT admin-panel case below.
- **Admin-panel writes are NOT the same as Translation Studio writes — do not conflate
  them.** `/admin` actions like promoting/demoting canon books or saving baked glyphs write
  to plain files INSIDE the container's own filesystem (`book-order.json` and similar) —
  NOT on the `/data` volume, NOT in git. Per WORKBOOK.md section 4: those changes vanish on
  the next `~/deploy.sh` (fresh image, fresh container) unless manually pulled out with
  `docker cp` and committed to git first. Translation Studio's own verse text and links are
  safe (see above, they're real DB writes on the mounted volume) — this caveat is
  specifically about the OTHER admin-panel file-based edits.

**Concretely found & fixed this session from this gap:** `Dockerfile`'s runtime stage
never copied `src/lib/books.js` into the image, so `entrypoint.sh`'s post-boot
`build-headings.mjs` run (regenerates `headings.json` — Psalm/Habakkuk superscriptions,
acrostic stanza letters like Psalm 119's Alap/Bayath headers) died on
`locate('books.js')` failing, silently (entrypoint.sh treats it as a non-fatal warning),
leaving `/headings.json` 404ing in prod for who knows how long with zero visible error.
Separately, `Dockerfile`'s frontend-build stage doesn't even copy `server/` before
running `npm run build`, so build-headings.mjs can't run there either (confirmed via a
real deploy log: `Error: Cannot find module '/app/server/build-headings.mjs'`) — swallowed
by the `|| true` in package.json's `build` script, so `npm run build` "succeeds" anyway.
The real, load-bearing regeneration is entrypoint.sh's at container boot (after the DB is
available); the frontend-build-stage attempt was already dead code before this fix and
still is — worth deciding at some point whether to rip it out or make it work for real.

## Execution environment preference (added 2026-08-01)

Fieldy runs commands directly on his own machine. When the agent's sandboxed shell is
unavailable (down, out of disk, etc.) or otherwise not the right fit, hand fieldy ready-
to-run commands (exact scripts, in order, with flags) to execute locally himself rather
than blocking the work on sandbox recovery. When the sandbox IS available, prefer running
things there as normal — this is a fallback preference, not a rule to always ask first.

## Ingestion checklist — EVERY new non-canonical text must go through all of this (added 2026-07-31)

This is the standard the Pistis Sophia/Gospel of Philip/Nag Hammadi batch (2026-07-30/31) was
built to, after a long back-and-forth of finding real bugs by actually reading the output.
**Do not skip steps because a text "looks fine" after just the first pass** — every step below
was added because an earlier text passed the step before it and still had a real problem.
Treat this as the definition of "done" for adding any text, not a suggestion.

1. **Fetch + strip_tags() correctly** (`server/ingest-gnostic-priority.py`'s `strip_tags()` is
   the reference implementation — new ingestion scripts should reuse or mirror it exactly, not
   write a fresh ad-hoc HTML stripper):
   - Decode HTML entities with `html.unescape()` (Python) — a hand-picked shortlist of entities
     WILL miss something a scholarly translation uses (found via `&aelig;ons`/`Saba&#333;th`
     leaking through literally in Pistis Sophia).
   - Fold Latin diacritics to plain ASCII (`fold_diacritics()`: NFKD decompose + strip combining
     marks, plus an explicit æ/œ ligature table) — a decoded macron/accent character is
     genuinely invisible to this app's `[A-Za-z]`-only name/term matchers, so an unfolded
     "Sabaōth" can NEVER be transliterated no matter what's added to the name map; it silently
     splits into unmatched fragments instead.
   - Replace remaining tags with a SPACE, not empty string, then collapse whitespace and strip
     any space left dangling before `.,;:!?` — deleting a tag outright can glue two words
     together with zero space between them ("scripture.</i>And" → "scripture.And").
   - Treat `<h1>`-`<h6>` as paragraph breaks (`\n\n`), same as `<p>` — a heading in a different
     tag than `<p>` otherwise fuses straight onto the next sentence with no separator at all.

2. **Verse/paragraph structure — one idea per verse, no fabricated verse numbers:**
   - Split on the source's actual paragraph/heading boundaries (blank-line-separated blocks),
     NOT on the original manuscript's page-citation markers. A page of a codex or a printed
     book commonly spans a heading plus several paragraphs — using page boundaries as verse
     boundaries produces a wall-of-text verse with no visible internal structure (Gospel of
     Philip's original bug).
   - Strip inline page-citation markers from the visible text entirely (NHC-style "[p.N]"
     brackets, G.R.S. Mead-style inline "|127." pipe-markers, "[paragraph continues]" notes) —
     these are citation/transcription apparatus, not content, and read as clutter.
   - If the source embeds a multi-verse scripture quotation typeset as several short paragraphs
     (one per quoted verse, e.g. Psalm 85:10 then 85:11 each on their own line), merge the
     continuation paragraph into the one before it instead of giving it its own app verse — a
     paragraph starting with a quote-mark-plus-number pattern (`^["'‘’“”]{1,2}\d{1,3}\.\s`) is
     "more of the quotation already open", not a new verse.
   - If the source numbers chapters/sections CONTINUOUSLY across what this app treats as
     separate "books" (Pistis Sophia's four books share one running chapter count — Book I
     ends at ch.62, Book II's very next page is ch.63, not ch.1), remap each book's own raw
     numbers to a local 1, 2, 3... sequence. Otherwise every book after the first has NO
     chapter 1 at all, and the reader (which defaults to chapter 1) shows it as "not
     translated" even though the text is really there under some much higher chapter number.
   - Filter out the SOURCE SITE's own page-navigation chrome (its own "Previous:/Next:" links,
     "Buy this Book", site-name boilerplate) — this app has its own Previous/Next controls, and
     the source's nav text otherwise ends up baked in as extra fake verses at chapter ends.

3. **Run the full post-ingestion pipeline, in this order, every time:**
   ```
   node sanitize-english.js       # names/places/theonyms -> name-map-expanded.json
   node glossify-terms.js         # common Hebrew-rooted terms -> word-map.json's "terms"
   node de-archaic-corpus.js --dry-run   # check for archaic verb forms BEFORE applying
   ```
   Read the dry-run's residue report. If it lists any stems, add them to `modernize-english.js`'s
   `VERBS` list (or the irregulars block for doubled-consonant/suppletive forms) and re-run
   `--dry-run` until residue is empty — do not apply with known residue outstanding.
   ```
   node de-archaic-corpus.js             # apply, once residue is clean
   node fix-self-referential-glosses.js --apply   # repair any "X (X)" self-referential gloss
   python assign-canon-ids.py            # promote into the book dropdown (or use /book-manager)
   ```
   Then restart the server.

4. **Verify before calling it done — required, not optional:**
   ```
   node sample-corpus.js --src=<this batch's src tag>   # random verses, only the new text(s)
   node sample-corpus.js                                # random verses, whole corpus
   ```
   Read the output. Don't just check that it ran — actually read several verses end to end,
   the way a reader would. Every bug this batch found (wrong chapter numbers, mangled glosses,
   missing spaces, leftover citation markers, un-transliterated names, archaic verbs) was caught
   this way, not by a script reporting "success". Run the sampler again after ANY further change
   — it's meant to be part of the loop, not a one-time gate.

5. **New Hebrew/Greek terms — evidence first, never invented.** If a term genuinely has no
   established root anywhere in the existing corpus (check `word-map.json`'s `terms` section
   first), don't guess a transliteration to fill the gap — multiple valid Hebrew synonyms often
   exist for the same English word (sword/spear/weapon all have several), and picking one from
   a raw Strong's dictionary listing without corpus evidence risks contradicting what the
   canonical books already, consistently use elsewhere. Flag it and get confirmation instead.

## Name/place "sanitization" — how English text gets its transliterated names (added 2026-07-30)

Every English verse anywhere in this app — canonical OT/NT, deuterocanon, pseudepigrapha
(Jasher, Enoch, the Testaments, …), and any new non-canonical work added the same way —
goes through a single, generic pass that rewrites ordinary English proper nouns and divine
titles into the app's own transliteration, so "Abraham, Isaac, and Jacob" reads "Abaraham,
Yatzachaq, and Yaiqab", "Israel" reads "Yasharaal", "God"/"Jesus" read as their Hebrew-
transliterated equivalents, etc. This is what makes an unfamiliar apocryphal text still read
with the SAME familiar OT/NT names as everything else in the app — it needs no per-text work.

**The three files that do this, in order of "what to touch":**
- `server/name-map-expanded.json` — the actual data: `single` (one-word names), `phrases`
  (multi-word names), and `theonyms` (divine titles, matched case-SENSITIVE so capitalized
  "God" differs from lowercase generic "gods"). Add a name here if a text uses a spelling
  variant this map doesn't already catch.
- `server/name-passthrough.js` — `makePassthrough(map, opts)` builds the actual regex-based
  replacer: theonyms first (longest match, case-sensitive), then multi-word phrases
  (case-insensitive), then single words including hyphenated compounds. Replacements are
  stashed behind `\x00N\x00` placeholders while scanning so an already-transliterated name
  is never re-matched by a later, shorter rule.
- `server/sanitize-english.js` — the actual pass: `SELECT ... FROM verses WHERE corpus='ENG'`
  (literally every English verse in `corpus.db`, canonical + every promoted/unpromoted work),
  runs each through `pass()`, writes back any verse that changed. Idempotent (an
  already-sanitized verse contains no English name keys left to match, and the `ALREADY`
  regex skips verses that already carry a glossed divine title) — safe to re-run any time,
  including after ingesting a brand new work. **This is the ONE step that makes new text
  read with the app's familiar names — there is no separate "sanitize this specific book"
  path, and none is needed.**

**Known gap, fixed 2026-07-30: NT names were missing from `name-map-expanded.json`.**
The canonical NT reader always looked fine, but that's misleading — its text arrives
PRE-sanitized as a static baseline (`english-nt-baseline.jsonl`, already containing
"Yashawai" for Jesus etc.), loaded verbatim by `load-english-baseline.js`, bypassing the
generic pass entirely. The OLDER, flat `name-map.json` (superseded by `name-map-expanded.json`
above) has ~700 entries including NT people/places — Jesus, Christ, Messiah, Mary, Peter,
Paul, Philip, Thomas, Andrew, James, Simon, John, Judas, Judea, Nazareth, Herod, Pilate,
Matthew, Timothy, Lazarus, Martha, Bartholomew, Cephas, Stephen, Barnabas, Caesar, etc. —
but when `name-map-expanded.json` was rebuilt with the single/phrases/theonyms structure,
only the OT names carried over; none of the NT ones did. So any text that actually goes
THROUGH the generic `sanitize-english.js` pass (Gospel of Thomas, Gospel of Philip, Pistis
Sophia, Acts of Paul and Thecla, Third Corinthians, and anything else mentioning these
names) never got them transliterated — this is what was behind "Christ"/"Jesus"/"Mary"/
"Nazarene" etc. still showing up in plain English in Gospel of Philip. Fixed with
`server/backfill-name-map.js`, a one-time migration that merges every `name-map.json` key
not already reachable via `name-map-expanded.json`'s single/phrases/theonyms into `single`
(idempotent-safe to re-run). Run it once, then `node sanitize-english.js` retroactively
fixes every affected book with no re-ingestion needed. If a FUTURE name is still missing,
add it directly to `name-map-expanded.json` — don't reach for `name-map.json` as a
fallback data source, it's legacy/superseded except as the one-time backfill source above.

**Practical implication for adding any new text (Nag Hammadi, further NT Apocrypha, etc.):**
ingest it as plain English verse rows into `corpus.db` under `corpus='ENG'` (see
`server/ingest-gnostic-priority.py` for the pattern — same shape as
`ingest-pseudepigrapha.py`), then just run `node sanitize-english.js` same as after any other
re-ingest. Do NOT write a bespoke per-book name-substitution step — if a name isn't coming out
right, the fix belongs in `name-map-expanded.json`/`name-passthrough.js` so every OTHER text
using that name benefits too, not in a one-off script.

**What this does NOT do:** it does not give a text word-level Strong's numbers, morphology,
or paleo-Hebrew per-token rendering — that machinery (`apply-web-strongs.mjs`,
`render-corpus.mjs`'s verse-gloss pass, the whole "no-eliding" rule below) is specific to the
canonical Hebrew OT / Greek NT, which actually carry Strong's-tagged tokens. Deuterocanon,
pseudepigrapha, and any Nag Hammadi/NT Apocrypha additions are plain sanitized English prose,
exactly like Jasher/Enoch/the Testaments already are — that's the deliberate, precedented
scope, not a shortcut.

## Hebrew word transliteration: no eliding, ever

**Rule:** every letter that the Strong's number's canonical root/lemma has, and every
letter a genuine prefix/suffix morpheme adds, must show up in the rendered word. The
displayed transliteration is never allowed to be shorter than "prefix letters + full
canonical root letters" — even when that produces two of the same letter back to back.

- **Full word only.** If Strong's says the root is Yarah (ירה, Yod-Resh-He) and the
  surface carries a Hiphil "Ha-" prefix, the rendered word must be **HaYarahay** (or
  whatever the correct full concatenation is) — never a shortened form like "HaWaray"
  that drops or swaps out root letters because the manuscript's weak-verb spelling
  merged/elided them.
- **Duplicate letters are correct, not a bug.** `AAmar` (1cs prefix Aleph + root Amar,
  which also starts with Aleph) is the RIGHT output. Do not add logic that collapses
  or de-duplicates adjacent identical letters — that is eliding by another name.
- **The Strong's-tagged root is the source of truth**, not the manuscript's defective/
  weak-verb spelling. Hebrew orthography regularly merges an assimilated nun, elides a
  weak Yod, or substitutes Vav for a root's Yod in certain stems (Hiphil, etc.). None
  of that is a reason to render fewer letters than the root actually has. Add the
  root's letters back in; never subtract.
- This mirrors the "additive-only rule" already documented in
  `server/apply-web-strongs.mjs` / `tests/build-parseToken.cjs` (`mergeRootDisplay`,
  the `trueRoot`/`rootDisplay` logic, and the big comment block starting "THE STRONG'S
  ROOT IS THE ROOT"). That logic exists specifically to satisfy this rule — when a
  rendered word comes out short (a real Strong's-tagged letter missing, not just an
  affix), that is a bug in that logic, not an acceptable alternate spelling.
- Applies everywhere a Hebrew word is transliterated for display: the Reader, the
  Parallel/Hebrew-viewer widget, the Root explorer, and any future surface.

### Known open case (as of 2026-07-26)
Psalm 119:33, הוֹרֵנִי (Hiphil imperative + 1cs suffix "teach me", root Yarah/H3384)
renders as **HaWaray** in the Parallel Hebrew (BHS) viewer. Expected: **HaYarahay**
(Ha- Hiphil prefix + full Yarah root + the "-ni" suffix chip, à la AAmar). This is a
weak Pe-Yod root where the surface substitutes Vav for the root's Yod — exactly the
class of case the additive-root logic is supposed to catch and correct, so it's a bug
in that path (likely in the `_canonMissing`/`isRootSubsequence`/`mergeRootDisplay`
chain in `server.js` and its synced copy in `tests/build-parseToken.cjs`), not a new
behavior to design from scratch.

## Exception lists like NME_EXCLUSIONS are artifacts, not the design (added 2026-07-29)

`server.js`'s `NME_EXCLUSIONS` (and any similar hand-maintained "don't strip this specific
word" list) exists because SOME code path derives a word's displayed root by taking the
manuscript surface and SUBTRACTING letters that a morphology tag (nme/prs/vbe/etc.) says are
a suffix — i.e. eliding-by-shape, then patching the specific words where that shape-match
happened to eat real root letters (`𐤀𐤋𐤄𐤉𐤌`/Elohim looks like it has an `nme=JM` plural
suffix but doesn't; the JM letters are root-final). That is backwards from the no-eliding
rule directly above this section, and the exclusion list is a symptom of it, not a fix for
it — every entry in that list is one more word where subtract-then-patch got the wrong
answer at least once. **Fieldy, verbatim: "a lot of those manual strippings are artifacts...
we show the full root and add any letters that cause modification."**

The robust fix is additive-only, same as the rest of this rule: start from the KNOWN
canonical root (Strong's lemma, `ROOTS[sn]`, or an attested full form from `hebIndex`/
`bhsIndex` in `build-heb-index.mjs`) and construct the displayed word by ADDING recognized
prefix/suffix morphemes around that intact root — never by stripping the surface down to
whatever's left and hoping it matches. Anywhere a "does this look like a suffix, strip it"
check exists without first confirming the residual against a real attested root, that is the
bug class this list is patching one word at a time instead of fixing structurally. When
touching this area again: prefer growing the additive/evidence-based path (`mergeRootDisplay`,
`hebIndex`/`bhsIndex` attestation checks) over adding another word to an exclusion list.

## Two display surfaces, two different rules — do not conflate them (added 2026-07-27)

This project has TWO separate places a Hebrew word's transliteration shows up, and they
follow OPPOSITE rules. Every regression so far in this area has come from applying one
surface's rule to the other.

1. **Chip / component breakdown** — the Hebrew Viewer, and every per-word badge in the
   Parallel view (prefix chip, root chip, suffix chip, e.g. root "Achaya" + suffix
   "[His]" = "w"). This is where the **no-eliding rule above applies in full**: every
   morpheme is reconstructed and shown, duplicate letters and all. Do not change this
   surface to show bare roots — it is supposed to show the whole inflected word, split
   into its parts. Driven by `server.js`'s `parseHebrewData` / `build-surface-index.js`'s
   `parseToken` / `tests/build-parseToken.cjs` (all three kept in sync).

2. **Reading / "Novel English" prose** — the flowing sentence text (Parallel's left
   column, `/bible` reader, Studio). **Rule: always the bare Strong's root, computed
   fresh as `translit(ROOTS[sn])`, and nothing else — never the verse's own inflected
   surface, never a suffix reconstruction, never a per-token variant.** The SAME Strong's
   number must transliterate to the IDENTICAL spelling in every verse it appears in, OT
   or NT, with no exceptions.
   - Correct: **Ashar** (H835), **Ach** (H251) — always, everywhere, regardless of
     whether that occurrence is construct, plural, absolute, or carries a possessive
     suffix in the actual Hebrew.
     "Rendered from the verse's SURFACE form rather than the lemma" and any per-verse
     component-concatenation are the wrong mechanism for this surface, even though they
     are exactly the RIGHT mechanism for surface #1 above.
   - fieldy, verbatim: "make my parallel/novel english show strictly my transliteration
     of the strongs characters of the word... ensure the base root word is consistent.
     I expect Ashar (not asharay), ach (not achayam)... I can manually add suffixes
     correctly" (via term-forms.txt pins, when a specific spelling is wanted on purpose
     — that is an intentional, curated override, not the automatic default).
   - Driven by `server/apply-web-strongs.mjs` (OT baseline: `rootPaleo = ROOTS[useSn]`,
     no surface-form override) and `server/render-corpus.mjs`'s verse-gloss pass (NT/
     Apocrypha: computes `translit(ROOTS[sn])` directly, does NOT read a baked token's
     `components`/`translit` field at all for this purpose).

**Regression history in this exact spot** (so the next fix doesn't repeat one of these):
- `apply-web-strongs.mjs` used to let a `SURFACE_SN` opt-in list substitute the verse's
  own written form for the bare root on certain Strong's numbers — removed 2026-07-27.
- `render-corpus.mjs`'s verse-gloss pass used to read `components[0].translit` (the root
  component's OWN translit, which is correctly medial-at-its-tail whenever a real suffix
  follows it in surface #1's sense) and print that alone — this silently truncated the
  word ("achaya" instead of "achayaw"/"ach"). Fixed 2026-07-27 to compute the bare root
  independently instead of reading it off a baked token at all.
- `build-term-candidates.mjs` (which PROPOSES term-forms.txt pins from surface-index.db)
  had the same root-component-only bug — likely the actual origin of the 151 stale
  term-forms.txt pins found and mechanically fixed the same day. Fixed alongside it.
- `render-corpus.mjs`'s `applyLinks`/step 1b (driven by `translation_links` in
  translation.db) had the SAME bug a THIRD time, and it's the most dangerous instance:
  it runs FIRST, before names/terms/verse-gloss, and its output is guarded as
  untouchable by every later pass — so a stale baked-component read here silently
  overrides a correct fix made anywhere else in the pipeline, including fixes made
  the SAME day. Found 2026-07-27 chasing "Matthew 1:7 shows 'abaya (father)' instead
  of 'ab'": `TOK_TR`'s builder did `comps.find(c => c.css === 'root').translit` read
  straight off `token_surfaces` — H1's chip component legitimately carries suffix
  material (correct for the chip view), wrong for reading text. Same investigation
  also caught a second bug this same code path exposed: the `tokens_nt` fallback
  added earlier in `heb-align.js` (for fused-particle NT words like "Atha"+name)
  concatenates the prefix's own attested components ahead of the stem's without
  demoting either — so a fused word like Solomon (Atha+H8010) ends up with TWO
  components both claiming `css:'root'`, and `comps.find` picked the PREFIX's
  ("Ath") instead of the name's. Fixed by making `TOK_TR` compute
  `translit(ROOTS[sn])` directly too, bypassing `components` entirely — the same
  fix as the other two spots, sidestepping the double-root bug as a side effect
  rather than needing a separate `demoteNonHead` call in the fallback itself.
  **Lesson: `comps.find(c => c.css === 'root')` is not a safe way to get a word's
  transliteration ANYWHERE that feeds the reading-text surface — audit for this
  exact pattern before adding any new rendering pass, not just the three found
  so far.**
- `heb-align.js`'s `FUSED_PARTICLES` (the fused-prefix split feeding `tokens_nt` for
  HEB/NT text) only ever had one entry, `𐤀𐤕`. Widened 2026-07-29 to accept an
  injected list via `o.fusedParticles`, and `build-surface-index.js` now passes its
  own `STANDALONE_WORDS` (𐤀𐤕/𐤏𐤋/𐤀𐤋/𐤁𐤉𐤍/𐤊𐤉/𐤊𐤍/𐤀𐤔𐤓) into it — one source of truth,
  no new hand-typed particle guesses. This closes the Hebrews-1 "Ilaha-" case
  (𐤏𐤋 al "over" + 𐤄 "the" fused onto 𐤌𐤋𐤀𐤊𐤉𐤌 "angels", `nme=JM` plural tail) the
  same evidence-gated way `𐤀𐤕`+name always worked: the split only wins if the
  stem left over after stripping the particle is an EXACT, independently
  attested whole word — never a fuzzy match, never assumed. **This is the model
  for "systematically robust" prefix/suffix handling going forward: widen an
  EXISTING, already-vetted list to a code path that didn't use it yet, rather
  than hand-typing new candidate letters** (see `NME_EXCLUSIONS` section above
  for why the latter breaks down). Not yet rebuilt/tested — run
  `build-surface-index.js` and check Hebrews 1 for `𐤏𐤋`-prefixed words.
- Same day, second gap found in the same file: `resolveAll()`/`resolve()` had
  prefix-splitting tiers (`particle`, `proclitic`) but NO suffix-splitting tier
  at all — a fused word ending in a real pronominal/nominal suffix (𐤀𐤋𐤄𐤉𐤌𐤊,
  Alahayam+𐤊 "your") could never split, which is why "Alahayamak" rendered as
  bare "Alahayam" with the "[your]" silently absorbed. Added a `suffix` tier:
  `SUFFIX_TAILS` (every letter-sequence `NME_PALEO`/`VBE_PALEO`/`UVF_PALEO`/
  `PRS_ALLO` can produce, tried longest-first) and `SUF_COMPS` (the suffix-side
  mirror of the existing `PROC_COMPS` — each tail's gloss comes from a REAL
  attested BHS token carrying that exact morphology, gated by `morphAttrs`,
  never a hand-typed translation). Wired into `resolveAll()`, `resolve()`'s
  `PREFER_SPLIT` tier list, and the NT compositing loop (`isSuffixTail`,
  mirroring `nPre`'s "position decides it, not a lookup" rule at the other end
  of the word). Also fixed in passing: the existing proclitic fallback emitted
  css `mod-pref` but the stylesheet only defines `mod-pref-unk` — no rule ever
  styled it. Not yet rebuilt/tested — same rebuild as above will exercise this.
  **Known limitation**: this pass only strips ONE tier per word (prefix OR
  suffix, not both in the same reading) — a word needing both a stripped
  prefix AND a stripped suffix simultaneously is not yet handled.
- First real-world rebuild (2026-07-29) confirmed the above two fixes work:
  `nt_proclitic=7,397`, `nt_suffix=4,633`, `nt_particle=3,592` all firing, and
  "HaAlahayam"/"HaNabayaayam" etc. now correctly show `[the]`/`[the-Plural]`
  instead of silently absorbing the prefix. Two words still stood out:
  - "Manahamalaakayam" needed a STACKED read (𐤌𐤍 "min/from" + 𐤄 "the" + 𐤌𐤋𐤀𐤊𐤉𐤌
    "angels") that `resolveAll()` couldn't do — one prefix tier only, and 𐤌𐤍
    wasn't even a recognized particle (unlike bare 𐤌, "min" doesn't assimilate
    before a guttural like the article, so it stays two letters here). Added
    stacking to the `particle` tier in `resolveAll()` (try 1-2 further single-
    letter `PROCLITIC_SET` strips off the residual before requiring the FINAL
    stem to be exactly FORMS-attested — same evidence gate, applied twice).
    Verified 𐤌𐤍 is genuinely attested (~852x as pos=prep/H4480-4481 in
    `tokens_bhs`, dominant over rare inrg/prde/subs homograph readings) BEFORE
    adding it to `STANDALONE_WORDS` (server.js, canonical) + its
    `build-surface-index.js` copy + `GRAMMAR_MAP.prep['𐤌𐤍']='from'` in both —
    never added on a hunch. Not yet rebuilt/tested.
  - "Wahashathachawawalaw" is a DIFFERENT class of gap: fully `nt_unresolved`
    (no Strong's match at all, one of 10,347 such words) — not a segmentation
    problem the affix tiers can fix, since there's no attested reading to
    split around. Needs its own investigation into why OT alignment never
    matched this spelling, separate from the prefix/suffix work above.
- Rebuild #2 (2026-07-29) confirmed the 𐤌𐤍 addition + stacking: "ManaHaMalaakayam"
  now correctly reads `[from-the-Plural (masc)]`. User found a NEXT case the
  same day: "Athahaiwalamawath" (Hebrews 1:2, "he made the worlds") is 𐤀𐤕 (eth)
  + 𐤄 (the) + 𐤏𐤅𐤋𐤌 (Iwalam, "age" — attested BARE elsewhere in this exact
  corpus, e.g. plain "Iwalam" a few verses later) + 𐤅𐤕 (feminine plural). This
  needed a prefix strip AND a suffix strip in the SAME reading — exactly the
  "known limitation" flagged above. Added a new `affixed` tier: recomputes the
  same prefix candidates as the particle/proclitic tiers (kept as a separate,
  self-contained block rather than threading shared state, so it can be
  disabled independently if it ever misbehaves) crossed with every
  `SUFFIX_TAILS` entry; same one rule as every tier in this file — the
  residual after BOTH strips must be an exact, independently attested whole
  word, nothing fuzzy. Updated `stemOfR`/`stemOf` (used by `PREFER_SPLIT` and
  the ambiguity report) to know `affixed`'s stem is the SECOND-TO-LAST form
  (prefix(es), stem, tail — tail is last), and `isSuffixTail` in the NT
  compositing loop to treat `affixed`'s last form as a tail the same way
  `suffix` does. Not yet rebuilt/tested.
  Also flagged same day, NOT investigated yet: "LaBanayamayanay" → raw paleo
  𐤉𐤌𐤉𐤍𐤉 fully unresolved even after `La` strips. User's read: root ימין
  ("Yamayan", right hand) + bare 𐤉 (1cs "my") suffix. If so, the suffix tier
  SHOULD catch it (bare 𐤉 is in `PRS_ALLO['1cs']`) — unless the residual stem
  𐤉𐤌𐤉𐤍 is never independently attested BARE anywhere in this edition's own 39
  OT books (plausible — "right hand" may always appear possessed/prefixed
  here), in which case this isn't a code bug but a coverage gap needing a
  different strategy (e.g. checking against the Strong's root lexicon, not
  just this edition's own whole-word attestation). Needs a DB check
  (`SELECT ... WHERE word_raw='𐤉𐤌𐤉𐤍'`-style, same pattern as the 𐤌𐤍 check
  above) before assuming either explanation.
- Rebuild #3 confirmed `affixed` works ("AthaHaIwalamawath" now reads
  `[entirety-the-Plural (fem)]` with the root "eternity" showing correctly),
  but "LaBanayamayanay" was STILL unresolved in that same build — and the DB
  check proved the bare residual genuinely IS attested (H3225, `prs=absent`),
  ruling out the coverage-gap theory above. Root cause found: `LOSABLE` (the
  set of tiers `PREFER_SPLIT` is allowed to override) never included
  `proclitic`/`particle` — same bug class as the original `adjacent` note two
  bullets up, one tier later. This word's plain `proclitic` reading (La + a
  5-letter residual that HAPPENS to also be attested once, coincidentally)
  became `all[0]` and, because `proclitic` wasn't losable, was never even
  compared against the far-better-attested `affixed` reading (La + Yamayan +
  bare-𐤉, residual attested independently many times). Widened `LOSABLE` to
  include `proclitic`/`particle`, reordered `cands` to try the MOST-decomposed
  tier first (`affixed`, `suffix`, then `particle`, `proclitic`) so a
  simultaneously-eligible better reading wins instead of whichever sorts
  first, and added an explicit `split === chosen` skip — now that
  `proclitic`/`particle` can appear as their OWN candidate, `all.find` can
  return the literal entry already chosen, which previously would "confirm
  itself" and break the loop before ever reaching a genuinely different,
  better candidate. Not yet rebuilt/tested.
- Rebuild #4 surfaced a DIFFERENT, deeper bug via the actual app (Hebrews
  1:13, "sit at my right hand" — Psalm 110:1 quote): the word-block panel
  showed "LaYawamay (day, H3117)" where "right hand" (H3225) belongs — no
  "right hand" chip anywhere in the verse, even though `token_surfaces`
  DEFINITELY has a correct La+Yamayan+bare-𐤉 → H3225 row (confirmed by direct
  query). Cause: `all.find(r => r.tier === 'affixed')` (and the same pattern
  for every other tier) returns whichever candidate resolveAll() happened to
  push FIRST while iterating prefix-candidates × suffix-tails — an artifact
  of loop order, not a comparison of evidence. Two different `affixed`
  splits existed for this exact word (one landing on common "day", one on
  rarer "right hand"), and "day" simply got discovered first.
  Fixed with `bestOfTier(tier)`: scan every candidate in a tier and keep the
  one with the HIGHEST stem attestation, instead of the first found. Also
  widened `LOSABLE` to include `affixed`/`suffix` themselves — previously,
  if a WRONG `affixed` reading became `all[0]`, nothing could ever
  reconsider it even after `bestOfTier` could identify a better alternative,
  because the whole `PREFER_SPLIT` block was gated on `LOSABLE.has(chosen.tier)`.
  **Caveat, not yet resolved**: this is a frequency-based heuristic. If "day"
  is simply a FAR more common stem than "right hand" across the corpus (very
  plausible), picking the higher-attested candidate could still pick "day"
  even after this fix — frequency alone can't fully distinguish "this is the
  right analysis" from "this word coincidentally has a common stem." A
  stronger signal spotted in the same diagnostic: the wrong "day" reading's
  own components included an UNATTESTED filler piece (`css: 'mod-suff-unk'`,
  `derived: true`, empty translation) it had to invent to make its own split
  work, while the correct "right hand" reading's suffix component was
  properly attested (`reconstructed: true`, real BHS-sourced gloss). Preferring
  a candidate whose components are ALL attested over one that needs an
  invented filler is a more principled tie-breaker than raw frequency and
  the natural next step if this rebuild still gets Hebrews 1:13 wrong. Not
  yet rebuilt/tested.
- Traced Hebrews 1:13 with an exact-letter diagnostic (`diag-heb-1-13.js`,
  reads codepoints directly rather than trusting console output, which
  cannot render paleo) and confirmed precisely what was wrong. Raw word
  (ordinal 6): `L,Y,M,Y,N,Y` (6 letters, verified by codepoint). The chosen
  reading matched the first 2 post-`L` letters (`Y,M`) against an attested
  construct-plural form of "day" (canonical root Y-W-M — Hebrew day-words
  commonly drop the middle vav in construct/plural spellings, so a bare
  `Y,M` legitimately CAN be contracted "day"), took 1 more letter as a normal
  nme-j suffix, and was left with 2 letters (`N,Y`) it could not explain at
  all — so it emitted an empty, unattested `mod-suff-unk` filler just to
  account for them. Meanwhile H3225 (Yamayan, "right hand") is spelled with
  those exact 4 middle letters (`Y,M,Y,N`) as its OWN real, independently-
  attested root (confirmed earlier: ~61 bare occurrences, `prs=absent`), so
  `L` + `Yamayan` + `y` ("my") explains all 6 letters with nothing invented.
  Root cause: `resolveAll()`'s suffix/`affixed` loops only checked
  `FORMS.has(stem)` — never whether the TAIL itself had a real, attested
  gloss (`SUF_COMPS.has(tail)`) before accepting the candidate. A tail this
  file cannot gloss is not evidence for a split at all, so fixed by gating
  candidate GENERATION on `SUF_COMPS.has(tail)` in both the `suffix` and
  `affixed` loops, rather than comparing attested-vs-invented after the
  fact. Should mean the "day" candidate is never proposed for this word,
  leaving the fully-attested "right hand" `affixed` candidate (confirmed to
  already work correctly elsewhere in the corpus with La/Ma/Ba/Wa prefixes)
  as the only real option. Not yet rebuilt/tested.
- Rebuild proved the `affixed`/`suffix` fix worked exactly as intended
  (`ambiguous=1` is now set on the row, confirming `FORMS` genuinely carries
  BOTH readings for this bare 5-letter spelling), but exposed that this is
  NOT a segmentation bug at all — it's a true homograph. `𐤉𐤌𐤉𐤍𐤉` (bare, after
  stripping `L`) is independently attested BOTH as H1145 ("Binyamini",
  Benjamite, a gentilic adjective — `pos=adjv` confirms it) and H3225 ("my
  right hand"). H1145 wins on raw frequency (Benjamite is a common epithet
  throughout Judges/Samuel; "my right hand" 1cs is a narrower case), which is
  wrong specifically at Hebrews 1:13 (quoting Psalm 110:1, "sit at my right
  hand") but is presumably CORRECT wherever this exact spelling occurs as an
  actual Benjamite reference elsewhere. No amount of frequency-based
  tie-breaking can fix this correctly, because frequency is exactly what's
  failing — the less common reading is the right one here. This needs
  external context (recognizing the verse as a quotation) a whole-word
  matcher structurally cannot have.
  **Fix: occurrence-level override**, not another heuristic. Added
  `occurrenceOverrides` (Map, `"book_id|chapter|verse|token_ordinal"` ->
  forced Strong's) as a `buildHebSurfaces()` option, threaded into `bestOf()`
  (which is where H1145-vs-H3225 actually gets decided, for EVERY tier —
  `exact`'s `hit.forms=[w]` still runs through `bestOf(w)` same as any split
  tier). `bestOf(form, forcedSN)` only overrides if the form's OWN attested
  readings actually include `forcedSN` — it can never fabricate a reading
  that isn't independently attested, same evidence discipline as everything
  else in this file. Deliberately occurrence-keyed, NOT word-shape-keyed like
  `surface-strongs-overrides.json` (BHS-only, and explicitly skipped for HEB
  source in server.js already) — a blanket "this spelling always means X"
  rule would break every OTHER (correct) Benjamite occurrence of the same
  letters. New file: `server/lexicon/heb-occurrence-overrides.json`
  (`"58|1|13|6": "H3225"` pinned for this exact case), loaded by
  `build-surface-index.js` exactly like `heb-offset-pins.json` already is.
  Not yet rebuilt/tested.
- NOT YET FIXED (lower priority, flagged 2026-07-27): `build-align-links.mjs` (the
  script that CREATES `translation_links` rows in the first place) has this same
  `comps.find(c => c.css === 'root')` read, and appears to use the resulting `tr`
  as part of its own English-word-to-Hebrew-token matching/scoring, not just
  display. This doesn't affect any EXISTING link (those are already fine now that
  render-corpus.mjs bypasses components for display), but if this script is ever
  RERUN to regenerate links from scratch, a reconstructed/suffixed `tr` could bias
  which token gets linked to which English word. Worth the same audit before that
  script is next used for a real rebuild, not urgent before then.
- `translation.db` can silently freeze a verse's rendered text at whatever it was the
  FIRST time it was ever seeded (see `load-english-baseline.js` / `reseed-translations.mjs`
  history in git/session notes, 2026-07-27) — meaning a correct code fix can be made and
  still not be visible until the seeding scripts are rerun. **After ANY change to
  `apply-web-strongs.mjs`, `render-corpus.mjs`, or the CHAR_MAP/transliteration logic,
  the full pipeline must be rerun in order** (`apply-web-strongs.mjs` ->
  `load-english-baseline.js` -> `render-all.mjs --surface` -> `verify-no-eliding.js` ->
  restart the server) **before concluding a fix did or didn't work.** A screenshot taken
  without rerunning the pipeline proves nothing about whether the code fix is correct.
- `corpus.db`'s `verses` table already carries `code` (book code, e.g. `MAT`) and `canon_id`
  directly as columns on every row — a diagnostic script never needs to load a separate
  book-order/book-meta file to map one to the other. (fieldy, 2026-07-27: "my api.js has
  relevant info for canon mappings, this should be preserved in CLAUDE.md" — the general
  point: canon/book-code mapping lives on the `verses` rows themselves, not in a side file,
  so don't go hunting for one.)
- `text_src` (the "pristine, immutable" baseline `--from-src` rebuilds read from) is only as
  pristine as whatever `text` contained the FIRST time `--init-src` ever ran for that row —
  if a names/terms substitution pass had already dirtied `text` before that, the substituted
  form gets frozen into `text_src` as if it were the original English, and every future
  rebuild treats the wrong word as ground truth (the real English word is gone from the
  snapshot, so no rule can ever match it again to correct it). Found 2026-07-27: "Salmon"
  (Matthew 1:4-5, ancestor of Boaz) had already been substituted to "Shalamah" before capture,
  and because "salmon" later became an ambiguous/excluded name in `word-map.json` (a second,
  different OT spelling exists), nothing could ever re-derive or correct it — worse, "Shalamah"
  collides with Solomon's own CORRECT transliteration (H8010), so the two distinct people
  render identically in the English prose. `english-web-raw.jsonl` holds the true untouched
  WEB wording and is the only reliable way to detect/repair this class of corruption — compare
  `text_src` against it, but expect MOST diffs to be correct, intentional name transliteration
  (Jesus->Yashawai, David->Dawad, etc.), not corruption. Only a diff that collides with, or is
  orphaned from, ANY current rule is the bug.

## "book_id" means two different things — do not mix them (added 2026-07-27)

The single biggest source of "I fixed it, reran the whole pipeline, and the reader STILL
shows the old text" this session turned out to be this, not a rendering bug at all: the
column name `book_id` is reused across this codebase for **two incompatible numbering
schemes**, and several places silently passed a value from one scheme into a query that
needed the other. Every such mismatch fails silently — it just matches zero rows — so
nothing ever errors, it just quietly never updates.

**Scheme A — canon_id.** One stable number per canonical book, the SAME across every
corpus/edition. Matthew is always 40. This is what's stored in:
- `translation.db`'s `translations.book_id` column (confirmed empirically 2026-07-27 —
  querying for known text found Matthew rows under `book_id=40`)
- `translation.db`'s `translation_links.book_id`
- `corpus.db`'s `tokens_bhs.book_id` and `tokens_nt.book_id`
- `surface-index.db`'s `book_id` columns (`token_surfaces`, `surface_occurrences`)
- `corpus.db`'s `verses.canon_id` column itself (the source of truth for this scheme)
- the `/api/translate/*` and `/api/parallel/*` server.js routes' `?book=`/`book_id` request
  params — these all treat the param as canon_id directly (confirmed: `/api/translate/chapter`
  literally does `WHERE corpus='ENG' AND canon_id=?` with that param)

**Scheme B — the per-corpus-ingest surrogate key.** A different, arbitrary auto-increment
number for EVERY corpus/edition of the same book, assigned by insertion order into
`corpus.db`, with no relationship to canon order. Example, Matthew: GNT/HEB book_id=138,
ENG book_id=6097, LAT=1921, GEZ=2727, SYR=5806, COP=5898. This is what's stored in:
- `corpus.db`'s `verses.book_id` column
- `corpus.db`'s `books.book_id` column (the metadata/title lookup table — confirmed to use
  the SAME values as `verses.book_id`, so these two at least agree with each other)
- the `/api/source/:src/*` server.js routes' `?book=` request param — these resolve against
  `src.handle`'s (i.e. `verses`) `book_id`, which is per-corpus, so this is CORRECT for
  querying the verse text itself. The bug is always downstream of this, when that same
  value then gets reused to query something in Scheme A.

**The rule:** any time code reads a row from `corpus.db`'s `verses`/`books` tables and then
uses ITS `book_id` to query `translation.db`, `tokens_bhs`, `tokens_nt`, or `surface-index.db`
— STOP. That row's `book_id` is Scheme B. Use its `canon_id` column instead (add it to the
SELECT if it isn't already there).

**Confirmed bugs from this exact mixup, all fixed 2026-07-27:**
- `reseed-translations.mjs` read `corpus.db verses.book_id` (Scheme B, e.g. 6097 for ENG
  Matthew) and wrote it straight into `translation.db.translations.book_id` (Scheme A,
  needs 40) — every "reseed" since this script existed wrote fresh corpus.db text into a
  NEW orphan row under the wrong book_id that no endpoint ever reads, while the REAL row
  (canon_id 40) that the API actually serves sat frozen at whatever it held from the last
  time it was correctly seeded. This is why Matthew 1:4-7's Salmon/Solomon and "abaya"
  fixes kept looking like they "didn't work" no matter how many times the render pipeline
  was rerun — corpus.db's own `text` column WAS being correctly updated the whole time;
  translation.db just never received it. Fixed to read `canon_id AS book_id` instead.
- `/api/source/:src/chapter`'s Studio-override block (added earlier the SAME day, to fix a
  DIFFERENT bug) used the route's own `book` param — Scheme B for this route — to query
  `translationDb.stmts.chapterProgress`, which needs Scheme A. It had been a no-op since
  the moment it was written, for every non-OT book. Fixed to use the fetched verse row's
  own `canon_id`.
- `/api/source/:src/verse`'s equivalent single-verse override had the identical bug
  (`row.book_id` instead of `row.canon_id`). Fixed the same way.
- **Not yet audited**: any OTHER spot that reads a `book_id` off a `corpus.db verses`/
  `books` row and forwards it to `translationDb`, `tokens_bhs`, `tokens_nt`, or
  `surface-index.db` without translating to `canon_id` first. The three above were found
  by chasing one specific symptom (Matthew 1 not updating) — this class of bug produces NO
  error, so grep for `book_id` reads from `src.handle`/`verses`/`books` queries feeding
  into translation.db calls before trusting any other code path that crosses this boundary.

## `SELECT rowid` can silently return under a different key — verify writes, don't trust the log line

Found 2026-07-27 fixing the Matthew 1:6 duplicate-link cleanup. `translation_links` has a
declared `id INTEGER PRIMARY KEY` column, which SQLite treats as a real alias for the
rowid — but a `SELECT rowid, ...` query against it comes back with the field labeled `id`
in the result object, not `rowid`. Code that does `const {rowid} = row` in that situation
silently gets `undefined`, and `DELETE ... WHERE rowid = ?` bound to `undefined` matches
zero rows with NO error — better-sqlite3 doesn't throw, SQLite doesn't complain, the
`.changes` count is just quietly 0. A first version of the cleanup script counted "cleared
81 rows" by incrementing a counter unconditionally after every `.run()` call instead of
checking `.changes`, so it printed a confident success message while deleting nothing at
all — confirmed only by re-querying the table afterward and finding all 12 rows for
Matthew 1:6 still present. **Two standing rules from this:** (1) when a table might have
its own declared primary-key column name, use that name directly instead of the generic
`rowid` alias; (2) any script that reports "deleted/updated N rows" must derive N from
`.changes`, never from a loop counter that increments regardless of whether the write
actually matched anything — and after any bulk write, re-query and print the actual
resulting state rather than trusting the write path's own success message.

### Holy Land map — height and warmth on the cards (2026-10-28)
fieldy: "i want to know how high up the temple is, elevation of yaban-al, lot of yahawadah, lot of aparayam, in ranges,, avg temperatures". Every city/region/community card shows its height (m and ft) and warmth (year mean, coldest month avg + nights, hottest month avg + days, °C and °F); every Joshua lot, Ezekiel band, holy-portion plot and worldly area shows its height range (lowest up to highest, "mostly about" = median) and area-mean warmth with its highlands-to-lowlands spread. Jerusalem's card says "the Temple Mount" (its dot is the Temple Mount: 748 m).
Baked offline (`LandFacts` in HolyLandMap.jsx reads `src/lib/models/terrain-climate.json`): `node scripts/dump-holyland-shapes.mjs > shapes.json` then `python scripts/build-terrain-climate.py shapes.json <dir with wc2.1_2.5m_{tavg,tmin,tmax,elev}.zip> --cache <tile dir>`. Heights: AWS Terrain Tiles (terrarium), land only (sea floor dropped; lakes skipped, 0.2/99.8 percentiles). Climate: WorldClim 2.1 1970–2000 at 2.5′, points moved to their own height at 6.5 °C/km. Re-run the bake whenever places or allotment shapes change. States that run off the map (Egypt, Saudi Arabia, Iraq, Jordan, Syria) are measured for the part the map shows, and the card says so.

### Toward Jerusalem — eye-level view on the real ground (/models/toward-jerusalem, 2026-10-28)
fieldy: "the realistic perspective of someone looking toward Jerusalem from a particular location including elevation". `src/pages/JerusalemView.jsx` (three.js): AWS terrarium tiles fetched by the browser in a distance quadtree (z14 at your feet → coarse to ~115 km, skirts against cracks), TRUE heights (no exaggeration), the earth's curve with refraction (R/(1−0.13), in the vertex shader), haze by distance, sun Morning/Noon/Evening. The land is coloured as it lies (wet west hills, dry wilderness east of the watershed, rift marl, the Salt Sea, Jericho's oasis) — NO modern buildings. The house = 1 Kings 6:2–3 at 0.525 m cubit, at the Dome of the Rock (one proposed site; say so). The panel gives your height, the Mount's, the rise/angle, and an honest line of sight (traced over the same ground, curve included), naming the blocking place (e.g. from Pisgah the Mount of Olives hides it) and how high you'd have to rise. Viewpoints: lookouts (Mount of Olives, Gihon, ascent of Adummim, Pisgah, Salt Sea shore) + every biblical city within 100 km (`?from=<id>`), or `?at=lon,lat`; every Holy Land city card links here ("Stand here and look toward Yarawashalam").
Toward Jerusalem, round 2 (fieldy: "i should be able to select these different places … see … the distance relative to my position … if mountains are in the way they should be represented, realistic geography terrain wise"): every name in the view is tappable (and "Every place around you" lists them all by distance) → a card with its height, distance + compass + miles from you, its distance to the Mount, how far up/down you look, the line of sight (what hides it, how high you'd have to rise), a CROSS-SECTION (ground lowered by the curve, the sight line green/red, the blocking point, places the line passes) with its vertical exaggeration stated, "Turn to it", "Stand at …" and its verses. Terrain detail is fine in a ±38° wedge where you look (128 segments per tile out to ~115 km, split factor 2.2) and coarse behind you; turning more than ~22° re-meshes in the background. Labels in sight climb above each other instead of vanishing; hidden ones give way. Changing lens/sun/haze no longer reloads the ground (the viewpoint memo is keyed on the place only).

## HEB readings are ETCHED — heb-settled.db (2026-10-29)
fieldy: "this corpus is meant to be etched in stone. When we determine something should be something, lets just make it that."
- `node.exe build-surface-index.js --freeze` writes `server/heb-settled.db`: for every NT / Apocrypha / extra-book HEB word (canon ≥ 40) the reading heb-align gave it (its token_surfaces record as heb-align built it, plus its evidence label), keyed `book|ch|v|ordinal`. Taken right after buildHebSurfaces, BEFORE the presentation passes (stem letters, chip translits, reading-form rules), which stay live from his lexicon.
- Every later build loads it and takes each word AS IS — no alignment choice, context reading, evidence judgment or root strip runs for it. A settled verse's word with no row stays without a reading. Words whose text changed or that are new are decided as before and counted in the `settled:` log line (`--freeze` again to etch them). `--unsettled` ignores the table.
- A CORRECTION is one line in `lexicon/heb-occurrence-overrides.json`: `"book|ch|v|ordinal": "H…"` or `"book|ch|v|<word as written>": "H…"`. An overridden word is worked out again: if its own forms carry the number, as before (forcedSN); if not, through the context-reading path (aligned reading → BHS token → root), never vetoed, labelled `hand`. The next `--freeze` etches it.
- heb-settled.db is gitignored (*.db) — back it up; it is the decided text.
- `HEB_TRACE="b:c:v,…"` prints how each word of those verses was judged (when not settled). Use `node.exe` in Git Bash when redirecting output (winpty refuses a pipe).

## EVERY VERSE'S TOKENS ARE ITS WORDS — verify-verse-tokens.mjs gate (2026-10-30)
fieldy: "i need to guarantee every row has tokens that matches its corresponding verse".
`server/verify-verse-tokens.mjs [corpus.db] [surface-index.db] [heb-settled.db] [--report f]` (exit 1 = stop, read-only, ~15 s, ~440 MB):
1. every corpus.db HEB verse with a canon_id (all 99 served books) — its surface-index HEB tokens are its words, in order, ordinals 1..N,
   split exactly as heb-align's wordsOf (text_paleo; `text`'s maqaf boundaries when the letters agree), keyed through heb_offsets (Psalms
   superscriptions: text v = index v+offset). Compared by Paleo letters — a punctuation-only token (׃) is not a word. No index verse without a text row.
2. heb-settled.db (if present): every etched reading sits on the word it was etched for.
3. BHS index = corpus.db tokens_bhs, row for row.
Wired: render-all (before verify-integration), rebake.sh step 1 (refuses to push), deploy-blue-green.sh data gates (1g cap; heb-settled.db lives on
fieldy's machine, so prod checks 1 + 3). Report: server/verse-tokens-report.txt. 37,378 HEB rows with no canon_id (unpromoted) are counted, not judged.
Measured 2026-10-30 after the first --freeze: 54,041 verses / 1,103,319 words, 796,523 etched readings, 490,052 BHS tokens — 0 failures.
Tested by breaking a copy (a changed token, an extra verse word, an etched reading moved to another word, a missing BHS token): all four caught.

## NO BLANK WHERE THE CORPUS ALREADY READS THE WORD (2026-10-30)
fieldy, John 4:1 𐤅𐤄𐤈𐤁𐤉𐤋 left with no Strong's: "why wasnt that the token and root given me instead of a surface with no root --
im getting frustrated that I must be the one who points out every issue in the tokens". Cause: root strip found [And] [Causing] 𐤈𐤁𐤋
H2881 but needs the verse's English to name the root; "baptizing" never matched tabal's "dip", so it was listed (review file, later
overwritten by a settled build) and the freeze etched the blank.
- A BLANK etched reading is not a decision: heb-align re-decides it every build (`settled: … etched blank worked out again`), so a later
  `--freeze` etches what it gets. Real readings stay etched.
- ONE SPELLING, ONE READING (heb-align, after the NT loop): a blank takes the reading its spelling has elsewhere — this build's HEB
  readings + every BHS token of the spelling — when it is the only one, or >= 90% of >= 20 (𐤋𐤅 H9005). Record = the HEB edition's own
  record of word+SN, else built from the BHS token (letters checked). Hand overrides untouched. Tier `nt_spelling`; log "one spelling, one reading".
- His CONCEPTS are English evidence: build-surface-index adds lexicon/reading-concepts.json `en` words to each `hebSn`'s root-strip
  profile ("baptiz" -> H2881/H7364).
Measured (full build on a copy, 2026-10-30): 51,818 etched blanks re-decided, 20,077 filled by spelling (676 spellings; 𐤋𐤅 4,926,
𐤁𐤄 705, 𐤕𐤋𐤌𐤉𐤃𐤉𐤅 68, 𐤄𐤌𐤈𐤁𐤉𐤋 15), 282 more by root strip; NT/Apocrypha blanks 53,045 -> 32,919 (mostly Greek/Roman names with no
Strong's). 51 spellings still blank with competing readings (𐤋𐤊 "to you" vs "go"). verify-verse-tokens passes.
NOT fixed (wrong readings the freeze etched, seen in John 4:1): 𐤔𐤌𐤏𐤅 -> H8089 (the name Shema), 𐤄𐤐𐤓𐤅𐤔𐤉𐤌 -> H6571 horsemen,
𐤕𐤋𐤌𐤉𐤃𐤉𐤌 -> H3925 teach, 𐤄𐤏𐤌𐤉𐤃 carries an extra 𐤄 [Hers] chip.

## merge-modforms RUNS ONCE FROM CLEAN TEXT; FOREIGN HEBREW REFUSED; NAMES IN WEB ASIDES (2026-10-30)
Found from fieldy's `render-all --surface` log (step 9 failed on Rom 10:7; Gen 14:13 held "LaAbaram (Abram)" ten times):
1. **OT drift / growth.** `--surface` does not reload the OT, so merge-modforms re-ran over its own output: ~90 OT verses drifted
   every run (punctuation moving, two same-name words swapping glosses, "Har (Hor) HaHar (the Hor)") and ~20 verses with a name
   twice grew a copy per run (Gen 14:13, 25:34, 30:1, 31:36, 1 Kgs 1:51, Esth 2:22, Jonah 4:6 …). Fixes: (a) `verses.text_base`
   (new column, merge-modforms adds it): an OT row's text as loaded is saved the first time and every run starts from it; a full
   render-all re-inserts the OT rows (empty base) so the fresh text becomes the base. Tested: second run changes 0 OT verses.
   (b) modform-lib mergeModforms: a name pair already written as one of the verse's words ("LaAbaram") claims that word first —
   a later bare "Abaram (Abram)" took the 𐤋-word and became a second "LaAbaram" (tested: 3 passes stable).
   The corrupted verses need ONE full `node render-all.mjs` (rebuilds the OT from english-baseline.jsonl).
2. **Hebrew of another versification.** Jasher's HEB edition is numbered in passage-sized chunks: "10:11" = Joseph's coat,
   ~500 words, beside a one-sentence English verse; merge-modforms wrote every Hebrew word in order and scattered the sentence
   through it. Now (canon > 39) a verse whose Hebrew has > 3x its English words and 40+ more keeps its English: 274 verses
   (Jasher 254, canon 72: 19, canon 70: 1). The Parallel still pairs those verses with the wrong Hebrew — a versification fix for
   Jasher's HEB edition is still owed.
3. **Rom 10:7 "Mashayach ()".** name-form-lib divineGlosses skipped every word inside any parenthesis, so a name inside the WEB's
   own prose aside "(that is, to bring Mashayach up …)" stayed bare, got a gold "()", and verify-reading-glosses --fix then
   dropped the aside's brackets. Only a GLOSS bracket (right after its word) counts as inside now.

## ONE HEBREW PER BOOK — "Hebrew (extra)" hidden, links shared (2026-10-30)
fieldy: "I really want to hide it and treat all hebrew that I show as BHS with possible links" (links made in the Studio for
John never showed in Parallel: the Studio called John's Hebrew "BHS", Parallel only offered "Hebrew (extra)").
- server.js `hebLinkLang(book, lang)`: for 'BHS' or 'HEB' the stored/read tag is 'BHS' when the book has tokens_bhs
  (BOOK_META), else 'HEB'. `linksFor` / `chapterLinksFor` read through it (a non-BHS book also reads links an older Studio
  stored as 'BHS'); POST /api/translate/link and DELETE /api/translate/links write through it; /api/translate/verse's
  token_source = hebLinkLang. txVerseQuery: tokens_nt for EVERY book without BHS tokens (was canon 40-66 only, so
  Jubilees/Maccabees had no Hebrew under "Hebrew").
- /api/translate/languages no longer lists HEB; BHS is labelled "Hebrew". Parallel.jsx: the dropdown has one "Hebrew"
  (value BHS); bestLang maps BHS/HEB to BHS for a book with Masoretic tokens, else HEB (the internal HEB path — native
  ordinal remap for links — is unchanged); a URL ?lang=HEB on an OT book falls back to BHS.
- Old 'HEB'-tagged hand links on OT books (Genesis in the Hebrew edition, 2026-08) no longer show — the OT shows BHS ordinals.
- Verified: node --check server.js, esbuild Parallel.jsx. Not seen in a browser. Needs frontend build + restart + deploy.

## NAMES ARE JUDGED TOO; the Studio reads like Parallel (2026-10-30, later)
- heb-evidence judge: a chosen NAME used to return 'name' before the English was read, so a wrong name could never be
  caught (𐤌𐤓𐤉𐤁𐤄 Meribah for "strife" 45x, 𐤓𐤔𐤏𐤕𐤌 Cushan-Rishathaim for "their wickedness" 23x, 𐤔𐤀𐤋𐤄 Sheol for
  "question" 21x, 𐤄𐤔𐤕𐤇𐤅𐤄 Tochu for "worship" 11x, 𐤋𐤇𐤉 Beer-lahai-roi 9x, 𐤋𐤁𐤍𐤄 Libnah 27x). Now: the English names it
  -> 'name'; an English word starting with the same 4 letters as the name ("Judas"/Judah) -> 'name'; otherwise judged like
  any word (switch to a non-name reading the English names and the spelling's verses back); nothing better -> 'name'.
  heb-align: a name is never switched where the HEB verse is > 3x its English (+20) — Jasher's passage-sized verses.
  isName needs a capital AND a lowercase letter (H589 "I" was a name: 82 𐤀𐤍𐤉 "I" -> "nothingness").
  First unguarded run: 3,389 name->word switches, many wrong (Judah -> "Judaize" 166 in 1 Macc, Nimrod -> "rebel" in
  Jasher); the two guards were added after reading them. Re-measure before --freeze.
  Third guard (same evening): a name is replaced only when < 10% of its spelling's verses name it (namesIt = profile hit
  or the 4-letter prefix; used in spellAgree for names too) — 𐤉𐤄𐤅𐤃𐤄 stays Judah (1 Macc "Judas"/"the Jews"), 𐤌𐤓𐤉𐤁𐤄 /
  𐤓𐤔𐤏𐤕𐤌 are mis-tags and switch. Measured on fieldy's DBs: 2,163 name->word switches; the top 70 read ~9 in 10 right
  (Manasseh mis-tags -> commandment/food/fortresses, Beer -> well, Tartan -> our law, Shiloh -> rule …). Known wrong both
  ways: 𐤄𐤀𐤔𐤅𐤓𐤉𐤌 (Assyrians; was Asherah, now "be straight"), 𐤁𐤅𐤔𐤕 (shame; was Sheth, now "six").
  23 NT words the rules could not reach got heb-occurrence-overrides.json lines (Lod -> child x3, Chushim -> serpents,
  Achijah -> live x2, Beer-lahai-roi -> lives x2, Tochu -> worship x2, Amon -> faith x3, Libnah -> white, Boaz -> strength,
  Shelomah -> whole, Sheol -> question / asking, Meribah -> contention, Gederoth -> hedges, tal -> batel x2, Yah -> ashrei).
  Hallelujah 𐤄𐤋𐤋𐤅𐤉𐤄 left as H3050 Yah (one token, two words).
- Translate.jsx Paleo Source panel draws the reader's word blocks (apiTokens rows of the verse = what Parallel draws), not
  one block per raw token (the merged word showed AND its folded tokens again: KaAsharaYaNaYawadai + Ashar, KayaShamaiw +
  Kay). The word-link token selectors stay one per token. esbuild only; not seen in a browser.

## THE READING TEXT WRITES THE DISPLAY'S JOINED WORDS (2026-10-30)
fieldy (Exod 18:19 "Mawal (𐤌𐤅𐤋) HaAlahayam (the God)" while the tokens show one word MawalaHaAlahayam): "make my texts
match the hebrew (ie all connected words match on both sides, no differences including spaces)". His choices: the
ENGLISH joins (not the display splits); one gloss, in Hebrew order; a maqaf join keeps a hyphen ("Mawal-HaAlahayam" style);
every verse incl. his saved ones; Genesis 1-2 left as they are.
The display (server.js groupSurfaceTokens isParticle) joins a preposition / conjunction / article with NO affix (and the
interrogative 𐤄) onto the next word, and two words across a maqaf only when they share one Strong's. modform-lib:
- verseWordsLoader reads o.morph and the punct rows: such a word is flagged `joinNext` (+ `joinMaqaf` when a maqaf stood
  between); `HAS_AFFIX` = server.js's regex. Each word is still its own word for finding its English.
- `joinFolded(text, words)`: adjacent pairs (only space between) that ARE those words, in order -> one pair:
  medialForm(particle) + host as written ("MawalaHaAlahayam (before the God)"), or "Il-HaAratz (upon the earth)" across a
  maqaf; chains carry on ("KaAsharaAthaHaDabar (as the entirety of the word)"). NOT joined yet: a NAME after the particle
  ("Ath (…) Yahawah ()") — fix-divine-names / name-form-lib know names only after Wa/Ha/La/Ba/Ka/Ma; counted in the log.
- `joinedChains(words)`: normalized joined spelling -> host + members. interlinear binds a joined pair to its host,
  marks the members used and keeps the spelling (idempotent: a second run changes nothing — tested).
merge-modforms: joinFolded after unnest in the corpus pass and the saved pass (rich text too); log "joined words …".
verify-reading-glosses: accepts every joinedChains spelling of the verse (its own runs stopped at 3 rows, used final letter
forms, and broke at a maqaf — its --fix would have unwrapped the joined pairs).
Tested on constructed words only (the device shell was down): join, maqaf join, 3-word chain, name skipped, comma not
joined, interlinear + re-join idempotent. NOT run on the real DBs. fieldy runs `node.exe render-all.mjs --surface`, reads the
two "joined words" lines and the gates, then Rebake. (Root.jsx's prefix-hit fix from the same evening stays: a joined
English pair now matches the hit block's whole form.)

## Root page: the hit lights wherever the word stands, and in the English (2026-10-30)
fieldy: "highlights dont hit if the word is used as a prefix -- i should see the gold match all the time -- i actually would like
to see the word and its gloss highlighted in the english as well" (H4136 𐤌𐤅𐤋 folded into MawalaHaAlahayam lit nothing).
Root.jsx wordBlockToToken: a block is the hit when its own ordinal, ANY of its sourceTokens' ordinals, or any component's sn is
the page's number; RootWordBlock puts .glyph-hit on the components carrying that number (else the root, as before).
englishHitTest -> NovelText `highlight` prop: the matching "word (gloss)" pair is wrapped in <mark class="novel-hit"> (gold)
— whole block form, or the hit component's transliteration inside a word (joining vowel dropped: "Mawala" -> "mawal").
esbuild only; not seen in a browser.
Worship: the --freeze build logged 66:19:10 and 66:22:9 𐤄𐤔𐤕𐤇𐤅𐤄 H8459->H7812 "-> bhs:𐤄𐤔𐤕𐤇𐤅𐤄" (fixed).
The 5 "no matching reading offered" targets of the unsettled build (𐤔𐤁->H7617 𐤆𐤓->H2219 𐤁𐤍->H1124 𐤀𐤍𐤅->H578
𐤄𐤐𐤓->H6509a) are automatic English switches, not hand entries — and wrong targets (𐤁𐤍 "son" -> Aramaic "build", 𐤀𐤍𐤅 "we"
-> "groan"); nothing could be built, so those words keep their readings. No action.

## Hishtaphel words get a reading: 𐤄𐤔𐤕𐤇𐤅𐤄 "worship" (2026-10-30)
"no matching reading offered for 𐤄𐤔𐤕𐤇𐤅𐤄->H7812" (Rev 19:10, 22:9). The BHS token of that exact spelling exists (2 Kgs 5:18,
weqatal 3ms) but its chips (𐤉 synthesized [He/it] + 𐤄𐤕 [Reflexive] + 𐤔𐤇𐤅𐤄) do not open/close the word — a Hishtaphel's 𐤕
stands after the root's 𐤔 — so heb-align's bhsTokenFor guard refused it. The guard now also tries the morph as imperative /
infinitive and accepts chips that hold exactly the word's letters in another order (`sameLetters`); a chip letter the word
lacks (the synthesized 𐤉) still fails. Checked through the real parser: impv -> 𐤄𐤕 [Reflexive] + 𐤔𐤇𐤅𐤄 root. Still offered
nothing (hand context readings, not looked at): 𐤔𐤁->H7617 𐤆𐤓->H2219 𐤁𐤍->H1124 𐤀𐤍𐤅->H578 𐤄𐤐𐤓->H6509a.

## merge-modforms --saved keeps compound hyphens (2026-10-30)
Rebake failed at step 5 on prod (verify-name-forms: translation 26:43:15 "WaHaHaraal"). The --saved pass writes a word's
token form, which is the JOINED spelling, so fieldy's "WaHaHar-Al" became "WaHaHaraal"; fix-name-forms re-hyphenated it and
the next run joined it again (translation_history shows the two alternating all day). merge-modforms now applies
name-form-lib's unhyphenRe/hyphenRe (`hyphenNames`) to every saved verse's text and rich_text before writing. The deploy
itself (step 4) had already gone live.

## SOURCES GATE — verify-heb-sources.mjs (2026-10-30)
Reads surface-index.db surface_occurrences.evidence (HEB, canon >= 40). FAILS on a 'contradicted' reading not in
lexicon/heb-source-baseline.json, or a book (>= 200 judgeable) whose weak share (guess+unconfirmed+contradicted of
english+greek+hand+weak) rises > 0.5 points over its baseline. `--update-baseline` writes the baseline (fieldy, after
review). Report: heb-sources-report.txt. Wired: render-all (after verify-verse-tokens), rebake.sh step 1 (refuses to push),
deploy-blue-green.sh data gates. Tested read-only on the 2026-10-30 unsettled build: pass (60 books, 27 contradicted);
a planted new contradiction and a planted 5-point regression both fail. NO BASELINE EXISTS until fieldy runs
`node verify-heb-sources.mjs --update-baseline` after the real build — until then the gate fails ("no baseline").

## TOKENS CHECKED AGAINST OTHER SOURCES OF THE SAME TEXT — in progress (2026-10-30)
fieldy: "before we focus on freezing tokens i want to focus on making everything correct enough to be called consistent with other
sources of the same texts" / "corpus wide ... everything that I advertise in my reader". OPEN SOURCES ONLY (his choice): the
LXX-Rahlfs-1935 data (CC BY-NC-SA + a CATSS user declaration) was looked at and NOT used.
Done:
- build-surface-index: a verse's witness English (`englishSrcOf`, used by context readings, root strip and evidence) = text_src +
  every versions.db version + (NT) the glosses of the verse's Greek words (morph-grc.db: RP Byzantine, Dodson). Base rates are measured
  on the same combined text. `--witness-web-only` = text_src alone. Measured (--unsettled, HEB stage): confirmed 22.6% -> 23.2%,
  switches 18,209 -> 19,075, root strip +500; contradicted unchanged (~17.6k).
- evidence label `contradicted` (the witnesses name another reading the build could not take; was folded into 'guess');
  badges mark it (src/lib/snBadges.js). o.evidenceAlt = the reading they name.
- server/heb-source-review.txt (every build): per book, readings by label + confirmed% of judgeable; every contradicted reading
  grouped by spelling. Measured: NT 64-90%; Meqabyan/Baruch/Azariah 60-81%; Susanna 9, Tobit 11, Jasher 11, 2 Macc 13, 1 Macc 19,
  Judith 22, Jubilees 23, Josephus 33 (Antiquities 60) — the low books are VERSIFICATION (Hebrew lined up with the wrong English
  verse), not word-by-word errors.
- FINDING: the English judge alone is too blunt for "contradicted" — the top entries are chance hits (𐤁𐤍𐤉 sons vs "between",
  𐤄𐤌𐤋𐤊 king vs "go", 𐤕𐤋𐤌𐤉𐤃𐤉𐤅 disciples vs "teach"). Do NOT auto-switch on them.
- server/sources/abbott-smith.tei.xml (PUBLIC DOMAIN, translatable-exegetical-tools/Abbott-Smith): each Greek entry's G-number and
  its LXX Hebrew equivalents with H-numbers — 3,200 entries, 4,777 H<->G pairs (βαπτίζω->H2881, αἰών->H5769, λόγος->H1697,
  υἱός->H1121). Against the current NT tokens (verse ±1): Greek confirms 45,410, silent 36,877 (mostly particles), no equivalent
  known 24,593 -> 55.2% of judgeable confirmed by the Greek alone.
**Greek judge — DONE 2026-10-30 (measured on fieldy's DBs, `--unsettled --out surface-index.unsettled.db`; the real index untouched):**
build-greek-witness.py -> greek-witness.json (3,199 Greek words, 4,777 H<->G pairs; 73,343 of 140,149 NT Greek words carry an
equivalent). heb-align: Greek confirms 43,556 readings; switches 1,118; contradicted 17.6k (English-only) -> 30.
Rules (heb-align.js, "ONE test for the Greek may overrule"): the chosen AND the other reading must be `evidence.judgeable` (the
English judge's own test — base < 0.25 AND selfRate >= 0.5; base alone let 𐤀𐤕 -> "with" 156, 𐤀𐤋 -> "not" 250, 𐤌𐤉 -> "what" 156,
𐤀𐤌 -> "mother" 16 through), the other not a name, not a near-twin and not a number with the same root letters (H3068/H3069,
dabar noun/verb, shaliach Aramaic/Hebrew); the Greek word must stand within a quarter of the verse; the English confirming the chosen
reading blocks the switch unless every English word confirming it also fits the other (one word, both readings). Tried and REMOVED:
requiring a name's switch target to be written with the exact letters in the OT (lost "the bridegroom", "in works", "to save"); a
tie-break whenever the English named both readings with different words ("the kingdom … come" -> 𐤌𐤋𐤊𐤅𐤕 "walk").
Sampled 30 random switches against the KJV: 30 right (drink, crowns, bridegroom, shepherd, works, stinketh, a thousand years …).
Hand entries added: 𐤄𐤌𐤀𐤄 -> H3967 "the hundred" where the English says hundred/centurion (the Greek hekatontarchos has no
Abbott-Smith equivalent); 𐤔𐤌𐤏𐤅𐤍 keeps Simon (the Greek turned John 21:7 into "hear").
Left (~20 occurrences, listed as contradicted in heb-source-review.txt): names whose spelling has a hand entry that did not fire
(𐤀𐤇𐤉𐤄 "live" Gal 2:19), 𐤄𐤔𐤕𐤇𐤅𐤄 "worship" (no reading can be built), 𐤋𐤁𐤍𐤄 "white" Rev 2:17, 𐤊𐤉𐤋𐤃 "as a child", 𐤊𐤍𐤇𐤔𐤉𐤌
"as serpents", 𐤌𐤓𐤉𐤁𐤄 "strife", 𐤅𐤁𐤏𐤆 "and strength", 𐤁𐤀𐤌𐤅𐤍𐤕 "by faith", 𐤁𐤔𐤀𐤋 1 Pet 3:21 (Greek pointed at El — wrong).
**Verse pairing — DONE 2026-10-30 (build-surface-index.js, before the HEB stage; --no-verse-map disables):** the extra books'
Hebrew (canon >= 67, mostly Sefaria) numbers verses unlike the English, so words were judged by the wrong English verse. Per
chapter a monotonic DP pairs each HEB verse with the English verse(s) its tokens_nt Strong's numbers name (evidence profiles, names
x2; only judgeable/name numbers; band of 40 verses), and a chapter is re-paired only when that beats same-number pairing by 15% + 1.
englishSrcOf then reads the paired verse(s). Report: server/heb-eng-verse-map.txt. Measured on fieldy's DBs: 233 of 449 chapters
re-paired, 6,037 HEB verses. Confirmed% of judgeable: Jubilees 23 -> 71, 1 Macc 19 -> 50, 2 Macc 13 -> 38, Judith 22 -> 50, Susanna
9 -> 47, Sirach 37 -> 45, Tobit 11 -> 19 (its Hebrew is a shorter recension: 76 verses vs 244). Josephus was already 1:1 (lengths track,
0-1% off) — its ~33% is homographs the English cannot judge ('guess'), not contradiction. Sampled 14 random pairings by reading
names/content: 13 right (Judith 4:4->3, 4:5->4 matches a hand reading), Judith 11:8->7 doubtful. The pairing is used ONLY for
judging; the Parallel reader still pairs by number.
Next (agreed plan): (1) bake the Greek witness (Abbott-Smith + morph-grc) and add it to the judge: Greek-confirmed or English-
confirmed = agrees; CONTRADICTED only when another reading of the same spelling is Greek-confirmed and the chosen is confirmed by
neither; (2) versification alignment for the low books (Jasher, Tobit, Susanna, 1-2 Macc, Judith, Jubilees, Josephus) — pair each
HEB verse with the English verse its words fit; (3) gate: no contradicted reading ships, unsupported count per book may not grow;
(4) then --freeze again.

## EVERY MODIFICATION SHOWS IN THE MODIFIER LIST (2026-10-30)
fieldy, John 4:8 KayaThalamayadayaw: "there is a suffix ... but its not visible -- all modifications must be visible in the modifier
list". The HEB fallback reading (tier nt_tokens_nt_fallback) baked 𐤉𐤅 as ONE chip "[Yaw]" (mod-suff-unk); WordBlock's redundancy rule
(gloss === transliteration) hid it. Measured: 109 surfaces / 1,431 occurrences had a hidden modifier; 135 etched heb-settled records hold one.
- server.js + build-surface-index.js HARDEN block: a tail left after the root goes through splitTrailResidue (whole class, else FLAT_SUFFIX
  pieces), not one "[translit]" chip. An unsplittable piece reads "[? yaw]".
- build-surface-index `labelUnknownSuffixes` (before fixBareChipTranslits, BHS + HEB incl. ETCHED readings): a mod-suff-unk chip after the
  root is split the same way; letters and Strong's unchanged. Log "endings: …". On the etched records: 61 relabelled (122 chips).
- WordBlock.jsx: the redundancy rule only hides a HEAD word's gloss (root / name / solo); a modifier with letters always shows.
Tested: parseToken on 𐤕𐤋𐤌𐤉𐤃𐤉𐤅 -> root + 𐤉 [My/Of] + 𐤅 [His]; esbuild + node --check. Not run on the real index / browser.

## THE MASORETIC READING OF A SPELLING HOLDS AGAINST THE ENGLISH (2026-10-31)
fieldy, John 4:45 𐤀𐤓𐤑 eretz "land" read H7521 "I accept" ("received" stood elsewhere in the verse): "I want my tokens
accurate to what the tokens mean ... good enough for me to translate using my site only". Measured: 2,808 NT/Apocrypha/extra
occurrences (99 spellings) carried a reading other than the one the Masoretic text gives that EXACT spelling >= 95% of the time
(>= 50 tokens) — list: server/heb-off-masoretic-review.txt.
- heb-align.js `masoreticSN(w)` (from every tokens_bhs row of the spelling): an automatic ENGLISH switch away from it is refused
  (log "masoretic: N English switches refused"). The Greek and his hand entries still may move a word. Not forced the other
  way: the Masoretic text splits article/suffixes into their own tokens, so a fused word can rightly differ (𐤄𐤋𐤇𐤌 ha-lechem
  "the bread", 𐤁𐤕𐤉 "my daughter", 𐤁𐤔𐤓 "preached", 𐤌𐤂𐤓𐤔 "casts out", 𐤄𐤌𐤍 manna, 𐤀𐤕𐤌 otam "them").
- heb-occurrence-overrides.json (judged spelling by spelling from the verses): 855 back to the Masoretic reading (𐤌𐤋𐤇𐤌𐤄 war 102,
  𐤃𐤓𐤊 way 94, 𐤄𐤓𐤁𐤄 much 81, 𐤁𐤍𐤉/𐤁𐤍 sons 145, 𐤊𐤁𐤅𐤃 glory 57, 𐤀𐤁𐤉 my father 43, 𐤌𐤋𐤀𐤊𐤉𐤌 messengers 22, 𐤌𐤀𐤅𐤕 hundreds 20 …;
  1 Tim 2:5 𐤁𐤍𐤉 "between" kept); 𐤀𐤓𐤑/𐤀𐤓𐤑𐤄 land 145 (Sirach 35:16 left); 𐤀𐤕𐤌 -> H859 attem "you" 350 (English has you not
  them 273, Greek ὑμεῖς/2nd-pl verb at the same place 77); 275 𐤀𐤕𐤌 undecided -> server/heb-atem-review.txt. ~25 small spellings
  left for review (𐤃𐤁𐤓𐤉, 𐤌𐤑𐤀, 𐤉𐤅𐤔𐤁, 𐤔𐤌𐤉𐤌, 𐤔𐤌𐤇𐤄 …).
Also today: Niphal 𐤍 reads [Passive] (applyFlatLabels skips vbs-nif; server fixes baked "[We]"); fused question 𐤄 before a
particle (𐤄𐤊𐤉 ha-khi, 38 overrides -> H3588) uses the BHS interrogative chip; 𐤔𐤏𐤄 noun "hour" H8160 (182 overrides).
Run: `node build-surface-index.js --freeze`, `node render-all.mjs --surface`, restart, Rebake.


## H3603a — kikkar "talent" split from H3603 "plain" (2026-11-03)
fieldy: "split the word so 'talent' is used in appropriate context by using H3603a ... 'plain' should remain 'plain' and 'talent' when it
is talent". H3603 (Hebrew kikkar, 𐤊𐤊𐤓) is the Hebrew word (H3604 is the Aramaic one, Ezra 7:22 only). strongs-roots.json "H3603a": 𐤊𐤊𐤓;
homographs.json "𐤊𐤊𐤓_H3603a": "Talent"; strongs-location-overrides.json: 296 positions -> H3603a (48 BHS OT by the WEB segment of that
token; 48 HEB-edition OT + 204 NT/Apocrypha/Josephus by the verse's English, with the Hebrew neighbours — a number, silver, gold, weight —
deciding the unclear ones; kept H3603: Josephus Ant 5:33 "mass of gold", Jasher/T.Job loaves, War 2:189 "circle"). modform-lib
verseWordsLoader now applies location overrides to a word's Strong's (as server.js does), so merge-modforms reads H3603a and his homograph.
Loaves still read the spelling's gloss "Plain" (no homograph asked for). Reading text: `node render-all.mjs --surface`, then Rebake.

## "BUILT FROM" IS EDITABLE ON THE ROOT PAGE (2026-11-12)
fieldy (H28 Ab-Yadai showed only the dictionary line): "make it possible for me to edit the 'built from' numbers and explanations
-- I'd expect this to say 'My Father Knows'". Owner-only "✎ edit built from" under the Built from row (src/components/AnatomyAdminEdit.jsx):
parts (Strong's number, optional spelling, gloss; reorder/remove/add), meaning, definition line; Save writes
server/lexicon/strongs-anatomy.json through the existing backed-up POST /api/admin/lexicon-file (hot-reloaded by mtime, lexicon-watch
commits it); "Use the dictionary" removes the entry. New per-part `translit` in that file (server.js strongsAnatomy ovTranslit) — e.g.
"Abay" for H1. The row now shows for the owner even when a number has no parts, so any number can be given an anatomy. After a save the
page refetches /api/strongs/:sn with ?_= (the route is cache(3600) — other visitors' browsers may hold the old one up to an hour).
H28 seeded: Ab (My Father) H1 + Yadai (Knows) H3045 — "My Father Knows". esbuild + node --check; not seen in a browser.

## THE BOX KEEPS ITS LEXICON WATCHERS ALIVE AND CURRENT BY ITSELF (2026-11-26)
fieldy, H8282 "Princess" added: Judges 5:29 on bldbible.com (reader + Studio) kept "Sharahawathayah (𐤔𐤓𐤄 …)" while his machine's
translation.db had "Princess" (updated_by 'pipeline', 55 s after the edit). Cause: the refresh on the box was started only by
lexicon-pull-watch.sh's NEW code (2026-11-22), but that loop is a long-running process started by hand — a git pull never
reaches it, so the box never ran a refresh. Fix (no login to the box needed):
- lexicon-refresh-watch.sh chooses the box command itself (data volume `${PALEO_PROD_DATA_DIR:-/mnt/paleo-data}` + docker present);
  lexicon-pull-watch.sh no longer exports it. PALEO_REFRESH_CMD still overrides.
- Both watchers write their code's hash (`server/.lexicon-watch/.pull-watch.hash`, `.refresh-watch.hash`) and `exec` themselves
  when the file changes (refresh watcher only between runs; same pid, the pid guard allows it).
- scripts/ensure-lexicon-watchers.sh (box only; no-op on fieldy's machine) starts a dead watcher and replaces a running one that
  never wrote a hash. lexicon-sync.sh calls it first thing — cron runs lexicon-sync.sh fresh every 5 minutes, so within ~10 minutes
  of the push the box is on the new code.
Tested in /tmp with a stand-in docker: old watcher replaced, refresh started with the box command, self-restart on edit, a second
ensure starts nothing. Not run on the box (no ssh from the device shell). After it lands: `tail ~/lexicon-refresh-watch.log` on the
box should show "lexicon changed and settled — refreshing" and "refresh finished"; if it says "refresh FAILED", the image may predate
refresh-lexicon-glosses.mjs (deploy). A gloss edit then reaches the reader in about a minute (pull ≤15 s, settle ~40 s, one root ~16 s).
**Same day, second cause (fieldy's box output):** no refresh watcher had EVER run on the box, and ensure never ran either. Git on
fieldy's Windows machine stores no executable bit (core.fileMode false): lexicon-refresh-watch.sh, lexicon-pull-watch.sh,
notify.sh and ensure-lexicon-watchers.sh are 100644 in git, so `[ -x … ]` skipped ensure and every `./x.sh` start failed with
"Permission denied" (also notify.sh in lexicon-sync.log). Every watcher / notify / sync call now goes through `bash ./x.sh`
(lexicon-sync.sh, lexicon-pull-watch.sh, lexicon-refresh-watch.sh, lexicon-watch.sh, ensure). ensure also checks
/proc/<pid>/cmdline before trusting or killing a pid (the box's .pull-watch.pid dated from 2026-09-18) and removes a stale pid
file before starting. Re-tested in /tmp with every script non-executable. NEVER rely on +x for a script in this repo.
**Speed (same day, fieldy: the Root page chips showed his new H2308 "Cease / Stop" minutes before Genesis 11:8's text lost its
𐤇𐤃𐤋 placeholder):** chips are reglossed per request (the server knows each word's Strong's); the reading text only holds the
letters (𐤇𐤃𐤋 = H2308/H2309/H2310), so it must be baked — but the wait before the bake was overhead. lexicon-refresh-watch.sh
now polls every 2 s (a stat per file; content hashed only when a stat moved; settled = same for one poll), and the box runs
`docker run --entrypoint node --cpus=2 … paleo-studio refresh-lexicon-glosses.mjs …` (skips entrypoint.sh, which rebuilt
headings.json and copied assets to the archive on every refresh). Measured with a stand-in command: edit -> refresh start 3 s
(was >= 40 s + entrypoint). refresh-lexicon-glosses.mjs exits 75 when a gloss file is not valid JSON (read as {} it would have
put the whole corpus back to placeholders); the watcher retries on the next poll instead of marking a failure.


## PRINT BOOKS: FRONT MATTER LIKE THE COVERS, GUIDE SHEET, RUNNING HEADS (2026-12-14)
fieldy (eProof of Paleo Vol I): "the inside title needs to be what my cover is" / "a sheet with my transliteration guide for the
paleo, transliterations, and lexicon" / "table of contents look more bible-like" / "remove all chinks and make my books as
professional as possible". Verse number size NOT changed for the first edition (fieldy).
- export-corpus-books.py front matter: i half-title, ii blank, iii title page = the cover's wording (BLOODLINE / DESCENDANT /
  BIBLE, "(Paleo)" / "(Transliterations)" / "(Lexicon)", rule with 𐤀𐤕, author in Paleo 𐤌𐤀𐤓𐤑 𐤀𐤋𐤇𐤆𐤉𐤍𐤃𐤓 𐤉𐤄𐤅𐤁𐤍 + name, range +
  VOLUME I, imprint "Bloodline Descendant · bldbible.com"), iv copyright (ISBN, publisher, first edition 2026; no export date),
  v contents (Book / Chapters / Page with dot leaders, two columns past 30 books, shrunk to stay on one page; "The Volumes"
  list; lexicon = the 22 letters), then the guide sheet on a recto + its verso (alphabet table from TRANSLIT_DATA / CHAR_MAP,
  capitals at part boundaries, dash vs hyphen, colour key from morphColors.css, and per book "Reading this book" / "Reading
  an entry"; Paleo marks ׃ ־ ׀). Text opens on page 1, a recto. Half-title/title/copyright carry no folio.
- Edition data in the script: ISBN by (kind, first canon id), VOLUME_RANGE, AUTHOR / AUTHOR_PALEO / PUBLISHER — from
  books/ingramspark-covers/_ingramspark-metadata.md. Preset 'ingram4' = 1,11,136,217 (the registered set) is now the --print
  default. A split with no registered ISBN logs a warning and prints no ISBN line.
- Interior: running head = book + the chapters on the page ("Genesis 2–3"), none on a book's opening page; transliteration
  set ragged-right (justified lines opened wide gaps); a word ending in a maqaf and the next word print as one unit, no space
  (both books); doubled trailing punctuation cleaned in print only (",," ".," ",:" "?”,") — the reading text is unchanged.
- ingram_finish: an unused unembedded font is dropped only when no page sharing that font dictionary uses it (pages shared
  one dictionary; dropping per page left pages naming a missing font).
Tested in the cloud on a sample of the real verse lines (Genesis 1-4, Exodus 1-2, 2 Samuel 1-3, Psalms 21-25), colour and
black ink, letter and 6x9, and a mock lexicon: all fonts embedded, no missing fonts. NOT run on the full corpus. Front matter
is now 8 pages (was 2): page counts and spine widths change — remake the covers from the new interiors.

## TWO-WORD NAMES OF ONE STRONG'S ARE ONE WORD IN THE READING TEXT, WHATEVER THEIR TAG (2026-12-14)
fieldy (Judges 6:11 "Abay (𐤀𐤁𐤉𐤄𐤏𐤆𐤓𐤉) Haizaray (𐤄𐤏𐤆𐤓𐤉)"): "I dont want any english glosses treated as two or more words when
there is only one strongs number for it. They should be combined by dash and correctly glossed".
- modform-lib mechanicalPairs sameName: adjacent words of one Strong's number on the compound list
  (lexicon/compound-hyphenation.json, live entries) are one unit whether or not either is tagged nmpr — אבי העזרי H33
  "Abiezrite" is adjv (gentilic) and stayed two words. Repetitions of one number not on the list stay apart (H4191 "dying
  you shall die", H6944 "holy of holies", H894 "Babylon … to Babylon", H505 "thousand thousands").
- compound list +5 names the Hebrew writes as two words and the list lacked: H6307 Padan-Aram, H1120 Bamawath-Bail,
  H6005 Imanaw-Al (Isaiah 7:14 / 8:8; the joined "Imanawaal" elsewhere is now hyphenated by fix-name-forms — undo with
  hyphenate-compound-names.mjs --remove H6005), H3430 Yashabaw-Banab, H2899 Tawab-Adawanayah. name-map-expanded.json:
  Padan-Aram / Paddan Aram -> Padan-Aram (was "Padan"), Bamoth(-| )Baal -> Bamawath-Bail (was "Bamawath"), Immanuel ->
  Imanaw-Al, Tob(-| )Adonijah -> Tawab-Adawanayah, Ishbibenob -> Yashabaw-Banab; name-glosses.json rebuilt.
- Names keep the English name of their verse as gloss ("Abay-Haizaray (Abiezrite)"), not his homograph: many name homographs
  read "Dawad/(David) - Patriarch", "Adam(Patriarch)".
- Dry run (merge-modforms --corpus --dry --only-heb, node:sqlite in /tmp/run): Judges 6:11 / 6:24 "Abay-Haizaray
  (Abiezrite)", Gen 25:20 "MaPadan-Aram (from Paddan Aram)", Num 22:41 "Bamawath-Bail (Bamoth Baal)", Isa 7:14
  "Imanaw-Al (Immanuel)", 2 Sam 21:16 "WaYashabaw-Banab (And Ishbibenob)", 2 Chr 17:8 "WaTawab-Adawanayah (And Tob
  Adonijah)". Gates not run. Run: node render-all.mjs (full: rebuilds name-glosses and the OT), restart, Rebake.
- The word-by-word display keeps the two Hebrew words as two blocks (the text writes two); each block reads the number's gloss.

## TITLE PAGE: BLDBIBLE.COM AS A GOLD BUTTON; COPYRIGHT PAGE SAYS WHAT IS HIS (2026-12-14)
fieldy: "BLDBIBLE.COM (no 'bloodline descendant') ... big and bold ... a gold button with a black outline ... white text
(black outline of text)" / "I dont own the words but I suppose my work (color coordination), root restoration would be what
I am copyrighting? The underlying text is for anyone even if they copy it from me". export-corpus-books.py site_button()
(BUTTON_GOLD #c99a2e, black outline; black-ink edition: white button, black text); copyright page: the Scriptures' words free
to copy and share as printed; the edition's work (colour coding, restored roots, design and guide; lexicon: selection,
arrangement, his glosses, restored roots, design) © 2026 the author. No "All rights reserved" / no-reproduction line.

## BOOKS: PUBLISHED BY MAARATZ, THE SITE IN CAPITALS (2026-12-14)
fieldy: "Published By: MaAratz / BLDBIBLE.COM" / "all references to my site, lets make it all caps". export-corpus-books.py
PUBLISHER = MaAratz, SITE = BLDBIBLE.COM (copyright page, living-edition line, the lexicon guide, PDF author metadata, the
title-page button). Melchizedek keeps its name as gloss ("WaMalakay-Tzadaq (And Melchizedek)"), its meaning stays on the lexicon page.

## BLD | KJV — THE MIRROR BUTTON NAMES ITS ENGLISH; SWITCHING KEEPS YOUR VERSE; IMAGE FONTS LOAD FIRST TIME (2026-12-16)
fieldy: "instead of a hamburger menu, provide whatever version I have of that text, KJV if KJV, ASV if ASV, AIT" / "when tabbing
back and forth between 'BLD' and the common, I want to generally stay in the same verse location" / OpenDyslexic was the image
default but the first export came out in another face. edition.js `mirrorLabel(verses, sources)` + MIRROR_SHORT (kjv KJV, web WEB,
whiston Whiston, ai-geez/claude AIT, pd PD): the button reads the source most of the chapter's mirror verses use (title lists the
rest); Reader fetches /api/mirror/chapter on either side for it. chooseEdition captures the top verse (captureView) into
editionAnchorRef; the restore effect puts that verse back (the next verse the other side has, if it lacks it) instead of the top.
verseCard.js loadCardFonts loaded only the FIRST quoted face, and every typeface stack starts with 'BLD Paleo' — so no English
face was ever loaded before the first draw (verse image, passage export, root card); it now loads every named face.
esbuild only; not seen in a browser.

## THE ENERGIC NUN IS ITS OWN CHIP: 𐤍 [Emphatic] + 𐤅 [Him] (2026-12-16)
fieldy, Rev 2:17 𐤀𐤀𐤊𐤉𐤋𐤍𐤅 "I will feed him" (blank, then pinned H398; its 𐤍𐤅 would read [Our]): "'naw' should not be a 'him'
suffix, the waw should be used like other places in the same verse" -> chose: keep the letter, split it — "that is what my corpus
should have been doing all along". build-surface-index.js pass after the grammar labels (HEB surfaces only, etched records too):
a last chip 𐤍𐤅 (prs-* / mod-suff-unk) after a root with a subject prefix (pfm-*), root not ending in 𐤍, becomes 𐤍 [Emphatic]
(css nme-emph, energic:true) + 𐤅 [Him] (prs-3ms). Tags first: prs=3ms -> split; prs=1cp or a perfect/participle/infinitive -> left;
no tag / prs=absent -> every verse's witness English must say him/it and none us/our/we. Left ones: server/energic-nun-review.txt.
Estimate on the 2026-12 index: ~45 surfaces split (Luke 23:16 "chastise him", John 2:19 "raise it up", John 6:37, Matt 3:12 …).
The BHS edition cannot show the energic nun: its tokens hold no suffix letters (the parser restores the default ending).
Not done: 3fs -ennah (𐤍𐤄), 1cs -enni (𐤍𐤍𐤉); server.js live parser (fallback only). Also 2026-12-16: Rev 2:17 overrides — 𐤄𐤌𐤍𐤑𐤇
-> H5329 (19), 𐤄𐤌𐤒𐤁𐤋 -> H6901 (22), 𐤄𐤂𐤍𐤅𐤆 -> H1595 (3), 7 "feed" words -> H398. Run: build-surface-index --freeze, render-all --surface.

## ROOT PAGE NUMBERS, WHOLE-WORD PARTICLES, "THE FROM", OTHER VERSIONS + MIRROR, NO SWIPE (2026-12-17)
fieldy: Gadawalah on the Roots page showed H9009 ("im getting a 9000+ … most tokens arent getting relevant strongs associations");
𐤆𐤅𐤋𐤕𐤉 (Rev 2:17) "a word that is a root and not a prefix … no strongs number"; "whatever common translations i have available
here and the verse page"; "on my mobile lexicon … strictly the next and previous buttons".
- server.js bhsVerseWords (Roots/Surfaces verse cards, BHS live parse): root / name chips had no sn, so the only number shown was
  the article's / conjunction's. Each root/name chip now takes its own token's number (else the block's); a whole-word particle
  chip takes its token's number. Root.jsx snLinks also adds every non-grammar sourceTokens number, grammar codes last.
- groupSurfaceTokens: a folded particle with no sn on its chips gets its row's Strong's (H2108 zulati, H310 acharei …). It still
  joins the next word in the display (that rule is unchanged).
- build-surface-index.js "the + from": 𐤄 [the] + 𐤌 [from] + root never happens — the 𐤌 becomes pfm-ptcp [One who] on a verb,
  nme-own (no label) on a noun. Measured on the 2026-12 index: 59 verb + 123 noun HEB surfaces.
- sendCompareVersions (/api/versions + owner route): prepends the mirror verse (WEB / Whiston / AIT / PD) when it is not the KJV
  already listed — Josephus etc. now show their English in "Other versions" (Root page) and "Other translations" (verse page).
- useSwipeNav `touch:false`; Root page uses it (arrow keys stay, swipe gone).
- Overrides: 66|2|17|23 𐤔𐤌 -> H8034 name; 66|2|17|22 𐤌𐤐𐤕𐤇 -> H6605 engraved.
Not fixed: Rev 2:17 𐤉𐤃𐤏𐤍𐤅 reads perfect "we know" (borrowed tags); the verse means "knows it" (imperfect + energic). 𐤄𐤌𐤍 manna
glosses "from" (spelling 𐤌𐤍) — needs a homograph 𐤌𐤍_H4478.

## THE HEB EDITION IS READ WORD BY WORD BY AI — heb-ai/ (2026-12-17)
fieldy: "stop trying to be mechanical when identifying strongs words and instead use AI and scriptural context … Redo them from
scratch. I have greek scriptures and english … ge'ez as well as another witness" / "The generated Hebrew should say the same things"
(as the KJV). The automatic readings (alignment, root strip, evidence judge, the October freeze) were never verified; Rev 2:17 had
5+ wrong words. server/heb-ai/:
- export.py <canon> [ch…] -> slices/<canon>-<ch>.txt: per verse KJV, WEB, Greek words (morph-grc: lemma, G#, parse, gloss), Ge'ez,
  and every HEB word (ordinal, old reading as a hint, Strong's numbers whose root letters fit + the dictionary sense + his gloss).
- GUIDE.md: the AI writes slices/<canon>-<ch>.out.txt, one line per word: ref | ord | word | H# | pos | chips "letters LABEL" + … |
  English here. Labels ONLY from labels.json (label -> css + shown text). ROOT/NAME/WORD = the word's own piece; OWN = its own letter.
- check.py: every word answered, chips spell the word exactly, one head piece, labels known, H# has a root (H9001-9009 allowed for
  𐤋𐤅-type words) and the root piece fits it (weak letters ignored). ingest.py -> lexicon/heb-ai-readings/<canon>.json
  ("c|v|ord" -> {w, sn, pos, chips, en}).
- build-surface-index.js "AI READINGS WIN": such a word takes that reading over every automatic one (etched records too): root chip =
  the Strong's root with its dropped letters restored; morph `ai=1|sp=<pos>|prs/pfm/nme=ai|aisig=N` (affix flags keep the display's
  particle rule right); evidence 'ai' (verify-heb-sources counts it STRONG). Log line "AI readings: …".
Pilot: Revelation 2:17 (30 words) read and ingested. Next: the whole NT chapter by chapter, then the other books.

## LANDING: ONE KIND OF CARD, HIS ORDER (2026-12-23)
fieldy: "make them all like 'interactive story models, maps'" + new order. Landing.jsx FEATURES: Novel English Bible, Lexicon, Interactive
Story Models, Paleo Hebrew & Parallel Bible ("For deep study of the words" - merges "Enter Hebrew" and the parallel; buttons to the Hebrew
reader and the parallel in Hebrew / Greek / Latin / Ge'ez / Syriac via ?lang=), Maps (he gave Maps no place; put last). "What is the Paleo
Hebrew Bible?" stands under the pitch, above the cards. The gold / blue buttons are gone. prerender.js /landing + NAV_LINKS follow the
same order. A card with its own `links` is a <div> whose name link stretches over it.
Search box under that link (same day): components/LandingSearch.jsx = the readers' PassageSearch, lazy-loaded, open at every width; a verse /
chapter opens /bible there, several references or a word list under the box. Its --pr-* colours are set in Landing.css .landing-search.

## GLOSS SPELLING CHECK IN TRANSLATION STUDIO (2026-12-26)
fieldy: "instead of grammarly can my app have a lightweight spellchecker that specifically is checking for my (glossed words in parens)".
- src/lib/glossSpell.js (rules, no DOM): only words inside "( )" are judged, an unclosed "(" too; never the transliterations. A name
  glossed with itself ("Nabal (Nabal)") is fine. Suggestions: edit distance (neighbour keys / swaps cheaper), then how often the Bibles use the word.
- src/lib/gloss-words.txt = the word list, baked by scripts/build-gloss-words.py (SCOWL <= 60 + every word versions.db uses twice + the
  name spellings); its own lazy chunk (~280 KB gzip), loaded only by the Studio. NEVER feed it his translations or lexicon: a typo would then pass.
- components/GlossSpell.jsx: the red wave is a CSS custom highlight — never markup in the editor, so rich_text stays clean. Click it (or the
  word in the line under the editor) for corrections / "Add to my words". The word being typed is judged after a 1.2 s pause.
- His words: server/lexicon/spell-words.json, GET/POST /api/admin/spell-words (owner). Browser spelling check + Grammarly are off in the editor.
Tested: production build, the real page in Chrome with a mock API (flag, correct, undo, add, typing, save), the route in a harness. Not on the live server.

## THE LEXICON EDITORS CHECK SPELLING TOO (2026-12-27)
fieldy: "lets make it spellcheck my lexicon editors too, since words are injected from there".
- components/SpellField.jsx replaces the <input>/<textarea> wherever a typed value ends up as a gloss: Root page "set value" and "built from"
  (gloss, meaning, definition), a Greek/Ge'ez/Latin/Syriac word's value, a name's English / gloss / note, Modifiers, a Strong's override's gloss, and
  the Lexicon Admin table's value. A see-through copy of the text over the field carries the waves; the value is never touched. A save that still holds a marked word
  asks "Save anyway?" (components/SpellAsk.jsx `spellOk(...texts)`, first thing in each save; go back / save / add to my words and save).
  A NEW gloss field uses SpellField. Shared: lib/useSpell.js (word list + his words, loaded once), components/SpellPop.jsx (the box, Studio too).
- Lexicon Admin table: "misspelled" shows only the entries whose value holds a word that looks wrong (the raw-text view has no waves).
- Transliterations in a value are known by their shape (glossSpell.js TRANSLIT: "a" after every consonant, no e/o/u); four letters or fewer must be a
  root of the lexicon (capitalised lines of gloss-words.txt). Measured: 3 flagged in lexicon.json, 8 in homographs.json, 2 in 59,370 hebrew-extra.
Tested: production build, every editor in Chrome with the real lexicon files behind a mock API. Not on the live server.

## LONG BOOK NAMES FIT THE IMAGES (2026-12-27)
fieldy (2 Esdras / 4 Ezra verse image): "i dont like the look of the cutoff of long book names and overlapping my stamp".
verseCard.js `fitTitle`: the book name stops 28 px short of the 𐤌 sun (left or centred) — closer letters first, then a little smaller, then two
lines (after the "/" of "A / B"). Names that fit are unchanged. The chapter image (chapterCard.js) uses it on one line.
Checked in Chromium with the real fonts (portrait, square, wide); not on the live site.

## NOTHING IS DROPPED: STEMS, FALSE PRONOUNS (2026-12-30)
fieldy: "Nothing should be dropped -- that's supposed to be a fact in my app" / "fix all issues that may cause me to misread text".
- grammar-labels.cjs `stemChips`: a verb stem no letter writes is a chip with NO letters: Niphal / Pual / passive Qal [Passive], Hiphil [Causing],
  Hophal [Causing] + [Passive]. The Niphal's written 𐤄 is [Passive], not [Causing]. modform-lib keeps these chips, so the reading text says them.
  Piel is not marked (it has no one English meaning).
- `particlePronoun` / `notPronoun`: 𐤀𐤉𐤍𐤍𐤅 "he is not" is [Him] (Jeremiah 44:16 alone is [Us]: `WHERE`); the 𐤅 of names (𐤉𐤓𐤌𐤉𐤄𐤅), 𐤉𐤇𐤃𐤅 and
  𐤉𐤔𐤕𐤇𐤅 is the word's own; of 𐤉𐤊𐤅 [Plural].
- HEB edition: a stem is added only when the Masoretic words of the same letters + root agree (95%); the rest: server/heb-stem-review.txt.
  A second, unwritten subject prefix (𐤕 + 𐤉 on one verb) is removed.
Tested on a copy: full index build, the render steps and every gate; written letters unchanged in all 1.97 million words. Not on the live server.

## "YOU (F)" SAID TO A MAN, "FROM US" FOR "FROM HIM" (2026-12-30)
fieldy, 2 Kings 2:9 (Elijah to Elisha read "for [you f]"). The source tags had it wrong. Every OT pronoun ending (45,166) was compared with the
ETCBC tagging of the same text: 619 places in server/lexicon/bhs-pronoun-fixes.json (448 "you (f)" -> "you", 133 𐤌𐤌𐤍𐤅 and verbs "us" -> "him").
The builder reads a temporary corrected copy of tokens_bhs; corpus.db is not written. `suf=` = who the ending is, when the written letters
(𐤍𐤅) belong to another tag.
- HEB edition: "(f)" on 𐤊 stays only where the verse's English names a woman or a city. 𐤊 + 𐤌 "[Your] [Their]" is one ending 𐤊𐤌 (also 𐤊𐤍 𐤄𐤌 𐤄𐤍 𐤄𐤅);
  𐤉 before another pronoun is [Plural] or the word's own letter, never "my".
OPEN: tokens_bhs holds no pronoun letters, the parser writes them from the tag, so about 5,500 OT endings are shown shorter than written
(𐤄𐤌 as 𐤌 2,164; 𐤍𐤉 as 𐤉 1,109; 𐤄𐤅 as 𐤅 1,047). Not changed: fieldy to decide.
Tested on a copy (index build, render steps, every gate). Not on the live server.
