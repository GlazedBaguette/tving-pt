// Builds site/index.html from src/deck.json + src/slides/*.html
const fs = require('fs'), path = require('path');
const deck = JSON.parse(fs.readFileSync('src/deck.json', 'utf8'));
const sectionStart = {};
for (const s of Object.values(deck.sections || {})) sectionStart[s.start] = s.description;

const slides = deck.order.map((id, i) => {
  let html = fs.readFileSync(path.join('src/slides', id + '.html'), 'utf8').trim();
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
console.log('built', slides.length, 'slides');
