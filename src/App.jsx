import { useEffect, lazy, Suspense, Component } from 'react';
import { Routes, Route, Navigate, useSearchParams, useLocation } from 'react-router-dom';
import { ToastProvider } from './components/Toast.jsx';

// Landing stays a static import: it's small (a few KB), it's the entry point
// most visits land on, and the prerender snapshot (server/prerender.js)
// already ships its real HTML up front — lazy-loading it would only add a
// pointless extra network round trip for the most common case.
import Landing from './pages/Landing.jsx';

// Everything else is lazy. Before this, App.jsx statically imported every
// page — Translate.jsx (88K), Reader.jsx (76K), CheatsheetLong.js (76K),
// Parallel.jsx (56K), MultiViewer.jsx (48K), Root.jsx (40K),
// Lexicon/HebrewViewer/GlossStudio (~36K each), GlyphEditor (28K) — so a
// visit to ANY single page downloaded the code for all of them: one 549KB
// (170KB gzipped) chunk regardless of which tool you actually opened. Vite/
// Rollup code-splits each dynamic import() into its own chunk automatically,
// so a Hebrew-reader visit no longer pays for Translate/GlyphEditor/
// admin tooling it never uses. This changes ONLY how/when the code is
// downloaded — no component's behavior changes.
const HebrewViewer     = lazy(() => import('./pages/HebrewViewer.jsx'));
const Parallel         = lazy(() => import('./pages/Parallel.jsx'));
const PrintView        = lazy(() => import('./pages/PrintView.jsx'));
const Lexicon          = lazy(() => import('./pages/Lexicon.jsx'));
const Translate        = lazy(() => import('./pages/Translate.jsx'));
const Guide            = lazy(() => import('./pages/Guide.jsx'));
const Root             = lazy(() => import('./pages/Root.jsx'));
const Cheatsheet       = lazy(() => import('./pages/Cheatsheet.jsx'));
const GlyphEditor      = lazy(() => import('./pages/GlyphEditor.jsx'));
const MultiViewer      = lazy(() => import('./pages/MultiViewer.jsx'));
const Concordance      = lazy(() => import('./pages/Concordance.jsx'));
const Works            = lazy(() => import('./pages/Works.jsx'));
const Reader           = lazy(() => import('./pages/Reader.jsx'));
const AdminLogin       = lazy(() => import('./pages/AdminLogin.jsx'));
const BookManager      = lazy(() => import('./pages/BookManager.jsx'));
const Search           = lazy(() => import('./pages/Search.jsx'));
const StrongsOverrides = lazy(() => import('./pages/StrongsOverrides.jsx'));
const GlossStudio      = lazy(() => import('./pages/GlossStudio.jsx'));
const LexiconAdmin     = lazy(() => import('./pages/LexiconAdmin.jsx'));
const BooksAdmin       = lazy(() => import('./pages/BooksAdmin.jsx'));
const VersePage        = lazy(() => import('./pages/VersePage.jsx'));
const PreceptStudio    = lazy(() => import('./pages/PreceptStudio.jsx'));
const Models           = lazy(() => import('./pages/Models.jsx'));
const Progress         = lazy(() => import('./pages/Progress.jsx'));
const HolyLandMap      = lazy(() => import('./pages/HolyLandMap.jsx'));
const NationsGlobe     = lazy(() => import('./pages/NationsGlobe.jsx'));
const JerusalemView    = lazy(() => import('./pages/JerusalemView.jsx'));
const Prints           = lazy(() => import('./pages/Prints.jsx'));
const Statue           = lazy(() => import('./pages/Statue.jsx'));
const Temple           = lazy(() => import('./pages/Temple.jsx'));
const TempleIndex      = lazy(() => import('./pages/TempleIndex.jsx'));
const Ezekiel          = lazy(() => import('./pages/Ezekiel.jsx'));
const EzekielIndex     = lazy(() => import('./pages/EzekielIndex.jsx'));
const Tabernacle       = lazy(() => import('./pages/Tabernacle.jsx'));
const TabernacleIndex  = lazy(() => import('./pages/TabernacleIndex.jsx'));
const EzekielCity      = lazy(() => import('./pages/EzekielCity.jsx'));
const EzekielCityIndex = lazy(() => import('./pages/EzekielCityIndex.jsx'));
const RevelationCity   = lazy(() => import('./pages/RevelationCity.jsx'));
const RevelationCityIndex = lazy(() => import('./pages/RevelationCityIndex.jsx'));
const Passages         = lazy(() => import('./pages/Passages.jsx'));
const Passage          = lazy(() => import('./pages/Passage.jsx'));
const Names            = lazy(() => import('./pages/Names.jsx'));
const PaleoHebrewBible = lazy(() => import('./pages/PaleoHebrewBible.jsx'));
const NamePage         = lazy(() => import('./pages/NamePage.jsx'));

