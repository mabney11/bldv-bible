#!/usr/bin/env python3
"""
export-corpus-books.py - the BLD Bible corpus as printable books (PDF, ready for a print-on-demand hardcopy).

  translit  - "Paleo Hebrew Transliteration": every verse's Hebrew-tab line (BaRaashayath YaBaraa Alahayam ...)
  paleo     - "Paleo Hebrew": every verse's Paleo-tab line, the letters alone, right to left
  lexicon   - "Lexicon": every root the Root Explorer lists, Paleo-alphabetical - root, transliteration, Strong's
              number, your gloss, built from, first usage, and the other numbers spelled with the same letters.
              Made fresh from the live lexicon each time, so it grows as the lexicons grow.
  all       - all three

Colour by default (the site's own morpheme colours, its light-paper palette); --ink black for a black-ink edition.
Each book is ONE master PDF: title page, contents, every book of the reader in reading order, bookmarks.

Data comes from the running server's API (nothing on the server is changed):
  - the two reading lines come from src/lib/verseLines.js (the code the Detailed Verse page draws with),
    run by scripts/books/extract-corpus-lines.mjs, which this script bundles with esbuild and runs with node;
  - the lexicon from /api/root-explorer/list, /api/root-explorer/root and /api/strongs/:sn.

Usage (on the machine where the app runs, with the server up):
    py -3.12 export-corpus-books.py all
    py -3.12 export-corpus-books.py translit --ink black
    py -3.12 export-corpus-books.py lexicon --base-url https://www.bldbible.com
    py -3.12 export-corpus-books.py paleo --books 1,2,40      # a test with a few books
    py -3.12 export-corpus-books.py paleo --reuse-lines        # reuse the last extraction

Needs: python - reportlab, fonttools, pypdf (py -3.12 -m pip install reportlab fonttools pypdf); node (the repo's own).
Output: books/  (PDFs at the top, working files in books/.build - not committed).
"""
import argparse, html, json, os, re, subprocess, sys, time, urllib.request, urllib.parse, urllib.error
from concurrent.futures import ThreadPoolExecutor
from datetime import date

from reportlab.lib.units import inch
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.enums import TA_CENTER, TA_JUSTIFY, TA_LEFT
from reportlab.platypus import (BaseDocTemplate, PageTemplate, Frame, Paragraph, Spacer, PageBreak,
                                Flowable, CondPageBreak, KeepTogether)
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont

HERE = os.path.dirname(os.path.abspath(__file__))
# On the server (admin dashboard -> Books, 2026-12-12) the script lives in /app/bookexport with its assets beside it and writes to
# the data volume: BOOKS_ASSET_DIR (fonts, morphColors.css, the pre-bundled extractor) and BOOKS_OUT_DIR. Locally both default here.
ASSETS = os.environ.get('BOOKS_ASSET_DIR') or HERE
OUT_DIR = os.environ.get('BOOKS_OUT_DIR') or os.path.join(HERE, 'books')
sys.path.insert(0, os.path.join(ASSETS, 'scripts', 'books'))
from book_glosses import BookGlosses   # the printed lexicon's fill for entries without his gloss (server/book-glosses.json)
BUILD = os.path.join(OUT_DIR, '.build')
FONT_DIR = os.path.join(OUT_DIR, '.fonts')

TRIM = {"5.5x8.5": (5.5, 8.5), "6x9": (6.0, 9.0), "7x10": (7.0, 10.0), "8x10": (8.0, 10.0),
        "8.5x11": (8.5, 11.0), "letter": (8.5, 11.0)}
GOLD = '#8a6a1f'     # verse numbers, chapter numbers, Strong's numbers (export-bible-pdf.py's ink-gold)
MARK_GREY = '#6b6257'
VOLUME_PRESETS = {
    # IngramSpark (fieldy 2026-12-11): Standard Color on 50# white takes up to 1,200 pages, so three volumes, the same split for
    # both books. Measured from the 2026-12-11 masters: translit ~926 / ~968 / ~915, Paleo ~1,126 / ~1,150 / ~1,092 (+ front matter).
    'ingram3': '1,20,202',      # Genesis–Odes of Solomon / Proverbs–Secret Book of John / Pistis Sophia I–Antiquities
    'reader4': '1,81,40,220',   # Lulu (800 pages): Genesis–Nehemiah / 1 Esdras–Odes / Matthew–Jewish War / Antiquities
    # the registered IngramSpark set (fieldy 2026-12-12, books/ingramspark-covers/_ingramspark-metadata.md): four volumes
    'ingram4': '1,11,136,217',  # Genesis–2 Samuel / 1 Kings–1 Enoch / 2 Enoch–Story of Melchizedek / Josephus
}

# ---------------------------------------------------------------------------- the printed editions (title page, copyright page)
# Matches the covers and the IngramSpark title records. A volume is found by its kind and the canon id of its first book; a
# split that is not the registered one gets no ISBN line and a range made from its first and last book.
SERIES_TITLE = ['BLOODLINE', 'DESCENDANT', 'BIBLE']
EDITION_NAME = {'paleo': '(Paleo)', 'translit': '(Transliterations)', 'lexicon': '(Lexicon)'}
EDITION_TAGLINE = {'lexicon': 'A Lexicon of the Biblical Paleo-Hebrew Roots'}
AUTHOR = 'MaAratz Alachazayanadar Yahawaban'
AUTHOR_PALEO = '𐤌𐤀𐤓𐤑 𐤀𐤋𐤇𐤆𐤉𐤍𐤃𐤓 𐤉𐤄𐤅𐤁𐤍'
PUBLISHER = 'MaAratz'
SITE = 'BLDBIBLE.COM'          # fieldy 2026-12-14: every reference to the site in the books in capitals
EDITION_YEAR = 2026
VOLUME_RANGE = {1: 'Genesis – 2 Samuel', 11: '1 Kings – 1 Enoch', 136: '2 Enoch – Story of Melchizedek',
                217: 'Josephus: Life – Antiquities'}
ISBN = {
    ('paleo', 1): '979-8-9833051-0-6', ('paleo', 11): '979-8-9833051-1-3',
    ('paleo', 136): '979-8-9833051-2-0', ('paleo', 217): '979-8-9833051-3-7',
    ('translit', 1): '979-8-9833051-4-4', ('translit', 11): '979-8-9833051-5-1',
    ('translit', 136): '979-8-9833051-6-8', ('translit', 217): '979-8-9833051-7-5',
    ('lexicon', 0): '979-8-9833051-8-2',
}
ROMAN_UP = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X']
EDITION = {}          # the volume being set: label ('Volume I'), range, first id, all = [(label, range, first id)] of the set
PALEO_NAMES = [('𐤀', 'Alap'), ('𐤁', 'Bayath'), ('𐤂', 'Gamal'), ('𐤃', 'Dalath'), ('𐤄', 'Hay'), ('𐤅', 'Waw'),
               ('𐤆', 'Zayan'), ('𐤇', 'Chayath'), ('𐤈', 'Tayath'), ('𐤉', 'Yad'), ('𐤊', 'Kap'), ('𐤋', 'Lamad'),
               ('𐤌', 'Mayam'), ('𐤍', 'Nawan'), ('𐤎', 'Samak'), ('𐤏', 'Iyan'), ('𐤐', 'Pah'), ('𐤑', 'Tzaday'),
               ('𐤒', 'Qap'), ('𐤓', 'Rash'), ('𐤔', 'Shayan'), ('𐤕', 'Thaw')]     # src/lib/tokenLabels.js TRANSLIT_DATA
PALEO_SOUND = {'𐤀': ('a', 'a'), '𐤁': ('ba', 'b'), '𐤂': ('ga', 'g'), '𐤃': ('da', 'd'), '𐤄': ('ha', 'h'), '𐤅': ('wa', 'w'),
               '𐤆': ('za', 'z'), '𐤇': ('cha', 'ch'), '𐤈': ('ta', 't'), '𐤉': ('ya', 'y'), '𐤊': ('ka', 'k'), '𐤋': ('la', 'l'),
               '𐤌': ('ma', 'm'), '𐤍': ('na', 'n'), '𐤎': ('sa', 's'), '𐤏': ('i', 'i'), '𐤐': ('pa', 'p'), '𐤑': ('tza', 'tz'),
               '𐤒': ('qa', 'q'), '𐤓': ('ra', 'r'), '𐤔': ('sha', 'sh'), '𐤕': ('tha', 'th')}   # server.js CHAR_MAP
VOLUME_STARTS = '1,81,40,220'   # Genesis, 1 Esdras, Matthew, Antiquities (reader order) — measured 2026-12-11: translit ~773/~792/767/480 pages (Lulu caps at 800)
VOLUME_LINE = ''      # 'Volume 2 of 4 · Joshua – Odes' on a volume's title page
PALEO_SCALE, PALEO_LEADING = 1.45, 1.75   # Paleo glyph size (x body size) and line spacing (x glyph size); --paleo-scale / --paleo-leading
TITLE = {
    'translit': 'Paleo Hebrew Transliteration',
    'paleo': 'Paleo Hebrew',
    'lexicon': 'Lexicon',
}
FILE = {
    'translit': 'BLD-Bible-Paleo-Hebrew-Transliteration',
    'paleo': 'BLD-Bible-Paleo-Hebrew',
    'lexicon': 'BLD-Bible-Lexicon',
}


def log(*a):
    print(*a, flush=True)   # Git Bash block-buffers stdout otherwise


# ---------------------------------------------------------------------------- fonts
def _woff_to_ttf(src, dst):
    from fontTools.ttLib import TTFont as FT
    if os.path.exists(dst) and os.path.getmtime(dst) >= os.path.getmtime(src):
        return dst
    f = FT(src)
    f.flavor = None
    f.save(dst)
    return dst


