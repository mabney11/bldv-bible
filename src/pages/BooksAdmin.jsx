import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Link } from 'react-router-dom';
import { usePageTitle, pageTitle } from '../hooks/usePageTitle.js';
import { RemoveMark } from '../components/CloseRemove.jsx';
import './BooksAdmin.css';

/**
 * BooksAdmin — /admin/books (fieldy 2026-12-12): make the printed books and their covers ON THE SERVER, from the admin
 * dashboard — no local server. An "edition" = one named set of book settings + cover settings, saved on the server, so the
 * same texts can be printed in different looks. Server side: server/books-admin.js (export-corpus-books.py,
 * export-book-cover.py). One job at a time; files stay on the data volume until removed here.
 */

const API = '/api/admin/books';
const TRIMS = ['5.5x8.5', '6x9', '6.14x9.21', '7x10', '7.5x9.25', '8x10', '8.25x11', '8.5x11'];
const CALIPERS = [
  ['0.002252', 'White / standard colour 50# (0.002252" a page)'],
  ['0.0025', 'Cream 50# (0.0025")'],
  ['0.002347', 'Premium colour 70# (0.002347")'],
];

const BOOK_DEFAULTS = {
  what: 'lexicon', trim: '8.5x11', ink: 'colour', size: 9.5, columns: 2, inside: 0.9, outside: 0.6, top: 0.7, bottom: 0.7,
  paleoScale: 1.3, paleoLeading: 1.4, volumes: '', books: '', ingram: true, noFill: false, title: '', outSuffix: '', reuseLines: false,
};
const COVER_DEFAULTS = {
  binding: 'paperback', caliper: 0.002252, spine: '', pages: '', bleed: 0.125, wrap: 0.75, hinge: 0, board: 0, safe: 0.375,
  ingram: true, guides: true, frame: true,
  background: '#120d09', accent: '#d9b45a', text: '#efe6d2', muted: '#b9ab8f',
  titleLines: 'BLOODLINE\nDESCENDANT\nBIBLE', subtitle: '', mark: '𐤀𐤕',
  image: '', imageShape: 'arch', authorPaleo: '', author: 'MaAratz Alachazayanadar Yahawaban',
  volumeLabel: '', volumeRange: '', spineTitle: 'BLDBIBLE', spineSub: '', spineNumber: '',
  series: 'THE BLOODLINE DESCENDANT VERSION', backText: '', backSite: 'BLDBIBLE.COM',
  backClosing: 'Immerse yourself in the walk.\nAnd may Yah order your steps.', barcode: true, fileName: '',
};
const STARTERS = [
  { name: 'Lexicon · IngramSpark', book: { what: 'lexicon' }, cover: { subtitle: '(Lexicon)', spineSub: 'Lexicon' } },
  { name: 'Paleo · IngramSpark 3 volumes', book: { what: 'paleo', volumes: 'ingram3' }, cover: { subtitle: '(Paleo)', spineSub: 'Paleo' } },
  { name: 'Transliteration · IngramSpark 3 volumes', book: { what: 'translit', volumes: 'ingram3' }, cover: { subtitle: '(Transliteration)', spineSub: 'Transliteration' } },
];
const newId = () => Math.random().toString(36).slice(2, 10);
const fill = p => ({ id: p.id || newId(), name: p.name || 'New edition', book: { ...BOOK_DEFAULTS, ...(p.book || {}) },
                     cover: { ...COVER_DEFAULTS, ...(p.cover || {}) } });
const mb = n => (n / 1048576).toFixed(n > 1048576 * 10 ? 0 : 1) + ' MB';
const when = t => new Date(t).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

async function api(path, opts = {}) {
  const r = await fetch(API + path, { credentials: 'same-origin', ...opts });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(body.error || `${r.status} ${r.statusText}`);
  return body;
}

function Field({ label, hint, children, wide }) {
  return (
    <label className={'ba-field' + (wide ? ' ba-wide' : '')}>
      <span className="ba-label">{label}</span>
      {children}
      {hint ? <span className="ba-hint">{hint}</span> : null}
    </label>
  );
}

