'use strict';
/**
 * books-admin.js — the admin dashboard's Books page (/admin/books): make the printed books and their covers ON THE SERVER,
 * no local server needed (fieldy 2026-12-12: "lets make the book and cover exports a part of the admin dashboard ...
 * including setting dimensions for proper exports ... everything that I'll need for printing a new look of a book").
 *
 * Runs export-corpus-books.py / export-book-cover.py as a background job (one at a time). Everything lives in one folder:
 *   BOOKS_OUT_DIR  (default: /data/books in the container — the data volume, so files survive a deploy; else <repo>/books)
 *     *.pdf               the books           covers/*.pdf     the covers
 *     .jobs/<id>.json|.log  each job          .assets/*        pictures for covers
 *     profiles.json         saved "editions" (book + cover settings, by name)
 * Every route is under /api/admin (server.js's guard: owner only when ADMIN_KEY is set) and checks isAdminRequest again.
 * Job state is files, not memory: any cluster worker can answer for any job. A job still "running" whose process is gone
 * (a deploy replaced the container) is reported as interrupted.
 */
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const REPO = path.resolve(__dirname, '..');

function pick(...c) { return c.find(p => p && fs.existsSync(p)); }

module.exports = function installBooksAdmin(app, { isAdminRequest, express, port }) {
    const DATA = process.env.DATA_DIR || '/data';
    const OUT = process.env.BOOKS_OUT_DIR
        || (fs.existsSync(DATA) && fs.existsSync('/app/bookexport') ? path.join(DATA, 'books') : path.join(REPO, 'books'));
    const SCRIPTS = process.env.BOOKS_EXPORT_DIR || pick('/app/bookexport', REPO);
    const ASSETS = process.env.BOOKS_ASSET_DIR || SCRIPTS;
    const PY = process.env.BOOKS_PYTHON || pick('/opt/bookenv/bin/python') || (process.platform === 'win32' ? 'python' : 'python3');
    const JOBS = path.join(OUT, '.jobs');
    const IMG = path.join(OUT, '.assets');
    const PROFILES = path.join(OUT, 'profiles.json');
    for (const d of [OUT, JOBS, IMG]) { try { fs.mkdirSync(d, { recursive: true }); } catch {} }

    const owner = (req, res, next) => (isAdminRequest(req) || !process.env.ADMIN_KEY ? next() : res.status(404).end());
    const safeName = n => (typeof n === 'string' && /^(covers\/)?[\w .()-]+\.pdf$/.test(n) && !n.includes('..')) ? n : null;
    const readJSON = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
    const writeJSON = (f, o) => { fs.writeFileSync(f + '.tmp', JSON.stringify(o, null, 1)); fs.renameSync(f + '.tmp', f); };

    function alive(job) {
        if (!job.pid) return false;
        try {
            process.kill(job.pid, 0);
            const cmd = fs.existsSync(`/proc/${job.pid}/cmdline`) ? fs.readFileSync(`/proc/${job.pid}/cmdline`, 'utf8') : 'export-';
            return cmd.includes('export-');
        } catch { return false; }
    }
    function jobState(id) {
        const job = readJSON(path.join(JOBS, id + '.json'), null);
        if (!job) return null;
        if (job.status === 'running' && !alive(job)) {
            // finished while nobody watched (exit file), or the container was replaced
            const ex = readJSON(path.join(JOBS, id + '.exit'), null);
            job.status = ex ? (ex.code === 0 ? 'done' : 'failed') : 'interrupted';
            job.code = ex ? ex.code : null;
            job.ended = ex ? ex.at : Date.now();
            job.results = results(id);
            writeJSON(path.join(JOBS, id + '.json'), job);
        }
        return job;
    }
    function results(id) {
        try {
            return fs.readFileSync(path.join(JOBS, id + '.log'), 'utf8').split('\n')
                .filter(l => l.startsWith('@@result ')).map(l => { try { return JSON.parse(l.slice(9)); } catch { return null; } })
                .filter(Boolean);
        } catch { return []; }
    }
    function allJobs() {
        let ids = [];
        try { ids = fs.readdirSync(JOBS).filter(f => f.endsWith('.json')).map(f => f.slice(0, -5)); } catch {}
        return ids.map(jobState).filter(Boolean).sort((a, b) => b.started - a.started);
    }
    function listFiles() {
        const out = [];
        const pages = readJSON(path.join(JOBS, 'pages.json'), {});
        for (const [dir, pre] of [[OUT, ''], [path.join(OUT, 'covers'), 'covers/']]) {
            let names = [];
            try { names = fs.readdirSync(dir); } catch {}
            for (const n of names) {
                if (!n.endsWith('.pdf')) continue;
                try {
                    const st = fs.statSync(path.join(dir, n));
                    out.push({ name: pre + n, size: st.size, mtime: st.mtimeMs, pages: pages[pre + n] || null, cover: !!pre });
                } catch {}
            }
        }
        return out.sort((a, b) => b.mtime - a.mtime);
    }

    // ---- settings -> command line
    const num = (v, lo, hi) => { const n = Number(v); return Number.isFinite(n) && n >= lo && n <= hi ? String(n) : null; };
    function bookArgs(b) {
        const what = ['translit', 'paleo', 'lexicon', 'all'].includes(b.what) ? b.what : 'lexicon';
        const a = [path.join(SCRIPTS, 'export-corpus-books.py'), what, '--base-url', `http://127.0.0.1:${port}`];
        if (/^(\d+(\.\d+)?x\d+(\.\d+)?|letter)$/.test(String(b.trim || ''))) a.push('--trim', String(b.trim));
        if (b.ink === 'black') a.push('--ink', 'black');
        for (const [k, flag, lo, hi] of [['size', '--size', 5, 20], ['inside', '--inside', 0.2, 2], ['outside', '--outside', 0.2, 2],
            ['top', '--top', 0.2, 2], ['bottom', '--bottom', 0.2, 2], ['paleoScale', '--paleo-scale', 0.6, 3],
            ['paleoLeading', '--paleo-leading', 0.8, 3]]) {
            const v = b[k] !== '' && b[k] != null ? num(b[k], lo, hi) : null;
            if (v) a.push(flag, v);
        }
        if (String(b.columns) === '2') a.push('--columns', '2');
        if (b.volumes && /^(ingram3|reader4|[\d,\s]+)$/.test(b.volumes)) a.push('--volumes', b.volumes.replace(/\s/g, ''));
        if (b.books && /^[\d,\s]+$/.test(b.books)) a.push('--books', b.books.replace(/\s/g, ''));
        if (b.ingram) a.push('--ingram');
        if (b.noFill) a.push('--no-fill');
        if (b.title && typeof b.title === 'string') a.push('--title', b.title.slice(0, 120));
        const suf = String(b.outSuffix || '').replace(/[^\w.-]/g, '').slice(0, 40);
        if (suf) a.push(`--out-suffix=${suf.startsWith('-') ? suf : '-' + suf}`);
        if (b.reuseLines) a.push('--reuse-lines');
        return a;
    }

    function start(kind, label, args) {
        const running = allJobs().find(j => j.status === 'running');
        if (running) return { error: `"${running.label}" is still running — wait for it or stop it first`, status: 409 };
        const id = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14) + '-' + Math.random().toString(36).slice(2, 6);
        const logPath = path.join(JOBS, id + '.log');
        const fd = fs.openSync(logPath, 'a');
        fs.writeSync(fd, `$ ${path.basename(PY)} ${args.map(x => (/\s/.test(x) ? JSON.stringify(x) : x)).join(' ')}\n`);
        // the shell writes the exit code, so a job that ends while no worker is watching still gets its status
        const sh = `"$0" "$@"; c=$?; printf '{"code":%d,"at":%s}' $c "$(date +%s)000" > ${JSON.stringify(path.join(JOBS, id + '.exit'))}; exit $c`;
        const env = { ...process.env, BOOKS_OUT_DIR: OUT, BOOKS_ASSET_DIR: ASSETS, PYTHONUNBUFFERED: '1' };
        const child = process.platform === 'win32'
            ? spawn(PY, args, { cwd: SCRIPTS, env, detached: true, stdio: ['ignore', fd, fd], windowsHide: true })
            : spawn('/bin/sh', ['-c', sh, PY, ...args], { cwd: SCRIPTS, env, detached: true, stdio: ['ignore', fd, fd] });
        child.unref();
        fs.closeSync(fd);
        const job = { id, kind, label, args, pid: child.pid, started: Date.now(), status: 'running' };
        writeJSON(path.join(JOBS, id + '.json'), job);
        if (process.platform === 'win32') {
            child.on('exit', code => writeJSON(path.join(JOBS, id + '.exit'), { code, at: Date.now() }));
        }
        return { job };
    }

    // remember page counts of finished books (the cover form shows them)
    function notePages(job) {
        const p = readJSON(path.join(JOBS, 'pages.json'), {});
        let changed = false;
        for (const r of job.results || []) {
            if (r.file && r.pages && p[r.file] !== r.pages) { p[r.file] = r.pages; changed = true; }
        }
        if (changed) writeJSON(path.join(JOBS, 'pages.json'), p);
    }

    const r = express.Router();
    r.use(owner);

    r.get('/state', (req, res) => {
        const jobs = allJobs();
        for (const j of jobs.slice(0, 10)) if (j.status !== 'running') notePages(j);
        let images = [];
        try { images = fs.readdirSync(IMG).filter(f => /\.(jpe?g|png|webp|tiff?)$/i.test(f)); } catch {}
        res.set('Cache-Control', 'no-store');
        res.json({ dir: OUT, python: PY, scripts: SCRIPTS, files: listFiles(), jobs: jobs.slice(0, 25), images,
                   profiles: readJSON(PROFILES, { profiles: [] }).profiles || [] });
    });

    r.post('/jobs', express.json({ limit: '200kb' }), (req, res) => {
        const b = req.body || {};
        if (b.type === 'book') {
            const s = b.book || {};
            const out = start('book', `${s.what || 'lexicon'} book${s.outSuffix ? ' (' + s.outSuffix + ')' : ''}`, bookArgs(s));
            return out.error ? res.status(out.status).json(out) : res.json(out);
        }
        if (b.type === 'cover') {
            const interior = b.interior ? safeName(b.interior) : null;
            if (b.interior && !interior) return res.status(400).json({ error: 'bad interior name' });
            const cfg = { ...(b.cover || {}) };
            if (cfg.image && !/^[\w .()-]+$/.test(cfg.image)) delete cfg.image;
            const cfgPath = path.join(JOBS, `cover-${Date.now()}.json`);
            writeJSON(cfgPath, cfg);
            const args = [path.join(SCRIPTS, 'export-book-cover.py'), '--config', cfgPath];
            if (interior) args.push('--interior', interior);
            const out = start('cover', `cover${interior ? ' for ' + interior : ''}`, args);
            return out.error ? res.status(out.status).json(out) : res.json(out);
        }
        res.status(400).json({ error: 'type must be book or cover' });
    });

    r.get('/jobs/:id/log', (req, res) => {
        if (!/^[\w-]+$/.test(req.params.id)) return res.status(400).end();
        const job = jobState(req.params.id);
        if (!job) return res.status(404).json({ error: 'no such job' });
        let text = '';
        try { text = fs.readFileSync(path.join(JOBS, req.params.id + '.log'), 'utf8'); } catch {}
        const from = Math.max(0, parseInt(req.query.from, 10) || 0);
        res.set('Cache-Control', 'no-store');
        res.json({ job, text: text.slice(from), size: text.length });
    });

    r.post('/jobs/:id/stop', (req, res) => {
        const job = /^[\w-]+$/.test(req.params.id) && jobState(req.params.id);
        if (!job) return res.status(404).json({ error: 'no such job' });
        if (job.status === 'running') {
            try { process.kill(-job.pid, 'SIGTERM'); } catch { try { process.kill(job.pid, 'SIGTERM'); } catch {} }
            job.status = 'stopped'; job.ended = Date.now();
            writeJSON(path.join(JOBS, job.id + '.json'), job);
        }
        res.json({ job });
    });

    r.get('/file', (req, res) => {
        const n = safeName(req.query.name);
        if (!n) return res.status(400).end();
        const f = path.join(OUT, n);
        if (!fs.existsSync(f)) return res.status(404).end();
        res.set('Cache-Control', 'no-store');
        if (req.query.inline) { res.type('application/pdf'); return res.sendFile(f); }
        res.download(f, path.basename(n));
    });

    r.delete('/file', (req, res) => {
        const n = safeName(req.query.name);
        if (!n) return res.status(400).end();
        if (allJobs().some(j => j.status === 'running')) return res.status(409).json({ error: 'a job is running' });
        try { fs.unlinkSync(path.join(OUT, n)); } catch (e) { return res.status(404).json({ error: e.message }); }
        res.json({ ok: true });
    });

    r.put('/profiles', express.json({ limit: '1mb' }), (req, res) => {
        const p = req.body && req.body.profiles;
        if (!Array.isArray(p)) return res.status(400).json({ error: 'profiles must be a list' });
        writeJSON(PROFILES, { profiles: p, saved: new Date().toISOString() });
        res.json({ ok: true });
    });

    r.post('/image', express.raw({ type: ['image/*', 'application/octet-stream'], limit: '60mb' }), (req, res) => {
        const name = String(req.query.name || '').replace(/[^\w .()-]/g, '-').slice(0, 80);
        if (!/\.(jpe?g|png|webp|tiff?)$/i.test(name) || !Buffer.isBuffer(req.body) || !req.body.length) {
            return res.status(400).json({ error: 'send a .jpg / .png / .webp / .tif picture' });
        }
        fs.writeFileSync(path.join(IMG, name), req.body);
        res.json({ ok: true, name });
    });

    r.get('/image', (req, res) => {
        const name = String(req.query.name || '');
        if (!/^[\w .()-]+$/.test(name)) return res.status(400).end();
        const f = path.join(IMG, name);
        if (!fs.existsSync(f)) return res.status(404).end();
        res.sendFile(f);
    });

    app.use('/api/admin/books', r);
    console.log(`[books] admin book exports: ${OUT} (scripts ${SCRIPTS}, ${PY})`);
};
