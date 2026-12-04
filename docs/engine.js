/* Web presentation engine: 1920x1080 slides, fragments, overview, notes, presenter view. */
(() => {
  const W = 1920, H = 1080;
  const deck = document.getElementById('deck');
  const slides = [...deck.querySelectorAll(':scope > section')];
  const N = slides.length;
  const isPresenter = new URLSearchParams(location.search).has('presenter');
  const chan = 'BroadcastChannel' in window ? new BroadcastChannel('tving-deck') : null;

  const frags = slides.map(s => [...s.querySelectorAll('.fragment')]);
  const notes = slides.map(s => (s.querySelector('aside')?.textContent || '').trim());
  const secs = notes.map(t => { const m = t.match(/^\[(\d+)초\]/); return m ? +m[1] : 0; });
  const totalSecs = secs.reduce((a, b) => a + b, 0);

  let cur = -1, step = 0, booted = false;

  /* ---------- chrome ---------- */
  const icon = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  document.body.insertAdjacentHTML('beforeend', `
    <div class="progress" id="progress"></div>
    <div class="blank"></div>
    <div class="notes" id="notesBox" aria-live="polite"></div>
    <div class="hint" id="hint">→ / 스페이스 / 클릭으로 넘기기 · <b>?</b> 단축키</div>
    <nav class="hud" aria-label="발표 컨트롤">
      <button id="bPrev" aria-label="이전">${icon('<path d="M15 18l-6-6 6-6"/>')}</button>
      <span class="count" id="count"></span>
      <button id="bNext" aria-label="다음">${icon('<path d="M9 18l6-6-6-6"/>')}</button>
      <span class="sep"></span>
      <button id="bGrid" class="opt" aria-label="전체 슬라이드 (O)">${icon('<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>')}</button>
      <button id="bNotes" class="opt" aria-label="발표자 노트 (N)">${icon('<path d="M4 5h16M4 10h16M4 15h10M4 20h7"/>')}</button>
      <button id="bPres" class="opt" aria-label="발표자 화면 (S)">${icon('<rect x="2" y="4" width="13" height="10" rx="1.5"/><rect x="17" y="4" width="5" height="6" rx="1"/><path d="M17 13h5M17 16h5M5 20h7"/>')}</button>
      <button id="bFull" aria-label="전체 화면 (F)">${icon('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>')}</button>
    </nav>
    <div class="help" id="help" role="dialog" aria-label="단축키"><div class="card"><h2>단축키</h2><dl>
      <dt>→ ␣ PgDn</dt><dd>다음 (클릭 단계 포함)</dd>
      <dt>← PgUp</dt><dd>이전</dd>
      <dt>Home / End</dt><dd>처음 / 마지막</dd>
      <dt>F</dt><dd>전체 화면</dd>
      <dt>O · Esc</dt><dd>전체 슬라이드 보기</dd>
      <dt>N</dt><dd>발표자 노트 켜기/끄기</dd>
      <dt>S</dt><dd>발표자 화면 (새 창, 자동 동기화)</dd>
      <dt>B</dt><dd>화면 가리기</dd>
      <dt>숫자 + Enter</dt><dd>해당 슬라이드로 이동</dd>
    </dl></div></div>
    <div class="overview" id="overview" aria-label="전체 슬라이드"><div class="grid" id="ovGrid"></div></div>`);

  const $ = id => document.getElementById(id);

  /* ---------- layout ---------- */
  function fit() {
    let box;
    if (isPresenter) {
      const r = document.querySelector('.pv-cur .slot').getBoundingClientRect();
      box = { x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height };
    } else box = { x: 0, y: 0, w: innerWidth, h: innerHeight };
    const s = Math.min(box.w / W, box.h / H);
    const x = box.x + (box.w - W * s) / 2, y = box.y + (box.h - H * s) / 2;
    deck.style.transform = `translate(${x}px,${y}px) scale(${s})`;
    document.querySelectorAll('.mini').forEach(m => {
      const p = m.parentElement; m.style.transform = `scale(${p.clientWidth / W})`;
    });
  }

  /* ---------- navigation ---------- */
  function setFrags(i, n) {
    frags[i].forEach((f, k) => {
      f.classList.toggle('visible', k < n);
      f.classList.toggle('current-fragment', k === n - 1);
    });
  }

  function show(i, s = 0, opts = {}) {
    i = Math.max(0, Math.min(N - 1, i));
    s = Math.max(0, Math.min(frags[i].length, s));
    if (i !== cur) {
      const prev = slides[cur];
      if (prev) {
        prev.classList.remove('active', 'entering');
        if (!isPresenter) {
          prev.classList.add('leaving');
          setTimeout(() => prev.classList.remove('leaving'), 400);
        }
      }
      const el = slides[i];
      el.classList.remove('leaving');
      el.classList.add('active');
      if (prev && !isPresenter) { el.classList.remove('entering'); void el.offsetWidth; el.classList.add('entering'); }
      cur = i;
    }
    step = s;
    setFrags(i, s);
    update();
    if (!opts.remote && chan) chan.postMessage({ i, s });
    const h = '#' + (i + 1);
    if (location.hash !== h) history.replaceState(null, '', h + (isPresenter ? '' : ''));
  }

  function next() {
    if (step < frags[cur].length) show(cur, step + 1);
    else if (cur < N - 1) show(cur + 1, 0);
  }
  function prev() {
    if (step > 0) show(cur, step - 1);
    else if (cur > 0) show(cur - 1, frags[cur - 1].length);
  }

  function fmtNote(t) {
    const esc = t.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
    return esc.replace(/^\[(\d+초)\]/, '<span class="t">$1</span>').replace(/\((클릭[^)]*)\)/g, '<b style="color:#FF153C">($1)</b>');
  }

  function barColor() {
    const el = slides[cur];
    if (el.classList.contains('photo-slide') || el.querySelector('.blackout.visible')) return '#121116';
    if (el.classList.contains('dark')) return '#121116';
    const bg = getComputedStyle(el).backgroundColor;
    return bg && bg !== 'rgba(0, 0, 0, 0)' ? bg : '#0B0B0D';
  }

  function update() {
    document.body.style.setProperty('--bar', barColor());
    $('count').innerHTML = `<b>${cur + 1}</b> / ${N}`;
    $('progress').style.width = ((cur + 1) / N * 100) + '%';
    $('notesBox').innerHTML = notes[cur] ? fmtNote(notes[cur]) : '<span style="color:#8A8A92">노트 없음</span>';
    document.querySelectorAll('.thumb').forEach((t, k) => t.classList.toggle('cur', k === cur));
    document.title = `${cur + 1}/${N} · NO THINK-ING, ON TV-ING`;
    if (isPresenter) updatePresenter();
  }

  /* ---------- static copies (overview, next preview) ---------- */
  function miniOf(i) {
    const m = document.createElement('div');
    m.className = 'mini static';
    const c = slides[i].cloneNode(true);
    c.classList.remove('active', 'entering', 'leaving');
    c.removeAttribute('id');
    m.appendChild(c);
    return m;
  }

  function buildOverview() {
    const g = $('ovGrid');
    if (g.childElementCount) return;
    slides.forEach((s, i) => {
      if (s.dataset.chapter) {
        const c = s.dataset.chapter.replace(/\.$/, ''), k = c.indexOf(':');
        g.insertAdjacentHTML('beforeend', k < 0 ? `<p class="chap"><b>${c}</b></p>` : `<p class="chap"><b>${c.slice(0, k)}</b>${c.slice(k + 1)}</p>`);
      }
      const b = document.createElement('button');
      b.className = 'thumb';
      b.setAttribute('aria-label', `${i + 1}번 슬라이드로 이동`);
      b.innerHTML = `<div class="frame"></div><div class="label">${String(i + 1).padStart(2, '0')}</div>`;
      b.firstChild.appendChild(miniOf(i));
      b.onclick = () => { toggleOverview(false); show(i, 0); };
      g.appendChild(b);
    });
  }
  function toggleOverview(on) {
    on = on ?? !document.body.classList.contains('show-overview');
    if (on) buildOverview();
    document.body.classList.toggle('show-overview', on);
    if (on) { fit(); update(); document.querySelector('.thumb.cur')?.scrollIntoView({ block: 'center' }); }
  }

  /* ---------- presenter view ---------- */
  let t0 = null, tick;
  function buildPresenter() {
    document.body.classList.add('presenter');
    document.body.insertAdjacentHTML('afterbegin', `
      <div class="pv">
        <div class="pv-top"><span class="timer" id="pvTimer">00:00</span><span class="budget">목표 ${Math.floor(totalSecs / 60)}:${String(totalSecs % 60).padStart(2, '0')} (노트 시간 합계)</span>
          <button id="pvStart">타이머 시작</button><button id="pvReset">초기화</button><span class="clock" id="pvClock"></span></div>
        <div class="pv-cur"><div class="pv-lab" id="pvLabCur"></div><div class="slot"></div><div class="pv-steps" id="pvSteps"></div></div>
        <div class="pv-side"><div class="pv-lab">다음</div><div class="pv-next" id="pvNext"></div><div class="pv-lab">발표자 노트</div><div class="pv-notes" id="pvNotes"></div></div>
      </div>`);
    $('pvStart').onclick = () => { if (t0 == null) t0 = Date.now(); };
    $('pvReset').onclick = () => { t0 = null; $('pvTimer').textContent = '00:00'; };
    tick = setInterval(() => {
      const d = new Date(); $('pvClock').textContent = d.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
      if (t0 != null) {
        const e = Math.floor((Date.now() - t0) / 1000);
        $('pvTimer').textContent = `${String(Math.floor(e / 60)).padStart(2, '0')}:${String(e % 60).padStart(2, '0')}`;
        $('pvTimer').classList.toggle('over', e > totalSecs);
      }
    }, 500);
  }
  function updatePresenter() {
    if (t0 == null && booted) t0 = Date.now();
    $('pvLabCur').innerHTML = `현재 <b>${cur + 1}</b> / ${N}` + (secs[cur] ? ` · ${secs[cur]}초` : '');
    $('pvSteps').innerHTML = frags[cur].length ? '클릭 단계 ' + frags[cur].map((_, k) => `<i class="${k < step ? 'on' : ''}"></i>`).join('') : '';
    $('pvNotes').innerHTML = notes[cur] ? fmtNote(notes[cur]) : '';
    const nx = $('pvNext'); nx.innerHTML = '';
    if (step < frags[cur].length) { nx.appendChild(miniOf(cur)); nx.insertAdjacentHTML('beforeend', '<div style="position:absolute;left:10px;top:10px;font:600 12px Space Grotesk;background:#FF153C;color:#fff;padding:4px 8px;border-radius:6px">같은 슬라이드 · 다음 클릭</div>'); }
    else if (cur < N - 1) nx.appendChild(miniOf(cur + 1));
    else nx.innerHTML = '<div style="display:grid;place-items:center;height:100%;color:#8A8A92">마지막 슬라이드</div>';
    requestAnimationFrame(fit);
  }

  /* ---------- input ---------- */
  let typed = '';
  addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key;
    if (/^[0-9]$/.test(k)) { typed += k; return; }
    if (k === 'Enter' && typed) { show(+typed - 1, 0); typed = ''; return; }
    typed = '';
    if (document.body.classList.contains('show-help') && k !== '?') { document.body.classList.remove('show-help'); if (k === 'Escape') return; }
    switch (k) {
      case 'ArrowRight': case 'ArrowDown': case ' ': case 'PageDown': case 'Enter': e.preventDefault(); next(); break;
      case 'ArrowLeft': case 'ArrowUp': case 'PageUp': case 'Backspace': e.preventDefault(); prev(); break;
      case 'Home': show(0, 0); break;
      case 'End': show(N - 1, frags[N - 1].length); break;
      case 'f': case 'F': fullscreen(); break;
      case 'o': case 'O': toggleOverview(); break;
      case 'Escape': toggleOverview(); break;
      case 'n': case 'N': document.body.classList.toggle('show-notes'); break;
      case 's': case 'S': openPresenter(); break;
      case 'b': case 'B': case '.': document.body.classList.toggle('is-blank'); break;
      case '?': document.body.classList.toggle('show-help'); break;
      default: return;
    }
    hideHint();
  });

  function fullscreen() {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen?.().catch(() => {});
  }
  function openPresenter() {
    if (isPresenter) return;
    window.open(location.pathname + '?presenter#' + (cur + 1), 'tving-presenter', 'width=1280,height=800');
  }

  $('bPrev').onclick = e => { e.stopPropagation(); prev(); };
  $('bNext').onclick = e => { e.stopPropagation(); next(); };
  $('bGrid').onclick = e => { e.stopPropagation(); toggleOverview(); };
  $('bNotes').onclick = e => { e.stopPropagation(); document.body.classList.toggle('show-notes'); };
  $('bPres').onclick = e => { e.stopPropagation(); openPresenter(); };
  $('bFull').onclick = e => { e.stopPropagation(); fullscreen(); };
  $('help').onclick = () => document.body.classList.remove('show-help');

  // click / tap on stage: left third = back, rest = forward
  deck.addEventListener('click', e => {
    if (document.body.classList.contains('show-overview')) return;
    const r = deck.getBoundingClientRect();
    (e.clientX - r.left) < r.width / 3 ? prev() : next();
    hideHint();
  });
  let tx = null, ty = null;
  addEventListener('touchstart', e => { tx = e.touches[0].clientX; ty = e.touches[0].clientY; }, { passive: true });
  addEventListener('touchend', e => {
    if (tx == null) return;
    const dx = e.changedTouches[0].clientX - tx, dy = e.changedTouches[0].clientY - ty;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) { dx < 0 ? next() : prev(); }
    tx = null;
  });

  // idle chrome
  let idleT;
  const wake = () => { document.body.classList.remove('idle'); clearTimeout(idleT); idleT = setTimeout(() => document.body.classList.add('idle'), 2500); };
  addEventListener('mousemove', wake); wake();
  function hideHint() { $('hint').classList.add('gone'); }
  setTimeout(hideHint, 6000);

  // sync between audience window and presenter window
  if (chan) chan.onmessage = ({ data }) => { if (data && typeof data.i === 'number') show(data.i, data.s, { remote: true }); };

  addEventListener('hashchange', () => { const n = parseHash(); if (n != null && n !== cur) show(n, 0); });
  function parseHash() {
    const m = location.hash.match(/(\d+)/);
    return m ? Math.max(0, Math.min(N - 1, +m[1] - 1)) : null;
  }

  /* ---------- boot ---------- */
  if (isPresenter) buildPresenter();
  addEventListener('resize', fit);
  fit();
  show(parseHash() ?? 0, 0, { remote: true });
  booted = true;
  if (document.fonts) document.fonts.ready.then(fit);
})();