// Shown for the brief moment a lazy page chunk is downloading (near-instant
// on repeat visits/navigations once a chunk is cached). Deliberately quiet —
// no layout-shifting spinner — since most transitions are fast enough that
// this never becomes visible at all.
function RouteFallback() {
  return (
    <div style={{ minHeight: '40vh', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text3)', fontSize: 14 }}>
      Loading…
    </div>
  );
}

// 2026-08-15: fixes the "navigated to /parallel and got a blank page — a
// refresh fixes it, and it's not just Reader→Parallel" report. Root cause:
// every non-Landing page above is a React.lazy() dynamic import(), and
// NOTHING was catching what happens when one of those imports fails — which
// it reliably does for anyone with the app already open in a tab across a
// deploy. Each deploy's Vite build gives every chunk a NEW content hash
// (Parallel-B8sTx-9x.js today, something else next deploy); an already-open
// tab's JS still references the OLD hash, and the just-redeployed server no
// longer serves that exact filename — 404. React had no ErrorBoundary
// anywhere around <Suspense>/<Routes> to catch that, so it unmounted the
// whole tree: a blank page with the real error visible only in devtools.
// A plain refresh fetches the CURRENT index.html (current hashes), which is
// exactly why "if I refresh, it loads" — this makes that automatic instead
// of something a reader has to figure out. Limited to ONE silent auto-
// reload per tab session (sessionStorage flag) so a genuinely broken chunk
// (not just staleness) doesn't reload-loop forever; a second failure shows
// a real fallback with a manual retry.
// 2026-10-15 (fieldy: "this happens randomly from time to time, i can refresh
// and it will load properly"). Two holes in the version above:
//   1. The "already tried" flag was a plain '1' in sessionStorage that was never
//      cleared, so after ONE auto-reload a tab could never auto-recover again —
//      the next deploy that stranded that tab went straight to this screen.
//      Now it's a timestamp: auto-reload unless we already did so in the last
//      30 s (still stops a genuinely broken chunk from reload-looping).
//   2. Vite's CSS-preload failure ("Unable to preload CSS for …") didn't match
//      the regex, so it skipped the auto-reload entirely. Vite fires a
//      `vite:preloadError` event for exactly this; we handle it below.
// The server side of the fix (old builds' chunks stay downloadable after a
// deploy) is in entrypoint.sh + server.js's /assets archive fallback.
const CHUNK_ERROR_RE = /dynamically imported module|Importing a module script failed|ChunkLoadError|loading chunk|loading css chunk|Unable to preload CSS|Failed to fetch/i;
const CHUNK_RELOAD_KEY = 'bld-chunk-reload-at';
function reloadForStaleChunk() {
  let last = 0;
  try { last = Number(sessionStorage.getItem(CHUNK_RELOAD_KEY)) || 0; } catch { /* private mode */ }
  if (Date.now() - last < 30_000) return false;
  try { sessionStorage.setItem(CHUNK_RELOAD_KEY, String(Date.now())); } catch { /* non-fatal */ }
  window.location.reload();
  return true;
}
if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', (e) => {
    if (reloadForStaleChunk()) e.preventDefault();
  });
}
class ChunkErrorBoundary extends Component {
  constructor(props) { super(props); this.state = { failed: false }; }
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error) {
    if (CHUNK_ERROR_RE.test(error?.message || '')) reloadForStaleChunk();
    else console.error('[ChunkErrorBoundary] render error:', error);
  }
  render() {
    if (!this.state.failed) return this.props.children;
    // Only ever seen if the auto-reload above already fired once this
    // session (or this wasn't a chunk error at all) — the common case
    // never reaches this, it silently reloads instead.
    return (
      <div style={{ minHeight: '50vh', display: 'flex', flexDirection: 'column', alignItems: 'center',
                    justifyContent: 'center', gap: 14, color: 'var(--text2)', padding: 24, textAlign: 'center' }}>
        <div>Something didn’t load correctly.</div>
        <button
          onClick={() => window.location.reload()}
          style={{ padding: '9px 18px', borderRadius: 7, border: '1px solid var(--border2)',
                   background: 'var(--bg3)', color: 'var(--text)', cursor: 'pointer', font: 'inherit' }}
        >Reload</button>
      </div>
    );
  }
}

