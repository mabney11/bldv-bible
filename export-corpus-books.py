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
}
VOLUME_STARTS = '1,81,40,220'   # Genesis, 1 Esdras, Matthew, Antiquities (reader order) — measured 2026-12-11: translit ~773/~792/767/480 pages (Lulu caps at 800)
VOLUME_LINE = ''      # 'Volume 2 of 4 · Joshua – Odes' on a volume's title page
PALEO_VNUM = 0.95   # Paleo book verse number size, x the Paleo glyph size (digits ~0.59 em vs glyphs 0.72 em -> just under glyph height); --paleo-verse-scale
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
        super().__init__(path, pagesize=(geo.W, geo.H), leftMargin=0, rightMargin=0, topMargin=0, bottomMargin=0,
                         title=kw.pop('title', head), author='MaAratz - bldbible.com', **kw)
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
        head = self.head_fn(self, n) if self.head_fn else self.head
        if head:
            canv.drawCentredString((x_left + x_right) / 2, y, head)
        canv.drawCentredString((x_left + x_right) / 2, self.geo.bottom - 0.3 * inch, str(n))
        canv.restoreState()

    def afterFlowable(self, fl):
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
    st['body'] = ParagraphStyle('bd', fontName='Text', fontSize=base, leading=base * 1.42, alignment=TA_JUSTIFY,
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
        fl.append(outlined(Paragraph(str(ch), st['chapter']), f"{chapter_name(book['name'])} {ch}", 1))
        out = []
        for v, heb, _pal in verses:
            words = []
            for before, parts, after in heb:
                runs = []
                for css, _alt, text in parts:
                    t = mixed(text)
                    if root_bold and (css or '').split()[:1] == ['root']:
                        t = f'<b>{t}</b>'
                    runs.append(f'<font color="{colour(css)}">{t}</font>')
                words.append(f'{mixed(before)}{"".join(runs)}{mixed(after)}')
            if words:
                vn = f'<font name="Text-Bd" size="{base * 0.62:.1f}" color="{GOLD if ink != "black" else "#000000"}"><super>{v}</super></font>'
                out.append(vn + ' ' + ' '.join(words))
        fl.append(LazyPara(' '.join(out), st['body']))
    return fl


def paleo_tokens(verses, colour, base, ink):
    size = base * PALEO_SCALE
    vsize = size * PALEO_VNUM
    vcol = GOLD if ink != 'black' else '#000000'
    toks = []
    for v, _heb, pal in verses:
        first = True
        for glyphs, mark in pal:
            segs = []
            if mark:   # the word's trailing mark stands to its left
                segs.append(('Paleo', size, MARK_GREY if ink != 'black' else '#000000', mark[::-1]))
            for css, _alt, paleo, is_mark in reversed(glyphs):
                segs.append(('Paleo', size, MARK_GREY if (is_mark and ink != 'black') else colour(css), paleo[::-1]))
            if first:   # the verse number stands to the right of its first word, never alone at a line's end
                segs.append(('Text', size * 0.4, vcol, ' '))
                segs.append(('Text-Bd', vsize, vcol, str(v)))
                first = False
            toks.append(segs)
    return toks


def paleo_flowables(book, colour, ink, st, base):
    fl = [outlined(Paragraph(html.escape(book['name']), st['booktitle']), book['name'], 0)]
    size = base * PALEO_SCALE
    for ch, verses in book['chapters']:
        fl.append(CondPageBreak(base * 8))
        fl.append(outlined(Paragraph(str(ch), st['chapter']), f"{chapter_name(book['name'])} {ch}", 1))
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
    for i, pg in enumerate(w.pages):
        # reportlab lists Helvetica (its starting font) on every page even when no text uses it; PDF/X needs every
        # listed font embedded, so an unused one is dropped and a used one is reported
        fonts = pg.get('/Resources', {}).get('/Font')
        if fonts is not None:
            fonts = fonts.get_object()
            data = pg.get_contents().get_data().decode('latin1') if pg.get_contents() is not None else ''
            for name in list(fonts.keys()):
                f = fonts[name].get_object()
                if '/FontDescriptor' in f or '/DescendantFonts' in f:
                    continue
                if re.search(re.escape(name) + r'\s+[\d.]+\s+Tf', data):
                    base14.append((i + 1, str(f.get('/BaseFont'))))
                else:
                    del fonts[name]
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
    w.add_metadata({'/Title': title, '/Author': 'MaAratz - bldbible.com', '/Creator': 'export-corpus-books.py',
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
def front_matter(path, geo, kind, toc, st, ink, stamp):
    """Title page + contents (roman folios). toc = [(title, page)]."""
    doc = BaseDocTemplate(path, pagesize=(geo.W, geo.H), leftMargin=geo.inside, rightMargin=geo.outside,
                          topMargin=geo.top, bottomMargin=geo.bottom, title=TITLE[kind], author='MaAratz - bldbible.com')
    roman = lambda n: ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x', 'xi', 'xii', 'xiii', 'xiv', 'xv',
                       'xvi', 'xvii', 'xviii', 'xix', 'xx'][n - 1] if n <= 20 else str(n)

    def deco(c, d):
        if d.page > 1:
            c.saveState(); c.setFont('Text', 8); c.setFillColor('#6b6257')
            c.drawCentredString(geo.W / 2, geo.bottom - 0.3 * inch, roman(d.page)); c.restoreState()
    doc.addPageTemplates([PageTemplate(id='f', frames=[Frame(geo.inside, geo.bottom, geo.text_w, geo.text_h, 0, 0, 0, 0)],
                                       onPage=deco)])
    gold = GOLD if ink != 'black' else '#000000'
    fl = [Spacer(1, geo.text_h * 0.22),
          Paragraph(f'<font name="Paleo" size="40" color="{gold}">{"𐤀𐤕"[::-1]}</font>', st['title']),
          Spacer(1, 22),
          Paragraph('The BLD Bible', st['sub']),
          Spacer(1, 8),
          Paragraph(html.escape(TITLE[kind]), st['title']),
          Spacer(1, 14)] + ([Paragraph(html.escape(VOLUME_LINE), st['sub']), Spacer(1, 10)] if VOLUME_LINE else []) + [
          Paragraph(f'bldbible.com · made {stamp}' + (' · black ink' if ink == 'black' else ''), st['sub']),
          Spacer(1, geo.text_h * 0.10),
          Paragraph('An English reading edition is available online at bldbible.com, where it is being translated and expanded live (as of December 2026). There, any book, chapter, or verse can also be exported as a PDF.', st['note']),
          PageBreak(),
          Paragraph('Contents', st['tochead'])]
    for title, page in toc:
        fl.append(Paragraph(f'{mixed(title, 14) if kind == "lexicon" else html.escape(title)}'
                            f'<font color="#6b6257">  {"." * 3} </font>{page}', st['toc']))
    doc.build(fl)


def build_volume(kind, args, colour, st, books=None, entries=None):
    from pypdf import PdfReader, PdfWriter
    geo = Geometry(args.trim, args.inside, args.outside, args.top, args.bottom)
    stamp = date.today().isoformat()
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
        parts.append((path, folio, doc.marks))
        folio += doc.page
    else:
        make = translit_flowables if kind == 'translit' else paleo_flowables
        for i, b in enumerate(books, 1):
            if folio % 2 == 0:
                folio += 1          # every book opens on a right-hand page (a blank verso goes before it)
            path = os.path.join(part_dir, f'{i:03d}-{b["id"]}.pdf')
            doc = BookDoc(path, geo, b['name'], folio, columns=args.columns, title=f'{TITLE[kind]} - {b["name"]}')
            doc.build(make(b, colour, args.ink, st, base))
            parts.append((path, folio, doc.marks))
            log(f'  [{i}/{len(books)}] {b["name"]}: {doc.page} pages (from p. {folio}, {time.time() - t0:.0f} s)')
            folio += doc.page
    # contents: books (or letters, for the lexicon)
    toc = [(title, page) for _p, _f, marks in parts for (lvl, title), page in marks if lvl == 0]
    front = os.path.join(part_dir, '000-front.pdf')
    front_matter(front, geo, kind, toc, st, args.ink, stamp)

    w = PdfWriter()
    w.append(front)
    n_front = len(w.pages)
    if n_front % 2:
        w.add_blank_page(geo.W, geo.H)
        n_front += 1
    page_index = {}           # folio -> index in the volume
    for path, first, marks in parts:
        while len(w.pages) - n_front + 1 < first:      # blank versos before a book that opens on a recto
            w.add_blank_page(geo.W, geo.H)
        start = len(w.pages)
        w.append(path)
        for (lvl, title), page in marks:
            page_index.setdefault((lvl, title, page), start + (page - first))
    parent = None
    for path, first, marks in parts:
        for (lvl, title), page in marks:
            idx = page_index[(lvl, title, page)]
            if lvl == 0:
                parent = w.add_outline_item(title=title, page_number=idx)
            else:
                w.add_outline_item(title=title, page_number=idx, parent=parent)
    w.add_metadata({'/Title': f'The BLD Bible - {TITLE[kind]}', '/Author': 'MaAratz - bldbible.com',
                    '/Subject': VOLUME_LINE or TITLE[kind]})          # the cover maker reads the volume line from here
    if args.ingram:
        ingram_finish(w, geo, f'The BLD Bible - {TITLE[kind]}' + (f' - {VOLUME_LINE}' if VOLUME_LINE else ''))
    out = os.path.join(OUT_DIR, f'{FILE[kind]}{tag}{args.out_suffix}{"-IngramSpark" if args.ingram else ""}.pdf')
    tmp = out + '.tmp'
    with open(tmp, 'wb') as f:
        w.write(f)
    os.replace(tmp, out)
    log(f'{TITLE[kind]}: {len(w.pages)} pages -> {os.path.relpath(out, OUT_DIR)} ({time.time() - t0:.0f} s)')
    log(f'@@result {json.dumps({"file": os.path.basename(out), "pages": len(w.pages), "trim": a_trim(geo), "kind": kind, "volume": VOLUME_LINE})}')
    return out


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
    ap.add_argument('--paleo-verse-scale', type=float, default=0.95, help='Paleo book verse number size as a multiple of the Paleo glyph size')
    ap.add_argument('--paleo-scale', type=float, default=1.45, help='Paleo glyph size as a multiple of --size')
    ap.add_argument('--paleo-leading', type=float, default=1.75, help='Paleo line spacing as a multiple of the glyph size')
    ap.add_argument('--volumes', default='', help="split into volumes: 'ingram3' (IngramSpark, the --print default), 'reader4' (Genesis–Nehemiah / 1 Esdras–Odes / Matthew–Jewish War / Antiquities) or the canon ids that open each volume, e.g. 1,81,40,220")
    ap.add_argument('--print', action='store_true', help='the printable set: US Letter, two columns, 9.5 pt, tighter Paleo, IngramSpark\'s three volumes (overridable)')
    ap.add_argument('--ingram', action='store_true', help='IngramSpark-ready files: CMYK (black text in black ink only, total ink <= 240%%), PDF/X-1a:2001 marks, 0.125" bleed, even page count -> *-IngramSpark.pdf')
    ap.add_argument('--columns', type=int, choices=[1, 2], default=1, help='text columns for the transliteration / Paleo books')
    ap.add_argument('--books', default='', help='comma-separated canon ids, for a test run')
    ap.add_argument('--jobs', type=int, default=6, help='parallel API requests')
    ap.add_argument('--reuse-lines', action='store_true', help='use books/.build/corpus-lines.jsonl from the last run')
    a = ap.parse_args()
    if a.print:
        set_ = {a_.dest for a_ in ap._actions if any(o in sys.argv for o in a_.option_strings)}
        for k, v in dict(trim='8.5x11', columns=2, size=9.5, paleo_scale=1.3, paleo_leading=1.4, inside=0.9, outside=0.6,
                         volumes='ingram3').items():
            if k not in set_: setattr(a, k, v)
    global PALEO_SCALE, PALEO_LEADING, PALEO_VNUM, FILL
    trim_size(a.trim)
    if a.title:
        for k in TITLE:
            TITLE[k] = a.title
    if not a.no_fill:
        FILL = BookGlosses()
    if a.ingram:
        use_cmyk()
    PALEO_SCALE, PALEO_LEADING = a.paleo_scale, a.paleo_leading
    PALEO_VNUM = a.paleo_verse_scale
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
                VOLUME_LINE = (f'Volume {vi} of {len(groups)} · {g[0]["name"]} – {g[-1]["name"]}' if vtag else '')
                a.out_suffix = suffix0 + vtag
                log(f'{TITLE[kind]}{(" " + VOLUME_LINE) if vtag else ""}: setting {len(g)} books ...')
                build_volume(kind, a, colour, st, books=g)
        a.out_suffix = suffix0
    if 'lexicon' in want:
        entries = fetch_lexicon(a.base_url, a.jobs)
        build_volume('lexicon', a, colour, st, entries=entries)


if __name__ == '__main__':
    main()