def _paleo_print_font():
    """BLD Paleo (the site's font) + the Hebrew marks it lacks (maqaf, sof pasuq, paseq, geresh, gershayim), drawn
    into a print copy so the PDF carries the real characters (copy/paste gives the marks, nothing is converted)."""
    from fontTools.ttLib import TTFont as FT
    from fontTools.pens.ttGlyphPen import TTGlyphPen
    ttf = os.path.join(ASSETS, 'public', 'fonts', 'BLDPaleo-Regular.ttf')
    woff2 = os.path.join(ASSETS, 'public', 'fonts', 'BLDPaleo-Regular.woff2')
    if not os.path.exists(ttf) or (os.path.exists(woff2) and os.path.getmtime(woff2) > os.path.getmtime(ttf) + 5):
        if not os.access(os.path.dirname(ttf), os.W_OK):
            ttf = os.path.join(FONT_DIR, 'BLDPaleo-Regular.ttf')
        try:
            _woff_to_ttf(woff2, ttf)   # the web font changed (build-paleo-font.py) - needs brotli
        except Exception as e:
            if not os.path.exists(ttf):
                sys.exit(f'BLD Paleo: no TTF and the woff2 cannot be read ({e}); pip install brotli')
            log(f'  ! BLDPaleo-Regular.woff2 is newer than the .ttf and could not be converted ({e}) - using the .ttf')
    out = os.path.join(FONT_DIR, 'BLDPaleo-Print-2.ttf')   # -2: maqaf centred (2026-12-11); a new name so the old cached font is not reused
    if os.path.exists(out) and os.path.getmtime(out) >= os.path.getmtime(ttf):
        return out
    f = FT(ttf)
    glyf, hmtx = f['glyf'], f['hmtx']

    def rects(*rs):
        pen = TTGlyphPen(None)
        for x0, y0, x1, y1 in rs:      # clockwise (TrueType outer contour)
            pen.moveTo((x0, y0)); pen.lineTo((x0, y1)); pen.lineTo((x1, y1)); pen.lineTo((x1, y0)); pen.closePath()
        return pen.glyph()

    def poly(*pts_list):
        pen = TTGlyphPen(None)
        for pts in pts_list:
            pen.moveTo(pts[0])
            for p in pts[1:]:
                pen.lineTo(p)
            pen.closePath()
        return pen.glyph()

    W = 86   # the font's stroke weight
    marks = {
        0x05BE: ('maqaf', rects((90, 360 - W // 2, 470, 360 + W // 2)), 560),          # bar at the letters' middle, room both sides
        0x05C3: ('sofpasuq', rects((60, 40, 60 + 120, 160), (60, 400, 60 + 120, 520)), 240),   # two dots
        0x05C0: ('paseq', rects((60, -60, 60 + W, 760)), 210),
        0x05F3: ('geresh', poly([(70, 470), (170, 720), (250, 720), (150, 470)]), 290),
        0x05F4: ('gershayim', poly([(40, 470), (140, 720), (220, 720), (120, 470)],
                                   [(200, 470), (300, 720), (380, 720), (280, 470)]), 420),
    }
    order = f.getGlyphOrder()
    for cp, (name, g, adv) in marks.items():
        if name not in order:
            order.append(name)
        glyf[name] = g
        g.recalcBounds(glyf)
        hmtx[name] = (adv, g.xMin if hasattr(g, 'xMin') else 0)
    f.setGlyphOrder(order)
    f['maxp'].numGlyphs = len(order)
    for t in f['cmap'].tables:
        if t.isUnicode():
            for cp, (name, _, _) in marks.items():
                t.cmap[cp] = name
    f['hhea'].numberOfHMetrics = len(order)
    os.makedirs(FONT_DIR, exist_ok=True)
    f.save(out)
    return out


def register_fonts():
    os.makedirs(FONT_DIR, exist_ok=True)
    fs = os.path.join(ASSETS, 'node_modules', '@fontsource', 'alegreya', 'files')
    faces = {'Text': '400-normal', 'Text-It': '400-italic', 'Text-Bd': '700-normal', 'Text-BdIt': '700-italic'}
    for name, face in faces.items():
        src = os.path.join(fs, f'alegreya-latin-{face}.woff')
        if not os.path.exists(src):
            sys.exit(f'missing {src} - run npm ci in the repo')
        pdfmetrics.registerFont(TTFont(name, _woff_to_ttf(src, os.path.join(FONT_DIR, f'Alegreya-{face}.ttf'))))
    from reportlab.pdfbase.pdfmetrics import registerFontFamily
    registerFontFamily('Text', normal='Text', italic='Text-It', bold='Text-Bd', boldItalic='Text-BdIt')
    pdfmetrics.registerFont(TTFont('Paleo', _paleo_print_font()))


PALEO_RE = re.compile('[\U00010900-\U0001091F־׀׃׳״]+')
PALEO_LETTERS = re.compile('[\U00010900-\U0001091F]')


def paleo_word(word, size):
    """A Paleo word for a Paragraph: drawn right to left; a hyphen or other non-Paleo mark in it ('𐤀𐤁-𐤉𐤃𐤏') in the
    text font."""
    vis = (word or '')[::-1]
    out = []
    for m in re.finditer('([\U00010900-\U0001091F\u05BE\u05C0\u05C3]+)|([^\U00010900-\U0001091F\u05BE\u05C0\u05C3]+)', vis):
        if m.group(1):
            out.append(f'<font name="Paleo" size="{size:.1f}">{html.escape(m.group(1), quote=False)}</font>')
        else:
            out.append(f'<font size="{size * 0.8:.1f}">{html.escape(m.group(2), quote=False)}</font>')
    return ''.join(out)


def mixed(text, size=None):
    """Escape text for a Paragraph; Paleo letters (and Hebrew marks) go in the Paleo font, a Paleo run drawn
    right to left (reversed - reportlab sets glyphs left to right)."""
    out, last = [], 0
    for m in PALEO_RE.finditer(text or ''):
        out.append(html.escape(text[last:m.start()], quote=False))
        run = m.group(0)
        sz = f' size="{size}"' if size else ''
        out.append(f'<font name="Paleo"{sz}>{html.escape(run[::-1], quote=False)}</font>')
        last = m.end()
    out.append(html.escape((text or '')[last:], quote=False))
    return ''.join(out)


# ---------------------------------------------------------------------------- colours
def load_colours(ink):
    """The site's morpheme colours for paper: html[data-theme="light"] rules of src/lib/morphColors.css."""
    if ink == 'black':
        return lambda css: '#000000'
    css = open(os.path.join(ASSETS, 'src', 'lib', 'morphColors.css'), encoding='utf-8').read()
    light = {}
    for sel, body in re.findall(r'html\[data-theme="light"\]\s*([^{]+)\{([^}]*)\}', css):
        m = re.search(r'--mc:\s*(#[0-9a-fA-F]{3,6})', body)
        if not m:
            continue
        for s in sel.split(','):
            mm = re.search(r'\.([\w-]+)\s*$', s.strip())
            if mm:
                light[mm.group(1)] = m.group(1)
    root = light.get('root', '#1a1612')
    divine = light.get('divine-title', '#775500')

    def colour(cls):
        parts = (cls or '').split()
        if 'divine-title' in parts:
            return divine
        c = parts[0] if parts else 'root'
        if c in ('mark', 'punct-mark', 'maqaf'):
            return MARK_GREY
        return light.get(c, root)
    return colour


# ---------------------------------------------------------------------------- http
_warned_429 = False


def get_json(base, path, tries=4):
    """GET JSON. A 429 (the server's rate limit) is waited out, never a failure; ADMIN_KEY (env) is sent as x-admin-key
    (the owner is not rate limited, nor is a run on the server's own machine)."""
    global _warned_429
    url = base.rstrip('/') + path
    headers = {'User-Agent': 'bld-books'}
    if os.environ.get('ADMIN_KEY'):
        headers['x-admin-key'] = os.environ['ADMIN_KEY']
    i = 0
    while True:
        i += 1
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=120) as r:
                return json.loads(r.read().decode('utf-8'))
        except urllib.error.HTTPError as e:
            if e.code in (404, 410):
                return None
            if e.code == 429:
                if not _warned_429:
                    _warned_429 = True
                    log('  rate limited by the server - waiting it out (restart the server to read at full speed)')
                time.sleep(max(1, int(e.headers.get('Retry-After') or 10)))
                i -= 1
                continue
            if i >= tries:
                raise
        except Exception:
            if i >= tries:
                raise
        time.sleep(0.8 * i)


# ---------------------------------------------------------------------------- extraction (node)
def extract_lines(base, books, jobs):
    """Bundle scripts/books/extract-corpus-lines.mjs (it imports .jsx) and run it."""
    os.makedirs(BUILD, exist_ok=True)
    bundle = os.path.join(BUILD, 'extract-corpus-lines.bundle.mjs')
    entry = os.path.join(ASSETS, 'scripts', 'books', 'extract-corpus-lines.mjs')
    prebuilt = os.path.join(ASSETS, 'scripts', 'books', 'extract-corpus-lines.bundle.mjs')   # made at image build (no esbuild on the box)
    if os.path.exists(prebuilt) and not os.path.exists(entry):
        bundle = prebuilt
    else:
        js = ("require('esbuild').buildSync({entryPoints:[%s],bundle:true,platform:'node',format:'esm',"
              "outfile:%s,loader:{'.css':'empty','.jsx':'jsx'},jsx:'automatic',logLevel:'warning'})"
              % (json.dumps(entry), json.dumps(bundle)))
        subprocess.run(['node', '-e', js], cwd=ASSETS, check=True)
    out = os.path.join(BUILD, 'corpus-lines.jsonl')
    cmd = ['node', bundle, '--base', base, '--out', out, '--jobs', str(jobs)]
    if books:
        cmd += ['--books', books]
    subprocess.run(cmd, cwd=ASSETS, check=True)
    return out


def read_lines(path):
    books, cur = [], None
    with open(path, encoding='utf-8') as f:
        for line in f:
            o = json.loads(line)
            if 'book' in o:
                cur = {'id': o['book'], 'name': o['name'], 'chapters': []}
                books.append(cur)
            else:
                cur['chapters'].append((o['c'], o['v']))
    return books


def trim_size(trim):
    """'6x9', 'letter' or any 'WxH' in inches ('6.14x9.21')."""
    if trim in TRIM:
        return TRIM[trim]
    m = re.fullmatch(r'\s*(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)\s*', str(trim))
    if not m:
        raise SystemExit(f'--trim: {trim!r} is not a size (use 6x9, letter or WxH in inches)')
    return float(m.group(1)), float(m.group(2))


def chapter_name(name):
    return 'Psalm' if name == 'Psalms' else name   # "Psalm 23", the book "Psalms" (site rule, lib/bookName.js)


# ---------------------------------------------------------------------------- page geometry
class Geometry:
    def __init__(self, trim, inside, outside, top, bottom):
        w, h = trim_size(trim)
        self.W, self.H = w * inch, h * inch
        self.inside, self.outside = inside * inch, outside * inch
        self.top, self.bottom = top * inch, bottom * inch

    def frame_x(self, page):        # recto (odd) pages bind on the left
        return self.inside if page % 2 == 1 else self.outside

    @property
    def text_w(self):
        return self.W - self.inside - self.outside

    @property
    def text_h(self):
        return self.H - self.top - self.bottom


class BookDoc(BaseDocTemplate):
    """One reader book (or the lexicon) set as part of a larger volume: its pages are numbered from `first_page`,
    the running head is `head`, and every flowable with `_outline` is recorded with its page (for bookmarks)."""

    def __init__(self, path, geo, head, first_page, columns=1, head_fn=None, **kw):
        self.geo, self.head, self.first_page, self.head_fn = geo, head, first_page, head_fn
        self.marks = []
        self.page_entries = {}
        self.chaps = []          # (chapter, folio) as each chapter heading is placed
        self.page_first = {}     # folio -> 'chapter' | 'title' | 'text': what the page opens with
        super().__init__(path, pagesize=(geo.W, geo.H), leftMargin=0, rightMargin=0, topMargin=0, bottomMargin=0,
                         title=kw.pop('title', head), author=f'MaAratz - {SITE}', **kw)
        tpls = []
        for parity in ('odd', 'even'):
            x0 = geo.inside if parity == 'odd' else geo.outside
            if columns == 1:
                frames = [Frame(x0, geo.bottom, geo.text_w, geo.text_h, 0, 0, 0, 0, id=parity)]
            else:
                gap = 0.22 * inch
                cw = (geo.text_w - gap) / 2
                frames = [Frame(x0, geo.bottom, cw, geo.text_h, 0, 0, 0, 0, id=parity + '1'),
                          Frame(x0 + cw + gap, geo.bottom, cw, geo.text_h, 0, 0, 0, 0, id=parity + '2')]
            tpls.append(PageTemplate(id=parity, frames=frames, onPageEnd=self._decorate))
        if first_page % 2 == 0:
            tpls.reverse()           # the first template is the first page's
        self.addPageTemplates(tpls)

    def folio(self):
        return self.first_page + self.page - 1

    def handle_pageEnd(self):
        # recto/verso by the page's number in the whole volume: the next page's template is chosen here
        self.handle_nextPageTemplate('odd' if (self.folio() + 1) % 2 == 1 else 'even')
        super().handle_pageEnd()

    def _decorate(self, canv, doc):
        n = self.folio()
        canv.saveState()
        canv.setFillColor('#6b6257')
        canv.setFont('Text', 8)
        y = self.geo.H - self.geo.top + 0.22 * inch
        x_left, x_right = self.geo.frame_x(n), self.geo.frame_x(n) + self.geo.text_w
        head = self.head_fn(self, n) if self.head_fn else self.reader_head(n)
        if head:
            canv.drawCentredString((x_left + x_right) / 2, y, head)
        canv.drawCentredString((x_left + x_right) / 2, self.geo.bottom - 0.3 * inch, str(n))
        canv.restoreState()

    def reader_head(self, n):
        """'Genesis 3' or 'Genesis 3–5': the chapters this page holds. Nothing on the page that opens the book."""
        if any(lvl == 0 and pg == n for (lvl, _t), pg in self.marks):
            return ''
        here = [c for c, pg in self.chaps if pg == n]
        before = [c for c, pg in self.chaps if pg < n]
        if not here and not before:
            return self.head
        first = before[-1] if (before and (not here or self.page_first.get(n) == 'text')) else here[0]
        last = here[-1] if here else first
        if first == last:
            return f'{chapter_name(self.head)} {first}'
        return f'{self.head} {first}–{last}'

    def afterFlowable(self, fl):
        n = self.folio()
        ch = getattr(fl, '_chap', None)
        if ch is not None:
            self.chaps.append((ch, n))
        if n not in self.page_first and not isinstance(fl, (Spacer, CondPageBreak)):
            self.page_first[n] = 'chapter' if ch is not None else (
                'title' if (getattr(fl, '_outline', None) or (9,))[0] == 0 else 'text')
        o = getattr(fl, '_outline', None)
        if o:
            self.marks.append((o, self.folio()))
        e = getattr(fl, '_entry', None)
        if e:
            pe = self.page_entries.setdefault(self.folio(), [e, e])
            pe[1] = e


class LazyPara(Flowable):
    """A Paragraph made only when it is placed - a whole corpus of parsed paragraphs would not fit in memory."""

    def __init__(self, text, style):
        super().__init__()
        self.text, self.style, self._p = text, style, None

    def _para(self):
        if self._p is None:
            self._p = Paragraph(self.text, self.style)
        return self._p

    def wrap(self, aw, ah):
        return self._para().wrap(aw, ah)

    def split(self, aw, ah):
        return self._para().split(aw, ah)

    def drawOn(self, canv, x, y, _sW=0):
        return self._para().drawOn(canv, x, y, _sW)

    def getSpaceBefore(self):
        return self.style.spaceBefore

    def getSpaceAfter(self):
        return self.style.spaceAfter


def outlined(fl, title, level):
    fl._outline = (level, title)
    return fl


def chaptered(fl, ch):
    fl._chap = ch           # the running head names the chapters a page holds
    return fl


_PUNCT_RANK = {',': 1, ':': 2, ';': 2, '.': 3}


def clean_punct(after):
    """A word's trailing marks as printed: a run of , . ; : (',,' '.,' ',.' ',:') keeps its strongest mark once, and a comma
    after a closing quote that already ends a sentence ('?”,') goes. The reading text is not changed."""
    if not after:
        return after
    out = re.sub(r'[,.;:]{2,}', lambda m: max(m.group(0), key=lambda c: _PUNCT_RANK[c]), after)
    return re.sub(r'([.?!][”’]+)[,;:]', r'\1', out)


# ---------------------------------------------------------------------------- right-to-left text (Paleo)
class RtlText(Flowable):
    """Paleo verse text: tokens laid right to left, lines filled from the right edge, justified except the last line.
    A token = visual segments [(font, size, colour, text)] left to right (letters already reversed)."""

    def __init__(self, tokens, leading, space, justify=True):
        super().__init__()
        self.tokens, self.leading, self.space, self.justify = tokens, leading, space, justify
        self.widths = [sum(pdfmetrics.stringWidth(t, f, s) for f, s, c, t in tok) for tok in tokens]
        self.lines = None

    def _layout(self, aw):
        lines, cur, used = [], [], 0.0
        for i, w in enumerate(self.widths):
            need = w if not cur else used + self.space + w
            if cur and need > aw:
                lines.append((cur, used))
                cur, used = [i], w
            else:
                cur.append(i)
                used = need
        if cur:
            lines.append((cur, used))
        return lines

    def wrap(self, aw, ah):
        self.aw = aw
        self.lines = self._layout(aw)
        self.height = len(self.lines) * self.leading
        return aw, self.height

    def split(self, aw, ah):
        lines = self._layout(aw)
        n = int(ah // self.leading)
        if n <= 0 or n >= len(lines):
            return []
        cut = lines[n][0][0]
        a = RtlText(self.tokens[:cut], self.leading, self.space, self.justify)
        a._force_justify_last = True
        b = RtlText(self.tokens[cut:], self.leading, self.space, self.justify)
        return [a, b]

    def draw(self):
        c = self.canv
        aw = self.aw
        last = len(self.lines) - 1
        for li, (idx, used) in enumerate(self.lines):
            y = self.height - (li + 1) * self.leading + self.leading * 0.28
            gaps = len(idx) - 1
            extra = 0.0
            if self.justify and gaps > 0 and (li < last or getattr(self, '_force_justify_last', False)):
                extra = min((aw - used) / gaps, self.space * 3)
            x = aw
            for i in idx:
                x -= self.widths[i]
                xx = x
                for f, s, col, t in self.tokens[i]:
                    c.setFont(f, s)
                    c.setFillColor(col)
                    c.drawString(xx, y, t)
                    xx += pdfmetrics.stringWidth(t, f, s)
                x -= self.space + extra


# ---------------------------------------------------------------------------- styles
def styles(base):
    st = {}
    st['booktitle'] = ParagraphStyle('bt', fontName='Text-Bd', fontSize=base * 2.3, leading=base * 2.8,
                                     alignment=TA_CENTER, textColor='#1a1612', spaceBefore=base * 5, spaceAfter=base * 2)
    st['chapter'] = ParagraphStyle('ch', fontName='Text-Bd', fontSize=base * 1.9, leading=base * 2.3,
                                   alignment=TA_CENTER, textColor=GOLD, spaceBefore=base * 1.1, spaceAfter=base * 0.5)
    st['body'] = ParagraphStyle('bd', fontName='Text', fontSize=base, leading=base * 1.42, alignment=TA_LEFT,
                                textColor='#1a1612')
    st['title'] = ParagraphStyle('ti', fontName='Text-Bd', fontSize=30, leading=36, alignment=TA_CENTER)
    st['sub'] = ParagraphStyle('su', fontName='Text-It', fontSize=13, leading=18, alignment=TA_CENTER,
                               textColor='#6b6257')
    st['note'] = ParagraphStyle('nt', fontName='Text-It', fontSize=11.5, leading=16,
                                alignment=TA_CENTER, textColor='#6b6257', leftIndent=30, rightIndent=30)
    st['toc'] = ParagraphStyle('toc', fontName='Text', fontSize=10.5, leading=15)
    st['tochead'] = ParagraphStyle('th', fontName='Text-Bd', fontSize=16, leading=22, spaceAfter=10, alignment=TA_CENTER)
    return st


# ---------------------------------------------------------------------------- the two corpus books
def translit_flowables(book, colour, ink, st, base):
    fl = [outlined(Paragraph(html.escape(book['name']), st['booktitle']), book['name'], 0)]
    root_bold = ink == 'black'
    for ch, verses in book['chapters']:
        fl.append(CondPageBreak(base * 7))
        fl.append(chaptered(outlined(Paragraph(str(ch), st['chapter']), f"{chapter_name(book['name'])} {ch}", 1), ch))
        out = []
        for v, heb, _pal in verses:
            words = []
            joined = False      # the word before ended in a maqaf: this one follows it with no space
            for before, parts, after in heb:
                after = clean_punct(after)
                runs = []
                for css, _alt, text in parts:
                    t = mixed(text)
                    if root_bold and (css or '').split()[:1] == ['root']:
                        t = f'<b>{t}</b>'
                    runs.append(f'<font color="{colour(css)}">{t}</font>')
                w = f'{mixed(before)}{"".join(runs)}{mixed(after)}'
                if joined and words:
                    words[-1] += w
                else:
                    words.append(w)
                joined = bool(parts) and parts[-1][0] == 'maqaf' and not after
            if words:
                vn = f'<font name="Text-Bd" size="{base * 0.62:.1f}" color="{GOLD if ink != "black" else "#000000"}"><super>{v}</super></font>'
                out.append(vn + '\u00a0' + ' '.join(words))     # no-break space: the number stays with its first word
        fl.append(LazyPara(' '.join(out), st['body']))
    return fl


def paleo_tokens(verses, colour, base, ink):
    size = base * PALEO_SCALE
    vsize = base * 0.62
    vcol = GOLD if ink != 'black' else '#000000'
    toks = []
    for v, _heb, pal in verses:
        first = True
        held = None         # the word before ended in a maqaf: it stands to the right of this one, no space between
        for glyphs, mark in pal:
            segs = []
            if mark:   # the word's trailing mark stands to its left
                segs.append(('Paleo', size, MARK_GREY if ink != 'black' else '#000000', mark[::-1]))
            for css, _alt, paleo, is_mark in reversed(glyphs):
                segs.append(('Paleo', size, MARK_GREY if (is_mark and ink != 'black') else colour(css), paleo[::-1]))
            if first:   # the verse number stands to the right of its first word, never alone at a line's end
                segs.append(('Text', size * 0.25, vcol, ' '))
                segs.append(('Text-Bd', vsize, vcol, str(v)))
                first = False
            if held:
                segs = segs + held
                held = None
            if not mark and glyphs and glyphs[-1][3] and glyphs[-1][2] == '־':
                held = segs
            else:
                toks.append(segs)
        if held:
            toks.append(held)
    return toks


def paleo_flowables(book, colour, ink, st, base):
    fl = [outlined(Paragraph(html.escape(book['name']), st['booktitle']), book['name'], 0)]
    size = base * PALEO_SCALE
    for ch, verses in book['chapters']:
        fl.append(CondPageBreak(base * 8))
        fl.append(chaptered(outlined(Paragraph(str(ch), st['chapter']), f"{chapter_name(book['name'])} {ch}", 1), ch))
        fl.append(RtlText(paleo_tokens(verses, colour, base, ink), leading=size * PALEO_LEADING,
                          space=pdfmetrics.stringWidth(' ', 'Text', size) * 1.1))
    return fl


# ---------------------------------------------------------------------------- the lexicon
def fetch_lexicon(base, jobs):
    lst = get_json(base, '/api/root-explorer/list')
    roots = (lst or {}).get('roots') or []
    if not roots:
        sys.exit('lexicon: /api/root-explorer/list returned no roots')
    log(f'lexicon: {len(roots)} roots - reading each entry ...')
    t0 = time.time()

    def one(r):
        sn = r['sn']
        q = urllib.parse.quote(sn)
        return r, get_json(base, f'/api/root-explorer/root?sn={q}'), get_json(base, f'/api/strongs/{q}')

    out = []
    with ThreadPoolExecutor(max_workers=jobs) as ex:
        for i, res in enumerate(ex.map(one, roots), 1):
            out.append(res)
            if i % 500 == 0:
                log(f'  {i}/{len(roots)} ({time.time() - t0:.0f} s)')
    return out


def fmt_ref(loc):
    if not loc:
        return ''
    return f"{chapter_name(loc.get('book_name') or '')} {loc.get('chapter')}:{loc.get('verse')}"


FILL = None      # BookGlosses, or None with --no-fill


def lexicon_flowables(entries, ink, st, base):
    gold = GOLD if ink != 'black' else '#000000'
    grey = '#6b6257' if ink != 'black' else '#000000'
    s_head = ParagraphStyle('lh', fontName='Text', fontSize=base, leading=base * 1.9, textColor='#1a1612')
    s_body = ParagraphStyle('lb', fontName='Text', fontSize=base * 0.86, leading=base * 1.18, textColor='#1a1612',
                            leftIndent=base * 0.9)
    s_letter = ParagraphStyle('ll', fontName='Paleo', fontSize=base * 3, leading=base * 3.6, alignment=TA_CENTER,
                              textColor=gold, spaceBefore=base * 0.6, spaceAfter=base * 0.4)
    fl, cur_letter = [], None
    for r, root, ana in entries:
        rp = r['root']
        first = rp[0] if rp else ''
        if first != cur_letter:
            cur_letter = first
            fl.append(CondPageBreak(base * 8))
            fl.append(outlined(Paragraph(html.escape(first), s_letter), first, 0))
        sn = r['sn']
        root = root or {}
        ana = ana or {}
        translit = root.get('lemmaTranslit') or ana.get('translit') or ''
        paleo_show = (ana.get('paleo') if ana.get('hyphenated') else None) or rp
        d = root.get('definition') or {}
        gloss = (d.get('text') or '').strip() or (FILL.get(sn) if FILL else '')
        total = root.get('total', r.get('count'))
        head = (paleo_word(paleo_show, base * 1.55) +
                f' <b>{html.escape(translit)}</b>'
                f' <font size="{base * 0.78:.1f}" color="{gold}">{html.escape(sn)}</font>'
                + (f'<font size="{base * 0.74:.1f}" color="{grey}"> · {total:,}×</font>' if total else ''))
        body = [mixed(gloss) if gloss else f'<i><font color="{grey}">not yet glossed</font></i>']
        parts = ana.get('parts') or []
        meaning = (ana.get('meaning') or '').strip()
        if parts or (ana.get('curated') and meaning):
            bits = ' + '.join(
                f"{html.escape(p.get('translit') or '')}"
                + (f" ({mixed(p['gloss'])})" if p.get('gloss') else '')
                + f' <font color="{gold}">{html.escape(p.get("sn") or "")}</font>' for p in parts)
            txt = f'<font color="{grey}">Built from</font> {bits}' if bits else f'<font color="{grey}">Meaning</font>'
            if meaning:
                txt += f' — <i>{mixed(meaning)}</i>'
            body.append(txt)
        first_sn = root.get('first_by_sn')
        fbl = root.get('first_by_letters')
        if first_sn:
            t = f'<font color="{grey}">First usage</font> {html.escape(fmt_ref(first_sn))}'
            if fbl and fmt_ref(fbl) != fmt_ref(first_sn):
                sns = ', '.join(fbl.get('sns') or [])
                t += f'; the letters first: {html.escape(fmt_ref(fbl))}' + (f' ({html.escape(sns)})' if sns else '')
            body.append(t)
        others = [h for h in (root.get('homographs') or []) if h.get('sn') != sn]
        if others:
            items = []
            for h in others:
                hd = ((h.get('definition') or {}).get('text') or '').strip() or (FILL.get(h['sn']) if FILL else '')
                it = f'<font color="{gold}">{html.escape(h["sn"])}</font> ' + (mixed(hd) if hd else '<i>not yet glossed</i>')
                if h.get('first'):
                    it += f' ({html.escape(fmt_ref(h["first"]))})'
                items.append(it)
            body.append(f'<font color="{grey}">Same letters</font> ' + '; '.join(items))
        hp = Paragraph(head, s_head)
        hp._entry = translit or sn
        block = [hp] + [Paragraph(b, s_body) for b in body] + [Spacer(1, base * 0.45)]
        fl.append(KeepTogether(block))
    return fl


# ---------------------------------------------------------------------------- IngramSpark (print-ready)
# fieldy 2026-12-11: print at IngramSpark. Its colour interiors are CMYK only (PDF/X-1a:2001 or PDF/X-3:2002, all fonts
# embedded, total ink <= 240 %). --ingram: every colour is set as CMYK while the pages are drawn (grey and black as black ink
# alone — never a four-colour black on small text), the volume gets PDF/X-1a:2001 identification + a SWOP output intent,
# a 0.125" bleed on the three trim edges (nothing prints there), and an even page count. No Ghostscript needed.
INK_LIMIT = 2.40

def rgb_to_cmyk(r, g, b):
    if abs(r - g) < 0.02 and abs(g - b) < 0.02:          # grey / black: K only
        return 0.0, 0.0, 0.0, round(1 - (r + g + b) / 3, 4)
    k = 1 - max(r, g, b)
    c, m, y = ((1 - x - k) / (1 - k) for x in (r, g, b))
    tot = c + m + y + k
    if tot > INK_LIMIT:                                   # trim the colour inks, keep the black
        f = max(0.0, (INK_LIMIT - k) / (c + m + y))
        c, m, y = c * f, m * f, y * f
    return tuple(round(v, 4) for v in (c, m, y, k))


def use_cmyk():
    """Make every fill / stroke colour CMYK, wherever it is set (canvas, text objects, paragraphs)."""
    from reportlab.lib import colors as RC
    from reportlab.pdfgen import textobject
    from reportlab import rl_config
    rl_config.canvas_basefontname = 'Text'   # a page's starting font: the embedded text face, not Helvetica (PDF/X)
    def conv(col):
        col = RC.toColor(col) if not isinstance(col, RC.Color) else col
        if isinstance(col, RC.CMYKColor):
            return col
        return RC.CMYKColor(*rgb_to_cmyk(col.red, col.green, col.blue), alpha=getattr(col, 'alpha', 1))
    for name in ('setFillColor', 'setStrokeColor'):
        orig = getattr(textobject._PDFColorSetter, name)
        def wrapped(self, aColor, alpha=None, _orig=orig):
            if isinstance(aColor, (tuple, list)) and len(aColor) == 3:
                aColor = RC.Color(*aColor)
            if not isinstance(aColor, (tuple, list)) and aColor is not None:
                aColor = conv(aColor)
            return _orig(self, aColor, alpha) if alpha is not None else _orig(self, aColor)
        setattr(textobject._PDFColorSetter, name, wrapped)


def ingram_finish(w, geo, title):
    """Bleed boxes, even page count, PDF/X-1a:2001 identification + output intent (pypdf writer)."""
    from pypdf.generic import (ArrayObject, DictionaryObject, NameObject, TextStringObject, RectangleObject, FloatObject)
    if len(w.pages) % 2:
        w.add_blank_page(geo.W, geo.H)
    bl = 0.125 * inch
    base14 = []
    # reportlab lists Helvetica (its starting font) on every page even when no text uses it; PDF/X needs every listed font
    # embedded, so an unused one is dropped and a used one is reported. Pages can share one font dictionary: a font goes only
    # when no page that shares the dictionary uses it (dropping it page by page left other pages naming a missing font).
    uses = {}          # id(font dict) -> (dict, set of names used by any page sharing it)
    for i, pg in enumerate(w.pages):
        res = pg.get('/Resources')
        raw = res.get_object().raw_get('/Font') if res is not None and '/Font' in res.get_object() else None
        if raw is None:
            continue
        key = ('ref', raw.idnum) if hasattr(raw, 'idnum') else ('obj', id(raw))
        fonts = raw.get_object()
        data = pg.get_contents().get_data().decode('latin1') if pg.get_contents() is not None else ''
        used = uses.setdefault(key, (fonts, set()))[1]
        for name in list(fonts.keys()):
            if re.search(re.escape(name) + r'\s+[\d.]+\s+Tf', data):
                used.add(name)
                f = fonts[name].get_object()
                if not ('/FontDescriptor' in f or '/DescendantFonts' in f):
                    base14.append((i + 1, str(f.get('/BaseFont'))))
    for fonts, used in uses.values():
        for name in list(fonts.keys()):
            f = fonts[name].get_object()
            if not ('/FontDescriptor' in f or '/DescendantFonts' in f) and name not in used:
                del fonts[name]
    for i, pg in enumerate(w.pages):
        recto = i % 2 == 0                                 # page 1 is a right-hand page: its outside edge is the right
        pg.trimbox = RectangleObject([0, 0, geo.W, geo.H])
        box = RectangleObject([0 if recto else -bl, -bl, geo.W + bl if recto else geo.W, geo.H + bl])
        pg.mediabox = box
        pg.bleedbox = box
        pg.cropbox = box
    if base14:
        log(f'  ! {len(base14)} page(s) set text in a font that is not embedded: {base14[:5]} — IngramSpark will reject them')
    intent = DictionaryObject({
        NameObject('/Type'): NameObject('/OutputIntent'),
        NameObject('/S'): NameObject('/GTS_PDFX'),
        NameObject('/OutputConditionIdentifier'): TextStringObject('CGATS TR 001'),
        NameObject('/RegistryName'): TextStringObject('http://www.color.org'),
        NameObject('/Info'): TextStringObject('U.S. Web Coated (SWOP) v2'),
    })
    w._root_object[NameObject('/OutputIntents')] = ArrayObject([intent])
    stamp = time.strftime("D:%Y%m%d%H%M%S")
    w.add_metadata({'/Title': title, '/Author': f'MaAratz - {SITE}', '/Creator': 'export-corpus-books.py',
                    '/GTS_PDFXVersion': 'PDF/X-1:2001', '/GTS_PDFXConformance': 'PDF/X-1a:2001',
                    '/CreationDate': stamp, '/ModDate': stamp})
    w._info.get_object()[NameObject('/Trapped')] = NameObject('/False')
    w.pdf_header = b'%PDF-1.3'
    import hashlib                                       # PDF/X requires a document /ID
    from pypdf.generic import ByteStringObject
    h = hashlib.md5((title + stamp).encode()).digest()
    w._ID = ArrayObject([ByteStringObject(h), ByteStringObject(h)])


def a_trim(geo):
    return f'{geo.W / inch:g}x{geo.H / inch:g}'


# ---------------------------------------------------------------------------- volume assembly
# Front matter (fieldy 2026-12-14: "the inside title needs to be what my cover is", a guide sheet, contents "more bible-like",
# "remove all chinks and make my books as professional as possible"):
#   i half-title · ii blank · iii title page (the cover's wording) · iv copyright · v contents (Bible-style) · the guide sheet
#   (a recto and its verso) · the text opens on page 1, a recto. Half-title, title and copyright carry no folio.
ROMAN = ['', 'i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x', 'xi', 'xii', 'xiii', 'xiv', 'xv', 'xvi']
INK = '#1a1612'
BUTTON_GOLD = '#c99a2e'
MUTED = '#6b6257'


def _gold(ink):
    return GOLD if ink != 'black' else '#000000'


def spaced(c, text, font, size, cx, y, tracking=0.0, colour=INK):
    """Text centred on cx with letter spacing (tracking, in points between letters)."""
    w = pdfmetrics.stringWidth(text, font, size) + tracking * max(len(text) - 1, 0)
    t = c.beginText(cx - w / 2, y)
    t.setFont(font, size)
    t.setCharSpace(tracking)
    t.setFillColor(colour)
    t.textOut(text)
    t.setCharSpace(0)          # character spacing is page state in PDF: it would carry into whatever is drawn next
    c.drawText(t)
    return w


def fit(text, font, size, width, tracking=0.0):
    """The largest size <= size at which text (with tracking scaled alongside) fits width."""
    while size > 6:
        w = pdfmetrics.stringWidth(text, font, size) + tracking * size / 10 * max(len(text) - 1, 0)
        if w <= width:
            break
        size -= 0.5
    return size


def paleo_centred(c, text, size, cx, y, colour):
    """A Paleo line centred on cx, set right to left (each word reversed, words in reverse order)."""
    vis = text[::-1]
    w = pdfmetrics.stringWidth(vis, 'Paleo', size)
    c.setFont('Paleo', size)
    c.setFillColor(colour)
    c.drawString(cx - w / 2, y, vis)


def rule_with_mark(c, cx, y, half, size, gold):
    c.setStrokeColor(gold)
    c.setLineWidth(0.6)
    mark = '𐤀𐤕'[::-1]
    mw = pdfmetrics.stringWidth(mark, 'Paleo', size)
    gap = size * 0.5
    c.line(cx - half, y + size * 0.3, cx - mw / 2 - gap, y + size * 0.3)
    c.line(cx + mw / 2 + gap, y + size * 0.3, cx + half, y + size * 0.3)
    c.setFont('Paleo', size)
    c.setFillColor(gold)
    c.drawString(cx - mw / 2, y, mark)


class PageArt(Flowable):
    """A whole page drawn by hand (half-title, title page, copyright): takes the frame's full height."""

    def __init__(self, paint):
        super().__init__()
        self.paint = paint

    def wrap(self, aw, ah):
        self.aw, self.ah = aw, ah
        return aw, ah

    def draw(self):
        self.paint(self.canv, self.aw, self.ah)


class Numbered(Flowable):
    """Zero-size marker: the page it lands on gets a roman folio."""

    def wrap(self, aw, ah):
        return 0, 0

    def draw(self):
        pass


class FrontDoc(BaseDocTemplate):
    def __init__(self, path, geo, title):
        self.geo = geo
        self.numbered = set()
        super().__init__(path, pagesize=(geo.W, geo.H), leftMargin=0, rightMargin=0, topMargin=0, bottomMargin=0,
                         title=title, author=f'{AUTHOR} - {SITE}')
        self.addPageTemplates([
            PageTemplate(id='odd', frames=[Frame(geo.inside, geo.bottom, geo.text_w, geo.text_h, 0, 0, 0, 0)],
                         onPageEnd=self._decorate),
            PageTemplate(id='even', frames=[Frame(geo.outside, geo.bottom, geo.text_w, geo.text_h, 0, 0, 0, 0)],
                         onPageEnd=self._decorate)])

    def handle_pageEnd(self):
        self.handle_nextPageTemplate('odd' if (self.page + 1) % 2 == 1 else 'even')
        super().handle_pageEnd()

    def afterFlowable(self, fl):
        if isinstance(fl, Numbered):
            self.numbered.add(self.page)

    def _decorate(self, c, d):
        if self.page in self.numbered:
            x = self.geo.frame_x(self.page)
            c.saveState()
            c.setFont('Text', 8)
            c.setFillColor(MUTED)
            c.drawCentredString(x + self.geo.text_w / 2, self.geo.bottom - 0.3 * inch, ROMAN[self.page] if self.page < len(ROMAN) else str(self.page))
            c.restoreState()


def _series_block(c, aw, top, gold, kind, big):
    """BLOODLINE / DESCENDANT / BIBLE / (Paleo) from the top, as on the cover. Returns the y below it."""
    cx = aw / 2
    size = min(fit(max(SERIES_TITLE, key=len), 'Text-Bd', big, aw * 0.8, big * 0.12), big)
    tr = size * 0.12
    y = top - size
    for line in SERIES_TITLE:
        spaced(c, line, 'Text-Bd', size, cx, y, tr, gold)
        y -= size * 1.12
    sub = EDITION_NAME[kind]
    ss = size * 0.78
    spaced(c, sub, 'Text-Bd', ss, cx, y + size * 0.05, 0, gold)
    return y - ss * 0.6


def half_title(kind, ink):
    gold = _gold(ink)

    def paint(c, aw, ah):
        cx = aw / 2
        size = fit('BLOODLINE DESCENDANT BIBLE', 'Text-Bd', 15, aw * 0.85, 2)
        spaced(c, 'BLOODLINE DESCENDANT BIBLE', 'Text-Bd', size, cx, ah * 0.70, size * 0.14, gold)
        spaced(c, EDITION_NAME[kind], 'Text-It', size * 0.95, cx, ah * 0.70 - size * 1.8, 0, MUTED)
    return PageArt(paint)


def title_page(kind, ink):
    gold = _gold(ink)

    def paint(c, aw, ah):
        cx = aw / 2
        big = 34 if aw > 5 * inch else 24
        y = _series_block(c, aw, ah - ah * 0.06, gold, kind, big)
        rule_with_mark(c, cx, y - big * 0.55, min(aw * 0.32, 2.3 * inch), big * 0.6, gold)
        y -= big * 1.2
        tag = EDITION_TAGLINE.get(kind)
        if tag:
            ts = fit(tag.upper(), 'Text-Bd', big * 0.3, aw * 0.8, 1.2)
            spaced(c, tag.upper(), 'Text-Bd', ts, cx, y - ts, ts * 0.12, MUTED)
        # the author, where the cover has him: below the picture
        ay = ah * 0.40
        paleo_centred(c, AUTHOR_PALEO, fit(AUTHOR_PALEO, 'Paleo', big * 0.62, aw * 0.8), cx, ay, gold)
        an = fit(AUTHOR, 'Text', big * 0.42, aw * 0.8)
        spaced(c, AUTHOR, 'Text', an, cx, ay - an * 1.9, 0, INK)
        # the volume, where the cover has it
        if EDITION.get('range'):
            rs = fit(EDITION['range'].upper(), 'Text', big * 0.36, aw * 0.85, 1)
            spaced(c, EDITION['range'].upper(), 'Text', rs, cx, ah * 0.20, rs * 0.06, INK)
        if EDITION.get('label'):
            ls = big * 0.55
            spaced(c, EDITION['label'].upper(), 'Text-Bd', ls, cx, ah * 0.20 - ls * 1.5, ls * 0.14, gold)
        # the site at the foot, as a gold button (fieldy 2026-12-14: "BLDBIBLE.COM ... big and bold and pop out ... a gold
        # button with a black outline ... white text (black outline of text)")
        site_button(c, cx, 0, big * 0.74, ink)
    return PageArt(paint)


def site_button(c, cx, y0, size, ink):
    """BLDBIBLE.COM in bold white letters outlined in black, on a gold pill outlined in black; y0 = the button's foot."""
    text = SITE.upper()
    tr = size * 0.08
    tw = pdfmetrics.stringWidth(text, 'Text-Bd', size) + tr * (len(text) - 1)
    pad_x, h = size * 0.9, size * 1.75
    w = tw + pad_x * 2
    c.saveState()
    c.setLineWidth(max(1.2, size * 0.07))
    c.setStrokeColor('#000000')
    c.setFillColor(BUTTON_GOLD if ink != 'black' else '#ffffff')
    c.roundRect(cx - w / 2, y0, w, h, h / 2, stroke=1, fill=1)
    t = c.beginText(cx - tw / 2, y0 + (h - size * 0.7) / 2)
    t.setFont('Text-Bd', size)
    t.setCharSpace(tr)
    t.setTextRenderMode(2)                     # fill and stroke: white letters, black outline
    c.setLineWidth(max(0.7, size * 0.06))
    c.setLineJoin(1)
    t.setFillColor('#ffffff' if ink != 'black' else '#000000')
    t.setStrokeColor('#000000')
    t.textOut(text)
    t.setCharSpace(0)
    t.setTextRenderMode(0)
    c.drawText(t)
    c.restoreState()


def copyright_page(kind, ink):
    def paint(c, aw, ah):
        size = 8.6 if aw > 5 * inch else 8.0
        style = ParagraphStyle('cp', fontName='Text', fontSize=size, leading=size * 1.45, textColor=INK, spaceAfter=size * 0.9)
        name = f'Bloodline Descendant Bible {EDITION_NAME[kind]}'
        head = f'<b>{html.escape(name)}</b>'
        if EDITION.get('label'):
            head += f'<br/>{html.escape(EDITION["label"])}' + (f': {html.escape(EDITION["range"])}' if EDITION.get('range') else '')
        elif EDITION_TAGLINE.get(kind):
            head += f'<br/>{html.escape(EDITION_TAGLINE[kind])}'
        # fieldy 2026-12-14: "I dont own the words but ... my work (color coordination), root restoration would be what I am
        # copyrighting? The underlying text is for anyone even if they copy it from me"
        own = ('the selection and arrangement of the entries, the glosses the author has written, the restored roots and the '
               'design of the book' if kind == 'lexicon' else
               'the colour coding of the parts of every word, the restored roots and the design of the book, its guide included')
        paras = [
            head,
            'The words of the Scriptures belong to no one. Anyone may read, copy, quote and share the text of this book, '
            'including as it is printed here.',
            f'The work of this edition, {own}, is © {EDITION_YEAR} {html.escape(AUTHOR)}.',
        ]
        if EDITION.get('isbn'):
            paras.append(f'ISBN {EDITION["isbn"]}')
        paras += [
            f'Published by: {html.escape(PUBLISHER)}<br/>{SITE}',
            f'The living edition of this text is read, translated and expanded at {SITE}, where any book, chapter or verse '
            'can also be exported.',
            f'First edition, {EDITION_YEAR}',
        ]
        ps = [Paragraph(p, style) for p in paras]
        hs = [p.wrap(aw * 0.82, ah)[1] + style.spaceAfter for p in ps]
        y = sum(hs)
        for p, h in zip(ps, hs):
            y -= h
            p.drawOn(c, 0, y + style.spaceAfter)
    return PageArt(paint)


class TocTable(Flowable):
    """Bible-style contents rows: name, dot leaders, an optional middle figure (chapters), page number at the right.
    Columns: 1 or 2, filled down then across. rows = [(name_markup, middle, page, bold)]."""

    def __init__(self, rows, columns, size, header=('Book', 'Chapters', 'Page'), gold=GOLD, name_font='Text'):
        super().__init__()
        self.rows, self.columns, self.size, self.header, self.gold, self.name_font = rows, columns, size, header, gold, name_font
        self.lead = size * 1.62

    def wrap(self, aw, ah):
        self.aw = aw
        per = -(-len(self.rows) // self.columns)
        self.height = (per + (1.6 if self.header else 0.2)) * self.lead
        return aw, self.height

    def split(self, aw, ah):
        cap = int(ah // self.lead) - 2
        if cap < 3 or cap * self.columns >= len(self.rows):
            return []
        n = cap * self.columns
        return [TocTable(self.rows[:n], self.columns, self.size, self.header, self.gold, self.name_font),
                TocTable(self.rows[n:], self.columns, self.size, self.header, self.gold, self.name_font)]

    def draw(self):
        c, s = self.canv, self.size
        gap = 0.35 * inch
        cw = (self.aw - gap * (self.columns - 1)) / self.columns
        per = -(-len(self.rows) // self.columns)
        hs = s * 0.72
        mid_w = (pdfmetrics.stringWidth('CHAPTERS', 'Text-Bd', hs) + 6) if (self.header and self.header[1]) else 0
        page_w = max(pdfmetrics.stringWidth('0000', 'Text', s), pdfmetrics.stringWidth('PAGE', 'Text-Bd', hs) + 3)
        for col in range(self.columns):
            x0 = col * (cw + gap)
            mx = x0 + cw - page_w - s * 1.2 - mid_w / 2          # centre of the chapters column
            y = self.height - self.lead * (1 if self.header else -0.35)
            if self.header:
                c.setFont('Text-Bd', hs)
                c.setFillColor(MUTED)
                spaced(c, self.header[0].upper(), 'Text-Bd', hs,
                       x0 + (pdfmetrics.stringWidth(self.header[0].upper(), 'Text-Bd', hs) + 0.8 * (len(self.header[0]) - 1)) / 2,
                       y, 0.8, MUTED)
                if self.header[1]:
                    spaced(c, self.header[1].upper(), 'Text-Bd', hs, mx, y, 0.8, MUTED)
                pw = pdfmetrics.stringWidth(self.header[2].upper(), 'Text-Bd', hs) + 0.8 * (len(self.header[2]) - 1)
                spaced(c, self.header[2].upper(), 'Text-Bd', hs, x0 + cw - pw / 2, y, 0.8, MUTED)
                c.setStrokeColor(MUTED); c.setLineWidth(0.4)
                c.line(x0, y - s * 0.45, x0 + cw, y - s * 0.45)
            y -= self.lead * 1.35
            for name, mid, page, bold in self.rows[col * per:(col + 1) * per]:
                font = 'Text-Bd' if bold else self.name_font
                p = Paragraph(name, ParagraphStyle('tn', fontName=font, fontSize=s, leading=s * 1.2, textColor=INK))
                nw = min(p.minWidth(), cw * 0.62)
                p.wrap(cw * 0.66, self.lead)
                p.drawOn(c, x0, y - s * 0.22)
                c.setFont('Text', s)
                c.setFillColor(self.gold)
                c.drawRightString(x0 + cw, y, str(page))
                right = x0 + cw - page_w - s * 0.6
                if self.header and self.header[1]:
                    if mid != '':
                        c.setFont('Text', s * 0.88); c.setFillColor(MUTED)
                        c.drawCentredString(mx, y, str(mid))
                    right = mx - mid_w / 2 - s * 0.3
                if page == '' and mid == '':
                    y -= self.lead
                    continue
                dot = pdfmetrics.stringWidth('. ', 'Text', s * 0.8)
                x = x0 + nw + s * 0.5
                c.setFont('Text', s * 0.8); c.setFillColor('#b5aa98')
                while x + dot <= right:
                    c.drawString(x, y, '.')
                    x += dot
                y -= self.lead


def heading(text, gold, size):
    return Paragraph(f'<font name="Text-Bd" color="{gold}">{"&#8202;".join(html.escape(text.upper()))}</font>',
                     ParagraphStyle('hd', fontName='Text-Bd', fontSize=size, leading=size * 1.3, alignment=TA_CENTER,
                                    spaceAfter=size * 0.4))


def subheading(text, size):
    return Paragraph(text, ParagraphStyle('sh', fontName='Text-It', fontSize=size, leading=size * 1.35, alignment=TA_CENTER,
                                          textColor=MUTED, spaceAfter=size * 1.4))


def contents_flowables(kind, toc, ink, geo, guide_page):
    gold = _gold(ink)
    big = geo.W > 7 * inch
    s = 11.5 if big else 9.4
    fl = [Numbered(), Spacer(1, s * 2), heading('Contents', gold, s * 1.9)]
    if EDITION.get('label'):
        fl.append(subheading(html.escape(f'{EDITION["label"]} · {EDITION.get("range", "")}'), s * 1.05))
    else:
        fl.append(subheading(html.escape(EDITION_TAGLINE.get(kind, '')), s * 1.05))
    front = [('<i>Transliteration Guide</i>', '', ROMAN[guide_page], False)]
    if kind == 'lexicon':
        names = dict(PALEO_NAMES)
        rows = [(f'<font name="Paleo" color="{gold}">{html.escape(t[::-1])}</font>&nbsp;&nbsp;{html.escape(names.get(t, t))}', '', p, False)
                for t, p, _n in toc]
        fl.append(TocTable(front, 1, s, header=None, gold=gold))
        fl.append(Spacer(1, s * 0.6))
        fl.append(TocTable(rows, 2 if len(rows) > 14 else 1, s, header=('Letter', '', 'Page'), gold=gold))
    else:
        rows = [(html.escape(t), n, p, False) for t, p, n in toc]
        cols = 2 if len(rows) > 30 else 1
        rs = s
        per = -(-len(rows) // cols)
        while (per + 9) * rs * 1.62 > geo.text_h and rs > 7.5:      # the whole list on one page when it can be
            rs -= 0.25
        fl.append(TocTable(front, 1, s, header=None, gold=gold))
        fl.append(Spacer(1, s * 0.6))
        fl.append(TocTable(rows, cols, rs, gold=gold))
        sets = EDITION.get('all') or []
        if len(sets) > 1:
            other = 'Transliterations' if kind == 'paleo' else 'Paleo'
            fl.append(Spacer(1, s * 1.6))
            fl.append(KeepTogether([
                heading('The Volumes', gold, s * 1.2),
                TocTable([(html.escape(f'{lab} · {rng}'), '', '', lab == EDITION.get('label')) for lab, rng, _f in sets],
                         1, s * 0.95, header=None, gold=gold),
                Spacer(1, s * 0.4),
                Paragraph(f'Each volume has a companion in the {other} edition: the same books, in the same order, line for line.',
                          ParagraphStyle('cm', fontName='Text-It', fontSize=s * 0.9, leading=s * 1.3, alignment=TA_CENTER,
                                         textColor=MUTED))]))
    return fl


# -- the guide sheet --------------------------------------------------------------------------------------------------------
def guide_flowables(kind, ink, colour, geo):
    gold = _gold(ink)
    big = geo.W > 7 * inch
    s = 10.2 if big else 8.8
    body = ParagraphStyle('gb', fontName='Text', fontSize=s, leading=s * 1.42, textColor=INK, spaceAfter=s * 0.55,
                          alignment=TA_LEFT)
    h2 = ParagraphStyle('g2', fontName='Text-Bd', fontSize=s * 1.12, leading=s * 1.5, textColor=gold, spaceBefore=s * 0.9,
                        spaceAfter=s * 0.35)

    def col(css, t):
        return f'<font color="{colour(css)}">{html.escape(t)}</font>'

    g0 = Numbered()
    g0._guide = True
    fl = [g0, heading('Transliteration Guide', gold, s * 1.75),
          subheading('The Paleo-Hebrew letters and how this edition writes them', s)]
    # the alphabet: two tables of 11 letters side by side
    from reportlab.platypus import Table, TableStyle
    gs = s * 1.75

    def half(items):
        data = [[Paragraph('<b>Letter</b>', ParagraphStyle('th', fontName='Text-Bd', fontSize=s * 0.75, textColor=MUTED)), '',
                 Paragraph('<b>In a word</b>', ParagraphStyle('th', fontName='Text-Bd', fontSize=s * 0.75, textColor=MUTED, alignment=TA_CENTER)),
                 Paragraph('<b>At the end</b>', ParagraphStyle('th', fontName='Text-Bd', fontSize=s * 0.75, textColor=MUTED, alignment=TA_CENTER))]]
        for g, name in items:
            med, fin = PALEO_SOUND[g]
            data.append([Paragraph(f'<font name="Paleo" size="{gs:.1f}" color="{gold}">{g}</font>',
                                   ParagraphStyle('gl', fontName='Paleo', fontSize=gs, leading=gs * 1.05, alignment=TA_CENTER)),
                         Paragraph(f'<b>{name}</b>', ParagraphStyle('gn', fontName='Text', fontSize=s, leading=s * 1.2)),
                         Paragraph(med, ParagraphStyle('gm', fontName='Text', fontSize=s, leading=s * 1.2, alignment=TA_CENTER)),
                         Paragraph(fin, ParagraphStyle('gf', fontName='Text', fontSize=s, leading=s * 1.2, alignment=TA_CENTER))])
        w = (geo.text_w - 0.3 * inch) / 2
        t = Table(data, colWidths=[w * 0.18, w * 0.34, w * 0.24, w * 0.24], rowHeights=[s * 1.6] + [gs * 1.22] * len(items))
        t.setStyle(TableStyle([('VALIGN', (0, 0), (-1, -1), 'MIDDLE'), ('FONT', (0, 0), (-1, -1), 'Text', s),
                               ('LINEBELOW', (0, 0), (-1, 0), 0.4, MUTED),
                               ('LINEBELOW', (0, 1), (-1, -2), 0.25, '#e4ddd0'),
                               ('LEFTPADDING', (0, 0), (-1, -1), 2), ('RIGHTPADDING', (0, 0), (-1, -1), 2)]))
        return t
    both = Table([[half(PALEO_NAMES[:11]), half(PALEO_NAMES[11:])]],
                 colWidths=[geo.text_w / 2, geo.text_w / 2])
    both.setStyle(TableStyle([('VALIGN', (0, 0), (-1, -1), 'TOP'), ('FONT', (0, 0), (-1, -1), 'Text', s),
                              ('LEFTPADDING', (0, 0), (-1, -1), 0),
                              ('RIGHTPADDING', (0, 0), (-1, -1), 0.15 * inch)]))
    fl += [both, Spacer(1, s * 0.6)]

    fl.append(Paragraph('How the letters are written', h2))
    fl.append(Paragraph('Each letter is written with its own sound. Inside a word a letter carries the vowel <i>a</i> '
                        '(Ba, Ra, Sha); the last letter of a word stands alone (b, r, sh). Alap is always <i>a</i> and '
                        'Iyan always <i>i</i>. Every letter of a word is written out, so a letter is never dropped, even '
                        'where two of the same letter meet (<i>AAmar</i>).', body))
    fl.append(Paragraph('A word is often a root with parts joined to it. A capital letter marks where each part begins, the '
                        'root included; an ending after the root is in small letters:', body))
    ex = [(col('mod-prep', 'Ba') + col('root', 'Raashayath'), 'Ba (in) + Raashayath (the root)'),
          (col('mod-conj', 'Wa') + col('pfm-3ms', 'Ya') + col('root', 'Baraa'), 'Wa (and) + Ya (he) + Baraa (the root)'),
          (col('mod-art', 'Ha') + col('root', 'Gadawala') + col('nme-jm', 'yam'), 'Ha (the) + Gadawala (the root) + yam (plural ending)')]
    rows = [[Paragraph(f'<b>{a}</b>', ParagraphStyle('ea', fontName='Text', fontSize=s * 1.05, leading=s * 1.4)),
             Paragraph(b, ParagraphStyle('eb', fontName='Text', fontSize=s * 0.95, leading=s * 1.3, textColor=MUTED))] for a, b in ex]
    t = Table(rows, colWidths=[geo.text_w * 0.36, geo.text_w * 0.64])
    t.setStyle(TableStyle([('LEFTPADDING', (0, 0), (-1, -1), s * 1.2), ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
                           ('FONT', (0, 0), (-1, -1), 'Text', s),
                           ('BOTTOMPADDING', (0, 0), (-1, -1), 1), ('TOPPADDING', (0, 0), (-1, -1), 1)]))
    fl += [t, Spacer(1, s * 0.5)]
    fl.append(Paragraph('A dash joins two words the Hebrew writes as one unit (<i>WaAthaKal–Napash</i>); a hyphen joins the '
                        'parts of a compound name (<i>Yashar-Al</i>). Names, and the names and titles of Yah, are '
                        + (f'printed in {col("divine-title", "gold")}.' if ink != 'black' else 'given as they are spelled in the Hebrew.'), body))
    fl.append(PageBreak())

    # second page: the colours and how to read this book
    fl.append(Numbered())
    if ink != 'black':
        fl.append(Paragraph('The colours', h2))
        fl.append(Paragraph('Every part of a word has a colour that tells what kind of part it is, so a word can be taken apart '
                            'at a glance. The root is always dark.', body))
        key = [([('root', 'Root')], 'the word itself'),
               ([('mod-conj', 'Wa')], 'and'),
               ([('mod-art', 'Ha')], 'the'),
               ([('mod-prep', 'Ba'), ('mod-prep', 'La'), ('mod-prep', 'Ma'), ('mod-prep', 'Ka'), ('mod-prep', 'Atha')],
                'in · to · from · as · the entirety of'),
               ([('pfm-3ms', 'Ya'), ('pfm-2or3f', 'Tha'), ('pfm-1cs', 'A'), ('pfm-1cp', 'Na')],
                'who does the action: he · she or you · I · we'),
               ([('prs-3ms', 'w'), ('prs-2ms', 'k'), ('prs-1cs', 'y'), ('prs-3mp', 'm')],
                'endings for his · your · my · their'),
               ([('nme-jm', 'yam'), ('nme-f', 'th')], 'plural and feminine endings'),
               ([('vbs-hif', 'Ha'), ('vbs-nif', 'Na'), ('vbs-hit', 'Tha')],
                'the kind of verb: causing · done to · done to oneself'),
               ([('divine-title', 'Alahayam')], 'names, and the names and titles of Yah')]
        rows = [[Paragraph('<b>' + ' · '.join(col(css, t) for css, t in sample) + '</b>',
                           ParagraphStyle('ka', fontName='Text', fontSize=s, leading=s * 1.3)),
                 Paragraph(html.escape(desc), ParagraphStyle('kb', fontName='Text', fontSize=s * 0.95, leading=s * 1.3))]
                for sample, desc in key]
        t = Table(rows, colWidths=[geo.text_w * 0.36, geo.text_w * 0.64])
        t.setStyle(TableStyle([('LEFTPADDING', (0, 0), (-1, -1), s * 1.2), ('VALIGN', (0, 0), (-1, -1), 'TOP'),
                               ('FONT', (0, 0), (-1, -1), 'Text', s),
                               ('LINEBELOW', (0, 0), (-1, -2), 0.25, '#e4ddd0'),
                               ('BOTTOMPADDING', (0, 0), (-1, -1), 3), ('TOPPADDING', (0, 0), (-1, -1), 3)]))
        fl += [t, Spacer(1, s * 0.4)]

    fl.append(Paragraph('Reading this book' if kind != 'lexicon' else 'Reading an entry', h2))
    if kind == 'paleo':
        txt = ['The Paleo-Hebrew reads from right to left: each line begins at the right margin. Every verse opens with its '
               f'small {"gold " if ink != "black" else ""}number, set to the right of its first word; the large numerals mark '
               'the chapters. The running head at the top of each page names the book and the chapters on that page.',
               'MARKS',
               'Every word stands in the same place in the companion Transliterations volume, so a line can be read here and '
               'sounded out there.']
    elif kind == 'translit':
        txt = ['Each chapter runs as one paragraph. Every verse opens with its small '
               f'{"gold " if ink != "black" else ""}number and the large numerals mark the chapters. The running head at the '
               'top of each page names the book and the chapters on that page.',
               'Punctuation and quotation marks show where each sentence and each speech begins and ends.',
               'Every word here answers to the same word in the companion Paleo volume, in the same place, so a line can be '
               'traced back to the letters as they are written.']
    else:
        txt = ['The roots are in the order of the Paleo-Hebrew alphabet; a large letter opens each section, and the running '
               'head names the first and last entry on the page. Each entry gives:',
               '<b>The root</b> in Paleo-Hebrew, its <b>transliteration</b>, its <b>Strong’s number</b> and how many times it '
               'occurs. Below: <b>the gloss</b>, the root’s meaning in this edition; <b>Built from</b>, the roots a name or word '
               'is made of; <b>First usage</b>, the verse where it first appears; <b>Same letters</b>, the other Strong’s '
               'numbers spelled with the same letters, each with its own gloss and first usage.',
               'The glosses are the author’s own. Where he has not yet written one, the main sense from Strong’s dictionary '
               f'stands in its place. The lexicon keeps growing at {SITE}.']
    for x in txt:
        if x != 'MARKS':
            fl.append(Paragraph(x, body))
            continue
        marks = [('׃', 'ends a verse'),
                 ('־', 'joins two words into one unit (a dash in the Transliterations edition)'),
                 ('׀', 'marks a pause within a verse')]
        rows = [[Paragraph(f'<font name="Paleo" size="{s * 1.8:.1f}" color="{MARK_GREY if ink != "black" else "#000000"}">{m}</font>',
                           ParagraphStyle('mk', fontName='Paleo', fontSize=s * 1.8, leading=s * 1.9, alignment=TA_CENTER)),
                 Paragraph(html.escape(d), ParagraphStyle('md', fontName='Text', fontSize=s, leading=s * 1.3))] for m, d in marks]
        t = Table(rows, colWidths=[geo.text_w * 0.1, geo.text_w * 0.9])
        t.setStyle(TableStyle([('VALIGN', (0, 0), (-1, -1), 'MIDDLE'), ('FONT', (0, 0), (-1, -1), 'Text', s),
                               ('BOTTOMPADDING', (0, 0), (-1, -1), 2), ('TOPPADDING', (0, 0), (-1, -1), 2)]))
        fl += [t, Spacer(1, s * 0.5)]
    return fl


def front_matter(path, geo, kind, toc, ink, colour):
    """Half-title, title page, copyright, contents and the guide sheet. toc = [(title, page, chapters)]. Two passes: the
    contents names the guide's page, which depends on how long the contents runs."""
    guide = 7
    for _ in range(3):
        doc = FrontDoc(path, geo, f'Bloodline Descendant Bible {EDITION_NAME[kind]}')
        fl = [half_title(kind, ink), PageBreak(), Spacer(1, 1), PageBreak(),
              title_page(kind, ink), PageBreak(), copyright_page(kind, ink), PageBreak()]
        fl += contents_flowables(kind, toc, ink, geo, guide)
        fl.append(RectoStart())
        fl += guide_flowables(kind, ink, colour, geo)
        doc.build(fl)
        if doc.guide_page == guide:
            return doc.page
        guide = doc.guide_page
    return doc.page


class RectoStart(Flowable):
    """Placed right after a page break: on a left-hand page it adds one more break, so what follows opens on a right-hand
    page (the left one stays blank, no folio)."""

    def wrap(self, aw, ah):
        return 0, 0

    def draw(self):
        pass


def _front_after(self, fl):
    if isinstance(fl, Numbered):
        self.numbered.add(self.page)
        if getattr(fl, '_guide', False):
            self.guide_page = self.page
FrontDoc.afterFlowable = _front_after


def _front_handle_flowable(self, flowables):
    f = flowables[0] if flowables else None
    if isinstance(f, RectoStart):
        flowables.pop(0)
        ending = self.page
        self.handle_pageBreak()
        if ending % 2 == 1:             # the page that just ended was a recto: the next is a verso, leave it blank
            flowables.insert(0, PageBreak())
            flowables.insert(0, Spacer(1, 1))
        return
    return BaseDocTemplate.handle_flowable(self, flowables)
FrontDoc.handle_flowable = _front_handle_flowable


def build_volume(kind, args, colour, st, books=None, entries=None):
    from pypdf import PdfReader, PdfWriter
    geo = Geometry(args.trim, args.inside, args.outside, args.top, args.bottom)
    tag = '' if args.ink == 'colour' else '-ink'
    part_dir = os.path.join(BUILD, f'{kind}{tag}{args.out_suffix}')
    os.makedirs(part_dir, exist_ok=True)
    base = args.size
    parts = []      # (pdf path, first folio, [(level, title, folio)])
    folio = 1
    t0 = time.time()
    if kind == 'lexicon':
        def head_fn(doc, n):
            pe = doc.page_entries.get(n)
            return f'{pe[0]} — {pe[1]}' if pe else 'Lexicon'
        path = os.path.join(part_dir, 'lexicon.pdf')
        doc = BookDoc(path, geo, 'Lexicon', folio, columns=2, head_fn=head_fn, title=TITLE[kind])
        doc.build(lexicon_flowables(entries, args.ink, st, base * 0.95))
        parts.append((path, folio, doc.marks, ''))
        folio += doc.page
    else:
        make = translit_flowables if kind == 'translit' else paleo_flowables
        for i, b in enumerate(books, 1):
            if folio % 2 == 0:
                folio += 1          # every book opens on a right-hand page (a blank verso goes before it)
            path = os.path.join(part_dir, f'{i:03d}-{b["id"]}.pdf')
            doc = BookDoc(path, geo, b['name'], folio, columns=args.columns, title=f'{TITLE[kind]} - {b["name"]}')
            doc.build(make(b, colour, args.ink, st, base))
            parts.append((path, folio, doc.marks, len(b['chapters'])))
            log(f'  [{i}/{len(books)}] {b["name"]}: {doc.page} pages (from p. {folio}, {time.time() - t0:.0f} s)')
            folio += doc.page
    # contents: books (or letters, for the lexicon)
    toc = [(title, page, nch) for _p, _f, marks, nch in parts for (lvl, title), page in marks if lvl == 0]
    front = os.path.join(part_dir, '000-front.pdf')
    front_matter(front, geo, kind, toc, args.ink, colour)

    w = PdfWriter()
    w.append(front)
    n_front = len(w.pages)
    if n_front % 2:
        w.add_blank_page(geo.W, geo.H)
        n_front += 1
    page_index = {}           # folio -> index in the volume
    for path, first, marks, _n in parts:
        while len(w.pages) - n_front + 1 < first:      # blank versos before a book that opens on a recto
            w.add_blank_page(geo.W, geo.H)
        start = len(w.pages)
        w.append(path)
        for (lvl, title), page in marks:
            page_index.setdefault((lvl, title, page), start + (page - first))
    parent = None
    for path, first, marks, _n in parts:
        for (lvl, title), page in marks:
            idx = page_index[(lvl, title, page)]
            if lvl == 0:
                parent = w.add_outline_item(title=title, page_number=idx)
            else:
                w.add_outline_item(title=title, page_number=idx, parent=parent)
    full = f'Bloodline Descendant Bible {EDITION_NAME[kind]}' + (f' - {EDITION["label"]}: {EDITION.get("range", "")}' if EDITION.get('label') else '')
    w.add_metadata({'/Title': full, '/Author': AUTHOR,
                    '/Subject': VOLUME_LINE or TITLE[kind]})          # the cover maker reads the volume line from here
    if args.ingram:
        ingram_finish(w, geo, full)
    out = os.path.join(OUT_DIR, f'{FILE[kind]}{tag}{args.out_suffix}{"-IngramSpark" if args.ingram else ""}.pdf')
    tmp = out + '.tmp'
    with open(tmp, 'wb') as f:
        w.write(f)
    os.replace(tmp, out)
    log(f'{TITLE[kind]}: {len(w.pages)} pages -> {os.path.relpath(out, OUT_DIR)} ({time.time() - t0:.0f} s)')
    log(f'@@result {json.dumps({"file": os.path.basename(out), "pages": len(w.pages), "trim": a_trim(geo), "kind": kind, "volume": VOLUME_LINE})}')
    return out


def set_edition(kind, books, vol, all_groups):
    """EDITION for the volume being set: the cover's wording, its ISBN (the registered split only), every volume of the set."""
    def rng(g):
        return VOLUME_RANGE.get(g[0]['id']) or f"{g[0]['name']} – {g[-1]['name']}"
    EDITION.clear()
    if kind == 'lexicon':
        EDITION['isbn'] = ISBN.get(('lexicon', 0), '')
        return
    first = books[0]['id'] if books else 0
    EDITION['isbn'] = ISBN.get((kind, first), '') if vol else ''
    if vol:
        EDITION['label'] = f'Volume {ROMAN_UP[vol]}'
        EDITION['range'] = rng(books)
        EDITION['all'] = [(f'Volume {ROMAN_UP[i]}', rng(g), g[0]['id']) for i, g in enumerate(all_groups, 1)]
    if vol and not EDITION['isbn']:
        log(f'  ! no ISBN registered for {kind} volume starting at canon id {first}: the copyright page has no ISBN line')


# ---------------------------------------------------------------------------- main
def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('what', choices=['translit', 'paleo', 'lexicon', 'all'])
    ap.add_argument('--base-url', default='http://localhost:3000')
    ap.add_argument('--ink', choices=['colour', 'black'], default='colour')
    ap.add_argument('--trim', default='6x9', help='6x9, 8.5x11, letter … or any WxH in inches (6.14x9.21)')
    ap.add_argument('--title', default='', help='the book title on the title page and in the PDF (default: the book\'s own)')
    ap.add_argument('--no-fill', action='store_true', help='lexicon: leave an entry with no gloss of yours "not yet glossed" instead of using server/book-glosses.json')
    ap.add_argument('--size', type=float, default=10.5, help='body text size in points')
    ap.add_argument('--inside', type=float, default=0.8, help='binding-side margin, inches')
    ap.add_argument('--outside', type=float, default=0.55)
    ap.add_argument('--top', type=float, default=0.7)
    ap.add_argument('--bottom', type=float, default=0.7)
    ap.add_argument('--out-suffix', default='', help='added to the file name (keeps a test run from replacing the full book)')
    ap.add_argument('--paleo-scale', type=float, default=1.45, help='Paleo glyph size as a multiple of --size')
    ap.add_argument('--paleo-leading', type=float, default=1.75, help='Paleo line spacing as a multiple of the glyph size')
    ap.add_argument('--volumes', default='', help="split into volumes: 'ingram4' (the registered IngramSpark set, the --print default: Genesis–2 Samuel / 1 Kings–1 Enoch / 2 Enoch–Story of Melchizedek / Josephus), 'ingram3', 'reader4' (Genesis–Nehemiah / 1 Esdras–Odes / Matthew–Jewish War / Antiquities) or the canon ids that open each volume, e.g. 1,81,40,220")
    ap.add_argument('--print', action='store_true', help='the printable set: US Letter, two columns, 9.5 pt, tighter Paleo, the four registered IngramSpark volumes (overridable)')
    ap.add_argument('--ingram', action='store_true', help='IngramSpark-ready files: CMYK (black text in black ink only, total ink <= 240%%), PDF/X-1a:2001 marks, 0.125" bleed, even page count -> *-IngramSpark.pdf')
    ap.add_argument('--columns', type=int, choices=[1, 2], default=1, help='text columns for the transliteration / Paleo books')
    ap.add_argument('--only-volume', default='', help='build only these volume numbers of the split, e.g. 2 or 2,3 (the others are skipped)')
    ap.add_argument('--books', default='', help='comma-separated canon ids, for a test run')
    ap.add_argument('--jobs', type=int, default=6, help='parallel API requests')
    ap.add_argument('--reuse-lines', action='store_true', help='use books/.build/corpus-lines.jsonl from the last run')
    a = ap.parse_args()
    if a.print:
        set_ = {a_.dest for a_ in ap._actions if any(o in sys.argv for o in a_.option_strings)}
        for k, v in dict(trim='8.5x11', columns=2, size=9.5, paleo_scale=1.3, paleo_leading=1.4, inside=0.9, outside=0.6,
                         volumes='ingram4').items():
            if k not in set_: setattr(a, k, v)
    global PALEO_SCALE, PALEO_LEADING, FILL
    trim_size(a.trim)
    if a.title:
        for k in TITLE:
            TITLE[k] = a.title
    if not a.no_fill:
        FILL = BookGlosses()
    if a.ingram:
        use_cmyk()
    PALEO_SCALE, PALEO_LEADING = a.paleo_scale, a.paleo_leading
    os.makedirs(BUILD, exist_ok=True)
    register_fonts()
    colour = load_colours(a.ink)
    st = styles(a.size)
    want = ['translit', 'paleo', 'lexicon'] if a.what == 'all' else [a.what]

    if 'translit' in want or 'paleo' in want:
        lines = os.path.join(BUILD, 'corpus-lines.jsonl')
        if not (a.reuse_lines and os.path.exists(lines)):
            log(f'reading every verse from {a.base_url} ...')
            lines = extract_lines(a.base_url, a.books, a.jobs)
        books = read_lines(lines)
        if a.books:
            keep = {int(x) for x in a.books.split(',') if x.strip()}
            books = [b for b in books if b['id'] in keep]
        groups = [('', books)]
        if a.volumes:
            starts = [int(x) for x in VOLUME_PRESETS.get(a.volumes, a.volumes).split(',') if x.strip()]
            groups, cur = [], []
            for b in books:
                if b['id'] in starts and cur:
                    groups.append(cur); cur = []
                cur.append(b)
            if cur: groups.append(cur)
            groups = [(f'-Vol-{i}-of-{len(groups)}', g) for i, g in enumerate(groups, 1)]
        global VOLUME_LINE
        suffix0 = a.out_suffix
        for kind in ('translit', 'paleo'):
            if kind not in want: continue
            for vi, (vtag, g) in enumerate(groups, 1):
                if a.only_volume and vtag and str(vi) not in a.only_volume.split(','): continue
                VOLUME_LINE = (f'Volume {vi} of {len(groups)} · {g[0]["name"]} – {g[-1]["name"]}' if vtag else '')
                set_edition(kind, g, vi if vtag else 0, [gg for _t, gg in groups] if vtag else [])
                a.out_suffix = suffix0 + vtag
                log(f'{TITLE[kind]}{(" " + VOLUME_LINE) if vtag else ""}: setting {len(g)} books ...')
                build_volume(kind, a, colour, st, books=g)
        a.out_suffix = suffix0
    if 'lexicon' in want:
        set_edition('lexicon', [], 0, [])
        entries = fetch_lexicon(a.base_url, a.jobs)
        build_volume('lexicon', a, colour, st, entries=entries)


if __name__ == '__main__':
    main()