/**
 * URL mapping. The reader and lexicon are unified across all corpora —
 * Hebrew, Greek, Ge'ez share the same URLs and differ only by a `source` /
 * `lang` query param.
 *
 *   /             → bare visit (no query params) redirects to /landing.
 *                   With query params, same as before: Reader. source=hebrew
 *                   (default) → HebrewViewer; source=LXX | GNT | GEZ | LAT | GRC
 *                   → MultiViewer.
 *   /landing      → Landing
 *   /works        → Works Library (filterable list of all literary works)
 *   /parallel     → Parallel. Clean path form: /parallel/<bookSlug>/<chapter>
 *                   or /parallel/<bookSlug>/<chapter>-<verse> (e.g.
 *                   /parallel/deuteronomy/13-3), mirroring the reference
 *                   interlinear sites this view is modeled on. The bare
 *                   /parallel?book=&chapter=&verse= query form still works —
 *                   ParallelDispatcher redirects it to the new path — so
 *                   every existing bookmark/share link keeps landing on the
 *                   right page.
 *   /translate    → Translation Studio
 *   /guide        → Guide — what the app does and where
 *   /lexicon-page → Lexicon Explorer (multi-language: ?lang=hebrew|greek|geez)
 *   /roots, /root → Root explorer (Hebrew)
 *   /surfaces     → Surface explorer
 *   /cheatsheet   → BHS token cheatsheet
 *   /glyph-editor → User glyph editor
 *
 * Legacy aliases redirect to the unified URLs:
 *   /read?source=X  → /?source=X
 *   /lexicon-source?src=X → /lexicon-page?lang=<src→lang>
 */

// Root at `/` — a bare visit (no query params) lands on the Landing page.
// Any *meaningful* query params (deep links like /?source=lxx) still go
// straight to the reader, so existing shared links keep working.
//
// Tracking params (utm_*, fbclid, gclid, igshid, ...) are ignored when
// making this decision — an Instagram bio link like
// bldbible.com/?utm_source=ig&fbclid=... has no real reader params, but
// isn't "empty" either, so it was wrongly falling through to the reader
// instead of landing on /landing. fieldy, 2026-08-05.
const IGNORED_PARAM_PREFIXES = ['utm_'];
// 'script' added 2026-09-07: Reader.jsx persists its Hebrew/English script
// toggle into the URL on mount (?script=hebrew|english) even when the
// visited URL never had it, then this component's own effect (below) mirrors
// that mutated location.search straight into <link rel="canonical">. Every
// /bible verse URL server/prerender.js prerenders and sitemap-verses.xml
// submits has NO ?script= — englishVerseRoute's canonicalPath never includes
// it — so once React hydrated and added it, the post-hydration canonical
// silently disagreed with the URL Google actually crawled/queued from the
// sitemap (self-canonical minus the extra param it never had), which reads to
// Google's indexer as "this page declares a different canonical URL" for
// ~31,000 /bible verse pages. Ignoring it here keeps the hydrated canonical
// identical to prerender.js's, the same class of fix 'verse' already got for
// VERSE_AGNOSTIC_ROUTES below.
const IGNORED_PARAMS = new Set(['fbclid', 'gclid', 'gbraid', 'wbraid', 'igshid', 'ig_mid', 'mc_cid', 'mc_eid', 'ref', 'script', 'ed']);
function RootDispatcher() {
  const [sp] = useSearchParams();
  const meaningfulKeys = [...sp.keys()].filter(
    k => !IGNORED_PARAMS.has(k) && !IGNORED_PARAM_PREFIXES.some(p => k.startsWith(p))
  );
  if (meaningfulKeys.length === 0) return <Navigate to="/landing" replace />;
  return <ReaderDispatcher />;
}