function TrimPicker({ value, onChange }) {
  const custom = !TRIMS.includes(value) && value !== 'letter';
  const [w, h] = String(value).split('x');
  return (
    <div className="ba-trim">
      <select value={custom ? 'custom' : value} onChange={e => onChange(e.target.value === 'custom' ? `${w || 6}x${h || 9}` : e.target.value)}>
        {TRIMS.map(t => <option key={t} value={t}>{t.replace('x', ' × ')} in</option>)}
        <option value="custom">Custom…</option>
      </select>
      {custom && (
        <span className="ba-trim-custom">
          <input type="number" step="0.01" min="3" max="14" value={w} onChange={e => onChange(`${e.target.value}x${h}`)} /> ×
          <input type="number" step="0.01" min="3" max="14" value={h} onChange={e => onChange(`${w}x${e.target.value}`)} /> in
        </span>
      )}
    </div>
  );
}

export default function BooksAdmin() {
  usePageTitle(pageTitle('Books & covers'));
  const [state, setState] = useState(null);
  const [err, setErr] = useState(null);
  const [profiles, setProfiles] = useState([]);
  const [cur, setCur] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [interior, setInterior] = useState('');
  const [jobId, setJobId] = useState(null);
  const [log, setLog] = useState('');
  const [job, setJob] = useState(null);
  const [armed, setArmed] = useState(null);
  const [filter, setFilter] = useState('');
  const logRef = useRef(null);
  const logSize = useRef(0);

  const load = useCallback(async () => {
    try {
      const s = await api('/state');
      setState(s);
      setErr(null);
      return s;
    } catch (e) { setErr(e.message); return null; }
  }, []);

  useEffect(() => {
    load().then(s => {
      if (!s) return;
      setProfiles((s.profiles.length ? s.profiles : STARTERS).map(fill));
      const run = s.jobs.find(j => j.status === 'running') || s.jobs[0];
      if (run) setJobId(run.id);
    });
  }, [load]);

  // follow the job's log
  useEffect(() => {
    if (!jobId) return;
    let stop = false, t;
    logSize.current = 0;
    setLog('');
    const tick = async () => {
      try {
        const r = await api(`/jobs/${jobId}/log?from=${logSize.current}`);
        if (stop) return;
        logSize.current += r.text.length;
        if (r.text) setLog(l => (l + r.text).slice(-200000));
        setJob(r.job);
        if (r.job.status === 'running') t = setTimeout(tick, 2000);
        else load();
      } catch (e) { if (!stop) setErr(e.message); }
    };
    tick();
    return () => { stop = true; clearTimeout(t); };
  }, [jobId, load]);
  useEffect(() => { if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight; }, [log]);

  const p = profiles[cur];
  const setBook = (k, v) => { setProfiles(ps => ps.map((x, i) => i === cur ? { ...x, book: { ...x.book, [k]: v } } : x)); setDirty(true); };
  const setCover = (k, v) => { setProfiles(ps => ps.map((x, i) => i === cur ? { ...x, cover: { ...x.cover, [k]: v } } : x)); setDirty(true); };
  const setName = v => { setProfiles(ps => ps.map((x, i) => i === cur ? { ...x, name: v } : x)); setDirty(true); };

  const save = async (list = profiles) => {
    try { await api('/profiles', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ profiles: list }) }); setDirty(false); }
    catch (e) { setErr(e.message); }
  };
  const addProfile = copy => {
    const n = fill(copy ? { ...JSON.parse(JSON.stringify(p)), id: newId(), name: p.name + ' (copy)' } : {});
    setProfiles(ps => [...ps, n]); setCur(profiles.length); setDirty(true);
  };
  const removeProfile = () => {
    if (armed !== 'profile') { setArmed('profile'); return; }
    const list = profiles.filter((_, i) => i !== cur);
    setProfiles(list); setCur(0); setArmed(null); save(list);
  };

  const run = async (type) => {
    try {
      if (dirty) await save();
      const body = type === 'book' ? { type, book: p.book }
        : { type, interior, cover: { ...p.cover, titleLines: p.cover.titleLines.split('\n') } };
      const r = await api('/jobs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      setJobId(r.job.id); setJob(r.job); load();
    } catch (e) { setErr(e.message); }
  };
  const stopJob = async () => { try { await api(`/jobs/${jobId}/stop`, { method: 'POST' }); load(); } catch (e) { setErr(e.message); } };
  const removeFile = async name => {
    if (armed !== name) { setArmed(name); return; }
    setArmed(null);
    try { await api(`/file?name=${encodeURIComponent(name)}`, { method: 'DELETE' }); load(); } catch (e) { setErr(e.message); }
  };
  const upload = async file => {
    try {
      const r = await fetch(`${API}/image?name=${encodeURIComponent(file.name)}`, { method: 'POST', credentials: 'same-origin',
        headers: { 'Content-Type': file.type || 'application/octet-stream' }, body: file });
      const b = await r.json(); if (!r.ok) throw new Error(b.error);
      setCover('image', b.name); load();
    } catch (e) { setErr(e.message); }
  };

  const books = useMemo(() => (state?.files || []).filter(f => !f.cover), [state]);
  const files = useMemo(() => (state?.files || []).filter(f => !filter || f.name.toLowerCase().includes(filter.toLowerCase())), [state, filter]);
  const running = state?.jobs?.some(j => j.status === 'running');

  // the cover's size, as the maker will work it out
  const size = useMemo(() => {
    if (!p) return null;
    const c = p.cover;
    const f = books.find(b => b.name === interior);
    const pages = Number(c.pages) || f?.pages || 0;
    const trim = (p.book.trim === 'letter' ? '8.5x11' : p.book.trim).split('x').map(Number);
    const spine = Number(c.spine) || (pages ? pages * Number(c.caliper) : 0);
    const caseB = c.binding === 'case';
    const edge = caseB ? Number(c.wrap) : Number(c.bleed);
    const pw = trim[0] + (caseB ? Number(c.board) : 0);
    const hinge = caseB ? Number(c.hinge) : 0;
    if (!spine) return { note: 'pick a book file (or type pages / spine) to size the cover' };
    return { W: 2 * edge + 2 * pw + 2 * hinge + spine, H: 2 * edge + trim[1], spine, pages };
  }, [p, books, interior]);

  if (err && !state) return <div className="ba-page"><p className="ba-err">{err}</p><Link to="/admin-login">Log in</Link></div>;
  if (!state || !p) return <div className="ba-page"><p>Loading…</p></div>;
  const b = p.book, c = p.cover;

  return (
    <div className="ba-page">
      <header className="ba-head">
        <Link to="/admin-login" className="ba-back">← Admin</Link>
        <h1>Books &amp; covers</h1>
        <span className="ba-dir" title={`scripts: ${state.scripts} · python: ${state.python}`}>files: {state.dir}</span>
      </header>
      {err && <p className="ba-err" onClick={() => setErr(null)}>{err}</p>}

      <section className="ba-card">
        <div className="ba-row">
          <Field label="Edition">
            <select value={cur} onChange={e => { setCur(Number(e.target.value)); setArmed(null); }}>
              {profiles.map((x, i) => <option key={x.id} value={i}>{x.name}</option>)}
            </select>
          </Field>
          <Field label="Name"><input value={p.name} onChange={e => setName(e.target.value)} /></Field>
          <div className="ba-actions">
            <button className="ba-btn ba-save" disabled={!dirty} onClick={() => save()}>{dirty ? 'Save editions' : 'Saved'}</button>
            <button className="ba-btn" onClick={() => addProfile(true)}>Duplicate</button>
            <button className="ba-btn" onClick={() => addProfile(false)}>New</button>
            <button className="ba-btn x-remove-btn" onClick={removeProfile}>
              <RemoveMark label={armed === 'profile' ? 'Sure? remove this edition' : 'Remove edition'} />
            </button>
          </div>
        </div>
      </section>

      <div className="ba-grid">
        <section className="ba-card">
          <h2>Book</h2>
          <div className="ba-form">
            <Field label="Which book">
              <select value={b.what} onChange={e => setBook('what', e.target.value)}>
                <option value="lexicon">Lexicon</option>
                <option value="translit">Paleo Hebrew Transliteration</option>
                <option value="paleo">Paleo Hebrew</option>
                <option value="all">All three</option>
              </select>
            </Field>
            <Field label="Trim size"><TrimPicker value={b.trim} onChange={v => setBook('trim', v)} /></Field>
            <Field label="Ink">
              <select value={b.ink} onChange={e => setBook('ink', e.target.value)}>
                <option value="colour">Colour (the site's morpheme colours)</option>
                <option value="black">Black only</option>
              </select>
            </Field>
            <Field label="Columns" hint="transliteration / Paleo (the lexicon is always two)">
              <select value={b.columns} onChange={e => setBook('columns', Number(e.target.value))}>
                <option value={1}>One</option><option value={2}>Two</option>
              </select>
            </Field>
            <Field label="Text size (pt)"><input type="number" step="0.5" value={b.size} onChange={e => setBook('size', e.target.value)} /></Field>
            <Field label="Paleo size ×" hint="× text size"><input type="number" step="0.05" value={b.paleoScale} onChange={e => setBook('paleoScale', e.target.value)} /></Field>
            <Field label="Paleo line spacing ×"><input type="number" step="0.05" value={b.paleoLeading} onChange={e => setBook('paleoLeading', e.target.value)} /></Field>
            <Field label="Margins (in)" hint="inside (binding) · outside · top · bottom">
              <span className="ba-four">
                {['inside', 'outside', 'top', 'bottom'].map(k => (
                  <input key={k} type="number" step="0.05" title={k} value={b[k]} onChange={e => setBook(k, e.target.value)} />
                ))}
              </span>
            </Field>
            <Field label="Volumes" hint="blank = one book · ingram3 · reader4 · or the canon ids that open each volume (1,20,202)">
              <input value={b.volumes} placeholder="one book" onChange={e => setBook('volumes', e.target.value)} />
            </Field>
            <Field label="Only these books" hint="canon ids, for a test (1,40)">
              <input value={b.books} placeholder="all" onChange={e => setBook('books', e.target.value)} />
            </Field>
            <Field label="Title" hint="blank = the book's own"><input value={b.title} onChange={e => setBook('title', e.target.value)} /></Field>
            <Field label="File name ending" hint="keeps a version from replacing another (-large-type)">
              <input value={b.outSuffix} onChange={e => setBook('outSuffix', e.target.value)} />
            </Field>
            <label className="ba-check"><input type="checkbox" checked={b.ingram} onChange={e => setBook('ingram', e.target.checked)} /> IngramSpark-ready (CMYK, PDF/X-1a, bleed, even pages)</label>
            <label className="ba-check"><input type="checkbox" checked={!b.noFill} onChange={e => setBook('noFill', !e.target.checked)} /> Lexicon: fill entries you have not glossed (book-glosses.json)</label>
            <label className="ba-check"><input type="checkbox" checked={b.reuseLines} onChange={e => setBook('reuseLines', e.target.checked)} /> Reuse the last verse reading (faster; only after a run that read every book)</label>
          </div>
          <button className="ba-btn ba-go" disabled={running} onClick={() => run('book')}>Make the book</button>
        </section>

        <section className="ba-card">
          <h2>Cover</h2>
          <div className="ba-form">
            <Field label="For the book file" hint="its trim, page count and volume are read from it" wide>
              <select value={interior} onChange={e => setInterior(e.target.value)}>
                <option value="">— choose —</option>
                {books.map(f => <option key={f.name} value={f.name}>{f.name}{f.pages ? ` · ${f.pages} pp` : ''}</option>)}
              </select>
            </Field>
            <Field label="Binding">
              <select value={c.binding} onChange={e => setCover('binding', e.target.value)}>
                <option value="paperback">Paperback</option>
                <option value="case">Hardcover (case laminate)</option>
              </select>
            </Field>
            <Field label="Paper">
              <select value={CALIPERS.some(([v]) => Number(v) === Number(c.caliper)) ? String(Number(c.caliper)) : 'x'} onChange={e => e.target.value !== 'x' && setCover('caliper', Number(e.target.value))}>
                {CALIPERS.map(([v, l]) => <option key={v} value={String(Number(v))}>{l}</option>)}
                <option value="x">Other: {c.caliper}"</option>
              </select>
            </Field>
            <Field label="Spine (in)" hint="from IngramSpark's cover template — wins over pages × paper">
              <input type="number" step="0.001" value={c.spine} placeholder="auto" onChange={e => setCover('spine', e.target.value)} />
            </Field>
            <Field label="Pages" hint="blank = the book file's"><input type="number" value={c.pages} placeholder="auto" onChange={e => setCover('pages', e.target.value)} /></Field>
            {c.binding === 'paperback'
              ? <Field label="Bleed (in)"><input type="number" step="0.005" value={c.bleed} onChange={e => setCover('bleed', e.target.value)} /></Field>
              : <>
                  <Field label="Wrap (in)"><input type="number" step="0.005" value={c.wrap} onChange={e => setCover('wrap', e.target.value)} /></Field>
                  <Field label="Hinge (in)"><input type="number" step="0.005" value={c.hinge} onChange={e => setCover('hinge', e.target.value)} /></Field>
                  <Field label="Board larger than trim (in)"><input type="number" step="0.005" value={c.board} onChange={e => setCover('board', e.target.value)} /></Field>
                </>}
            <Field label="Safe margin (in)"><input type="number" step="0.005" value={c.safe} onChange={e => setCover('safe', e.target.value)} /></Field>
            <div className="ba-size ba-wide">
              {size?.W ? <>Sheet <b>{size.W.toFixed(3)} × {size.H.toFixed(3)} in</b> · spine {size.spine.toFixed(3)} in{size.pages ? ` (${size.pages} pages)` : ''}</> : size?.note}
            </div>

            <Field label="Title lines" wide><textarea rows={3} value={c.titleLines} onChange={e => setCover('titleLines', e.target.value)} /></Field>
            <Field label="Subtitle"><input value={c.subtitle} placeholder="(Paleo)" onChange={e => setCover('subtitle', e.target.value)} /></Field>
            <Field label="Mark (Paleo)"><input value={c.mark} onChange={e => setCover('mark', e.target.value)} /></Field>
            <Field label="Author (Paleo)" hint="as you write it — drawn right to left"><input value={c.authorPaleo} onChange={e => setCover('authorPaleo', e.target.value)} /></Field>
            <Field label="Author"><input value={c.author} onChange={e => setCover('author', e.target.value)} /></Field>
            <Field label="Volume label" hint="blank = from the book (VOLUME I)"><input value={c.volumeLabel} onChange={e => setCover('volumeLabel', e.target.value)} /></Field>
            <Field label="Volume range" hint="blank = from the book (GENESIS – ODES OF SOLOMON)"><input value={c.volumeRange} onChange={e => setCover('volumeRange', e.target.value)} /></Field>
            <Field label="Front picture" wide>
              <span className="ba-img">
                <select value={c.image} onChange={e => setCover('image', e.target.value)}>
                  <option value="">none</option>
                  {state.images.map(i => <option key={i} value={i}>{i}</option>)}
                </select>
                <select value={c.imageShape} onChange={e => setCover('imageShape', e.target.value)}>
                  <option value="arch">Arch</option><option value="rect">Rectangle</option>
                </select>
                <label className="ba-btn ba-upload">Upload…<input type="file" accept="image/*" onChange={e => e.target.files[0] && upload(e.target.files[0])} /></label>
                {c.image && <img src={`${API}/image?name=${encodeURIComponent(c.image)}`} alt="" />}
              </span>
            </Field>
            <Field label="Spine title"><input value={c.spineTitle} onChange={e => setCover('spineTitle', e.target.value)} /></Field>
            <Field label="Spine second line"><input value={c.spineSub} placeholder="Paleo" onChange={e => setCover('spineSub', e.target.value)} /></Field>
            <Field label="Spine number" hint="blank = the volume number"><input value={c.spineNumber} onChange={e => setCover('spineNumber', e.target.value)} /></Field>
            <Field label="Back: series line"><input value={c.series} onChange={e => setCover('series', e.target.value)} /></Field>
            <Field label="Back text" hint="blank line between paragraphs" wide><textarea rows={7} value={c.backText} onChange={e => setCover('backText', e.target.value)} /></Field>
            <Field label="Back: site"><input value={c.backSite} onChange={e => setCover('backSite', e.target.value)} /></Field>
            <Field label="Back: closing lines"><textarea rows={2} value={c.backClosing} onChange={e => setCover('backClosing', e.target.value)} /></Field>
            <Field label="Colours" wide>
              <span className="ba-colours">
                {[['background', 'ground'], ['accent', 'gold'], ['text', 'text'], ['muted', 'quiet']].map(([k, l]) => (
                  <label key={k}><input type="color" value={c[k]} onChange={e => setCover(k, e.target.value)} />{l}</label>
                ))}
              </span>
            </Field>
            <Field label="File name" hint="blank = the book file's name + -COVER"><input value={c.fileName} onChange={e => setCover('fileName', e.target.value)} /></Field>
            <label className="ba-check"><input type="checkbox" checked={c.frame} onChange={e => setCover('frame', e.target.checked)} /> Gold frame</label>
            <label className="ba-check"><input type="checkbox" checked={c.barcode} onChange={e => setCover('barcode', e.target.checked)} /> Leave the barcode box</label>
            <label className="ba-check"><input type="checkbox" checked={c.ingram} onChange={e => setCover('ingram', e.target.checked)} /> IngramSpark-ready (CMYK, PDF/X-1a)</label>
            <label className="ba-check"><input type="checkbox" checked={c.guides} onChange={e => setCover('guides', e.target.checked)} /> Also a copy with trim / spine / safe lines</label>
          </div>
          <button className="ba-btn ba-go" disabled={running || (!interior && !c.spine && !c.pages)} onClick={() => run('cover')}>Make the cover</button>
        </section>
      </div>

      {jobId && (
        <section className="ba-card">
          <div className="ba-row">
            <h2>Job: {job?.label || jobId} <span className={`ba-status ba-${job?.status}`}>{job?.status}</span></h2>
            {job?.status === 'running' && <button className="ba-btn" onClick={stopJob}>Stop</button>}
            <select value={jobId} onChange={e => setJobId(e.target.value)}>
              {state.jobs.map(j => <option key={j.id} value={j.id}>{when(j.started)} · {j.label} · {j.status}</option>)}
            </select>
          </div>
          <pre className="ba-log" ref={logRef}>{log.split('\n').filter(l => !l.startsWith('@@result')).join('\n') || '…'}</pre>
        </section>
      )}

      <section className="ba-card">
        <div className="ba-row">
          <h2>Files</h2>
          <input className="ba-filter" placeholder="filter" value={filter} onChange={e => setFilter(e.target.value)} />
          <button className="ba-btn" onClick={load}>Refresh</button>
        </div>
        <table className="ba-files">
          <tbody>
            {files.map(f => (
              <tr key={f.name}>
                <td className="ba-fname">{f.name}</td>
                <td>{f.pages ? `${f.pages} pp` : ''}</td>
                <td>{mb(f.size)}</td>
                <td>{when(f.mtime)}</td>
                <td className="ba-fact">
                  <a href={`${API}/file?name=${encodeURIComponent(f.name)}&inline=1`} target="_blank" rel="noreferrer">Open</a>
                  <a href={`${API}/file?name=${encodeURIComponent(f.name)}`}>Download</a>
                  {!f.cover && <button className="ba-link" onClick={() => setInterior(f.name)}>Cover for this</button>}
                  <button className="x-remove-btn" onClick={() => removeFile(f.name)} disabled={running}>
                    <RemoveMark label={armed === f.name ? 'Sure?' : ''} />
                  </button>
                </td>
              </tr>
            ))}
            {!files.length && <tr><td>No files yet.</td></tr>}
          </tbody>
        </table>
      </section>
    </div>
  );
}
