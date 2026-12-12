#!/usr/bin/env python3
"""
export-book-cover.py - a full-wrap print cover (back + spine + front, with bleed or case wrap) for a book made by
export-corpus-books.py. Vector text in the books' own faces (Alegreya + BLD Paleo); an optional front picture.

    python export-book-cover.py --config cover.json        # every setting in one JSON (the admin dashboard writes it)
    python export-book-cover.py --config cover.json --interior BLD-Bible-Paleo-Hebrew-Vol-1-of-3-IngramSpark.pdf

The size comes from the interior PDF it is made for (trim from its TrimBox, page count, volume line from its /Subject),
unless the config says otherwise. Spine width = pages x paper caliper (0.002252" a page = white / standard colour 50#)
or the "spine" given — IngramSpark sets the real spine in its cover template generator; copy that number into "spine".

Writes <OUT_DIR>/covers/<name>-COVER.pdf (+ -COVER-guides.pdf with trim / spine / safe lines when "guides" is on).
"""
import argparse, importlib.util, json, os, re, sys, time

from reportlab.lib.units import inch
from reportlab.pdfgen import canvas as rl_canvas
from reportlab.pdfbase.pdfmetrics import stringWidth

HERE = os.path.dirname(os.path.abspath(__file__))
_spec = importlib.util.spec_from_file_location('ecb', os.path.join(HERE, 'export-corpus-books.py'))
ecb = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(ecb)          # fonts, CMYK, output dirs - one copy
log = ecb.log

DEFAULTS = {
    'interior': '', 'pages': None, 'trim': '',
    'binding': 'paperback',            # paperback | case (hardcover case laminate)
    'caliper': 0.002252,               # inches a page
    'spine': None,                     # inches - from the printer's template; wins over pages x caliper
    'bleed': 0.125,                    # paperback: bleed past the trim on every outside edge
    'wrap': 0.75,                      # case: board wrap on every outside edge (replaces bleed)
    'hinge': 0.0,                      # case: hinge between the spine and each board
    'board': 0.0,                      # case: how much bigger each board is than the trim (width), inches
    'safe': 0.375,                     # keep text this far inside the trim / fold
    'ingram': True, 'guides': True,
    'background': '#120d09', 'accent': '#d9b45a', 'text': '#efe6d2', 'muted': '#b9ab8f',
    'frame': True,
    'titleLines': ['BLOODLINE', 'DESCENDANT', 'BIBLE'],
    'subtitle': '',
    'mark': '𐤀𐤕',
    'image': '', 'imageShape': 'arch',          # arch | rect | none
    'authorPaleo': '', 'author': 'MaAratz Alachazayanadar Yahawaban',
    'volumeLabel': '', 'volumeRange': '',        # blank = read from the interior ("VOLUME I", "GENESIS – ODES OF SOLOMON")
    'spineTitle': 'BLDBIBLE', 'spineSub': '', 'spineNumber': '',
    'series': 'THE BLOODLINE DESCENDANT VERSION',
    'backText': '', 'backSite': 'BLDBIBLE.COM',
    'backClosing': 'Immerse yourself in the walk.\nAnd may Yah order your steps.',
    'barcode': True, 'barcodeW': 2.0, 'barcodeH': 1.2,
    'fileName': '',
}

ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII']


def hexrgb(h):
    h = h.lstrip('#')
    if len(h) == 3:
        h = ''.join(c * 2 for c in h)
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))


def interior_info(path):
    from pypdf import PdfReader
    r = PdfReader(path)
    pg = r.pages[0]
    box = pg.trimbox if '/TrimBox' in pg else pg.mediabox
    w, h = float(box.width) / 72, float(box.height) / 72
    meta = r.metadata or {}
    sub = str(meta.get('/Subject') or '')
    title = str(meta.get('/Title') or '')
    vol = sub if sub.startswith('Volume') else (title.split(' - ', 2)[2] if title.count(' - ') >= 2 else '')
    return {'pages': len(r.pages), 'trim': (round(w, 3), round(h, 3)), 'volume': vol, 'title': title}


