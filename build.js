// Builds docs/index.html from src/deck.json + src/slides/*.html.
// Speaker notes live in docs/notes.json ({slideId: text}); that file is the source of truth.
// The web editor on the site saves to it, and this build copies it into every slide's <aside>.
const fs = require('fs'), path = require('path');
const deck = JSON.parse(fs.readFileSync('src/deck.json', 'utf8'));
const NOTES = 'docs/notes.json';

// Same estimate as docs/engine.js: ~5 syllables/sec, pauses for cues and sentence ends.
function estimate(text, id) {
  const spoken = text.replace(/\([^)]*\)/g, '');
  const syl = (spoken.match(/[가-힣0-9]/g) || []).length + (spoken.match(/[A-Za-z]+/g) || []).length;
  const pauses = (text.match(/\([^)]*\)/g) || []).length * 1.5 + (spoken.match(/[.?!]/g) || []).length * 0.4;
  return Math.round(syl / 5 + pauses + (id === 'bigidea' ? 3 : 0));
}
const esc = t => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const unesc = t => t.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');

const sectionStart = {};
for (const s of Object.values(deck.sections || {})) sectionStart[s.start] = s.description;

// First run: create notes.json from the slides' current <aside> text.
let notes = {};
if (fs.existsSync(NOTES)) notes = JSON.parse(fs.readFileSync(NOTES, 'utf8'));
let created = false;
for (const id of deck.order) {
  if (typeof notes[id] === 'string') continue;
  const html = fs.readFileSync(path.join('src/slides', id + '.html'), 'utf8');
  const m = html.match(/<aside>([\s\S]*?)<\/aside>/);
  notes[id] = m ? unesc(m[1]).replace(/^\[\d+초\]\s*/, '').trim() : '';
  created = true;
}
const ordered = Object.fromEntries(deck.order.map(id => [id, notes[id]]));
fs.writeFileSync(NOTES, JSON.stringify(ordered, null, 1) + '\n');

let total = 0;
const slides = deck.order.map((id, i) => {
  const file = path.join('src/slides', id + '.html');
  let html = fs.readFileSync(file, 'utf8').trim();
  const sec = estimate(ordered[id], id);
  total += sec;
  const aside = `<aside>[${sec}초] ${esc(ordered[id])}</aside>`;
  html = /<aside>[\s\S]*?<\/aside>/.test(html) ? html.replace(/<aside>[\s\S]*?<\/aside>/, aside) : html.replace(/<\/section>\s*$/, aside + '\n</section>');
  fs.writeFileSync(file, html + '\n'); // keep the slide sources in step with notes.json
  html = html.replace(/\/_blob\/a468995c9acc2b2a7ce83e65d8a7e9de/g, 'assets/closet.png');
  const chapter = sectionStart[id] ? ` data-chapter="${sectionStart[id].replace(/"/g, '&quot;')}"` : '';
  return html.replace(/^<section /, `<section data-n="${i + 1}"${chapter} `);
});

const fonts = Object.values(deck.faces).map(f => `<link rel="stylesheet" href="${f.href}">`).join('\n');

const out = `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>NO THINK-ING, ON TV-ING · 티빙 PT</title>
<meta name="description" content="광고기획론 티빙 PT — 오늘 밤, 볼 콘텐츠는?">
<meta property="og:title" content="NO THINK-ING, ON TV-ING">
<meta property="og:description" content="볼 걸 고르는 고민은 끄고, 켜면 이미 나오는 티빙.">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'%3E%3Crect width='100' height='100' rx='22' fill='%23121116'/%3E%3Cpath d='M71.8 32.9A30 30 0 1 1 28.2 32.9' fill='none' stroke='%23FF153C' stroke-width='9' stroke-linecap='round'/%3E%3Cline x1='50' y1='18' x2='50' y2='52' stroke='%23FF153C' stroke-width='9' stroke-linecap='round'/%3E%3C/svg%3E">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
${fonts}
<link rel="stylesheet" href="deck.css">
<link rel="stylesheet" href="engine.css">
</head>
<body>
<div class="deck" id="deck">
${slides.join('\n')}
</div>
<script src="engine.js"></script>
</body>
</html>
`;
fs.writeFileSync('docs/index.html', out);
console.log('built', slides.length, 'slides', created ? '(notes.json created)' : '', '· total', Math.floor(total / 60) + ':' + String(total % 60).padStart(2, '0'));