// Picks the right viewer based on ?source param
function ReaderDispatcher() {
  const [sp] = useSearchParams();
  const source = (sp.get('source') || 'hebrew').toLowerCase();
  const hasDoc = !!sp.get('doc');
  // BHS and HEB both go to HebrewViewer. HEB ("Hebrew extra") used to fall through to
  // MultiViewer, which renders bare glyphs with "— not glossed —" because it never calls
  // /api/tokens. That was right when only BHS had tokens; since build-heb-index.mjs it is
  // not — tokens_nt carries Strong's for HEB across canon 1-66, so it belongs on the
  // token path with full word blocks, glosses and Strong's badges, sharing the same
  // lexicons as BHS. HebrewViewer forwards ?source= to apiTokens, which is what keeps the
  // two Hebrew editions apart now that BOTH have tokens for the same OT books.
  //
  // EXCEPTION — a `doc` param means this is a literary work from the Works Library
  // (e.g. a Dead Sea Scroll ingested as corpus='HEB'), not one of the 39 canonical OT
  // books. Those have no Strong's token stream at all (apiTokens needs a canonical
  // book_id and a tokens_bhs/tokens_nt row, neither of which exist for a scroll like
  // 1QS), so HebrewViewer can't render them — it silently fell back to book 1
  // (Genesis) instead of erroring. Doc-based HEB works need the same plain
  // chapter/verse text reader every other Works Library source (ENG, GEZ, ...)
  // already uses. fieldy, 2026-07-31: clicking a Dead Sea Scroll in the Works
  // Library landed on Genesis 1 instead of the scroll.
  if ((source === 'hebrew' || source === '' || source === 'bhs' || source === 'heb') && !hasDoc) {
    return <HebrewViewer />;
  }
  // LXX, GNT, GEZ, LAT, GRC, SYR, and now HEB-with-doc — text-only sources
  // with no token stream.
  return <MultiViewer />;
}

// Redirect /read?source=X → /?source=X
function ReadRedirect() {
  const [sp] = useSearchParams();
  return <Navigate to={`/?${sp.toString()}`} replace />;
}

// Redirect /lexicon-source?src=X → /lexicon-page?lang=Y
function LexiconSourceRedirect() {
  const [sp] = useSearchParams();
  const src = (sp.get('src') || '').toUpperCase();
  const lang = (src === 'GEZ') ? 'geez'
             : (src === 'LXX' || src === 'GNT') ? 'greek'
             : 'hebrew';
  const out = new URLSearchParams({ lang });
  if (sp.get('word')) out.set('q', sp.get('word'));
  return <Navigate to={`/lexicon-page?${out.toString()}`} replace />;
}

// 2026-08-18: /parallel/deuteronomy/13-3 replaces /parallel?book=deuteronomy&
// chapter=13&verse=3 as the URL Parallel.jsx itself now writes to the address
// bar (see that file's own "URL sync" effect) — same reasoning as VersePage's
// /genesis/1/1. Every EXISTING link/bookmark still uses the old query form
// though, so `/parallel` can't just always render <Parallel/> directly
// anymore: if book/chapter/verse legacy params are present, redirect to the
// equivalent new path. `?book=` is passed through UNRESOLVED (numeric id or
// slug, whichever the old link happened to carry) — no need to resolve it
// here, since Parallel.jsx's own mount-time logic already accepts either
// form in this exact path position (see its initialBookRef/bookIsSlug
// handling) and self-corrects the address bar to the real slug once its
// book list loads, same as it always has. A genuinely bare /parallel visit
// (no legacy params, or only ?lang=) renders Parallel directly, unchanged.
// Any OTHER query params (utm_*, etc.) are carried through onto the new URL
// rather than dropped.
function ParallelDispatcher() {
  const [sp] = useSearchParams();
  const hasLegacyLoc = sp.has('book') || sp.has('chapter') || sp.has('verse');
  if (!hasLegacyLoc) return <Parallel />;
  const bookParam = sp.get('book') || '1';
  const chapterParam = sp.get('chapter') || '1';
  const verseParam = sp.get('verse');
  const path = `/parallel/${bookParam}/${chapterParam}${verseParam ? `-${verseParam}` : ''}`;
  const rest = new URLSearchParams(sp);
  rest.delete('book'); rest.delete('chapter'); rest.delete('verse');
  const qs = rest.toString();
  return <Navigate to={qs ? `${path}?${qs}` : path} replace />;
}