class Cover:
    def __init__(self, cfg):
        self.c = cfg
        tw, th = cfg['_trim']
        case = cfg['binding'] == 'case'
        self.edge = cfg['wrap'] if case else cfg['bleed']
        self.hinge = cfg['hinge'] if case else 0.0
        self.pw = tw + (cfg['board'] if case else 0.0)          # panel (board) width
        self.ph = th
        self.spine = cfg['_spine']
        self.W = 2 * self.edge + 2 * self.pw + 2 * self.hinge + self.spine
        self.H = 2 * self.edge + self.ph
        # x of each part, in inches from the left of the sheet
        self.back_x = self.edge
        self.spine_x = self.edge + self.pw + self.hinge
        self.front_x = self.spine_x + self.spine + self.hinge
        self.y0 = self.edge

    # ---- drawing helpers
    def col(self, k):
        return hexrgb(self.c[k])

    def text_c(self, cv, s, x, y, font, size, colour, tracking=0):
        cv.setFillColorRGB(*colour)
        if tracking:
            w = stringWidth(s, font, size) + tracking * (len(s) - 1)
            cv.saveState()                 # character spacing is page state: keep it to this line
            t = cv.beginText(x * inch - w / 2, y * inch)
            t.setFont(font, size)
            t.setCharSpace(tracking)
            t.textOut(s)
            cv.drawText(t)
            cv.restoreState()
        else:
            cv.setFont(font, size)
            cv.drawCentredString(x * inch, y * inch, s)

    def fit(self, s, font, size, width_in, tracking=0):
        while size > 5 and stringWidth(s, font, size) + tracking * max(0, len(s) - 1) > width_in * inch:
            size -= 0.5
        return size

    def paleo(self, cv, word, x, y, size, colour):
        """Paleo drawn right to left (reportlab sets left to right): the letters reversed, spaces kept."""
        vis = word[::-1]
        self.text_c(cv, vis, x, y, 'Paleo', size, colour)

    def wrap_lines(self, text, font, size, width_in):
        out = []
        for para in text.split('\n'):
            words, line = para.split(), ''
            for w in words:
                t = (line + ' ' + w).strip()
                if stringWidth(t, font, size) <= width_in * inch:
                    line = t
                else:
                    if line:
                        out.append(line)
                    line = w
            out.append(line)
        return out

    def rule(self, cv, x0, x1, y, colour, dot=True):
        cv.setStrokeColorRGB(*colour)
        cv.setLineWidth(0.6)
        cv.line(x0 * inch, y * inch, x1 * inch, y * inch)
        if dot:
            cv.setFillColorRGB(*colour)
            for x in (x0, x1):
                cv.circle(x * inch, y * inch, 1.1, stroke=0, fill=1)

    # ---- the parts
    def background(self, cv):
        cv.setFillColorRGB(*self.col('background'))
        cv.rect(0, 0, self.W * inch, self.H * inch, stroke=0, fill=1)

    def frame(self, cv, x):
        if not self.c['frame']:
            return
        m = self.c['safe'] * 0.8
        cv.setStrokeColorRGB(*self.col('accent'))
        cv.setLineWidth(1.1)
        cv.rect((x + m) * inch, (self.y0 + m) * inch, (self.pw - 2 * m) * inch, (self.ph - 2 * m) * inch, stroke=1, fill=0)

    def front(self, cv):
        c, x, gold, txt = self.c, self.front_x, self.col('accent'), self.col('text')
        self.frame(cv, x)
        cx = x + self.pw / 2
        inner = self.pw - 2 * c['safe'] - 0.3
        y = self.y0 + self.ph - c['safe'] - 0.55
        lines = [l for l in (c['titleLines'] or []) if l.strip()]
        size = min(self.fit(l, 'Text-Bd', 40, inner, 3) for l in lines) if lines else 36
        for l in lines:
            self.text_c(cv, l, cx, y, 'Text-Bd', size, gold, tracking=size * 0.12)
            y -= size * 1.02 / 72
        if c['subtitle']:
            ss = self.fit(c['subtitle'], 'Text-Bd', size * 0.8, inner)
            self.text_c(cv, c['subtitle'], cx, y + 0.04, 'Text-Bd', ss, txt)
            y -= ss * 1.2 / 72
        y -= 0.12
        if c['mark']:
            self.paleo(cv, c['mark'], cx, y - 0.06, 20, gold)
            self.rule(cv, cx - inner / 2 + 0.2, cx - 0.35, y, gold)
            self.rule(cv, cx + 0.35, cx + inner / 2 - 0.2, y, gold)
            y -= 0.45
        # bottom block, from the foot up: volume label, range, author
        yb = self.y0 + c['safe'] + 0.35
        if c['_volumeLabel']:
            self.text_c(cv, c['_volumeLabel'], cx, yb, 'Text-Bd', 18, gold, tracking=2)
            yb += 0.38
        if c['_volumeRange']:
            rs = self.fit(c['_volumeRange'], 'Text', 12, inner, 1)
            self.text_c(cv, c['_volumeRange'], cx, yb, 'Text', rs, txt, tracking=1)
            yb += 0.5
        if c['author']:
            self.text_c(cv, c['author'], cx, yb, 'Text', self.fit(c['author'], 'Text', 12.5, inner), txt)
            yb += 0.28
        if c['authorPaleo']:
            self.paleo(cv, c['authorPaleo'], cx, yb, self.fit(c['authorPaleo'], 'Paleo', 22, inner), gold)
            yb += 0.42
        # picture between
        img = c.get('_imagePath')
        if img and c['imageShape'] != 'none':
            top, bot = y - 0.1, yb + 0.1
            self.picture(cv, img, cx, bot, min(inner * 0.78, (top - bot) * 0.75), top - bot)

    def picture(self, cv, path, cx, bot, w, h):
        from reportlab.lib.utils import ImageReader
        from PIL import Image
        im = Image.open(path)
        if self.c['ingram'] and im.mode != 'CMYK':
            im = im.convert('RGB').convert('CMYK')
        ir = ImageReader(im)
        iw, ih = im.size
        # cover the box (crop the picture's overflow), keep the aspect
        s = max(w / iw, h / ih)
        dw, dh = iw * s, ih * s
        x0, y0 = cx - w / 2, bot
        cv.saveState()
        p = cv.beginPath()
        if self.c['imageShape'] == 'arch':
            r = w / 2
            p.moveTo(x0 * inch, y0 * inch)
            p.lineTo(x0 * inch, (y0 + h - r) * inch)
            p.arcTo(x0 * inch, (y0 + h - 2 * r) * inch, (x0 + w) * inch, (y0 + h) * inch, startAng=180, extent=-180)
            p.lineTo((x0 + w) * inch, y0 * inch)
            p.close()
        else:
            p.rect(x0 * inch, y0 * inch, w * inch, h * inch)
        cv.clipPath(p, stroke=0, fill=0)
        cv.drawImage(ir, (cx - dw / 2) * inch, (y0 + h / 2 - dh / 2) * inch, dw * inch, dh * inch, mask='auto')
        cv.restoreState()
        cv.setStrokeColorRGB(*self.col('accent'))
        cv.setLineWidth(1.4)
        cv.drawPath(p, stroke=1, fill=0)

    def spine_part(self, cv):
        c, gold = self.c, self.col('accent')
        if self.spine < 0.25:
            log(f'  spine is {self.spine:.3f}" - too thin for spine text (printers want about 0.25" or more); left blank')
            return
        cx = self.spine_x + self.spine / 2
        cv.setStrokeColorRGB(*gold)
        cv.setLineWidth(0.6)
        top, bot = self.y0 + c['safe'] * 0.8, self.y0 + self.ph - c['safe'] * 0.8
        for dx in (0.06, self.spine - 0.06):
            cv.line((self.spine_x + dx) * inch, top * inch, (self.spine_x + dx) * inch, bot * inch)
        label = c['spineTitle'] + (f'  ·  {c["spineSub"]}' if c['spineSub'] else '')
        num = c['_spineNumber']
        avail = self.ph - 2 * c['safe'] - (1.0 if num else 0.2)
        size = min(self.spine * 72 * 0.62, 30)
        size = self.fit(label, 'Text-Bd', size, avail, 1)
        cv.saveState()
        cv.translate(cx * inch, (self.y0 + self.ph - c['safe']) * inch)
        cv.rotate(-90)
        cv.setFillColorRGB(*gold)
        cv.setFont('Text-Bd', size)
        cv.drawString(0, -size * 0.35, label)
        cv.restoreState()
        if num:
            ns = min(self.spine * 72 * 0.6, 34)
            self.text_c(cv, num, cx, self.y0 + c['safe'] + 0.25, 'Text-Bd', ns, gold)

    def back(self, cv):
        c, x, gold, txt, muted = self.c, self.back_x, self.col('accent'), self.col('text'), self.col('muted')
        self.frame(cv, x)
        cx = x + self.pw / 2
        inner = self.pw - 2 * c['safe'] - 0.5
        y = self.y0 + self.ph - c['safe'] - 0.55
        if c['mark']:
            self.paleo(cv, c['mark'], cx, y, 18, gold)
            y -= 0.38
        if c['series']:
            ss = self.fit(c['series'], 'Text-Bd', 11, inner, 1.5)
            self.text_c(cv, c['series'], cx, y, 'Text-Bd', ss, gold, tracking=1.5)
            y -= 0.1
            self.rule(cv, cx - 1.0, cx + 1.0, y, gold, dot=False)
            y -= 0.22
        vl = ' · '.join(v for v in (c['_volumeLabel'] and c['_volumeLabelLong'], c['_volumeRange']) if v)
        if vl:
            self.text_c(cv, vl, cx, y, 'Text', self.fit(vl, 'Text', 8.5, inner, 1), gold, tracking=1)
            y -= 0.35
        size, lead = 11, 15
        for para in [p for p in re.split(r'\n\s*\n', c['backText'] or '') if p.strip()]:
            for line in self.wrap_lines(' '.join(para.split()), 'Text', size, inner):
                cv.setFillColorRGB(*txt)
                cv.setFont('Text', size)
                cv.drawString((cx - inner / 2) * inch, y * inch, line)
                y -= lead / 72
            y -= 0.12
        if c['backSite']:
            y -= 0.2
            sw = stringWidth(c['backSite'], 'Text-Bd', 13) / 72 + 0.25
            self.rule(cv, cx - sw / 2 - 1.0, cx - sw / 2, y + 0.05, gold)
            self.rule(cv, cx + sw / 2, cx + sw / 2 + 1.0, y + 0.05, gold)
            self.text_c(cv, c['backSite'], cx, y, 'Text-Bd', 13, gold, tracking=0.5)
            y -= 0.45
        for line in (c['backClosing'] or '').split('\n'):
            if line.strip():
                self.text_c(cv, line.strip(), cx, y, 'Text-Bd', 12.5, gold)
                y -= 0.24
        if c['barcode']:
            bw, bh = c['barcodeW'], c['barcodeH']
            bx = x + self.pw - c['safe'] - 0.15 - bw
            by = self.y0 + c['safe'] + 0.15
            cv.setFillColorRGB(1, 1, 1)
            cv.rect(bx * inch, by * inch, bw * inch, bh * inch, stroke=0, fill=1)
            self.text_c(cv, 'ISBN / barcode', bx + bw / 2, by + bh / 2 - 0.03, 'Text', 7, (0.55, 0.55, 0.55))

    def guides(self, cv):
        cv.setLineWidth(0.5)
        cv.setStrokeColorRGB(0, 0.6, 0.9)
        cv.setDash(4, 3)
        e, s = self.edge, self.c['safe']
        cv.rect(e * inch, e * inch, (self.W - 2 * e) * inch, self.ph * inch)                     # trim / fold
        for xx in (self.spine_x, self.spine_x + self.spine):
            cv.line(xx * inch, 0, xx * inch, self.H * inch)                                        # spine folds
        if self.hinge:
            for xx in (self.spine_x - self.hinge, self.spine_x + self.spine + self.hinge):
                cv.line(xx * inch, 0, xx * inch, self.H * inch)
        cv.setStrokeColorRGB(0.9, 0.2, 0.5)
        for px in (self.back_x, self.front_x):
            cv.rect((px + s) * inch, (self.y0 + s) * inch, (self.pw - 2 * s) * inch, (self.ph - 2 * s) * inch)  # safe
        cv.setDash()
        cv.setFillColorRGB(0, 0.6, 0.9)
        cv.setFont('Text', 7)
        cv.drawString(e * inch + 4, (e + self.ph) * inch - 10,
                      f'sheet {self.W:.3f} x {self.H:.3f} in · panel {self.pw:.3f} x {self.ph:.3f} · spine {self.spine:.3f} · '
                      f'{"wrap" if self.c["binding"] == "case" else "bleed"} {self.edge}')

    def draw(self, path, guides=False):
        cv = rl_canvas.Canvas(path, pagesize=(self.W * inch, self.H * inch))
        cv.setTitle(self.c['_title'])
        cv.setAuthor('MaAratz - bldbible.com')
        self.background(cv)
        self.back(cv)
        self.spine_part(cv)
        self.front(cv)
        if guides:
            self.guides(cv)
        cv.showPage()
        cv.save()


