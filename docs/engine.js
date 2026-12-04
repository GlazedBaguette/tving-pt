/* Web presentation engine: 1920x1080 slides, fragments, overview, notes, presenter view. */
(() => {
  const W = 1920, H = 1080;
  const deck = document.getElementById('deck');
  const slides = [...deck.querySelectorAll(':scope > section')];
  const N = slides.length;
  const isPresenter = new URLSearchParams(location.search).has('presenter');
  const chan = 'BroadcastChannel' in window ? new BroadcastChannel('tving-deck') : null;

  const frags = slides.map(s => [...s.querySelectorAll('.fragment')]);

  /* ---------- speaker notes store ----------
     published: docs/notes.json (falls back to the text built into each <aside>)
     drafts:    edits made in this browser, kept in localStorage until they match what is published */
  const ids = slides.map(s => s.id);
  const builtIn = slides.map(s => (s.querySelector('aside')?.textContent || '').trim().replace(/^\[\d+초\]\s*/, ''));
  const DRAFT_KEY = 'tving-notes-draft-v1';
  let published = {};
  let drafts = readDrafts();
  function readDrafts() { try { return JSON.parse(localStorage.getItem(DRAFT_KEY) || '{}') || {}; } catch { return {}; } }
  function writeDrafts() {
    try { localStorage.setItem(DRAFT_KEY, JSON.stringify(drafts)); return true; } catch { return false; }
  }
  const pubOf = i => (typeof published[ids[i]] === 'string' ? published[ids[i]] : builtIn[i]);
  const noteOf = i => (typeof drafts[ids[i]] === 'string' ? drafts[ids[i]] : pubOf(i));
  const isDraft = i => typeof drafts[ids[i]] === 'string' && drafts[ids[i]] !== pubOf(i);
  // Same estimate as build.js: ~5 syllables/sec, pauses for cues and sentence ends.
  function estimate(text, id) {
    const spoken = text.replace(/\([^)]*\)/g, '');
    const syl = (spoken.match(/[가-힣0-9]/g) || []).length + (spoken.match(/[A-Za-z]+/g) || []).length;
    const pauses = (text.match(/\([^)]*\)/g) || []).length * 1.5 + (spoken.match(/[.?!]/g) || []).length * 0.4;
    return Math.round(syl / 5 + pauses + (id === 'bigidea' ? 3 : 0));
  }
  const secOf = i => estimate(noteOf(i), ids[i]);
  const totalSecs = () => ids.reduce((a, _, i) => a + secOf(i), 0);
  const mmss = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  function pruneDrafts() {
    let changed = false;
    ids.forEach((id, i) => { if (typeof drafts[id] === 'string' && drafts[id] === pubOf(i)) { delete drafts[id]; changed = true; } });
    if (changed) writeDrafts();
  }
  async function loadPublished() {
    try {
      const r = await fetch('notes.json?t=' + Date.now(), { cache: 'no-store' });
      if (r.ok) { published = await r.json(); pruneDrafts(); notesChanged(); }
    } catch { /* offline or opened as a file: built-in notes stay */ }
  }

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
      <button id="bEdit" aria-label="대본 편집 (E)">${icon('<path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/>')}</button>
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
      <dt>E</dt><dd>대본 편집</dd>
      <dt>S</dt><dd>발표자 화면 (새 창, 자동 동기화)</dd>
      <dt>B</dt><dd>화면 가리기</dd>
      <dt>숫자 + Enter</dt><dd>해당 슬라이드로 이동</dd>
    </dl></div></div>
    <div class="overview" id="overview" aria-label="전체 슬라이드"><div class="grid" id="ovGrid"></div></div>
    <div class="editor" id="editor" role="dialog" aria-label="대본 편집">
      <header class="ed-top">
        <h2>대본 편집</h2>
        <span class="ed-total" id="edTotal"></span>
        <span class="ed-status" id="edStatus" aria-live="polite"></span>
        <div class="ed-actions">
          <button id="edExport">텍스트로 내보내기</button>
          <button id="edReset">이 기기 수정 취소</button>
          <button id="edSave" class="primary">GitHub에 저장</button>
          <button id="edClose" aria-label="닫기">닫기</button>
        </div>
      </header>
      <div class="ed-gh" id="edGh" hidden>
        <p><b>GitHub에 저장하려면 토큰이 한 번 필요합니다.</b> <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">토큰 만들기</a>에서 Repository access를 <b>tving-pt만</b>, 권한은 <b>Contents: Read and write</b>로 만든 뒤 붙여 넣으세요. 토큰은 이 브라우저에만 보관되고 GitHub 외에는 보내지 않습니다.</p>
        <div class="ed-ghrow">
          <input type="password" id="edToken" autocomplete="off" spellcheck="false" placeholder="github_pat_…" aria-label="GitHub 토큰">
          <label><input type="checkbox" id="edRemember"> 이 기기에 기억 (공용 PC에선 끄세요)</label>
          <button id="edTokenOk" class="primary">저장하기</button>
          <button id="edTokenCancel">취소</button>
        </div>
      </div>
      <p class="ed-help">고친 내용은 이 브라우저에 바로 저장됩니다. 다른 컴퓨터에서도 보이게 하려면 <b>GitHub에 저장</b>을 누르세요 (사이트 반영까지 1분 정도). <b>(클릭)</b>은 화면이 넘어가는 시점, 괄호 안 글은 말하지 않는 메모입니다. 시간은 글자 수로 계산한 추정치입니다.</p>
      <div class="ed-list" id="edList"></div>
    </div>`);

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

  const escHtml = t => t.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function fmtNote(i) {
    const t = noteOf(i);
    if (!t) return '<span style="color:#8A8A92">노트 없음</span>';
    return `<span class="t">${secOf(i)}초</span> ` + escHtml(t)
      .replace(/\(([^)]*)\)/g, (m, x) => /^클릭/.test(x) ? `<b class="cue">${m}</b>` : `<i class="memo">${m}</i>`);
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
    $('notesBox').innerHTML = fmtNote(cur);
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
        <div class="pv-top"><span class="timer" id="pvTimer">00:00</span><span class="budget" id="pvBudget"></span>
          <button id="pvStart">타이머 시작</button><button id="pvReset">초기화</button><span class="clock" id="pvClock"></span></div>
        <div class="pv-cur"><div class="pv-lab" id="pvLabCur"></div><div class="slot"></div><div class="pv-steps" id="pvSteps"></div></div>
        <div class="pv-side"><div class="pv-lab">다음</div><div class="pv-next" id="pvNext"></div><div class="pv-lab pv-nlab">발표자 노트<button id="pvEdit">편집</button></div><div class="pv-notes" id="pvNotes"></div><textarea class="pv-notes pv-ta" id="pvTa" hidden aria-label="현재 슬라이드 대본 편집"></textarea></div>
      </div>`);
    $('pvStart').onclick = () => { if (t0 == null) t0 = Date.now(); };
    $('pvReset').onclick = () => { t0 = null; $('pvTimer').textContent = '00:00'; };
    $('pvEdit').onclick = () => {
      const on = $('pvTa').hidden;
      $('pvTa').hidden = !on; $('pvNotes').hidden = on;
      $('pvEdit').textContent = on ? '완료' : '편집';
      if (on) { $('pvTa').value = noteOf(cur); $('pvTa').focus(); } else updatePresenter();
    };
    $('pvTa').addEventListener('input', () => setNote(cur, $('pvTa').value));
    tick = setInterval(() => {
      const d = new Date(); $('pvClock').textContent = d.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
      if (t0 != null) {
        const e = Math.floor((Date.now() - t0) / 1000);
        $('pvTimer').textContent = `${String(Math.floor(e / 60)).padStart(2, '0')}:${String(e % 60).padStart(2, '0')}`;
        $('pvTimer').classList.toggle('over', e > totalSecs());
      }
    }, 500);
  }
  function updatePresenter() {
    if (t0 == null && booted) t0 = Date.now();
    $('pvBudget').textContent = `목표 ${mmss(totalSecs())} (노트 시간 합계)`;
    $('pvLabCur').innerHTML = `현재 <b>${cur + 1}</b> / ${N} · ${secOf(cur)}초`;
    $('pvSteps').innerHTML = frags[cur].length ? '클릭 단계 ' + frags[cur].map((_, k) => `<i class="${k < step ? 'on' : ''}"></i>`).join('') : '';
    $('pvNotes').innerHTML = fmtNote(cur);
    if (!$('pvTa').hidden && document.activeElement !== $('pvTa')) $('pvTa').value = noteOf(cur);
    const nx = $('pvNext'); nx.innerHTML = '';
    if (step < frags[cur].length) { nx.appendChild(miniOf(cur)); nx.insertAdjacentHTML('beforeend', '<div style="position:absolute;left:10px;top:10px;font:600 12px Space Grotesk;background:#FF153C;color:#fff;padding:4px 8px;border-radius:6px">같은 슬라이드 · 다음 클릭</div>'); }
    else if (cur < N - 1) nx.appendChild(miniOf(cur + 1));
    else nx.innerHTML = '<div style="display:grid;place-items:center;height:100%;color:#8A8A92">마지막 슬라이드</div>';
    requestAnimationFrame(fit);
  }

  /* ---------- script editor ---------- */
  const edOpen = () => document.body.classList.contains('show-editor');
  let statusT;
  function edStatus(msg, kind = '') {
    const el = $('edStatus'); el.textContent = msg; el.className = 'ed-status ' + kind;
    clearTimeout(statusT); if (!kind) statusT = setTimeout(() => { el.textContent = ''; }, 4000);
  }
  function setNote(i, text) {
    const id = ids[i];
    if (text === pubOf(i)) delete drafts[id]; else drafts[id] = text;
    const ok = writeDrafts();
    if (edOpen()) edStatus(ok ? '이 브라우저에 자동 저장됨' : '이 브라우저에선 자동 저장이 안 됩니다. 텍스트로 내보내 보관하세요.', ok ? '' : 'err');
    notesChanged();
  }
  function notesChanged() {
    update();
    if (edOpen()) renderEditor();
  }
  function autosize(ta) { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 2 + 'px'; }
  function renderEditor() {
    const L = $('edList');
    if (!L.childElementCount) {
      ids.forEach((id, i) => {
        const row = document.createElement('div');
        row.className = 'ed-row'; row.id = 'ed-r' + i;
        row.innerHTML = `<button class="ed-thumb" aria-label="${i + 1}번 슬라이드 보기"><div class="frame"></div></button>
          <div class="ed-main"><div class="ed-meta"><b>${String(i + 1).padStart(2, '0')}</b><span class="ed-sec"></span><span class="ed-badge">이 기기에서 수정됨</span>
          <button class="ed-undo">이 장만 되돌리기</button></div>
          <textarea rows="3" spellcheck="false" aria-label="${i + 1}번 슬라이드 대본"></textarea></div>`;
        row.querySelector('.frame').appendChild(miniOf(i));
        row.querySelector('.ed-thumb').onclick = () => { closeEditor(); show(i, 0); };
        const ta = row.querySelector('textarea');
        ta.addEventListener('input', () => { autosize(ta); setNote(i, ta.value); });
        ta.addEventListener('focus', () => { if (!isPresenter && i !== cur) show(i, 0); });
        row.querySelector('.ed-undo').onclick = () => { delete drafts[id]; writeDrafts(); ta.value = noteOf(i); autosize(ta); notesChanged(); };
        L.appendChild(row);
      });
      requestAnimationFrame(fit);
    }
    ids.forEach((id, i) => {
      const row = $('ed-r' + i), ta = row.querySelector('textarea');
      if (document.activeElement !== ta && ta.value !== noteOf(i)) { ta.value = noteOf(i); }
      autosize(ta);
      row.querySelector('.ed-sec').textContent = `${secOf(i)}초`;
      row.classList.toggle('draft', isDraft(i));
      row.classList.toggle('cur', i === cur);
    });
    const n = ids.filter((_, i) => isDraft(i)).length;
    $('edTotal').innerHTML = `예상 합계 <b>${mmss(totalSecs())}</b>` + (n ? ` · 이 기기에서 수정한 슬라이드 ${n}장` : '');
    $('edReset').disabled = !n;
  }
  function openEditor() {
    if (document.body.classList.contains('show-overview')) toggleOverview(false);
    document.body.classList.add('show-editor');
    renderEditor();
    requestAnimationFrame(() => { fit(); renderEditor(); $('ed-r' + cur)?.scrollIntoView({ block: 'center' }); });
  }
  function closeEditor() { document.body.classList.remove('show-editor'); $('edGh').hidden = true; }

  $('edClose').onclick = closeEditor;
  $('edExport').onclick = () => {
    const txt = `NO THINK-ING, ON TV-ING 대본 (예상 합계 ${mmss(totalSecs())})\n\n` +
      ids.map((_, i) => `${String(i + 1).padStart(2, '0')}. [${secOf(i)}초] ${noteOf(i)}`).join('\n\n') + '\n';
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + txt], { type: 'text/plain;charset=utf-8' }));
    a.download = 'tving-대본.txt'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  $('edReset').onclick = () => {
    if (!confirm('이 브라우저에서 고친 대본을 모두 지우고, 게시된 대본으로 되돌릴까요?')) return;
    drafts = {}; writeDrafts(); notesChanged(); edStatus('게시된 대본으로 되돌렸습니다');
  };

  /* GitHub save: writes docs/notes.json through the GitHub API with the user's own token */
  const REPO = (() => {
    const h = location.hostname.match(/^([^.]+)\.github\.io$/i), seg = location.pathname.split('/').filter(Boolean)[0];
    return h && seg ? `${h[1]}/${seg}` : 'GlazedBaguette/tving-pt';
  })();
  const TOKEN_KEY = 'tving-gh-token';
  const getToken = () => { try { return sessionStorage.getItem(TOKEN_KEY) || localStorage.getItem(TOKEN_KEY) || ''; } catch { return ''; } };
  function putToken(t, remember) {
    try {
      sessionStorage.removeItem(TOKEN_KEY); localStorage.removeItem(TOKEN_KEY);
      if (t) (remember ? localStorage : sessionStorage).setItem(TOKEN_KEY, t);
    } catch { /* storage blocked: token lives only for this call */ }
  }
  const b64enc = s => { const b = new TextEncoder().encode(s); let r = ''; for (let i = 0; i < b.length; i += 0x8000) r += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(r); };
  const b64dec = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, '')), c => c.charCodeAt(0)));
  function ghError(status) {
    if (status === 401) return '토큰이 올바르지 않거나 만료됐습니다. 새 토큰을 넣어 주세요.';
    if (status === 403) return '토큰에 쓰기 권한이 없습니다. Contents: Read and write로 다시 만들어 주세요.';
    if (status === 404) return `저장소(${REPO})를 찾을 수 없습니다. 토큰의 Repository access를 확인해 주세요.`;
    if (status === 409 || status === 422) return '다른 곳에서 먼저 저장했습니다. 다시 눌러 주세요.';
    return `GitHub 오류 (${status})`;
  }
  async function saveToGitHub(token) {
    const api = `https://api.github.com/repos/${REPO}/contents/docs/notes.json`;
    const h = { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
    const g = await fetch(`${api}?ref=main&t=${Date.now()}`, { headers: h, cache: 'no-store' });
    if (!g.ok) throw Object.assign(new Error(ghError(g.status)), { status: g.status });
    const file = await g.json();
    let remote = {};
    try { remote = JSON.parse(b64dec(file.content)); } catch { /* unreadable: our full copy wins */ }
    // only the slides edited here replace what is on GitHub, so edits made elsewhere are kept
    const merged = {};
    ids.forEach((id, i) => { merged[id] = typeof drafts[id] === 'string' ? drafts[id] : (typeof remote[id] === 'string' ? remote[id] : pubOf(i)); });
    const changed = ids.filter(id => merged[id] !== remote[id]);
    if (!changed.length) return 0;
    const nums = changed.map(id => ids.indexOf(id) + 1).join('·');
    const p = await fetch(api, {
      method: 'PUT', headers: { ...h, 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: `대본 수정 (웹 편집기): ${nums}번`, content: b64enc(JSON.stringify(merged, null, 1) + '\n'), sha: file.sha, branch: 'main' }),
    });
    if (!p.ok) throw Object.assign(new Error(ghError(p.status)), { status: p.status });
    // drafts stay in this browser until the site serves the new file, so a quick reload still shows the edits
    published = merged;
    return changed.length;
  }
  async function trySave(token) {
    $('edSave').disabled = true; edStatus('GitHub에 저장 중…', 'busy');
    try {
      const n = await saveToGitHub(token);
      $('edGh').hidden = true;
      edStatus(n ? `GitHub에 저장했습니다 (${n}장). 사이트 반영까지 1분 정도 걸립니다.` : 'GitHub와 내용이 같아서 저장할 것이 없습니다.');
      notesChanged();
    } catch (err) {
      if (err.status === 401 || err.status === 403 || err.status === 404) { putToken('', false); $('edGh').hidden = false; }
      edStatus(err.status ? err.message : '네트워크 오류로 저장하지 못했습니다. 고친 내용은 이 브라우저에 남아 있습니다.', 'err');
    } finally { $('edSave').disabled = false; }
  }
  $('edSave').onclick = () => { const t = getToken(); if (t) trySave(t); else { $('edGh').hidden = false; $('edToken').focus(); } };
  $('edTokenOk').onclick = () => {
    const t = $('edToken').value.trim();
    if (!t) { $('edToken').focus(); return; }
    putToken(t, $('edRemember').checked); $('edToken').value = '';
    trySave(t);
  };
  $('edTokenCancel').onclick = () => { $('edGh').hidden = true; $('edToken').value = ''; };
  $('edToken').addEventListener('keydown', e => { if (e.key === 'Enter') $('edTokenOk').click(); });

  // another window of this site (e.g. the presenter view) edited the notes
  addEventListener('storage', e => { if (e.key === DRAFT_KEY) { drafts = readDrafts(); notesChanged(); } });

  /* ---------- input ---------- */
  let typed = '';
  addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key;
    if (e.target.closest && e.target.closest('textarea, input')) { if (k === 'Escape') e.target.blur(); return; }
    if (edOpen()) { if (k === 'Escape' || k === 'e' || k === 'E') closeEditor(); return; }
    if (k === 'e' || k === 'E') { openEditor(); return; }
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
  $('bEdit').onclick = e => { e.stopPropagation(); openEditor(); };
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
  loadPublished();
  if (document.fonts) document.fonts.ready.then(fit);
})();