// Keeps <link rel="canonical"> (see index.html) pointed at the CURRENT
// route on every navigation. The SPA shell only ships one static index.html
// (no SSR), so without this every route would share whatever canonical URL
// happened to be hardcoded in the HTML — telling search engines that pages
// like /works or /translate are really just /landing, and should be dropped
// from the index in its favor. Self-referencing instead keeps every real
// page indexable on its own URL. Tracking params (utm_*, fbclid, ...) are
// stripped so a shared link with tracking junk on it doesn't get treated as
// a distinct canonical URL from the clean version.
// /parallel and /translate render the SAME chapter content regardless of
// ?verse= — it only scrolls-to/highlights a verse already on the page (see
// server/prerender.js's englishChapterRoute, which reads only book+chapter
// for these routes and produces byte-for-byte the same snapshot for any
// verse). Stripped here too, not just server-side: this effect runs after
// React mounts and OVERWRITES whatever canonical prerender.js already set,
// so without this a crawler that executes JS would see the self-referencing
// (verse-included) canonical again, undoing that consolidation. 2026-08-15:
// a `site:bldbible.com john 6 15` search was surfacing inconsistent titles
// because Google had indexed several ?verse=N variants of the same page as
// distinct near-duplicate URLs.
//
// 2026-08-15 (later): '/bible' removed from this set. server/prerender.js's
// englishVerseRoute now gives a real ?verse= on /bible its OWN
// self-referencing canonical — that verse's actual translation text plus
// its own Hebrew tokens, genuinely different content per verse, not a
// scroll-to on the same chapter body. Stripping `verse` here would silently
// contradict what the crawler snapshot just served for that exact URL,
// which is the same prerendered-vs-hydrated mismatch this component exists
// to prevent — just in the opposite direction.
// 2026-09-07: retired both remaining entries — stale since the phase-2
// indexability work (2026-08-16) gave /parallel and /translate genuine
// self-referencing per-verse canonicals in server/prerender.js
// (parallelVerseRoute/translateVerseRoute), the exact same reason '/bible'
// was already removed from this set on 2026-08-15 (see the comment block
// above). Leaving them in meant this effect kept stripping `verse` from the
// hydrated canonical AFTER prerender.js had already served a real,
// verse-specific canonical for the same URL — a prerendered-vs-hydrated
// mismatch, same bug class, just the /bible fix never got mirrored here.
// Confirmed live for /translate: a fresh /translate?book=1&chapter=1&verse=1
// hydrated to a canonical of .../translate?book=genesis&chapter=1 (verse
// gone, book rewritten to a slug prerender.js's validBook() doesn't even
// accept) — a textbook "page declares a different canonical URL" signal to
// Google. /parallel's own entry was already unreachable in practice (its
// page immediately rewrites location.pathname itself, see Parallel.jsx's
// "URL sync" effect and server/prerender.js's parallelVerseRoute/
// parallelChapterRoute, which now declare that same clean-path URL as their
// own canonical) but is removed too since the Set is dead now either way.
const VERSE_AGNOSTIC_ROUTES = new Set();
function SelfCanonical() {
  const location = useLocation();
  useEffect(() => {
    const link = document.getElementById('canonical-link');
    if (!link) return;
    const params = new URLSearchParams(location.search);
    for (const key of [...params.keys()]) {
      // 'ref' is a tracking/referrer param everywhere EXCEPT /passage, where
      // ?ref= IS the page (an ad-hoc passage: /passage?ref=Genesis 49:8–12).
      if (key === 'ref' && location.pathname === '/passage') continue;
      if (key.startsWith('utm_') || IGNORED_PARAMS.has(key)) params.delete(key);
    }
    if (VERSE_AGNOSTIC_ROUTES.has(location.pathname)) params.delete('verse');
    const qs = params.toString();
    link.href = `${window.location.origin}${location.pathname}${qs ? '?' + qs : ''}`;
  }, [location.pathname, location.search]);
  return null;
}