def finish_pdfx(path, title, W, H, edge):
    """PDF/X-1a:2001 identification + output intent + TrimBox (the cover's trim = sheet minus bleed)."""
    from pypdf import PdfReader, PdfWriter
    from pypdf.generic import (ArrayObject, DictionaryObject, NameObject, TextStringObject, RectangleObject,
                               ByteStringObject)
    import hashlib
    w = PdfWriter(clone_from=PdfReader(path))
    for pg in w.pages:
        pg.bleedbox = RectangleObject([0, 0, W * 72, H * 72])
        pg.trimbox = RectangleObject([edge * 72, edge * 72, (W - edge) * 72, (H - edge) * 72])
    w._root_object[NameObject('/OutputIntents')] = ArrayObject([DictionaryObject({
        NameObject('/Type'): NameObject('/OutputIntent'), NameObject('/S'): NameObject('/GTS_PDFX'),
        NameObject('/OutputConditionIdentifier'): TextStringObject('CGATS TR 001'),
        NameObject('/RegistryName'): TextStringObject('http://www.color.org'),
        NameObject('/Info'): TextStringObject('U.S. Web Coated (SWOP) v2')})])
    stamp = time.strftime('D:%Y%m%d%H%M%S')
    w.add_metadata({'/Title': title, '/Author': 'MaAratz - bldbible.com', '/Creator': 'export-book-cover.py',
                    '/GTS_PDFXVersion': 'PDF/X-1:2001', '/GTS_PDFXConformance': 'PDF/X-1a:2001',
                    '/CreationDate': stamp, '/ModDate': stamp})
    w._info.get_object()[NameObject('/Trapped')] = NameObject('/False')
    w.pdf_header = b'%PDF-1.3'
    h = hashlib.md5((title + stamp).encode()).digest()
    w._ID = ArrayObject([ByteStringObject(h), ByteStringObject(h)])
    with open(path + '.tmp', 'wb') as f:
        w.write(f)
    os.replace(path + '.tmp', path)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--config', help='JSON settings (see DEFAULTS)')
    ap.add_argument('--interior', help='the book PDF (a name in the books folder, or a path)')
    a = ap.parse_args()
    cfg = dict(DEFAULTS)
    if a.config:
        with open(a.config, encoding='utf-8') as f:
            cfg.update({k: v for k, v in json.load(f).items() if v is not None and v != ''})
    if a.interior:
        cfg['interior'] = a.interior
    for k in ('caliper', 'bleed', 'wrap', 'hinge', 'board', 'safe', 'barcodeW', 'barcodeH'):
        cfg[k] = float(cfg[k])
    if isinstance(cfg['titleLines'], str):
        cfg['titleLines'] = cfg['titleLines'].split('\n')

    info = {}
    if cfg['interior']:
        ip = cfg['interior'] if os.path.isabs(cfg['interior']) else os.path.join(ecb.OUT_DIR, cfg['interior'])
        if not os.path.exists(ip):
            sys.exit(f'interior not found: {ip}')
        info = interior_info(ip)
        log(f'interior {os.path.basename(ip)}: {info["pages"]} pages, trim {info["trim"][0]} x {info["trim"][1]} in'
            + (f', {info["volume"]}' if info['volume'] else ''))
    cfg['_trim'] = ecb.trim_size(cfg['trim']) if cfg['trim'] else info.get('trim')
    if not cfg['_trim']:
        sys.exit('no trim size: give "trim" or an interior PDF')
    pages = int(cfg['pages'] or info.get('pages') or 0)
    if cfg['spine']:
        cfg['_spine'] = float(cfg['spine'])
    elif pages:
        cfg['_spine'] = round(pages * cfg['caliper'], 4)
    else:
        sys.exit('no spine width: give "spine", "pages" or an interior PDF')

    m = re.match(r'Volume (\d+) of (\d+)\s*·\s*(.+)', info.get('volume', ''))
    vn, vt, vr = (int(m.group(1)), int(m.group(2)), m.group(3)) if m else (0, 0, '')
    cfg['_volumeLabel'] = cfg['volumeLabel'] or (f'VOLUME {ROMAN[vn] if vn < len(ROMAN) else vn}' if vn else '')
    cfg['_volumeLabelLong'] = (cfg['volumeLabel'] or (f'VOLUME {ROMAN[vn]} OF {ROMAN[vt]}' if vn and vt < len(ROMAN) else '')).upper()
    cfg['_volumeRange'] = (cfg['volumeRange'] or vr).upper()
    cfg['_spineNumber'] = str(cfg['spineNumber'] or (vn if vn else ''))
    cfg['_title'] = ' '.join(cfg['titleLines']).title() + (f' {cfg["subtitle"]}' if cfg['subtitle'] else '') + ' - cover'
    if cfg['image']:
        ipath = cfg['image'] if os.path.isabs(cfg['image']) else os.path.join(ecb.OUT_DIR, '.assets', cfg['image'])
        if os.path.exists(ipath):
            cfg['_imagePath'] = ipath
        else:
            log(f'  ! picture not found: {ipath} - the front has no picture')

    if cfg['ingram']:
        ecb.use_cmyk()
    ecb.register_fonts()
    cov = Cover(cfg)
    name = cfg['fileName'] or (re.sub(r'(-IngramSpark)?\.pdf$', '', os.path.basename(cfg['interior'])) if cfg['interior'] else 'BLD-Bible')
    name = re.sub(r'[^\w .-]+', '-', name).strip()
    out_dir = os.path.join(ecb.OUT_DIR, 'covers')
    os.makedirs(out_dir, exist_ok=True)
    out = os.path.join(out_dir, f'{name}-COVER.pdf')
    cov.draw(out)
    if cfg['ingram']:
        finish_pdfx(out, cfg['_title'], cov.W, cov.H, cov.edge)
    log(f'cover: {cov.W:.3f} x {cov.H:.3f} in (spine {cov.spine:.3f}", {pages or "?"} pages, {cfg["binding"]}) -> covers/{os.path.basename(out)}')
    res = {'file': 'covers/' + os.path.basename(out), 'width': round(cov.W, 3), 'height': round(cov.H, 3),
           'spine': cov.spine, 'pages': pages}
    if cfg['guides']:
        g = os.path.join(out_dir, f'{name}-COVER-guides.pdf')
        cov.draw(g, guides=True)
        res['guides'] = 'covers/' + os.path.basename(g)
        log(f'  with guides (for checking, not for upload) -> covers/{os.path.basename(g)}')
    log(f'@@result {json.dumps(res)}')


if __name__ == '__main__':
    main()
