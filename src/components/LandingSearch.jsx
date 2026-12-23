// LandingSearch — the readers' own search box on the front page (fieldy, 2026-12-23: "put a search bar so I can
// easily get to a location from there"). "John 3:16" or a chapter opens the Novel English Bible right there; several
// references, or a word, list the verses under the box. Loaded on its own (Landing.jsx lazy) so the front page stays small.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiBookOrder } from '../lib/api.js';
import { buildBookSlugs, bookToParam } from '../lib/bookSlug.js';
import PassageSearch from './PassageSearch.jsx';

export default function LandingSearch() {
  const navigate = useNavigate();
  const [books, setBooks] = useState([]);
  useEffect(() => {
    let on = true;
    // only for readable addresses (?book=john); without it the number is used, which opens the same place
    apiBookOrder().then(d => { if (on) setBooks(Array.isArray(d) ? d : []); }).catch(() => {});
    return () => { on = false; };
  }, []);
  const { idToSlug } = useMemo(() => buildBookSlugs(books.map(b => ({ id: b.id, name: b.name }))), [books]);
  const href = useCallback((b, c, v1, v2) => `/bible?book=${bookToParam(b, idToSlug)}&chapter=${c}`
    + (v1 != null ? `&verse=${v1}` : '') + (v2 != null && v2 !== v1 ? `&verseEnd=${v2}` : ''), [idToSlug]);
  return (
    <PassageSearch
      goVerse={(b, c, v) => navigate(href(b, c, v))}
      goChapter={(b, c) => navigate(href(b, c))}
      verseHref={href} rangeHref={href}
      placeholder="John 3:16 or a word" />
  );
}