export default function App() {
  return (
    <ToastProvider>
      <SelfCanonical />
      <ChunkErrorBoundary>
      <Suspense fallback={<RouteFallback />}>
      <Routes>
        <Route path="/"               element={<RootDispatcher />} />
        <Route path="/landing"        element={<Landing />} />
        <Route path="/admin-login"    element={<AdminLogin />} />
        <Route path="/book-manager"   element={<BookManager />} />
        <Route path="/works"          element={<Works />} />
        <Route path="/models"         element={<Models kind="story" />} />
        <Route path="/maps"           element={<Models kind="map" />} />
        <Route path="/progress"       element={<Progress />} />
        <Route path="/models/holy-land" element={<HolyLandMap />} />
        <Route path="/models/nations" element={<NationsGlobe />} />
        <Route path="/models/toward-jerusalem" element={<JerusalemView />} />
        <Route path="/models/prints"  element={<Prints />} />
        <Route path="/models/statue"  element={<Statue />} />
        <Route path="/models/temple"  element={<TempleIndex />} />
        <Route path="/models/temple/:story" element={<Temple />} />
        <Route path="/models/ezekiel"  element={<EzekielIndex />} />
        <Route path="/models/ezekiel/:story" element={<Ezekiel />} />
        <Route path="/models/tabernacle"  element={<TabernacleIndex />} />
        <Route path="/models/tabernacle/:story" element={<Tabernacle />} />
        <Route path="/models/ezekiel-city"  element={<EzekielCityIndex />} />
        <Route path="/models/ezekiel-city/:story" element={<EzekielCity />} />
        <Route path="/models/revelation-city"  element={<RevelationCityIndex />} />
        <Route path="/models/revelation-city/:story" element={<RevelationCity />} />
        <Route path="/precepts"       element={<PreceptStudio />} />
        <Route path="/passages"       element={<Passages />} />
        <Route path="/passage"        element={<Passage />} />
        <Route path="/passage/:slug"  element={<Passage />} />
        <Route path="/names"          element={<Names />} />
        <Route path="/name/:slug"     element={<NamePage />} />
        <Route path="/parallel"       element={<ParallelDispatcher />} />
        {/* Clean path form — /parallel/deuteronomy/13-3 (or /parallel/deuteronomy/13
            for a bare chapter, no verse). Ranks above the generic
            /:bookSlug/:chapter/:verse catch-all below since "parallel" is a
            literal first segment there, not a dynamic one — react-router
            ranks static segments over dynamic, so there's no ordering
            requirement here, but both are kept together for readability. */}
        <Route path="/parallel/:bookSlug/:chapterVerse" element={<Parallel />} />
        <Route path="/parallel/:bookSlug" element={<Parallel />} />
        <Route path="/bible"          element={<Reader />} />
        <Route path="/print"          element={<PrintView />} />
        <Route path="/lexicon-page"   element={<Lexicon />} />
        <Route path="/lexicon"        element={<Lexicon />} />
        <Route path="/translate"      element={<Translate />} />
        <Route path="/guide"          element={<Guide />} />
        <Route path="/paleo-hebrew-bible" element={<PaleoHebrewBible />} />
        <Route path="/search"         element={<Search />} />
        <Route path="/roots"          element={<Root />} />
        <Route path="/root"           element={<Root />} />
        <Route path="/surfaces"       element={<Root mode="surface" />} />
        <Route path="/concordance"   element={<Concordance />} />
        <Route path="/cheatsheet"     element={<Cheatsheet />} />
        <Route path="/glyph-editor"   element={<GlyphEditor />} />
        <Route path="/admin/strongs-overrides" element={<StrongsOverrides />} />
        <Route path="/gloss-studio"   element={<GlossStudio />} />
        <Route path="/admin/lexicon"  element={<LexiconAdmin />} />
        <Route path="/admin/books"    element={<BooksAdmin />} />
        <Route path="/read"           element={<ReadRedirect />} />
        <Route path="/lexicon-source" element={<LexiconSourceRedirect />} />
        {/* Clean per-verse URL — /genesis/1/1 — exposing the verse-level content
            that server/prerender.js's englishVerseRoute already builds for /bible?
            verse= links, as a real navigable page (see VersePage.jsx). Three path
            segments never collide with any of the single/double-segment named
            routes above, so this is safe to keep last, right before the catch-all. */}
        <Route path="/:bookSlug/:chapter/:verse" element={<VersePage />} />
        <Route path="*" element={<Navigate to="/landing" replace />} />
      </Routes>
      </Suspense>
      </ChunkErrorBoundary>
    </ToastProvider>
  );
}
