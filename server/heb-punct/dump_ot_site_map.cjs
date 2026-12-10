// Writes ot-site-map.json: every Masoretic (BHS) verse -> the site (English) keys it is shown under.
// Used only to find the WEB English guide line for an OT verse. node dump_ot_site_map.cjs <verses.json>
const fs = require('fs');
const V = require('../eng-versification.cjs');
const list = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const out = {};
for (const [b, c, v] of list) {
  const s = V.mtToSite(b, c, v);
  if (!(s.length === 1 && s[0][0] === b && s[0][1] === c && s[0][2] === v)) out[`${b}:${c}:${v}`] = s;
}
fs.writeFileSync(__dirname + '/ot-site-map.json', JSON.stringify(out));
console.log(Object.keys(out).length, 'moved verses');
