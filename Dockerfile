# syntax=docker/dockerfile:1

# ---- Stage 1: build the React frontend ----
FROM node:22-slim AS frontend-build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY index.html vite.config.js favicon.svg ./
COPY src ./src
# Vite's static-passthrough dir (self-hosted fonts referenced as absolute
# /fonts/*.woff2 URLs in Reader.css — never imported, so Vite can't bundle
# them; it just copies public/ verbatim into the output root). This was
# missing, so every deploy silently shipped without public/fonts/ at all —
# the CSS @font-face rules pointed at a path that never existed in the
# image, and every custom typeface (Cochineal, Antykwa Toruńska, Coelacanth,
# Kierkegaard) fell back to the browser default with no visible error.
COPY public ./public
# Lexicon JSON the FRONTEND imports at build time (src/lib/models/holyLand.js
# pulls server/lexicon/compound-hyphenation.json). The frontend stage only
# copies src/ and public/, so without this Vite could not resolve the import
# and — because `npm run build` ends in `|| true` — the image shipped with a
# broken/absent bundle instead of failing (2026-09-08 deploy).
COPY server/lexicon/compound-hyphenation.json ./server/lexicon/
# Story Models / Maps SEO (titles, descriptions, verse ranges) — ONE copy read by
# server/prerender.js and imported by the frontend (src/lib/models/seo.js).
# + the /paleo-hebrew-bible page text (src/pages/PaleoHebrewBible.jsx imports it; 2026-11-25 build failed without it).
COPY server/seo/models-seo.json server/seo/paleo-hebrew-bible.json ./server/seo/
COPY scripts/build-headings-if-present.mjs ./scripts/
# Reader Back-button gate — runs as `prebuild` (fails the image build if Back
# stops returning to the exact view in the Reader).
COPY scripts/verify-reader-back-scroll.mjs ./scripts/
# vite.config.js has build.outDir set to 'server/public', so this writes
# the built bundle straight there — there is no dist/ folder in this repo.
RUN npm run build

# Admin dashboard -> Books (2026-12-12): the print exporter reads every verse's two reading lines with
# scripts/books/extract-corpus-lines.mjs, which imports src/ .js/.jsx — bundled HERE (esbuild comes with vite) so
# the runtime image needs neither src/ nor esbuild.
COPY scripts/books ./scripts/books
RUN npx esbuild scripts/books/extract-corpus-lines.mjs --bundle --platform=node --format=esm \
      --outfile=scripts/books/extract-corpus-lines.bundle.mjs --loader:.css=empty --loader:.jsx=jsx --jsx=automatic --log-level=warning

# ---- Stage 2: runtime ----
FROM node:22-slim AS runtime
WORKDIR /app/server

# better-sqlite3 has a native binding — install fresh here so it's built
# for this image's OS/arch (a node_modules copied from macOS/Windows dev
# machines will not load). It ships prebuilt binaries for linux-x64 glibc,
# but python3/make/g++ are here as a fallback in case npm has to compile
# from source instead of fetching the prebuilt one.
RUN apt-get update && apt-get install -y --no-install-recommends \
      python3 python3-venv make g++ \
    && rm -rf /var/lib/apt/lists/*

# The print books + covers (export-corpus-books.py, export-book-cover.py), run from the admin dashboard's Books page
# (server/books-admin.js). Their python packages live in their own venv; their files in /app/bookexport, laid out the
# way the scripts expect a repo (fonts, morphColors.css, the pre-bundled verse reader). Output goes to /data/books.
RUN python3 -m venv /opt/bookenv && /opt/bookenv/bin/pip install --no-cache-dir reportlab fonttools pypdf brotli pillow
COPY export-corpus-books.py export-book-cover.py /app/bookexport/
COPY scripts/books/book_glosses.py /app/bookexport/scripts/books/
COPY public/fonts/BLDPaleo-Regular.ttf public/fonts/BLDPaleo-Regular.woff2 /app/bookexport/public/fonts/
COPY src/lib/morphColors.css /app/bookexport/src/lib/
ENV BOOKS_ASSET_DIR=/app/bookexport

COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev

# App code (this also copies a stale server/public/ from the build context,
# but the next COPY overwrites it with the freshly built one).
COPY server/ ./

# Fresh frontend build wins over anything checked into server/public/.
COPY --from=frontend-build /app/server/public ./public

# entrypoint.sh re-runs server/build-headings.mjs at container start (once
# corpus.db is symlinked in from the volume) to regenerate headings.json —
# acrostic stanza letters (Psalm 119, etc.) and Psalm/Habakkuk superscriptions.
# That script needs src/lib/books.js for translit()/LETTER_NAMES, which is
# frontend source and otherwise never present in this runtime stage. Without
# it, build-headings.mjs's locate('books.js') fails, the script dies before
# writing ANY file (not even an empty placeholder), and /headings.json 404s
# for the life of the container — entrypoint.sh treats that as a non-fatal
# warning, so the app boots normally and the missing headings go unnoticed
# until someone reads a Psalm. locate() just needs the file findable by name,
# so it doesn't need src/lib/'s directory structure preserved — BUT it does
# need its own package.json declaring "type":"module" alongside it: books.js
# uses `export const`/`export function` (fine in the real repo, where the
# PROJECT ROOT package.json says "type":"module" and locate() climbs up to
# find it), while server/package.json — the nearest one in this image — says
# "type":"commonjs", so without this Node parses the copied file as CommonJS
# and dies on the first `export` with a SyntaxError. Isolate it in its own
# subfolder rather than flipping server/package.json's type, which the rest
# of the CommonJS server code relies on staying as-is.
COPY --from=frontend-build /app/src/lib/books.js ./vendor/books.js
RUN printf '{"type":"module"}\n' > ./vendor/package.json

COPY --from=frontend-build /app/scripts/books/extract-corpus-lines.bundle.mjs /app/bookexport/scripts/books/
COPY --from=frontend-build /app/node_modules/@fontsource/alegreya/files /app/bookexport/node_modules/@fontsource/alegreya/files

COPY entrypoint.sh /app/entrypoint.sh
RUN chmod +x /app/entrypoint.sh

ENV NODE_ENV=production
ENV PORT=3000
EXPOSE 3000

ENTRYPOINT ["/app/entrypoint.sh"]
CMD ["node", "cluster.js"]
