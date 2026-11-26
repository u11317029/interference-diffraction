/* =========================================================
   干涉與繞射｜App：儲存、路由、頁面、學習單、引導
   ========================================================= */
(function () {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const VERSION = '線上整合版 v1.0（依範例 v1.0／115.09.04）';
  const D = window.DATA;

  /* ---------- Store（localStorage，失敗時以記憶體運作） ---------- */
  const KEY = 'idw-v1';
  const mem = { code: '', answers: {}, events: [], ai: {}, flags: [], checks: {} };
  const Store = (window.Store = {
    d: mem,
    load() { try { const s = localStorage.getItem(KEY); if (s) this.d = Object.assign(structuredClone(mem), JSON.parse(s)); } catch (e) {} },
    save() { try { localStorage.setItem(KEY, JSON.stringify(this.d)); } catch (e) {} },
    get(id) { return this.d.answers[id] || {}; },
    set(id, key, v) { const a = (this.d.answers[id] = this.d.answers[id] || {}); a[key] = v; a._ts = new Date().toISOString(); this.save(); },
    submitted(id) { return !!(this.d.answers[id] && this.d.answers[id]._submitted); },
    submit(id) { this.set(id, '_submitted', new Date().toISOString()); this.log('submit', { q: id }); },
    log(type, data) { this.d.events.push({ type, ...data, ts: new Date().toISOString() }); if (this.d.events.length > 3000) this.d.events.shift(); this.save(); },
    clear() { this.d = structuredClone(mem); this.save(); }
  });
  Store.load();

  /* ---------- UI helpers ---------- */
  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('on'), 2200); }
  const tag = (k, txt) => `<span class="tag ${k}">${txt}</span>`;
  const T = {
    real: tag('real', '實拍證據'), model: tag('model', '模型／示意'), analog: tag('analog', '水波類比'), teacher: tag('teacher', '教師專用')
  };
  const arrow = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
  const lockSvg = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';

  /* ---------- Question components ---------- */
  // A question card with several parts. parts: {t:'choice'|'multi'|'text'|'area'|'draw'|'grid', k, label, opts, ph, rows}
  function Q(o) {
    const a = Store.get(o.id);
    const parts = o.parts.map(p => part(o.id, p, a)).join('');
    return `<div class="q ${Store.submitted(o.id) ? 'done' : ''}" id="${o.id}" data-q="${o.id}">
      <span class="status">✓ 已保存並提交</span>
      <div class="q-head"><span class="q-no">${o.no}</span><div><div class="q-title">${o.title}</div>${o.sub ? `<div class="q-sub">${o.sub}</div>` : ''}</div></div>
      ${parts}
      <div class="q-actions"><button class="btn sm" data-submit="${o.id}">${o.btn || '提交'}</button><span class="note">${o.note || '自動暫存；提交後仍可修改。'}</span></div>
      ${o.teacher ? `<div class="t-only" style="margin-top:16px">${o.teacher}</div>` : ''}
    </div>`;
  }
  function part(id, p, a) {
    const v = a[p.k];
    const lbl = p.label ? `<label>${p.label}</label>` : '';
    if (p.t === 'choice' || p.t === 'multi') {
      const type = p.t === 'choice' ? 'radio' : 'checkbox';
      const sel = p.t === 'choice' ? [v] : (v || []);
      return `<div class="field">${lbl}<div class="choices">${p.opts.map(op => `<label class="choice ${sel.includes(op) ? 'on' : ''}"><input type="${type}" name="${id}-${p.k}" value="${esc(op)}" data-id="${id}" data-k="${p.k}" data-t="${p.t}" ${sel.includes(op) ? 'checked' : ''}>${op}</label>`).join('')}</div></div>`;
    }
    if (p.t === 'text') return `<div class="field">${lbl}<input type="text" data-id="${id}" data-k="${p.k}" value="${esc(v)}" placeholder="${esc(p.ph || '')}"></div>`;
    if (p.t === 'area') return `<div class="field">${lbl}<textarea data-id="${id}" data-k="${p.k}" rows="${p.rows || 3}" placeholder="${esc(p.ph || '')}">${esc(v)}</textarea></div>`;
    if (p.t === 'draw') return `<div class="field">${lbl}<div class="draw" data-draw="${id}" data-k="${p.k}"><span class="lbl" style="left:10px">左</span><span class="lbl" style="left:50%;transform:translateX(-50%)">中央</span><span class="lbl" style="right:10px">右</span><canvas></canvas><div class="bar"><span>${p.hint || '用滑鼠或手指畫；深色代表暗，留白代表亮。'}</span><button type="button" data-clear>清除重畫</button></div></div></div>`;
    if (p.t === 'html') return p.html;
    return '';
  }
  function gate(qid, inner, msg) {
    const open = Store.submitted(qid);
    // 預設直接開啟；教師專區可打開「上課模式：先預測才解鎖」（依 02、03 先預測再揭圖）
    if (!Store.d.checks.predictLock) return `<div data-gate="${qid}">${open ? '' : `<div class="gate-note">💡 建議${msg || '先完成預測並提交，再看觀察資料'}——保留自己的初稿，才能和觀察比較。</div>`}${inner}</div>`;
    return `<div class="locked" data-gate="${qid}">${open ? '' : `<div class="lock-cover"><div class="lk"><div class="lock-icon">${lockSvg}</div>${msg || '先完成預測並提交，再揭開觀察資料'}<span>保留自己的初稿，才能和觀察比較</span></div></div>`}${inner}</div>`;
  }
  function bindQuestions(root) {
    root.addEventListener('input', e => {
      const el = e.target; const id = el.dataset.id, k = el.dataset.k; if (!id) return;
      if (el.dataset.t === 'multi') { const vals = $$(`input[name="${id}-${k}"]:checked`, root).map(i => i.value); Store.set(id, k, vals); }
      else Store.set(id, k, el.value);
      if (el.type === 'radio' || el.type === 'checkbox') $$(`input[name="${el.name}"]`, root).forEach(i => i.closest('.choice').classList.toggle('on', i.checked));
      root.dispatchEvent(new CustomEvent('answer', { detail: { id, k } }));
    });
    root.addEventListener('click', e => {
      const b = e.target.closest('[data-submit]'); if (!b) return;
      const id = b.dataset.submit; const q = b.closest('.q');
      const req = q.dataset.require ? q.dataset.require.split(',') : null;
      if (req && req.some(k => { const v = Store.get(id)[k]; return !v || (Array.isArray(v) && !v.length); })) { toast(q.dataset.requireMsg || '請先完成必要欄位'); return; }
      Store.submit(id); q.classList.add('done'); toast('已提交並保存');
      $$(`[data-gate="${id}"] .lock-cover, [data-gate="${id}"] .gate-note`, root).forEach(c => { c.style.transition = 'opacity .4s'; c.style.opacity = 0; setTimeout(() => c.remove(), 400); });
    });
    $$('.draw', root).forEach(initDraw);
  }
  function initDraw(box) {
    const cv = $('canvas', box), id = box.dataset.draw, k = box.dataset.k;
    let ctx, drawing = false, last;
    function size() {
      const dpr = Math.min(2, devicePixelRatio || 1), w = box.clientWidth, h = 150;
      cv.width = w * dpr; cv.height = h * dpr; ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#eee'; ctx.setLineDash([3, 4]); ctx.beginPath(); ctx.moveTo(w / 2, 0); ctx.lineTo(w / 2, h); ctx.stroke(); ctx.setLineDash([]);
      const saved = Store.get(id)[k]; if (saved) { const im = new Image(); im.onload = () => ctx.drawImage(im, 0, 0, w, h); im.src = saved; }
    }
    size();
    const pos = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    cv.addEventListener('pointerdown', e => { drawing = true; last = pos(e); cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', e => { if (!drawing) return; const p = pos(e); ctx.strokeStyle = '#12151f'; ctx.lineWidth = 7; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(...last); ctx.lineTo(...p); ctx.stroke(); last = p; });
    const end = () => { if (!drawing) return; drawing = false; Store.set(id, k, cv.toDataURL('image/png', 0.6)); };
    cv.addEventListener('pointerup', end); cv.addEventListener('pointerleave', end);
    $('[data-clear]', box).addEventListener('click', () => { Store.set(id, k, ''); size(); });
  }

  /* ---------- Content components ---------- */
  function reading(nodeId) {
    const n = D.nodes.find(x => x.id === nodeId);
    return `<article class="reading reveal">
      <div class="node-label"><span class="n">${n.n}</span><div><div class="eyebrow">知識節點 ${n.n}・${n.bridge}</div><h3>${n.title}</h3></div></div>
      <div class="core">${n.understanding}</div>
      ${n.body.map(p => `<p>${p}</p>`).join('')}
      <div class="cond"><span class="ic">成立條件</span><span>${n.conditions}</span></div>
      <div class="ref">查核依據：<a href="${n.ref.url}" target="_blank" rel="noopener">${n.ref.t}</a>・${n.ref.checked}<span class="t-only" style="display:inline">　查核重點：${n.ref.focus}</span></div>
    </article>`;
  }
  function coreCard(cid) {
    const c = D.cards.find(x => x.id === cid);
    return `<div class="callout core-q reveal"><div class="eyebrow">核心問題・${c.func}</div><p>${c.q}</p></div>
    <div class="tbox t-only"><h4>${T.teacher} 題目卡 ${c.id}・第${c.lesson}節 ${c.stage}</h4>
      <dl><dt>學習目標</dt><dd>${c.goal}</dd><dt>核心概念</dt><dd>${c.concepts}</dd><dt>預期證據</dt><dd>${c.evidence}<br><span class="muted small">保存：${c.keep}</span></dd>
      <dt>答案要素</dt><dd>${c.answer}</dd><dt>常見迷思</dt><dd>${c.mis}</dd></dl>
      <div class="crit"><div class="ok"><b>達成</b>${c.crit.ok}</div><div class="dev"><b>發展中</b>${c.crit.dev}</div><div class="need"><b>待支持</b>${c.crit.need}</div></div>
      ${c.ref ? `<div class="small muted" style="margin-top:8px">條件核對：${c.ref}</div>` : ''}</div>`;
  }
  // 10：卡住了嗎？一次只顯示一層提示
  function hint(did) {
    const d = D.difficulties.find(x => x.id === did), L = D.ladders[did];
    const steps = L ? L.steps : [{ lv: '引導', q: d.guide, mat: '' }];
    return `<details class="hint" data-hint="${did}"><summary><span class="ic">?</span><span>卡住了嗎？${d.t}<br><span class="say">像是：${d.say}</span></span></summary>
      <div class="body"><div class="ladder"></div>
      <div class="btn-row" style="margin-top:12px"><button class="btn sm ghost" data-next>${L ? '給我第一層提示' : '看引導'}</button></div>
      <div class="tbox t-only" style="margin-top:14px"><h4>${T.teacher} 引導策略（10）</h4><dl><dt>學生表現</dt><dd>${L ? L.show : d.say}</dd>${L ? `<dt>學習重點</dt><dd>${L.focus}</dd>` : ''}<dt>引導方式</dt><dd>${d.guide}</dd><dt>改善判準</dt><dd>${d.ok}</dd></dl>
      ${L ? `<div class="small" style="margin-top:8px">${L.steps.map(s => `<div><b>${s.lv}</b>：${s.q}<span class="muted">（${s.mat}）</span></div>`).join('')}</div>` : ''}</div></div>
      <script type="application/json">${JSON.stringify(steps)}<\/script></details>`;
  }
  function bindHints(root) {
    $$('.hint', root).forEach(h => {
      const steps = JSON.parse($('script', h).textContent); let i = 0; const lad = $('.ladder', h), btn = $('[data-next]', h);
      btn.addEventListener('click', () => {
        if (i >= steps.length) return;
        const s = steps[i++]; lad.insertAdjacentHTML('beforeend', `<div class="rung"><div class="lv">${s.lv}</div><div>${s.q}${s.mat ? `<div class="mat">對照：${s.mat}</div>` : ''}</div></div>`);
        Store.log('hint', { diff: h.dataset.hint, level: s.lv });
        btn.textContent = i < steps.length ? '還是卡住，給我下一層' : '已看完所有提示，試著修訂或請老師協助'; btn.disabled = i >= steps.length;
      });
    });
  }
  const photoPath = path => D.photoAlias[path] || path;
  const photoUrl = path => encodeURI('assets/圖片與照片/' + photoPath(path));
  function photo(path, cap, kind = 'real', note = '') {
    const a = D.assets.find(x => x.path === path) || { src: '', use: '' };
    const page = D.photoPages[photoPath(path)];
    const kindTag = kind === 'real' ? T.real : kind === 'device' ? tag('plain', '器材照片') : kind === 'ext' ? tag('plain', '延伸照片') : T.model;
    return `<figure class="photo reveal" style="margin:0"><div class="frame" data-zoom>
        <img src="${photoUrl(path)}" alt="${esc(cap)}" loading="lazy" onerror="this.remove()">
        <div class="ph"><b>${cap}</b>照片載入中…</div></div>
      <figcaption class="cap">${kindTag}<span><b>${esc(cap)}</b>　<span class="muted">${esc(a.src.replace('｜Wikimedia', ''))}</span>${page ? `　<a href="${page}" target="_blank" rel="noopener">來源 ↗</a>` : ''}</span>${note ? `<span class="small muted" style="flex-basis:100%">${note}</span>` : ''}</figcaption></figure>`;
  }
  function bindZoom(root) {
    root.addEventListener('click', e => {
      const f = e.target.closest('[data-zoom]'); if (!f) return; const img = $('img', f); if (!img) return;
      const lb = document.createElement('div'); lb.className = 'lightbox'; lb.innerHTML = `<span class="x">點擊任意處關閉</span><img src="${img.src}" alt="">`;
      lb.addEventListener('click', () => lb.remove()); document.body.appendChild(lb); Store.log('zoom', { img: img.getAttribute('src') });
    });
  }
  function sim(name, opts) { return `<div data-sim="${name}" ${opts ? `data-opts='${JSON.stringify(opts)}'` : ''}></div>`; }
  function mountSims(root) { $$('[data-sim]', root).forEach(el => { const o = el.dataset.opts ? JSON.parse(el.dataset.opts) : {}; SIMS[el.dataset.sim](el, o); }); }
  function stage(key, label, title, inner) {
    return `<section class="stage" id="s-${key}" data-stage="${label}"><div class="stage-head"><span class="k">${label}</span><h2>${title}</h2></div><div class="flow">${inner}</div></section>`;
  }
  function tbox(title, html) { return `<div class="tbox t-only"><h4>${T.teacher} ${title}</h4>${html}</div>`; }
  function timeline(L) {
    return `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>時間</th><th>教師活動與提問</th><th>學生活動與預期表現</th><th>評量／證據</th><th>教材／備註</th></tr></thead><tbody>
      ${L.timeline.map(r => `<tr><td class="mono" style="white-space:nowrap">${r.t}</td><td>${r.teacher}</td><td>${r.student}</td><td>${r.ev}</td><td>${r.mat}</td></tr>`).join('')}</tbody></table></div>
      <div class="grid g2" style="margin-top:14px"><div class="callout"><b>專業說明</b><br>${L.pro}</div><div class="callout" style="background:var(--model-soft)"><b>條件與誤解</b><br>${L.caution}</div></div>`;
  }
  function prevAnswer(id, keys, title) {
    const a = Store.get(id); const has = keys.some(([k]) => a[k]);
    return `<div class="callout"><div class="eyebrow" style="margin-bottom:6px">${title}</div>${has ? keys.map(([k, l]) => a[k] ? `<div><b>${l}：</b>${esc(a[k])}</div>` : '').join('') : '<span class="muted">尚未找到上一節的作答紀錄（同一瀏覽器作答才會顯示）。</span>'}</div>`;
  }

  /* ---------- SVG figures ---------- */
  // 07B：同向與反向脈衝完全重疊比較圖
  function compFigure() {
    const W = 800, H = 400, col = (x0, hb, title, eq) => {
      const pw = 340, X = x => x0 + x / 100 * pw, Yt = v => 105 - v * 26, Yb = v => 290 - v * 26;
      const pulse = (hh) => { let d = ''; for (let i = 0; i <= 100; i++) { const x = i; const y = Math.abs(x - 50) < 10 ? hh * 0.5 * (1 + Math.cos(Math.PI * (x - 50) / 10)) : 0; d += (i ? 'L' : 'M') + X(x).toFixed(1) + ' '; d += '%Y' + y + ' '; } return d; };
      const path = (hh, Y) => pulse(hh).replace(/%Y([-\d.e]+)/g, (_, y) => Y(+y).toFixed(1));
      return `<text x="${x0}" y="30" font-size="17" font-weight="700" fill="currentColor">${title}</text>
        <text x="${x0}" y="52" font-size="12" fill="currentColor" opacity=".6">分波模型（A 細實線／B 虛線）</text>
        <line x1="${X(0)}" x2="${X(100)}" y1="${Yt(0)}" y2="${Yt(0)}" stroke="currentColor" opacity=".3"/>
        <path d="${path(1, Yt)}" fill="none" stroke="#1d9ea6" stroke-width="1.6"/>
        <path d="${path(hb, Yt)}" fill="none" stroke="#e2664f" stroke-width="2" stroke-dasharray="6 5"/>
        <text x="${x0}" y="205" font-size="12" fill="currentColor" opacity=".6">完全重疊當下的合成繩形</text>
        <line x1="${X(0)}" x2="${X(100)}" y1="${Yb(0)}" y2="${Yb(0)}" stroke="currentColor" opacity=".3"/>
        <path d="${path(1 + hb, Yb)}" fill="none" stroke="currentColor" stroke-width="3.5"/>
        <line x1="${X(50)}" x2="${X(50)}" y1="60" y2="330" stroke="currentColor" stroke-dasharray="2 4" opacity=".5"/>
        <text x="${X(50) + 6}" y="330" font-size="12" fill="currentColor">P</text>
        <text x="${x0}" y="362" font-size="15" font-family="JetBrains Mono" fill="currentColor">P：${eq}</text>`;
    };
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="兩種完全重疊的比較" style="color:var(--ink);width:100%">${col(20, 1, '同向位移', '＋1 ＋ 1 ＝ ＋2')}${col(430, -1, '反向位移', '＋1 − 1 ＝ 0')}
      <text x="20" y="392" font-size="12" fill="currentColor" opacity=".6">理想線性介質中的模型示意。只在完全重疊當下相消，之後兩脈衝仍各自傳播。</text></svg>`;
  }
  // 雙狹縫／單狹縫實驗架設：只呈現器材位置，不畫光線路徑（07A）
  function setupFigure(kind = 'double') {
    return `<svg viewBox="0 0 760 180" style="color:var(--ink);width:100%" role="img" aria-label="實驗架設空間位置示意">
      <line x1="20" y1="140" x2="740" y2="140" stroke="currentColor" opacity=".25" stroke-width="6" stroke-linecap="round"/>
      <rect x="40" y="70" width="90" height="50" rx="8" fill="none" stroke="currentColor" stroke-width="2"/><text x="85" y="100" text-anchor="middle" font-size="14" fill="currentColor">雷射光源</text>
      <rect x="300" y="40" width="10" height="100" fill="currentColor"/><text x="305" y="30" text-anchor="middle" font-size="14" fill="currentColor">${kind === 'double' ? '雙狹縫' : '單狹縫'}</text>
      ${kind === 'double' ? '<rect x="300" y="78" width="10" height="5" fill="var(--paper)"/><rect x="300" y="92" width="10" height="5" fill="var(--paper)"/>' : '<rect x="300" y="82" width="10" height="10" fill="var(--paper)"/>'}
      <rect x="640" y="20" width="14" height="120" fill="none" stroke="currentColor" stroke-width="2"/><text x="647" y="14" text-anchor="middle" font-size="14" fill="currentColor">屏幕</text>
      <text x="380" y="168" text-anchor="middle" font-size="12" fill="currentColor" opacity=".6">只呈現器材位置，不畫光線路徑・未依比例</text></svg>`;
  }

  /* =========================================================
     Pages
     ========================================================= */
  const pages = {};

  pages.home = () => `
    <header class="hero3" id="hero3">
      <canvas class="tank" id="heroCanvas" aria-label="可拖曳波源的干涉圖樣"></canvas>
      <div class="src" data-src="0" style="left:62%;top:38%" aria-label="波源 S1"><span class="eye"><i></i></span><span class="eye"><i></i></span><b>S₁</b></div>
      <div class="src b" data-src="1" style="left:76%;top:56%" aria-label="波源 S2"><span class="eye"><i></i></span><span class="eye"><i></i></span><b>S₂</b></div>
      <div class="wrap hero3-in">
        <div class="hero3-card">
          <div class="eyebrow">高中物理・高一必修・${D.unit.periods}</div>
          <h1 class="display">光，會<em>疊加</em>嗎？</h1>
          <p class="lead">${D.unit.conclusion}</p>
          <div class="btn-row" style="margin-top:22px"><a class="btn" href="#/lesson/1">開始第 1 節 ${arrow}</a><a class="btn ghost" href="#/test/pre">📝 先做前測</a></div>
          <div class="hero-stats"><div><b>4</b>知識節點</div><div><b>3</b>節課</div><div><b>5</b>互動模擬</div><div><b>7</b>核心題目</div></div>
        </div>
      </div>
      <div class="tank-ui"><span class="tap-hint">✋ 拖曳 S₁、S₂，看條紋怎麼變</span><div class="seg" id="tankMode"><button data-m="live" class="on">即時水面</button><button data-m="avg">振幅分布</button></div></div>
      <svg class="wave-edge" viewBox="0 0 1200 40" preserveAspectRatio="none" aria-hidden="true"><path d="M0 20 Q 50 0 100 20 T 200 20 T 300 20 T 400 20 T 500 20 T 600 20 T 700 20 T 800 20 T 900 20 T 1000 20 T 1100 20 T 1200 20 V40 H0 Z"/></svg>
    </header>
    <div class="marquee" aria-hidden="true"><div class="track">${Array(2).fill(['波的疊加', '建設性干涉', '破壞性干涉', '腹線與節線', '惠更斯原理', '相干次波源', '雙狹縫', '單狹縫繞射', '薄膜干涉', '光的波動性'].map(w => `<span>${w}</span>`).join('')).join('')}</div></div>

    <section class="block"><div class="wrap">
      <div class="sec-head"><div><div class="eyebrow">CORE QUESTIONS</div><h2 class="sec">兩個核心問題</h2></div><p>${D.unit.idea}</p></div>
      <div class="grid g2">${D.unit.coreQuestions.map((q, i) => `<div class="callout core-q reveal"><div class="eyebrow">QUESTION 0${i + 1}</div><p>${q}</p></div>`).join('')}</div>
    </div></section>

    <section class="block tight dots"><div class="wrap">
      <div class="sec-head"><div><div class="eyebrow">LEARNING PATH</div><h2 class="sec">學習路徑</h2></div><p>每一節都照「預測 → 觀察（先實拍）→ 解釋（再模型）→ 論證 → 反思」的順序走。</p></div>
      <nav class="path">${D.unit.path.map((p, i) => `<a href="#/lesson/${p.l}"><span class="dot">${String(i + 1).padStart(2, '0')}</span><span><span class="k">${p.k}</span><span class="l">第 ${p.l} 節</span></span></a>`).join('')}</nav>
    </div></section>

    <section class="block"><div class="wrap">
      <div class="sec-head"><div><div class="eyebrow">KNOWLEDGE NODES</div><h2 class="sec">四個知識節點</h2></div><p>各節點依序銜接，共同支持本單元的核心結論。</p></div>
      <div class="grid g4">${D.nodes.map(n => `<a class="card node reveal" href="#/lesson/${n.lesson}"><span class="num">${n.n}</span><h3>${n.title}</h3><p>${n.core}</p><span class="foot">${n.bridge}</span></a>`).join('')}</div>
    </div></section>

    <section class="block" style="padding-top:0"><div class="wrap">
      <div class="sec-head"><div><div class="eyebrow">THREE LESSONS</div><h2 class="sec">三節課</h2></div></div>
      <div class="grid">${D.lessons.map(L => `<a class="card lesson-card reveal" href="#/lesson/${L.n}"><div class="big">0${L.n}<small>${L.role}</small></div><div><h3>${L.title}</h3><p class="muted" style="margin:6px 0 0">${L.q}　·　${L.material}　·　產出：${L.product}</p></div><span class="arrow">${arrow}</span></a>`).join('')}</div>
    </div></section>

    <section class="block tight dots"><div class="wrap">
      <div class="grid g3">
        <div class="card"><div class="eyebrow">適用對象</div><p style="margin-top:8px">${D.unit.audience}</p></div>
        <div class="card"><div class="eyebrow">先備知識</div><p style="margin-top:8px">${D.unit.prior}</p></div>
        <div class="card"><div class="eyebrow">內容範圍</div><p style="margin-top:8px">${D.unit.scope}</p></div>
      </div>
      <div class="grid g2" style="margin-top:18px">
        <div class="card"><div class="eyebrow">學習表現</div><div class="tags" style="margin-top:10px">${D.unit.performance.map(p => tag('plain', `<span class="mono">${p.code}</span>　${p.t}`)).join('')}</div></div>
        <div class="card"><div class="eyebrow">學習內容</div><div class="tags" style="margin-top:10px">${D.unit.content.map(p => tag('plain', `<span class="mono">${p.code}</span>　${p.t}`)).join('')}</div></div>
      </div>
      <div class="card" style="margin-top:18px"><div class="eyebrow">證據的三種身分（全站標示）</div>
        <div class="grid g3" style="margin-top:12px"><div>${T.real}<p class="small" style="margin-top:6px">真實光學觀察，是支持結論的主要證據，須可回查來源。</p></div><div>${T.model}<p class="small" style="margin-top:6px">用來解釋的波前、次波源與理想圖樣；不能取代實拍。</p></div><div>${T.analog}<p class="small" style="margin-top:6px">水波可直接看見起伏，用來類比；不是光的證據。</p></div></div></div>
    </div></section>`;

  /* ---------- Lesson 1 ---------- */
  function lesson1() {
    return [
      stage('warm', 'START', '導入：先想一想', `
        ${testNudge('pre', '上課前，先做前測', '花 25 分鐘看看自己的起點；不列成績，上完課再和後測比較。')}
        <div class="callout core-q"><div class="eyebrow">本節核心問題</div><p>波如何疊加？兩個波相遇時，會像兩顆球一樣相撞嗎？</p></div>
        <div class="callout bridge"><b>先備：</b>位移、振幅、週期。<b>位移</b>是某一時刻偏離平衡位置的程度；<b>振幅</b>是週期振動中的最大偏離。</div>`),
      stage('predict', 'PREDICT', '預測：兩個脈衝相遇', `
        ${Q({ id: 'L1Q1', no: 'Q1', title: '一條理想的長繩上，兩個相同的向上脈衝正相向傳播。它們相遇之後會怎樣？', sub: '先依直覺預測，並寫下一項理由。不以預測正誤評分。',
          parts: [{ t: 'choice', k: 'c', opts: ['互相反彈回去', '合併成一個、不再分開', '互相抵消後消失', '穿過彼此、各自繼續前進', '其他'] }, { t: 'area', k: 'why', label: '我這樣預測，因為', rows: 2 }] })}
        ${Q({ id: 'L1Q2', no: 'Q2', title: '畫出你預測的繩形：完全重疊當下，以及通過之後。', sub: '保留初稿；看完模擬後到 Q3 比較。',
          parts: [{ t: 'draw', k: 'overlap', label: '① 完全重疊當下', hint: '畫出繩子的形狀' }, { t: 'draw', k: 'after', label: '② 通過之後', hint: '畫出繩子的形狀' }] })}
        ${hint('D1')}`),
      stage('observe', 'OBSERVE', '觀察：繩波疊加模擬', `
        ${gate('L1Q1', sim('superposition'), '先提交 Q1 預測，再開啟模擬')}
        <div class="callout">操作建議：先按「同向」播放，看完整個過程；再按「反向」。也可以自己調整 A、B 的高度（含正負號），看看 P 點的數值。</div>
        <figure class="card reveal" style="margin:0">${compFigure()}<figcaption class="small muted" style="margin-top:8px">${T.model} 07B 比較圖：上下分區避免把分波與合成繩形誤認成三條繩子；兩欄共用相同刻度。</figcaption></figure>
        ${Q({ id: 'L1Q3', no: 'Q3', title: '用「疊加」解釋你看到的兩種完全重疊，並說明兩個脈衝通過後的狀態。', sub: '提示：要寫出「同一位置、同一時刻」。',
          parts: [{ t: 'area', k: 'a', rows: 4, ph: '同向時…；等大反向時…；通過之後…' }, { t: 'area', k: 'rev', label: '和 Q1、Q2 的預測比較，我保留／修正了什麼？', rows: 2 }] })}
        ${hint('D2')}`),
      stage('explain', 'EXPLAIN', '解釋：波的疊加原理', `${reading('N01')}${coreCard('C1')}`),
      stage('water', 'PREDICT → OBSERVE', '從繩波到水波：兩個波源', `
        ${coreCard('C2')}
        ${Q({ id: 'L1Q4', no: 'Q4', title: '水槽中兩個同步振動的點波源。A 點在兩波源的中垂線上，B 點在 A 的旁邊。一段時間內，哪一點的起伏比較大？', sub: '先預測，再看模擬。',
          parts: [{ t: 'choice', k: 'c', opts: ['A 點較大', 'B 點較大', '差不多', '不確定'] }, { t: 'text', k: 'why', label: '理由' }] })}
        ${gate('L1Q4', sim('ripple'), '先提交 Q4 預測，再開啟水波模擬')}
        ${Q({ id: 'L1Q5', no: 'Q5', title: '選點觀察：在模擬中點選一個你自己的觀察點 P，記錄它一段時間的起伏。', sub: '同時看下方的起伏紀錄，不要只看單一畫面的顏色。',
          parts: [{ t: 'text', k: 'where', label: '我選的位置（例如：靠近 A、在兩條亮帶之間…）' }, { t: 'choice', k: 'type', label: 'P 點比較像', opts: ['振幅很大（腹線附近）', '幾乎不動（節線附近）', '介於兩者之間'] }, { t: 'text', k: 'amp', label: '讀出的振幅約為' }] })}
        ${Q({ id: 'L1Q6', no: 'Q6', title: '比較 Q4 的預測與觀察結果。A、B 兩點的振幅各是多少？亮處一定是腹線嗎？', parts: [{ t: 'area', k: 'a', rows: 3 }] })}`),
      stage('argue', 'ARGUE', '論證與反思', `
        <div class="callout">命名：振幅極大的位置連成<b>腹線</b>，振幅極小的位置連成<b>節線</b>。它們位置穩定，<b>不是向外移動的波前</b>。</div>
        ${Q({ id: 'L1Q7', no: 'Q7', title: '寫一段水波干涉的 CER：為什麼兩個同步波源會形成位置穩定的腹線與節線？',
          parts: [{ t: 'area', k: 'claim', label: '主張 Claim', rows: 2 }, { t: 'area', k: 'evidence', label: '證據 Evidence（請註明是模擬或實驗）', rows: 2 }, { t: 'area', k: 'reason', label: '推理 Reasoning（連到疊加原理）', rows: 3 }] })}
        ${Q({ id: 'L1Q8', no: 'Q8', title: '哪一項觀察讓你改變了想法？改變了什麼？', parts: [{ t: 'area', k: 'a', rows: 3 }], btn: '提交並完成第 1 節' })}`)
    ].join('');
  }

  /* ---------- Lesson 2 ---------- */
  function lesson2() {
    const t03 = (ans, guide) => tbox('參考答案與判讀（03）', `<dl><dt>參考答案</dt><dd>${ans}</dd><dt>常見錯誤與引導</dt><dd>${guide}</dd></dl>`);
    return [
      stage('warm', 'REVISE', '修訂：回看水波 CER', `
        ${prevAnswer('L1Q7', [['claim', '主張'], ['evidence', '證據'], ['reason', '推理']], '你在第 1 節 Q7 的 CER')}
        ${Q({ id: 'L2W', no: '修訂', title: '哪項觀察支持腹線、節線？檢查你的證據與推理，寫下修訂。', parts: [{ t: 'area', k: 'a', rows: 3, ph: '我修訂了…，因為…' }] })}
        <div class="callout bridge"><b>銜接：</b>水波的「振幅增減」，在光上會變成什麼？本節把它連到<b>光的明暗</b>。</div>`),
      stage('predict', 'ACT 01・PREDICT', '活動 01　先預測（8 分鐘）', `
        <div class="card">${setupFigure('double')}</div>
        <div class="grid g2">${photo('第2節/真實實驗照片/光凳器材組_Waifer-X_Cuesta-College_CC-BY-2.0.jpg', '光凳器材組', 'device', '實驗前器材辨認；不宣稱照片為本次實驗組。')}${photo('第2節/真實實驗照片/光凳實際架設_Cantons-de-lEst_CC-BY-SA-4.0.jpg', '光凳實際架設', 'device', '建立光源、狹縫、屏幕的空間配置概念。')}</div>
        <div class="callout">一束穩定紅色雷射光通過相近的雙狹縫，遠方屏幕會出現什麼分布？本節先作定性預測。<br><span class="muted small">雷射由教師操作，不直視、不指向他人或鏡面。</span></div>
        ${Q({ id: 'L2Q1', no: 'Q1', title: '你預測屏幕上會看到什麼？先勾選，再畫出中央與左右兩側的明暗分布，並寫出一項理由。', sub: '深色代表暗，留白代表亮。',
          parts: [{ t: 'choice', k: 'c', opts: ['主要只有兩條亮紋', '整片亮度差不多', '多條明暗相間的條紋', '其他'] }, { t: 'draw', k: 'draw', label: '我的屏幕圖樣預測' }, { t: 'area', k: 'why', label: '我這樣預測，因為', rows: 2 }],
          teacher: t03('Q1 不以預測正誤評分。完成要素為：畫出面向屏幕的完整分布，並保留至少一項可理解的理由。即使預測兩條亮紋，只要理由清楚，也可進入觀察活動。', '若只畫兩條狹縫，追問：「這是開口的樣子，還是屏幕上看到的樣子？」若先擦掉預測，提醒：「請保留初稿，等觀察後再比較。」') })}
        ${coreCard('C3')}`),
      stage('observe', 'ACT 02・OBSERVE', '活動 02　觀察與比較（12 分鐘）', gate('L2Q1', `<div class="flow">
        ${photo('第2節/真實實驗照片/雙狹縫干涉_紅光實拍_Bryan-Tong-Minh_PD.jpg', '632.8 nm 紅光雙狹縫實拍')}
        <div class="callout">先記錄屏幕實際的亮暗分布，再與 Q1 的預測比較。模擬只協助辨認規律，不能取代實拍。</div>
        ${Q({ id: 'L2Q2', no: 'Q2', title: '勾選資料來源，畫出中央與左右兩側的明暗分布，並寫出兩個觀察特徵。',
          parts: [{ t: 'choice', k: 'src', label: '資料來源', opts: ['現場示範', '有來源的實拍照片／影片', '僅理想模型'] }, { t: 'draw', k: 'draw', label: '我的觀察' }, { t: 'text', k: 'f1', label: '特徵一' }, { t: 'text', k: 'f2', label: '特徵二' }],
          teacher: t03('依所用資料描述兩項特徵，例如明暗交替、左右近似對稱；中央附近亮紋間距近似相等。僅觀看模型時，應標為模型結果。', '若以波面弧線當屏幕實拍，追問：「這個畫面是實際紀錄，還是用來解釋的模型？」') })}
        ${Q({ id: 'L2Q3', no: 'Q3', title: '與 Q1 比較後，你保留或修正哪一點？請引用一項觀察。',
          parts: [{ t: 'choice', k: 'c', opts: ['大致相同', '部分相同', '不同'] }, { t: 'text', k: 'what', label: '我保留／修正' }, { t: 'text', k: 'basis', label: '依據是' }],
          teacher: t03('指出保留或修改的內容，且能連到觀察；不要求每人一定改變想法。', '若只寫「不同」，追問：「哪個觀察讓你修改哪一部分？」') })}
        ${hint('D4')}</div>`, '先提交 Q1 預測，再揭開屏幕實拍')),
      stage('explain', 'ACT 03・EXPLAIN', '活動 03　解釋亮暗（15 分鐘）', `
        ${reading('N02')}
        ${coreCard('C4')}
        ${act01()}
        ${tbox('參考答案與判讀（03 Q4）', `<dl><dt>參考答案</dt><dd>B：同相、建設性干涉、光強較強。D：反相、破壞性干涉，等振幅理想情況下光強為零。</dd><dt>判讀重點</dt><dd>學生是否以相位關係及疊加解釋明暗，而非只寫亮暗名稱。實際暗紋可能受背景光或振幅不等影響。</dd><dt>常見錯誤與引導</dt><dd>若認為 D 處沒有任何光波到達，追問：「從兩條狹縫出發的波能否都到達 D？到達後如何疊加？」若說能量消失，追問：「其他屏幕位置的亮度有何變化？」</dd></dl>`)}`),
      stage('argue', 'ACT 04・ARGUE', '活動 04　比較與統整（15 分鐘）', `
        <div class="callout">回看第 1 節水波紀錄，以及本節 Q2 的觀察與 Q4 的解釋。區分真實觀察與模型，不新增公式。</div>
        ${Q({ id: 'L2Q5', no: 'Q5', title: '比較水波干涉與光的雙狹縫干涉，各寫一項可觀察的量，再寫一項共同規則。',
          parts: [{ t: 'text', k: 'water', label: '水波可觀察' }, { t: 'text', k: 'light', label: '光的雙狹縫可觀察' }, { t: 'text', k: 'rule', label: '共同規則' }],
          teacher: t03('水波可看水面起伏；屏幕呈現時間平均的光強分布。共同規則為波的疊加與建設性／破壞性干涉。', '若把水面瞬時位移直接當成光強，追問：「兩種活動各自直接看到的是什麼？」') })}
        ${Q({ id: 'L2Q6', no: 'Q6', title: '請用 4–5 句解釋雙狹縫亮暗紋。', sub: '依序說明：兩個次波源 → 光波疊加 → 亮紋 → 暗紋 → 與 Q2 觀察的連結。',
          parts: [{ t: 'html', html: `<div class="tags" style="margin:4px 0 2px">${['① 兩個次波源', '② 光波疊加', '③ 亮紋', '④ 暗紋', '⑤ 連到 Q2 觀察'].map(s => tag('plain', s)).join('')}</div>` }, { t: 'area', k: 'a', rows: 6, ph: '因為……所以……' }], btn: '提交並完成第 2 節',
          teacher: t03('兩窄縫可視為相干次波源。兩列光波在屏幕各處疊加。同相處增強形成亮紋。反相處減弱，等振幅時可完全相消形成暗紋。這可解釋 Q2 的明暗分布；若 Q2 僅模型，應註明尚待實際觀察支持。', '若 Q6 只有名詞列表，追問：「請用『因為……所以……』連起相位、疊加與亮暗。」') })}`)
    ].join('');
  }

  /* ---------- ACT01（08 數位教材整合規劃）---------- */
  function act01() {
    const a = Store.get('L2Q4');
    const seg = (row, k, opts) => `<div class="seg" data-seg="${row}-${k}">${opts.map(o => `<button type="button" data-v="${o}" class="${a[row + '_' + k] === o ? 'on' : ''}">${o}</button>`).join('')}</div>`;
    const rows = [['B', 'B 亮紋'], ['D', 'D 暗紋']];
    return `<div class="act" id="act01">
      <div class="act-head"><div><div class="eyebrow">ACT01・第 2 節學習單 Q4</div><h3>雙狹縫亮暗紋</h3></div><div class="tags">${tag('plain', 'Q4 解釋')}${tag('plain', '初稿與修訂分別保存')}</div></div>
      <div class="steps" id="actSteps"><span data-s="1">① 觀察教材</span><i>→</i><span data-s="2">② 填寫初稿</span><i>→</i><span data-s="3">③ AI 追問</span><i>→</i><span data-s="4">④ 自行修訂</span><i>→</i><span data-s="5">完成與下載</span></div>
      <div class="act-grid">
        <div class="act-col">
          <div class="panel-t"><h4><span class="circ">1</span>教材與模型</h4><div class="seg" id="actTabs"><button data-tab="text">正文</button><button data-tab="photo">實拍</button><button data-tab="model" class="on">模型</button></div></div>
          <div data-pane="text" hidden><div class="callout small">${D.nodes[1].body.slice(1, 4).map(p => `<p style="margin:0 0 .6em">${p}</p>`).join('')}</div></div>
          <div data-pane="photo" hidden>${photo('第2節/真實實驗照片/雙狹縫干涉_紅光實拍_Bryan-Tong-Minh_PD.jpg', '雙狹縫紅光實拍（M01）')}</div>
          <div data-pane="model">${sim('doubleslit')}</div>
          <p class="small muted" style="margin:0">切換正文、實拍與模型，已填答案會保留。B 代表亮紋位置，D 代表暗紋位置；以同偏振、相干且在觀察處等振幅的兩列光波作理想化討論。</p>
        </div>
        <div class="act-col">
          <div><div class="panel-t"><h4><span class="circ">2</span>我的初稿</h4><span class="small muted" id="draftState">${a._draft ? '已儲存' : '尚未儲存'}</span></div>
            <div class="table-scroll"><table class="ans-table" style="margin-top:8px"><thead><tr><th>點</th><th>相位</th><th>干涉</th><th>光強</th></tr></thead><tbody>
            ${rows.map(([r, l]) => `<tr><td><b>${l}</b></td><td>${seg(r, 'phase', ['同相', '反相'])}</td><td>${seg(r, 'inter', ['建設性', '破壞性'])}</td><td>${seg(r, 'int', ['較強', '理想下為零'])}</td></tr>`).join('')}
            </tbody></table></div>
            <div class="field"><label>請用 2–3 句說明：兩列光波都能到達屏幕，為何仍有亮紋與暗紋？</label><textarea id="q4text" rows="3">${esc(a.text)}</textarea></div>
            <div class="btn-row"><button class="btn sm" id="saveDraft">儲存初稿</button></div>
          </div>
          <div><div class="panel-t"><h4><span class="circ">3</span>AI 追問</h4><span class="small muted">可略過</span></div>
            <p class="small muted" id="aiState" style="margin:6px 0 10px"></p>
            <div class="chat" id="chat"></div>
            <div class="chat-in" id="chatIn" hidden style="margin-top:10px"><input type="text" id="chatText" placeholder="回答 AI 的問題…"><button class="btn sm" id="chatSend">送出</button></div>
            <div class="btn-row" style="margin-top:10px"><button class="btn sm accent" id="askAI" disabled>請 AI 追問</button><button class="btn sm ghost" id="skipAI">略過 AI 繼續</button></div>
          </div>
          <div><div class="panel-t"><h4><span class="circ">4</span>我的修訂</h4></div>
            <div class="field"><label>用觀察證據修訂解釋</label><textarea id="q4rev" rows="3" placeholder="用觀察證據修訂解釋。">${esc(a.rev)}</textarea></div>
            <div class="field"><label>修訂理由／保留初稿的理由</label><input type="text" id="q4why" value="${esc(a.why)}" placeholder="簡述原因…"></div>
          </div>
        </div>
      </div>
      <div class="act-foot"><span class="small muted">初稿與修訂分別保存；AI 不是完成活動的必要條件。</span><div class="btn-row"><button class="btn ghost sm" id="actDownload">下載本次作答</button><button class="btn sm" id="actDone">完成與下載</button></div></div>
    </div>`;
  }
  function bindAct01(root) {
    const act = $('#act01', root); if (!act) return;
    const id = 'L2Q4';
    const A = () => Store.get(id);
    const complete = () => { const a = A(); return ['B_phase', 'B_inter', 'B_int', 'D_phase', 'D_inter', 'D_int'].every(k => a[k]) && (a.text || '').trim().length > 0; };
    const steps = n => $$('#actSteps span', act).forEach(s => { const k = +s.dataset.s; s.classList.toggle('on', k === n); s.classList.toggle('done', k < n); });
    function refresh() {
      const ok = complete(), a = A();
      $('#askAI', act).disabled = !ok || !a._draft || (Store.d.ai[id] && Store.d.ai[id].handoff);
      $('#aiState', act).textContent = !ok ? '請先完成選項與解釋。' : !a._draft ? '已完成初稿，請先按「儲存初稿」。' : '已完成初稿，按「請 AI 追問」後顯示；也可以略過。';
      steps(a._done ? 5 : (a.rev ? 4 : (Store.d.ai[id] && Store.d.ai[id].msgs.length) ? 3 : a._draft ? 3 : 2));
    }
    // tabs keep answers (no re-render)
    $('#actTabs', act).addEventListener('click', e => { const t = e.target.dataset.tab; if (!t) return; $$('#actTabs button', act).forEach(b => b.classList.toggle('on', b.dataset.tab === t)); $$('[data-pane]', act).forEach(p => (p.hidden = p.dataset.pane !== t)); Store.log('act01', { act: 'tab', v: t }); steps(1); });
    $$('[data-seg]', act).forEach(sg => sg.addEventListener('click', e => { const v = e.target.dataset.v; if (!v) return; const [r, k] = sg.dataset.seg.split('-'); Store.set(id, r + '_' + k, v); $$('button', sg).forEach(b => b.classList.toggle('on', b.dataset.v === v)); refresh(); }));
    $('#q4text', act).addEventListener('input', e => { Store.set(id, 'text', e.target.value); refresh(); });
    $('#q4rev', act).addEventListener('input', e => { Store.set(id, 'rev', e.target.value); refresh(); });
    $('#q4why', act).addEventListener('input', e => Store.set(id, 'why', e.target.value));
    $('#saveDraft', act).addEventListener('click', () => {
      if (!complete()) { toast('請先完成選項與解釋'); return; }
      const a = A(); Store.set(id, '_draft', { B: [a.B_phase, a.B_inter, a.B_int], D: [a.D_phase, a.D_inter, a.D_int], text: a.text, ts: new Date().toISOString() });
      Store.log('act01', { act: 'saveDraft' }); $('#draftState', act).textContent = '已儲存'; toast('初稿已儲存'); refresh();
    });
    $('#skipAI', act).addEventListener('click', () => { Store.log('act01', { act: 'skipAI' }); $('#q4rev', act).focus(); toast('已略過 AI，可直接修訂'); });
    // tutor
    const ai = (Store.d.ai[id] = Store.d.ai[id] || { msgs: [], level: 0, err: null, handoff: false });
    const chat = $('#chat', act);
    const paint = () => { chat.innerHTML = ai.msgs.map(m => `<div class="msg ${m.who}">${m.lv ? `<span class="lv">${m.lv}</span>` : ''}${esc(m.text)}</div>`).join(''); chat.scrollTop = chat.scrollHeight; $('#chatIn', act).hidden = !ai.msgs.length || ai.handoff || ai.closed; };
    const push = m => { ai.msgs.push({ ...m, ts: new Date().toISOString() }); Store.save(); paint(); };
    paint();
    $('#askAI', act).addEventListener('click', async () => {
      Store.log('act01', { act: 'askAI' }); ai.closed = false;
      await tutorTurn(ai, A(), '', push); refresh();
    });
    const send = async () => {
      const inp = $('#chatText', act); const t = inp.value.trim(); if (!t) return; inp.value = '';
      push({ who: 'me', text: t }); await tutorTurn(ai, A(), t, push); refresh();
    };
    $('#chatSend', act).addEventListener('click', send);
    $('#chatText', act).addEventListener('keydown', e => { if (e.key === 'Enter') send(); });
    const download = () => exportFile('json', 'ACT01');
    $('#actDownload', act).addEventListener('click', download);
    $('#actDone', act).addEventListener('click', () => {
      if (!A()._draft) { toast('請先儲存初稿'); return; }
      Store.set(id, '_done', new Date().toISOString()); Store.submit(id); refresh(); download(); toast('已完成並下載本次作答');
    });
    // model selection is part of record
    root.addEventListener('answer', refresh);
    refresh();
  }

  /* ---------- 追問引擎（依 08 A01 與 10 引導規則） ----------
     規則：每次 1 個主問題、最多 3 句、不揭答案、不代答；
     L1 釐清想法 → L2 回看證據 → L3 連結說明；
     連續兩層（L2、L3）後仍卡同一錯誤 → 轉教師。
     若在 js/config.js 設定 AI_CONFIG.endpoint，會先嘗試呼叫外部 AI，失敗時自動改用此規則庫。 */
  const LADDERS = {
    noLight: D.ladders.D3.steps.map(s => s.q),
    phase: ['你判斷 B、D 的相位，是根據模型中的哪個畫面？', '在模型選 D 點，比較來自 S₁ 與 S₂ 的兩條振動曲線：它們的步調一樣嗎？', '兩路振動步調的關係，如何決定該點的合成振幅與亮度？'],
    modelPhoto: ['你提到的圓弧或線條，是來自實拍還是模型？', '把實拍和模型並排：實拍照片能直接告訴你哪些事？', '你的解釋中，哪一句是觀察證據、哪一句是模型說明？請分開寫。'],
    noEvidence: ['你的解釋用到了哪一項觀察？', '回看實拍：屏幕上哪項亮暗特徵需要解釋？', '兩列光波到達 B、D 時的相位關係，如何連到你看到的亮暗？']
  };
  function diagnose(a, extra) {
    const text = [a.rev || a.text || '', extra || ''].join(' ');
    if (/沒(有)?光|無光|光沒|沒到|到不了|擋住|照不到|沒有.*到達/.test(text) && !/都(能|會|有)?到|兩路.*到|都到達/.test(text)) return 'noLight';
    if (/圓弧|弧線|光沿.*弧|光路/.test(text)) return 'modelPhoto';
    if (a.B_phase === '反相' || a.D_phase === '同相' || a.B_inter === '破壞性' || a.D_inter === '建設性' || a.B_int === '理想下為零' || a.D_int === '較強') return 'phase';
    if (!/(同相|反相|相位|疊加|步調)/.test(text) || !/(觀察|實拍|屏幕|亮暗|條紋|照片)/.test(text)) return 'noEvidence';
    return null;
  }
  const LV = ['L1 釐清想法', 'L2 回看證據', 'L3 連結說明'];
  async function tutorTurn(ai, a, said, push) {
    if (ai.handoff) return;
    if (/答案|直接給|告訴我|幫我寫|標準解/.test(said)) { push({ who: 'ai', text: D.plan08.ai.examples[1].good, lv: '不代答' }); Store.log('ai', { act: 'refuse-answer' }); return; }
    const ext = await externalAI(ai, a, said);
    if (ext) { push({ who: 'ai', text: ext, lv: '外部 AI' }); return; }
    const err = diagnose(a, said);
    if (!err) {
      ai.closed = true;
      push({ who: 'ai', text: '你的解釋已經連到相位、疊加與觀察。最後一步：請到④寫下修訂，並說明你保留或修改的理由。', lv: '完成' });
      Store.log('ai', { act: 'resolved', err: ai.err }); ai.err = null; ai.level = 0; return;
    }
    if (err !== ai.err) { ai.err = err; ai.level = 0; }
    if (ai.level >= 3) {
      ai.handoff = true; Store.d.flags.push({ q: 'L2Q4', reason: '連續兩層提示仍卡同一錯誤：' + err, ts: new Date().toISOString() }); Store.save();
      push({ who: 'sys', text: '已連續兩層提示仍卡在同一處，已標記「請老師協助」。你的初稿與提示歷程都已保留。' });
      Store.log('ai', { act: 'handoff', err }); return;
    }
    push({ who: 'ai', text: LADDERS[err][ai.level], lv: LV[ai.level] });
    Store.log('ai', { act: 'hint', err, level: LV[ai.level] }); ai.level++;
  }
  async function externalAI(ai, a, said) {
    const cfg = window.AI_CONFIG; if (!cfg || !cfg.endpoint) return null;
    try {
      const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), cfg.timeout || 12000);
      const r = await fetch(cfg.endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: ctl.signal,
        body: JSON.stringify({ system: cfg.system, question: '第2節學習單 Q4', draft: a, said, history: ai.msgs }) });
      clearTimeout(to); if (!r.ok) throw new Error(r.status); const j = await r.json(); return j.reply || null;
    } catch (e) { Store.log('ai', { act: 'external-failed', err: String(e) }); toast('AI 連線失敗，改用離線提示'); return null; }
  }

  /* ---------- Lesson 3 ---------- */
  function lesson3() {
    const P3 = '第3節/真實照片/', PX = P3 + '教科書補充/';
    const cls = [['肥皂泡', '薄膜干涉', [P3 + '肥皂泡薄膜干涉_Pksois23_CC-BY-SA-4.0.jpg']], ['水面油膜', '薄膜干涉', [P3 + '水面油膜_gambier20_CC-BY-2.0.jpg']], ['光碟表面的彩虹色', '繞射（週期結構）', [P3 + '光碟繞射_Hapecko_CC-BY-SA-4.0.jpg']], ['抗反射鏡片', '薄膜干涉', [P3 + '一般鏡片與抗反射鏡片_Maximilian-Schoenherr_CC0.jpg']], ['牛頓環', '薄膜干涉', [PX + '牛頓環_Ulfbastel_PD.jpg']], ['望遠鏡影像的繞射尖峰', '繞射（週期結構）', [PX + '望遠鏡繞射尖峰_ESA-Hubble_CC-BY-4.0.jpg']], ['孔雀羽毛、藍閃蝶的結構色', '可能多種機制', [PX + '孔雀羽毛_Bernard-Spragg_CC0.jpg', PX + '藍閃蝶_Alias0591_CC-BY-2.0.jpg']]];
    const a = Store.get('L3CLS');
    return [
      stage('warm', 'REVISE', '修訂：回看光的 CER', `
        ${prevAnswer('L2Q6', [['a', '雙狹縫解釋']], '你在第 2 節 Q6 的解釋')}
        ${Q({ id: 'L3W', no: '修訂', title: '你的解釋中，有沒有哪一句把模型當成實驗證據？補上證據或推理。', parts: [{ t: 'area', k: 'a', rows: 3 }] })}
        <div class="callout bridge"><b>銜接：</b>由<b>兩個</b>次波源，推進到縫內<b>許多</b>次波源。</div>`),
      stage('observe', 'OBSERVE', '觀察：單狹縫與雙狹縫', `
        <div class="card">${setupFigure('single')}</div>
        <div class="grid g2">${photo('第3節/真實照片/可調式單狹縫器_Jan-Krieger_CC-BY-SA-3.0.jpg', '可調式單狹縫器', 'device', '器材辨認；照片尺度不代表課堂狹縫尺度。')}${photo('第3節/真實照片/光凳實際架設_Cantons-de-lEst_CC-BY-SA-4.0.jpg', '光凳實際架設', 'device', '單狹縫實驗的器材配置參照。')}</div>
        <div class="grid g2">${photo('第3節/真實照片/單狹縫繞射_藍光雷射_Xyqorophibian_CC-BY-SA-4.0.jpg', '單狹縫繞射・藍光雷射實拍')}${photo('第2節/真實實驗照片/雙狹縫干涉_紅光實拍_Bryan-Tong-Minh_PD.jpg', '雙狹縫干涉・紅光實拍')}</div>
        ${sim('slits')}
        ${Q({ id: 'L3Q1', no: 'Q1', title: '先比實拍，再比次波源分布：單狹縫與雙狹縫的圖樣有什麼不同？共同的原理是什麼？',
          parts: [{ t: 'html', html: '<div class="grid g2" style="margin-top:6px">' }, { t: 'area', k: 'single', label: '單狹縫：中央與兩側亮紋', rows: 2 }, { t: 'area', k: 'double', label: '雙狹縫：中央附近的明暗排列', rows: 2 }, { t: 'area', k: 'src1', label: '單狹縫的次波源分布', rows: 2 }, { t: 'area', k: 'src2', label: '雙狹縫的次波源分布', rows: 2 }, { t: 'html', html: '</div>' }, { t: 'area', k: 'common', label: '共同原理', rows: 2 }] })}
        ${coreCard('C5')}
        ${hint('D5')}`),
      stage('explain', 'EXPLAIN', '解釋：單狹縫繞射', reading('N03')),
      stage('apply', 'APPLY', '生活應用：薄膜的色彩', `
        <div class="grid g3">${photo('第3節/真實照片/肥皂膜薄膜干涉_Yaroslav-Ulyushin_CC-BY-4.0.jpg', '肥皂膜', 'real', '膜厚不均，色彩分布不同。')}${photo('第3節/真實照片/肥皂泡薄膜干涉_Pksois23_CC-BY-SA-4.0.jpg', '肥皂泡')}${photo('第3節/真實照片/水面油膜_gambier20_CC-BY-2.0.jpg', '水面油膜', 'real', '連結上下界面反射光。')}</div>
        ${sim('thinfilm')}
        ${Q({ id: 'L3Q3', no: 'Q3', title: '透明薄膜沒有彩色顏料，為什麼仍會出現彩色區帶？到達眼睛的是哪兩路光？', sub: '可複選。',
          parts: [{ t: 'multi', k: 'c', opts: ['上表面直接反射的光', '進入薄膜、由下表面反射再穿出的光', '膜中顏料發出的光', '只有折射造成的色散'] }, { t: 'area', k: 'a', label: '用干涉說明色彩的成因', rows: 3 }] })}
        <div class="q" id="L3CLS"><div class="q-head"><span class="q-no">分類</span><div><div class="q-title">生活中的干涉與繞射：這些現象屬於哪一類？</div><div class="q-sub">線上補充活動（依 07A 素材分類）。機制需個別判斷。</div></div></div>
          <div class="table-scroll"><table class="ans-table"><tbody>${cls.map(([n, ans, imgs], i) => `<tr><td class="cls-img">${imgs.map(pth => `<span data-zoom title="${esc((D.assets.find(x => x.path === pth) || {}).src || '')}"><img src="${photoUrl(pth)}" alt="${n}" loading="lazy"></span>`).join('')}</td><td><b>${n}</b></td><td>${['薄膜干涉', '繞射（週期結構）', '可能多種機制'].map(o => `<label class="choice ${a['i' + i] === o ? 'on' : ''}" style="display:inline-flex;margin:2px"><input type="radio" name="L3CLS-i${i}" data-id="L3CLS" data-k="i${i}" value="${o}" ${a['i' + i] === o ? 'checked' : ''}>${o}</label>`).join('')}</td><td class="small" data-fb="${i}"></td></tr>`).join('')}</tbody></table></div>
          <div class="q-actions"><button class="btn sm" id="clsCheck">對答案</button><span class="note">點照片可放大。照片作者與授權見「素材」頁。</span></div></div>
        ${reading('N04')}
        <div class="grid g2">${photo('第3節/真實照片/一般鏡片與抗反射鏡片_Maximilian-Schoenherr_CC0.jpg', '一般鏡片與抗反射鏡片', 'real', '薄膜干涉的科技應用：在設計的波長與角度範圍內降低反射。')}${photo('第3節/真實照片/教科書補充/牛頓環_Ulfbastel_PD.jpg', '牛頓環', 'ext', '與薄空氣膜的干涉有關。')}</div>
        ${coreCard('C6')}`),
      stage('argue', 'ARGUE', '統整：光的波動性', `
        ${coreCard('C7')}
        ${Q({ id: 'L3Q5a', no: 'Q5①', title: '回看雙狹縫與單狹縫實拍：直進模型漏掉了什麼？用兩項光學觀察，論證光具有波動行為。',
          parts: [{ t: 'area', k: 'claim', label: '主張', rows: 2 }, { t: 'area', k: 'ev1', label: '證據一（寫出觀察與來源）', rows: 2 }, { t: 'area', k: 'ev2', label: '證據二（寫出觀察與來源）', rows: 2 }, { t: 'area', k: 'reason', label: '推理：比較直進模型與波動模型的解釋力', rows: 3 }, { t: 'area', k: 'limit', label: '界限：這個結論不能說明什麼？', rows: 2 }] })}
        ${Q({ id: 'L3Q5b', no: 'Q5②', title: '哪項證據改變了你的想法？', parts: [{ t: 'area', k: 'before', label: '本單元之前，我認為', rows: 2 }, { t: 'area', k: 'after', label: '現在，我認為', rows: 2 }, { t: 'area', k: 'ai', label: '若用過 AI：我採納或拒絕了哪些回饋？理由是？', rows: 2 }], btn: '提交並完成第 3 節' })}
        ${testNudge('quiz3', '第 3 節隨堂測驗', '10 分鐘小測，檢查本節的繞射與薄膜概念。')}
        <div class="btn-row"><a class="btn" href="#/wrap">前往單元統整 ${arrow}</a><a class="btn ghost" href="#/test/post">📝 做後測</a><button class="btn ghost" data-export="json">下載完整紀錄</button></div>`)
    ].join('');
  }
  function bindL3(root) {
    const b = $('#clsCheck', root); if (!b) return;
    const ans = ['薄膜干涉', '薄膜干涉', '繞射（週期結構）', '薄膜干涉', '薄膜干涉', '繞射（週期結構）', '可能多種機制'];
    const why = ['上下表面兩路反射光干涉', '油膜上下界面反射光', '週期結構的繞射，不歸為薄膜干涉', '鍍膜在設計波長與角度範圍內降低反射', '與薄空氣膜的干涉有關', '尖峰不是恆星真實外形', '可能同時涉及干涉、繞射與散射'];
    b.addEventListener('click', () => {
      const a = Store.get('L3CLS'); let n = 0;
      ans.forEach((x, i) => { const ok = a['i' + i] === x; if (ok) n++; $(`[data-fb="${i}"]`, root).innerHTML = a['i' + i] ? `<span style="color:var(${ok ? '--real' : '--model'})">${ok ? '✓' : '再想想'}</span>　${ok ? why[i] : ''}` : ''; });
      Store.set('L3CLS', 'score', n); Store.log('classify', { score: n }); toast(`答對 ${n}／${ans.length}`);
    });
  }

  function lessonPage(n) {
    const L = D.lessons[n - 1], next = D.lessons[n];
    const body = n === 1 ? lesson1() : n === 2 ? lesson2() : lesson3();
    const stages = [...body.matchAll(/<section class="stage" id="(s-[\w-]+)" data-stage="([^"]+)"><div class="stage-head"><span class="k">[^<]+<\/span><h2>([^<]+)<\/h2>/g)];
    const nodes = L.nodes.map(id => D.nodes.find(x => x.id === id));
    return `
      <header class="lesson-hero"><div class="wrap">
        <div class="eyebrow">LESSON 0${n}・${L.role}・${L.time}</div>
        <h1 class="display">第 ${n} 節　${L.title}</h1>
        <p class="lead" style="max-width:760px">${L.bridge}</p>
        <div class="meta">
          <div><b>核心問題</b>${L.q}</div>
          <div><b>知識節點</b>${nodes.map(x => `${x.n} ${x.title}`).join('<br>')}</div>
          <div><b>學習目標</b>${L.goals.map(g => `目標 ${g}：${D.unit.goals[g - 1].t}`).join('<br>')}</div>
          <div><b>學生產出</b>${L.product}</div>
        </div>
        <div class="t-only" style="margin-top:26px">${tbox(`第 ${n} 節教案時間軸（02）`, `<p class="small" style="margin:0 0 10px"><b>產出與教材：</b>${L.output}</p>${timeline(L)}`)}</div>
      </div></header>
      <div class="wrap"><div class="layout">
        <aside class="rail"><ol>${stages.map(m => `<li><a href="#${m[1]}" data-jump="${m[1]}"><span class="stage-k">${m[2]}</span>${m[3]}</a></li>`).join('')}</ol>
          <div class="rail-foot">作答自動保存在此瀏覽器。<br><a href="#/record">查看與下載紀錄 →</a></div></aside>
        <main>${body}
          ${next ? `<a class="next-lesson" href="#/lesson/${next.n}"><div><div class="eyebrow">NEXT・第 ${next.n} 節</div><h3>${next.title}</h3><p>${next.bridge}</p></div><span class="btn" style="background:var(--paper);color:var(--ink)">繼續 ${arrow}</span></a>`
                 : `<a class="next-lesson" href="#/wrap"><div><div class="eyebrow">NEXT</div><h3>單元統整與後測</h3><p>把三節的證據串成一個論證，並檢查迷思。</p></div><span class="btn" style="background:var(--paper);color:var(--ink)">前往 ${arrow}</span></a>`}
        </main>
      </div></div>`;
  }

  /* ---------- Wrap-up ---------- */
  pages.wrap = () => `
    <header class="lesson-hero"><div class="wrap"><div class="eyebrow">UNIT SYNTHESIS</div><h1 class="display">單元統整</h1><p class="lead" style="max-width:760px">${D.unit.conclusion}</p></div></header>
    <section class="block"><div class="wrap">
      <div class="sec-head"><div><div class="eyebrow">ONE IDEA, FOUR PHENOMENA</div><h2 class="sec">一個原理，串起四種現象</h2></div><p>所有現象都回到同一件事：<b>同一位置、同一時刻的波疊加</b>，振動步調決定增強或減弱。</p></div>
      <div class="grid g4">${[['繩波', '兩脈衝位移相加；通過後各自前進。', '模型'], ['水波', '同調波源 → 穩定的腹線與節線。', '類比'], ['雙狹縫', '兩個分立次波源 → 明暗交替。', '實拍'], ['單狹縫・薄膜', '連續次波源／兩路反射光 → 繞射圖樣與色彩。', '實拍']].map((x, i) => `<div class="card node"><span class="num">0${i + 1}</span><h3>${x[0]}</h3><p>${x[1]}</p><span class="foot">${x[2] === '實拍' ? T.real : x[2] === '類比' ? T.analog : T.model}</span></div>`).join('')}</div>
    </div></section>
    <section class="block tight dots"><div class="wrap">
      <div class="sec-head"><div><div class="eyebrow">EVIDENCE vs MODEL</div><h2 class="sec">哪些是證據？哪些是模型？</h2></div></div>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>素材</th><th>身分</th><th>能說明什麼</th><th>不能說明什麼</th></tr></thead><tbody>
        <tr><td>雙狹縫紅光實拍</td><td>${T.real}</td><td>屏幕上多條明暗交替、左右近似對稱。</td><td>不直接顯示波面或相位。</td></tr>
        <tr><td>單狹縫藍光實拍</td><td>${T.real}</td><td>中央亮紋較寬較亮，兩側漸弱。</td><td>不是狹縫的放大影像。</td></tr>
        <tr><td>肥皂膜、油膜照片</td><td>${T.real}</td><td>透明薄膜呈現彩色區帶。</td><td>照片本身不顯示兩路反射光。</td></tr>
        <tr><td>次波模型、波前圖、理想圖樣</td><td>${T.model}</td><td>用相位與疊加解釋亮暗。</td><td>波前弧線不是可見光路；不能取代實拍。</td></tr>
        <tr><td>水波模擬</td><td>${T.analog}</td><td>直接看到起伏，建立疊加與腹線節線概念。</td><td>不是光的證據；水面位移 ≠ 屏幕光強。</td></tr>
      </tbody></table></div>
      <div class="callout" style="margin-top:18px;background:var(--model-soft)"><b>結論的界限：</b>干涉與繞射支持光在這些情境中具有波動行為；這<b>不等於否定光的粒子性</b>，也不能據此說明光的全部性質。</div>
    </div></section>
    <section class="block"><div class="wrap">
      <div class="sec-head"><div><div class="eyebrow">MYTH CHECK</div><h2 class="sec">迷思快問快答</h2></div><p>判斷每一句是對還是錯，看看你能不能說出理由。取自題目卡的常見迷思與學生語句。</p></div>
      <div class="grid">${D.mythQuiz.map((m, i) => `<div class="card myth" data-myth="${i}"><div class="s">${m.s}</div><div class="tf"><button data-a="1">對</button><button data-a="0">錯</button></div></div>`).join('')}</div>
      <div class="btn-row" style="margin-top:30px"><a class="btn" href="#/test/post">📝 開始後測 ${arrow}</a><a class="btn ghost" href="#/assess">評量規劃</a><a class="btn ghost" href="#/extend">延伸學習</a><a class="btn ghost" href="#/record">下載我的紀錄</a></div>
    </div></section>`;
  function bindMyth(root) {
    $$('[data-myth]', root).forEach(c => c.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b || c.dataset.done) return;
      const m = D.mythQuiz[+c.dataset.myth], pick = b.dataset.a === '1', ok = pick === m.a; c.dataset.done = 1;
      b.classList.add(ok ? 'pick-right' : 'pick-wrong');
      c.insertAdjacentHTML('beforeend', `<div class="ans ${ok ? 'right' : 'wrong'}"><b>${ok ? '答對了' : '再想想'}・這句是「${m.a ? '對' : '錯'}」的。</b>${m.why}<span class="muted small">　（${m.src}）</span></div>`);
      Store.log('myth', { i: +c.dataset.myth, ok });
    }));
  }

  /* ---------- Assessment ---------- */
  pages.assess = () => `
    <header class="lesson-hero"><div class="wrap"><div class="eyebrow">ASSESSMENT</div><h1 class="display">評量規劃</h1><p class="lead" style="max-width:760px">前測、隨堂測驗與後測的雙向細目表。交叉格只填題號，每題依主要作答需求歸類一次。</p></div></header>
    <section class="block tight"><div class="wrap">
      <div class="sec-head"><div><div class="eyebrow">TAKE A TEST</div><h2 class="sec">開始作答</h2></div><p>三份測驗的題號、層次與配分都依雙向細目表編排。題目為示範題，正式施測前請教師審訂。</p></div>
      <div class="grid g3">${['pre', 'quiz3', 'post'].map((k, i) => testCard(k, i)).join('')}</div>
    </div></section>
    <section class="block" style="padding-top:20px"><div class="wrap">
      <div class="sec-head"><div><div class="eyebrow">BLUEPRINTS</div><h2 class="sec">雙向細目表</h2></div></div>
      <div class="tabs" id="bpTabs">${D.blueprints.map((b, i) => `<button data-i="${i}" class="${i ? '' : 'on'}">${b.name}</button>`).join('')}</div>
      <div id="bpBody"></div>
      <div class="callout" style="margin-top:20px">${tag('plain', '說明')} 原始資料只有細目表；試題本身在「前測卷、隨堂測驗與教師附錄」中，未附在此資料夾，請由命題教師補上。層次依據：教育部《十二年國民基本教育課程綱要－自然科學領域》表二（第 9 頁）。</div>
    </div></section>
    <section class="block tight dots"><div class="wrap">
      <div class="sec-head"><div><div class="eyebrow">ASSESSMENT & RECORDS</div><h2 class="sec">評量時機與學習紀錄</h2></div></div>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>評量時機</th><th>學生任務／題目</th><th>判斷標準</th><th>記錄位置</th></tr></thead><tbody>${D.assessPlan.map(r => `<tr><td><b>${r.when}</b></td><td>${r.task}</td><td>${r.rule}</td><td>${r.where}</td></tr>`).join('')}</tbody></table></div>
      <p class="small muted" style="margin-top:12px">數位記錄：以學生代碼作答；課末下載 JSON，另可匯出 CSV。教師收存回答、畫圖與操作紀錄。<a href="#/record">前往學習紀錄 →</a></p>
    </div></section>`;
  function bindAssess(root) {
    const body = $('#bpBody', root);
    const render = i => {
      const b = D.blueprints[i];
      body.innerHTML = `<div class="grid g3" style="margin-bottom:18px"><div class="card"><div class="eyebrow">評量範圍</div><p style="margin:6px 0 0">${b.scope}</p></div><div class="card"><div class="eyebrow">時間</div><p style="margin:6px 0 0;font-size:22px" class="mono">${b.time}</p></div><div class="card"><div class="eyebrow">總量</div><p style="margin:6px 0 0;font-size:22px" class="mono">${b.count} 題／${b.total} 分</p></div></div>
        <div class="card" style="overflow-x:auto"><table class="bp"><thead><tr><th>學習目標與知識節點</th>${D.levels.map(l => `<th title="${D.levelHint[l]}">${l}</th>`).join('')}<th>題數</th><th>配分</th><th>占分比</th></tr></thead><tbody>
        ${b.rows.map(r => `<tr><td>${r[0]}</td>${r[1].map(c => `<td class="${c.length ? 'has' : 'empty'}">${c.length ? c.join('、') : '—'}</td>`).join('')}<td class="num">${r[2]}</td><td class="num">${r[3]}</td><td class="num"><div style="display:flex;align-items:center;gap:8px"><div class="bar"><i style="width:${(r[3] / b.total * 100 * 2.5).toFixed(1)}%"></i></div>${(r[3] / b.total * 100).toFixed(1)}%</div></td></tr>`).join('')}
        <tr class="sum"><td>合計</td>${b.sums.map(s => `<td>${s[0]} 題<br>${s[1]} 分</td>`).join('')}<td>${b.count}</td><td>${b.total}</td><td>100%</td></tr></tbody></table>
        <p class="small muted" style="margin:12px 0 0">核對：${b.note}</p></div>
        <div class="card" style="margin-top:18px"><div class="eyebrow">認知層次配分</div><div style="display:grid;gap:10px;margin-top:12px">${D.levels.map((l, k) => `<div style="display:grid;grid-template-columns:110px 1fr 70px;gap:12px;align-items:center"><span><b>${l}</b><span class="muted small">　${D.levelHint[l]}</span></span><div class="bar" style="height:12px"><i style="width:${b.sums[k][1] / b.total * 100}%"></i></div><span class="mono small">${b.sums[k][1]} 分</span></div>`).join('')}</div></div>
        <div class="t-only card" style="margin-top:18px">命題教師：＿＿＿＿　審題教師：＿＿＿＿　日期：＿＿年＿＿月＿＿日（由實際命題及審題教師填寫）</div>`;
    };
    $('#bpTabs', root).addEventListener('click', e => { const i = e.target.dataset.i; if (i === undefined) return; $$('#bpTabs button', root).forEach(b => b.classList.toggle('on', b.dataset.i === i)); render(+i); });
    render(0);
  }

  /* ---------- Extension ---------- */
  pages.extend = () => `
    <header class="lesson-hero"><div class="wrap"><div class="eyebrow">BEYOND THIS UNIT</div><h1 class="display">延伸學習</h1><p class="lead" style="max-width:760px">高一定性理解 → 高中量化 → 大一波動光學。高一先用現象圖；高中量化及大一內容依學生先備選讀。</p></div></header>
    <section class="block"><div class="wrap">
      <div class="sec-head"><div><div class="eyebrow">THREE STAGES</div><h2 class="sec">三階段學習進程</h2></div></div>
      <div class="prog"><div class="rh"></div>${D.progression.cols.map((c, i) => `<div class="ch c${i}">${c}</div>`).join('')}
        ${D.progression.rows.map(r => `<div class="rh">${r[0]}</div>${r.slice(1).map((c, i) => `<div class="${i === 0 ? 'now' : ''}">${c}</div>`).join('')}`).join('')}</div>
    </div></section>
    <section class="block" style="padding-top:0"><div class="wrap">
      ${[1, 2].map(s => `<div class="sec-head" style="margin-top:${s === 2 ? 40 : 0}px"><div><div class="eyebrow">STAGE ${s}</div><h2 class="sec">${s === 1 ? '第一進階年段・高中量化' : '第二進階年段・大一波動光學'}</h2></div></div>
      <div class="grid g3">${D.resources.filter(r => r.stage === s).map(r => `<div class="card asset reveal"><span class="eyebrow">${String(r.n).padStart(2, '0')}・${r.use}</span><h3>${r.t}</h3><p>${r.d}</p><div class="lic">${r.url ? `<a href="${r.url}" target="_blank" rel="noopener">${r.src} ↗</a>` : r.src}<br><span class="muted">先備：${r.pre}</span></div></div>`).join('')}</div>`).join('')}
      <div class="sec-head" style="margin-top:40px"><div><div class="eyebrow">REFERENCES</div><h2 class="sec">本教材的查核依據</h2></div></div>
      <div class="grid g4">${D.nodes.map(n => `<a class="card node" href="${n.ref.url}" target="_blank" rel="noopener"><span class="eyebrow">節點 ${n.n}</span><h3 style="font-size:17px">${n.ref.t}</h3><p>${n.ref.focus}</p><span class="foot">${n.ref.checked} ↗</span></a>`).join('')}</div>
    </div></section>`;

  /* ---------- Assets ---------- */
  pages.assets = () => `
    <header class="lesson-hero"><div class="wrap"><div class="eyebrow">MULTIMODAL MATERIALS</div><h1 class="display">素材與授權</h1><p class="lead" style="max-width:760px">多模態輔助教材素材清單與需求腳本。封面不作概念證據；繩波與水波圖為模型、示意或題圖，與真實觀察區分。</p></div></header>
    <section class="block"><div class="wrap">
      <div class="sec-head"><div><div class="eyebrow">SIMULATIONS</div><h2 class="sec">互動模擬</h2></div><p>原 HTML 模擬需網路載入外部套件；本網站以 Canvas 重新實作，可離線使用。</p></div>
      <div class="grid g2">${D.sims.map(s => `<div class="card asset"><span class="eyebrow">第 ${s.lesson} 節</span><h3>${s.file.replace('拷貝.html', '')}</h3><p>${s.use}</p><div class="lic">原檔：<span class="mono small">${s.file}</span>　${s.need}<br><a href="#/lesson/${s.lesson}">在第 ${s.lesson} 節使用 →</a></div></div>`).join('')}</div>
    </div></section>
    <section class="block tight dots"><div class="wrap">
      <div class="sec-head"><div><div class="eyebrow">IMAGES & PHOTOS</div><h2 class="sec">圖片素材</h2></div><p>14 張實拍照片取自 Wikimedia Commons，作者與授權已逐一核對 07A；點照片可放大，點「來源頁」可查原始檔。教材自製圖改以本網站的 SVG 或互動模擬重新製作。</p></div>
      <div class="tabs" id="assetLesson"><button data-l="all" class="on">全部</button><button data-l="0">封面</button><button data-l="1">第 1 節</button><button data-l="2">第 2 節</button><button data-l="3">第 3 節</button></div>
      <div class="tabs" id="assetKind"><button data-k="all" class="on">所有類型</button>${Object.entries(D.kindLabel).map(([k, v]) => `<button data-k="${k}">${v}</button>`).join('')}</div>
      <div class="grid g3" id="assetGrid"></div>
    </div></section>
    <section class="block"><div class="wrap">
      <div class="sec-head"><div><div class="eyebrow">SCRIPT 07B・IMAGE</div><h2 class="sec">圖片需求腳本：兩種完全重疊的比較</h2></div><p>適用：高中一年級必修物理。節點：同一位置位移的代數和。第 1 節學習單 Q2–Q3。</p></div>
      <div class="grid g2"><div class="card">${compFigure()}</div><div class="card"><h3>構圖與標示</h3><ul>${D.figureSpec.items.map(x => `<li>${x}</li>`).join('')}</ul><h3>容易誤解處</h3><ul>${D.figureSpec.pitfalls.map(x => `<li>${x}</li>`).join('')}</ul><p class="small muted">輸出需求：白底黑線、橫式 2∶1；2400×1200 PNG，隨圖附一句文字說明。</p></div></div>
      <div class="sec-head" style="margin-top:50px"><div><div class="eyebrow">SCRIPT 07B・ANIMATION</div><h2 class="sec">動畫分鏡：兩個脈衝相遇（36 秒）</h2></div><p>旁白同時作字幕，無配樂。輸出：MP4／1920×1080／16∶9，另附字幕文字檔。在第 1 節的模擬中按「播放 36 秒分鏡動畫」即可看到。</p></div>
      <div class="sb">${D.storyboard.map(s => `<div class="shot"><div class="tm">${s.id}　${s.t[0]}–${s.t[1]} 秒</div><div>${s.scene}</div><div class="say">「${s.say}」</div><div class="muted" style="margin-top:6px;font-size:12.5px">${s.act}</div></div>`).join('')}</div>
      <div class="callout" style="margin-top:14px">容易誤解：相消後立即切走容易被誤認成永久消失，須連續播到兩脈衝通過後。「新案例」先標明再切換；停格註明為教學定格。</div>
      <div class="sec-head" style="margin-top:50px"><div><div class="eyebrow">SCRIPT 07B・SIMULATION</div><h2 class="sec">模擬需求：可調脈衝高度的疊加模擬</h2></div><p>變化規則：同一位置、同一時刻的合成位移＝A 的位移＋B 的位移。採理想線性介質，忽略反射及衰減；視窗外不反彈回來。</p></div>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>參數名稱</th><th>設定權限</th><th>預設值與單位</th><th>範圍與步進</th><th>作用與限制</th></tr></thead><tbody>${D.simParams.map(r => `<tr>${r.map((c, i) => `<td>${i === 1 ? tag(c === '學生可調' ? 'real' : 'plain', c) : c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
      <p class="small muted" style="margin-top:10px">負值表示脈衝向下，不稱為「負振幅」；控制項命名為「脈衝高度（含正負號）」。已在第 1 節依此規格實作。</p>
    </div></section>`;
  function bindAssets(root) {
    let L = 'all', K = 'all';
    const grid = $('#assetGrid', root);
    const draw = () => {
      const vis = a => {
        const pg = D.photoPages[photoPath(a.path)];
        if (pg) return `<div class="a-vis" data-zoom><img src="${photoUrl(a.path)}" alt="${esc(a.type)}" loading="lazy"></div>`;
        const r = D.redo[a.path]; if (!r) return '';
        if (r.how === 'comp') return `<div class="a-vis svg">${compFigure()}</div>`;
        if (r.how.startsWith('setup')) return `<div class="a-vis svg">${setupFigure(r.how === 'setup-double' ? 'double' : 'single')}</div>`;
        if (r.how === 'collage') return `<div class="a-vis collage">${D.lifePhotos.map(pth => `<img src="${photoUrl(pth)}" alt="" loading="lazy">`).join('')}</div>`;
        if (r.how === 'home') return `<a class="a-vis redo" href="#/"><b>🌊 水波槽主視覺</b><span>${r.note}</span></a>`;
        return `<a class="a-vis redo" href="#/lesson/${r.lesson}"><b>${r.sim}</b><span>${r.note} →</span></a>`;
      };
      const credit = a => { const pg = D.photoPages[photoPath(a.path)], r = D.redo[a.path]; return `${a.src}${pg ? `<br><a href="${pg}" target="_blank" rel="noopener">Wikimedia Commons 來源頁 ↗</a>` : ''}${!pg && r ? `<br><span class="muted">本網站：${r.note}</span>` : ''}`; };
      grid.innerHTML = D.assets.filter(a => (L === 'all' || a.lesson === +L) && (K === 'all' || a.kind === K)).map(a => `<div class="card asset">${vis(a)}<div class="tags">${tag(a.kind === 'real' ? 'real' : a.kind === 'model' ? 'model' : 'plain', D.kindLabel[a.kind])}${tag('plain', a.lesson ? '第 ' + a.lesson + ' 節' : '封面')}</div><h3 style="font-size:16.5px">${a.type}</h3><span class="apath">${a.path}</span><p>${a.use}</p><div class="lic">${credit(a)}</div></div>`).join('') || '<p class="muted">沒有符合的素材。</p>';
    };
    $('#assetLesson', root).addEventListener('click', e => { if (!e.target.dataset.l) return; L = e.target.dataset.l; $$('#assetLesson button', root).forEach(b => b.classList.toggle('on', b === e.target)); draw(); });
    $('#assetKind', root).addEventListener('click', e => { if (!e.target.dataset.k) return; K = e.target.dataset.k; $$('#assetKind button', root).forEach(b => b.classList.toggle('on', b === e.target)); draw(); });
    draw();
  }

  /* ---------- Teacher ---------- */
  pages.teacher = () => `
    <header class="lesson-hero" style="background:radial-gradient(1200px 300px at 80% -10%, var(--teacher-soft), transparent 70%)"><div class="wrap"><div class="eyebrow">FOR TEACHERS</div><h1 class="display">教師專區</h1><p class="lead" style="max-width:760px">教案、題目卡、引導策略、數位整合規劃與交付檢核。開啟右上角「教師版」後，各節頁面也會顯示參考答案與時間軸。</p>
      <div class="meta"><div><b>設計者／學校</b>${D.unit.designer}</div><div><b>版本／日期</b>${D.unit.version}</div><div><b>領域／科目</b>${D.unit.subject}</div><div><b>實施條件</b>${D.unit.conditions}</div></div></div></header>
    <section class="block"><div class="wrap">
      <div class="sec-head"><div><div class="eyebrow">DESIGN BASIS</div><h2 class="sec">教學設計依據</h2></div></div>
      <div class="grid g2">
        <div class="card"><div class="eyebrow">設計理念</div><p style="margin-top:6px">${D.unit.idea}</p><div class="eyebrow">核心理解</div><p style="margin-top:6px">${D.unit.coreUnderstanding}</p><div class="eyebrow">學生起點</div><p style="margin:6px 0 0">${D.unit.prior}${D.unit.start}</p></div>
        <div class="card"><div class="eyebrow">範圍與限制</div><p style="margin-top:6px">${D.unit.scope}</p><div class="eyebrow">工具與 AI</div><p style="margin-top:6px">${D.unit.ai}</p><div class="eyebrow">替代方案</div><p style="margin:6px 0 0">${D.unit.fallback}</p></div>
      </div>
      <h3 style="margin:36px 0 14px">學習目標與評量對應</h3>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>序</th><th>學習目標</th><th>可觀察證據</th><th>達成規準</th></tr></thead><tbody>${D.unit.goals.map(g => `<tr><td class="mono">${g.n}</td><td>${g.t}</td><td>${g.ev}</td><td>${g.ok}</td></tr>`).join('')}</tbody></table></div>
      <h3 style="margin:36px 0 14px">課次總覽</h3>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>節次</th><th>本節功能</th><th>核心問題／重點</th><th>教材／活動</th><th>學生主要產出</th><th>時間</th></tr></thead><tbody>${D.lessons.map(L => `<tr><td><a href="#/lesson/${L.n}">${L.n}</a></td><td>${L.role}</td><td>${L.q}</td><td>${L.material}</td><td>${L.product}</td><td>50 分</td></tr>`).join('')}</tbody></table></div>
      <p class="small muted" style="margin-top:10px">教學準備：${D.unit.prep}</p>
      <h3 style="margin:36px 0 14px">分節教學設計</h3>
      <div class="tabs" id="tlTabs">${D.lessons.map((L, i) => `<button data-i="${i}" class="${i ? '' : 'on'}">第 ${L.n} 節　${L.title}</button>`).join('')}</div><div id="tlBody"></div>
    </div></section>
    <section class="block tight dots"><div class="wrap">
      <div class="sec-head"><div><div class="eyebrow">CORE QUESTION CARDS・05</div><h2 class="sec">七張核心教學題目卡</h2></div><p>${D.cardsMeta.count}${D.cardsMeta.scope}</p></div>
      <div class="grid">${D.cards.map(c => `<details class="card" style="padding:0"><summary style="padding:20px 24px;cursor:pointer;list-style:none;display:flex;gap:14px;align-items:center"><span class="q-no">${c.id}</span><span><b>第 ${c.lesson} 節・${c.stage}・${c.func}</b><br><span class="muted small">${c.q}</span></span></summary><div style="padding:0 24px 22px"><div class="tbox"><dl><dt>學習目標</dt><dd>${c.goal}</dd><dt>核心概念</dt><dd>${c.concepts}</dd><dt>預期證據</dt><dd>${c.evidence}<br><span class="small muted">保存：${c.keep}</span></dd><dt>答案要素</dt><dd>${c.answer}</dd><dt>常見迷思</dt><dd>${c.mis}</dd></dl><div class="crit"><div class="ok"><b>達成</b>${c.crit.ok}</div><div class="dev"><b>發展中</b>${c.crit.dev}</div><div class="need"><b>待支持</b>${c.crit.need}</div></div>${c.ref ? `<p class="small muted" style="margin:8px 0 0">條件核對：${c.ref}</p>` : ''}</div></div></details>`).join('')}</div>
      <p class="small muted" style="margin-top:12px">主要功能：${D.cardsMeta.funcs}。使用階段：${D.cardsMeta.stages}。學生證據：${D.cardsMeta.evidence}</p>
    </div></section>
    <section class="block"><div class="wrap">
      <div class="sec-head"><div><div class="eyebrow">LEARNING DIFFICULTIES・10</div><h2 class="sec">常見學習困難與引導策略</h2></div><p>選列 5 項困難，學生語句為情境示範，非實測紀錄。一次給一層提示，依學生回應調整。</p></div>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>節次／學習困難</th><th>學生表現</th><th>引導方式</th><th>改善判準</th></tr></thead><tbody>${D.difficulties.map(d => `<tr><td><b>第 ${d.lesson} 節</b><br>${d.t}</td><td>${d.say}</td><td>${d.guide}</td><td>${d.ok}</td></tr>`).join('')}</tbody></table></div>
      <div class="grid g3" style="margin-top:18px">${Object.values(D.ladders).map(L => `<div class="card"><div class="eyebrow">${L.where}</div><h3 style="margin:6px 0">${L.title}</h3><p class="small">${L.show}</p><p class="small"><b>學習重點：</b>${L.focus}</p><div class="ladder">${L.steps.map(s => `<div class="rung" style="grid-template-columns:1fr"><div class="lv">${s.lv}</div><div class="small">${s.q}<div class="mat">對照：${s.mat}</div></div></div>`).join('')}</div></div>`).join('')}</div>
      <p class="small muted" style="margin-top:10px">設計參考：教育部診斷教學案例（2020）、國教院自然科補充教材示例（2013）。本表依教材需求自編，非教育部制式表單。</p>
    </div></section>
    <section class="block tight dots"><div class="wrap">
      <div class="sec-head"><div><div class="eyebrow">DIGITAL INTEGRATION・08</div><h2 class="sec">ACT01 數位整合規劃與驗收</h2></div><p>第 2 節 Q4「解釋雙狹縫亮暗紋」，採教材內 AI 對話。<a href="#/lesson/2">在第 2 節查看 →</a></p></div>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>編號</th><th>教材位置</th><th>檔案／素材</th><th>使用方式</th></tr></thead><tbody>${D.plan08.materials.map(m => `<tr><td class="mono">${m.id}</td><td>${m.where}</td><td>${m.file}</td><td>${m.how}</td></tr>`).join('')}</tbody></table></div>
      <h3 style="margin:30px 0 12px">學生操作流程</h3>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>步驟</th><th>呈現內容</th><th>學生操作</th><th>系統回應與下一步</th><th>需留紀錄</th></tr></thead><tbody>${D.plan08.flow.map(f => `<tr><td class="mono">${f.s}</td><td>${f.show}</td><td>${f.op}</td><td>${f.resp}</td><td>${f.rec}</td></tr>`).join('')}</tbody></table></div>
      <div class="grid g2" style="margin-top:20px"><div class="card"><h3>AI 介入方式</h3><dl class="small" style="display:grid;grid-template-columns:90px 1fr;gap:6px 10px"><dt><b>使用模式</b></dt><dd style="margin:0">${D.plan08.ai.mode}</dd><dt><b>啟動條件</b></dt><dd style="margin:0">${D.plan08.ai.trigger}</dd><dt><b>帶入資料</b></dt><dd style="margin:0">${D.plan08.ai.input}</dd><dt><b>回覆與修訂</b></dt><dd style="margin:0">${D.plan08.ai.reply}</dd><dt><b>停止與備援</b></dt><dd style="margin:0">${D.plan08.ai.stop}</dd></dl>
        <p class="small muted" style="margin:10px 0 0">本網站目前以離線規則庫（依 08 與 10 的追問規則）運作；在 <span class="mono">js/config.js</span> 設定 AI 服務後，會先呼叫外部 AI，失敗時自動退回規則庫。</p></div>
        <div class="card"><h3>AI 回應檢查例</h3>${D.plan08.ai.examples.map(x => `<div style="margin-top:10px"><div class="msg me" style="max-width:100%;display:inline-block">${x.in}</div><div class="small" style="margin-top:6px"><span style="color:var(--real)">✓ 可接受：</span>${x.good}</div><div class="small"><span style="color:var(--teacher)">✗ 不應出現：</span>${x.bad}</div></div>`).join('')}</div></div>
      <h3 style="margin:30px 0 12px">驗收情境（勾選會保存在此瀏覽器）</h3>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>序</th><th>測試情境</th><th>預期結果</th><th>實測結果</th></tr></thead><tbody>${D.plan08.tests.map((t, i) => `<tr><td class="mono">${i + 1}</td><td><b>${t.t}</b></td><td>${t.expect}</td><td>${['通過', '待修'].map(v => `<label class="choice ${Store.d.checks['t' + i] === v ? 'on' : ''}" style="display:inline-flex;margin:2px;padding:6px 10px"><input type="radio" name="t${i}" data-check="t${i}" value="${v}" ${Store.d.checks['t' + i] === v ? 'checked' : ''}>${v}</label>`).join('')}</td></tr>`).join('')}</tbody></table></div>
      <p class="small muted" style="margin-top:10px">學習紀錄欄位：${D.plan08.records} 保管人、保存期限與刪除方式由授課教師確認。</p>
    </div></section>
    <section class="block"><div class="wrap">
      <div class="grid g2">
        <div><h3 style="margin-bottom:14px">附件與交付</h3><div class="tbl-wrap"><table class="tbl"><thead><tr><th>附件／素材</th><th>用途</th><th>來源授權</th></tr></thead><tbody>${D.attachments.map(a => `<tr><td>${a.name}</td><td>${a.use}</td><td>${a.src}</td></tr>`).join('')}</tbody></table></div></div>
        <div><h3 style="margin-bottom:14px">上課模式</h3><div class="card" style="margin-bottom:18px"><label class="choice ${Store.d.checks.predictLock ? 'on' : ''}"><input type="checkbox" data-check="predictLock" ${Store.d.checks.predictLock ? 'checked' : ''}>先預測才解鎖：學生提交預測前，實拍與模擬先蓋住</label><p class="small muted" style="margin:10px 0 0">依 02 教案與 03 學習單「先預測、再揭圖」。預設關閉：模擬與實拍直接可看，只顯示提醒。此設定存在這台裝置的瀏覽器。</p></div>
        <h3 style="margin-bottom:14px">課前交付檢核</h3><div class="card">${D.delivery.map((x, i) => `<label class="choice ${Store.d.checks['d' + i] ? 'on' : ''}" style="margin-bottom:8px"><input type="checkbox" data-check="d${i}" ${Store.d.checks['d' + i] ? 'checked' : ''}>${x}</label>`).join('')}</div></div>
      </div>
    </div></section>`;
  function bindTeacher(root) {
    const body = $('#tlBody', root);
    const r = i => (body.innerHTML = `<p class="small" style="margin:0 0 12px"><b>銜接與目標：</b>${D.lessons[i].bridge}　<b>產出與教材：</b>${D.lessons[i].output}</p>` + timeline(D.lessons[i]));
    $('#tlTabs', root).addEventListener('click', e => { const i = e.target.dataset.i; if (i === undefined) return; $$('#tlTabs button', root).forEach(b => b.classList.toggle('on', b.dataset.i === i)); r(+i); });
    r(0);
    root.addEventListener('change', e => {
      const k = e.target.dataset.check; if (!k) return;
      Store.d.checks[k] = e.target.type === 'checkbox' ? e.target.checked : e.target.value; Store.save();
      $$(`input[name="${e.target.name}"]`, root).forEach(i => i.closest('.choice').classList.toggle('on', i.checked)); if (e.target.type === 'checkbox') e.target.closest('.choice').classList.toggle('on', e.target.checked);
    });
  }

  /* ---------- Record ---------- */
  const QIDS = { 1: ['L1Q1', 'L1Q2', 'L1Q3', 'L1Q4', 'L1Q5', 'L1Q6', 'L1Q7', 'L1Q8'], 2: ['L2W', 'L2Q1', 'L2Q2', 'L2Q3', 'L2Q4', 'L2Q5', 'L2Q6'], 3: ['L3W', 'L3Q1', 'L3Q3', 'L3Q5a', 'L3Q5b'] };
  pages.record = () => {
    const d = Store.d, prog = n => QIDS[n].filter(id => Store.submitted(id)).length;
    return `
    <header class="lesson-hero"><div class="wrap"><div class="eyebrow">MY LEARNING RECORD</div><h1 class="display">學習紀錄</h1><p class="lead" style="max-width:760px">以學生代碼作答。作答自動保存在這個瀏覽器；課末下載 JSON 或 CSV 交給老師。共用設備完成後請清除。</p></div></header>
    <section class="block"><div class="wrap">
      <div class="card" style="display:flex;gap:14px;align-items:end;flex-wrap:wrap"><div class="field" style="flex:1;min-width:220px;margin:0"><label>學生代碼</label><input type="text" id="code" value="${esc(d.code)}" placeholder="例如：S1-07"></div><button class="btn" id="saveCode">儲存代碼</button></div>
      <div class="kpi" style="margin-top:18px">${[1, 2, 3].map(n => `<a class="card" href="#/lesson/${n}" style="display:flex;justify-content:space-between;align-items:center;color:var(--ink)"><div><span class="eyebrow">第 ${n} 節</span><b>${prog(n)}/${QIDS[n].length}</b><span class="small muted">題已提交</span></div><div class="ring" style="--p:${prog(n) / QIDS[n].length * 100}" data-v="${Math.round(prog(n) / QIDS[n].length * 100)}%"></div></a>`).join('')}
        <div class="card"><span class="eyebrow">操作紀錄</span><b>${d.events.length}</b><span class="small muted">筆（含模擬、提示、AI）</span></div></div>
      <div class="btn-row" style="margin-top:22px"><button class="btn" data-export="json">下載 JSON</button><button class="btn ghost" data-export="csv">下載 CSV</button><button class="btn ghost" id="clearAll" style="margin-left:auto;color:var(--teacher);border-color:var(--teacher)">清除本機紀錄</button></div>
      ${testCompare()}
      <h3 style="margin:40px 0 14px">我的作答</h3>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>題號</th><th>內容</th><th>提交時間</th></tr></thead><tbody>${Object.entries(d.answers).map(([id, a]) => `<tr><td class="mono">${id}</td><td class="small">${Object.entries(a).filter(([k]) => !k.startsWith('_')).map(([k, v]) => `<div><b>${k}</b>：${typeof v === 'string' && v.startsWith('data:image') ? '〔圖〕' : esc(Array.isArray(v) ? v.join('、') : v)}</div>`).join('')}</td><td class="small mono">${a._submitted ? new Date(a._submitted).toLocaleString('zh-TW') : '—'}</td></tr>`).join('') || '<tr><td colspan="3" class="muted">尚無作答。</td></tr>'}</tbody></table></div>
      ${d.flags.length ? `<div class="callout" style="margin-top:16px;background:var(--teacher-soft)"><b>請老師協助：</b>${d.flags.map(f => `${f.q}（${f.reason}）`).join('；')}</div>` : ''}
    </div></section>`;
  };
  function bindRecord(root) {
    const sc = $('#saveCode', root); if (!sc) return;
    sc.addEventListener('click', () => { Store.d.code = $('#code', root).value.trim(); Store.save(); toast('已儲存學生代碼'); });
    $('#clearAll', root).addEventListener('click', () => { if (confirm('確定要清除這個瀏覽器中的所有作答與紀錄？此動作無法復原，請先下載。')) { Store.clear(); route(); toast('已清除'); } });
  }
  function exportFile(kind, scope) {
    const d = Store.d, stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '');
    const code = d.code || '未填代碼';
    let blob, name;
    if (kind === 'json') {
      const payload = { student: code, version: VERSION, exportedAt: new Date().toISOString(), scope: scope || 'all',
        answers: scope === 'ACT01' ? { L2Q4: d.answers.L2Q4 } : d.answers, ai: scope === 'ACT01' ? { L2Q4: d.ai.L2Q4 } : d.ai, handoff: d.flags,
        events: scope === 'ACT01' ? d.events.filter(e => /act01|ai|doubleslit/.test(e.type + (e.sim || ''))) : d.events };
      blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }); name = `干涉與繞射_${scope || '完整'}紀錄_${code}_${stamp}.json`;
    } else {
      const rows = [['學生代碼', '教材版本', '類型', '活動／題號', '欄位', '內容', '時間']];
      Object.entries(d.answers).forEach(([id, a]) => Object.entries(a).forEach(([k, v]) => { if (k === '_ts') return; rows.push([code, VERSION, 'answer', id, k, typeof v === 'string' && v.startsWith('data:image') ? '[drawing]' : typeof v === 'object' ? JSON.stringify(v) : v, a._ts]); }));
      Object.entries(d.ai).forEach(([id, s]) => (s.msgs || []).forEach(m => rows.push([code, VERSION, 'ai-' + m.who, id, m.lv || '', m.text, m.ts])));
      d.flags.forEach(f => rows.push([code, VERSION, 'handoff', f.q, '', f.reason, f.ts]));
      d.events.forEach(e => { const { type, ts, ...rest } = e; rows.push([code, VERSION, 'event', type, '', JSON.stringify(rest), ts]); });
      const csv = '﻿' + rows.map(r => r.map(c => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
      blob = new Blob([csv], { type: 'text/csv;charset=utf-8' }); name = `干涉與繞射_紀錄_${code}_${stamp}.csv`;
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    Store.log('export', { kind, scope: scope || 'all' });
  }

  /* =========================================================
     Tests（前測／隨堂／後測）
     ========================================================= */
  const tScore = k => { const a = Store.get('T-' + k), t = D.tests[k]; if (!a._submitted) return null;
    let mc = 0, mcMax = 0, open = 0, openMax = 0;
    t.items.forEach(it => { if (it.type === 'mc') { mcMax += it.pts; if (+a['q' + it.n] === it.ans) mc += it.pts; } else { openMax += it.pts; open += (a['r' + it.n] || []).length * (it.pts / it.rubric.length); } });
    return { mc, mcMax, open, openMax, total: mc + open, max: mcMax + openMax }; };
  function testCard(k, i) {
    const t = D.tests[k], s = tScore(k), cols = ['var(--aqua)', 'var(--sun)', 'var(--coral)'];
    return `<a class="card test-card reveal" href="#/test/${k}" style="--tc:${cols[i]}"><span class="tc-badge">${['BEFORE', 'LESSON 3', 'AFTER'][i]}</span><h3>${t.name}</h3><p>${t.when}・${t.time}・${t.items.length} 題／${t.items.reduce((a, b) => a + b.pts, 0)} 分</p>
      <span class="tc-foot">${s ? `已完成・約 <b>${Math.round(s.total)}</b>／${s.max} 分` : '尚未作答'}<span class="arrow-s">${arrow}</span></span></a>`;
  }
  function testNudge(k, title, sub) {
    const s = tScore(k);
    return `<a class="test-nudge reveal" href="#/test/${k}"><span class="tn-ic">📝</span><span><b>${title}</b><br><span class="small">${s ? `已完成（約 ${Math.round(s.total)}／${s.max} 分），點這裡回看` : sub}</span></span><span class="arrow-s">${arrow}</span></a>`;
  }
  function testPage(k) {
    const t = D.tests[k], a = Store.get('T-' + k), sub = !!a._submitted, bp = D.blueprints.find(b => b.id === k);
    const showKey = sub && !t.diag;
    const item = it => {
      const v = a['q' + it.n], row = bp.rows[it.row][0];
      const meta = `<span class="tag plain">${it.lv}</span><span class="tag plain">${it.pts} 分</span><span class="t-only" style="display:inline"><span class="tag teacher">${row}</span></span>`;
      let body;
      if (it.type === 'mc') {
        body = `<div class="choices one">${it.opts.map((o, i) => { const cls = showKey ? (i === it.ans ? 'right' : (+v === i ? 'wrong' : '')) : ''; return `<label class="choice ${+v === i && v !== undefined ? 'on' : ''} ${cls}"><input type="radio" name="T${k}-${it.n}" value="${i}" data-tq="${it.n}" ${+v === i && v !== undefined ? 'checked' : ''} ${sub ? 'disabled' : ''}><span class="opt-l">${'ABCD'[i]}</span>${o}</label>`; }).join('')}</div>
          ${showKey ? `<div class="explain ${+v === it.ans ? 'ok' : ''}">${+v === it.ans ? '✓ 答對了。' : `正解是 ${'ABCD'[it.ans]}。`}${it.why}</div>` : ''}
          <div class="t-only explain">${T.teacher} 正解 ${'ABCD'[it.ans]}：${it.why}</div>`;
      } else {
        body = `<textarea data-tq="${it.n}" rows="4" ${sub ? 'readonly' : ''} placeholder="寫下你的回答…">${esc(a['q' + it.n])}</textarea>
          ${sub && !t.diag ? `<div class="rubric"><b>評分重點（先自評，老師會再覆核）</b>${it.rubric.map((r, i) => `<label class="choice ${(a['r' + it.n] || []).includes(i) ? 'on' : ''}"><input type="checkbox" data-rub="${it.n}" value="${i}" ${(a['r' + it.n] || []).includes(i) ? 'checked' : ''}>${r}</label>`).join('')}</div>` : ''}
          <div class="t-only explain">${T.teacher} 評分重點：${it.rubric.join('；')}</div>`;
      }
      return `<div class="q tq ${v !== undefined && v !== '' ? 'answered' : ''}" id="tq${it.n}"><div class="q-head"><span class="q-no">${it.n}</span><div><div class="q-title">${it.q}</div><div class="tags" style="margin-top:6px">${meta}</div></div></div>${body}</div>`;
    };
    const s = tScore(k);
    let result = '';
    if (s) {
      if (t.diag) {
        const prof = bp.rows.map((r, ri) => { const its = t.items.filter(i => i.row === ri && i.type === 'mc'); const got = its.filter(i => +a['q' + i.n] === i.ans).reduce((x, i) => x + i.pts, 0), mx = its.reduce((x, i) => x + i.pts, 0); return { name: r[0], got, mx }; }).filter(r => r.mx);
        result = `<div class="result card"><div class="eyebrow">你的起點</div><h3>前測已完成</h3><p>前測是診斷，不公布答案。下面是各概念的起點（只計選擇題），上完三節課再做後測比較。</p>
          <div class="prof">${prof.map(r => `<div><span>${r.name}</span><div class="bar" style="height:12px"><i style="width:${r.got / r.mx * 100}%"></i></div><span class="mono small">${r.got}/${r.mx}</span></div>`).join('')}</div>
          <div class="btn-row" style="margin-top:16px"><a class="btn" href="#/lesson/1">開始第 1 節 ${arrow}</a><button class="btn ghost" id="retake">重新作答</button></div></div>`;
      } else {
        const pre = k === 'post' ? tScore('pre') : null;
        result = `<div class="result card"><div class="eyebrow">結果</div><h3>選擇題 <span class="big-n">${s.mc}</span>／${s.mcMax} 分</h3>
          <p>開放題共 ${s.openMax} 分：請對照下方「評分重點」自評，目前自評 <b>${+s.open.toFixed(1)}</b> 分，老師會再覆核。</p>
          ${pre ? `<div class="vs"><div><span>前測</span><b>${Math.round(pre.total)}</b></div><div class="arrow-s">${arrow}</div><div><span>後測</span><b>${Math.round(s.total)}</b></div></div><p class="small muted">前測只計選擇題得分（開放題未自評），比較時僅供參考。</p>` : ''}
          <div class="btn-row" style="margin-top:12px"><button class="btn ghost" id="retake">重新作答</button><a class="btn ghost" href="#/record">查看學習紀錄</a></div></div>`;
      }
    }
    return `<header class="lesson-hero"><div class="wrap"><div class="eyebrow">${t.when}・${t.time}・${t.items.length} 題／${bp.total} 分</div><h1 class="display">${t.name}</h1><p class="lead" style="max-width:760px">${t.intro}</p>
        <div class="callout" style="max-width:760px;background:var(--card)">${tag('plain', '說明')} 題號、對應學習目標、認知層次與配分依 06 雙向細目表；題目為線上教材示範題，正式施測前請命題與審題教師審訂。</div></div></header>
      <section class="block" style="padding-top:40px"><div class="wrap test-wrap">
        ${result}
        <div class="flow">${t.items.map(item).join('')}</div>
        ${sub ? '' : `<div class="test-bar"><span class="mono" id="tProg"></span><button class="btn" id="tSubmit">交卷</button></div>`}
      </div></section>`;
  }
  function bindTest(root) {
    const k = location.hash.split('/')[2], t = D.tests[k], id = 'T-' + k;
    const prog = () => { const a = Store.get(id), n = t.items.filter(it => a['q' + it.n] !== undefined && a['q' + it.n] !== '').length; const el = $('#tProg', root); if (el) el.textContent = `已作答 ${n}／${t.items.length}`; return n; };
    root.addEventListener('input', e => {
      const n = e.target.dataset.tq; if (n) { Store.set(id, 'q' + n, e.target.value); e.target.closest('.tq').classList.add('answered'); if (e.target.type === 'radio') $$(`input[name="${e.target.name}"]`, root).forEach(i => i.closest('.choice').classList.toggle('on', i.checked)); prog(); }
      const r = e.target.dataset.rub; if (r) { const vals = $$(`input[data-rub="${r}"]:checked`, root).map(i => +i.value); Store.set(id, 'r' + r, vals); e.target.closest('.choice').classList.toggle('on', e.target.checked); const y = scrollY; route(); scrollTo({ top: y, behavior: 'instant' }); }
    });
    const sb = $('#tSubmit', root);
    sb && sb.addEventListener('click', () => {
      const n = prog(); if (n < t.items.length && !confirm(`還有 ${t.items.length - n} 題沒作答，確定要交卷嗎？`)) return;
      Store.submit(id); Store.log('test', { test: k }); route(); toast('已交卷');
    });
    const rt = $('#retake', root);
    rt && rt.addEventListener('click', () => { if (!confirm('重新作答會清除這份測驗目前的答案，確定嗎？')) return; Store.d.answers[id] = {}; Store.save(); route(); });
    prog();
  }
  function testCompare() {
    const rows = ['pre', 'quiz3', 'post'].map(k => ({ k, t: D.tests[k], s: tScore(k) }));
    return `<h3 style="margin:40px 0 14px">測驗</h3><div class="grid g3">${rows.map(r => `<a class="card" href="#/test/${r.k}" style="color:var(--ink)"><span class="eyebrow">${r.t.name}</span><b style="display:block;font-family:var(--serif);font-weight:400;font-size:30px">${r.s ? Math.round(r.s.total) + '／' + r.s.max : '—'}</b><span class="small muted">${r.s ? '選擇題 ' + r.s.mc + '／' + r.s.mcMax + '（開放題為自評）' : '尚未作答，點這裡開始'}</span></a>`).join('')}</div>`;
  }

  /* =========================================================
     Router
     ========================================================= */
  function route() {
    const hsh = location.hash.replace(/^#\/?/, '') || 'home';
    const [p, arg] = hsh.split('/');
    let app = $('#app');
    let html, after = [];
    if (p === 'lesson' && [1, 2, 3].includes(+arg)) { html = lessonPage(+arg); after = [bindAct01, bindL3]; }
    else if (p === 'test' && D.tests[arg]) { html = testPage(arg); after = [bindTest]; }
    else if (pages[p]) { html = pages[p](); after = { assess: [bindAssess], assets: [bindAssets], teacher: [bindTeacher], record: [bindRecord], wrap: [bindMyth] }[p] || []; }
    else if (hsh.startsWith('s-')) return; // in-page anchor
    else { html = pages.home(); }
    const fresh = app.cloneNode(false); app.replaceWith(fresh); app = fresh; // drop listeners from the previous page
    app.innerHTML = html; app.classList.remove('fade-in'); void app.offsetWidth; app.classList.add('fade-in');
    window.scrollTo({ top: 0, behavior: 'instant' });
    bindQuestions(app); bindHints(app); bindZoom(app); mountSims(app); after.forEach(f => f(app));
    if ($('#heroCanvas')) SIMS.hero($('#heroCanvas'));
    $$('.nav a').forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#/' + p || (p === 'lesson' && a.getAttribute('href') === '#/lesson/' + arg) || (p === 'home' && a.getAttribute('href') === '#/')));
    $('.nav').classList.remove('open');
    railSpy(app); reveal(app);
    Store.log('view', { page: hsh });
    document.title = (p === 'lesson' ? `第 ${arg} 節｜` : '') + '干涉與繞射｜線上教材';
  }
  function railSpy(app) {
    const links = $$('.rail a[data-jump]', app); if (!links.length) return;
    links.forEach(a => a.addEventListener('click', e => { e.preventDefault(); document.getElementById(a.dataset.jump).scrollIntoView({ behavior: 'smooth' }); }));
    const io = new IntersectionObserver(es => es.forEach(en => { if (en.isIntersecting) links.forEach(l => l.classList.toggle('on', l.dataset.jump === en.target.id)); }), { rootMargin: '-30% 0px -60% 0px' });
    $$('.stage', app).forEach(s => io.observe(s));
  }
  function reveal(app) {
    const io = new IntersectionObserver(es => es.forEach(en => { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } }), { rootMargin: '0px 0px -8% 0px' });
    $$('.reveal', app).forEach(el => io.observe(el));
  }

  /* ---------- Global wiring ---------- */
  document.addEventListener('click', e => { const b = e.target.closest('[data-export]'); if (b) exportFile(b.dataset.export); });
  function setTeacher(on) { document.body.classList.toggle('teacher', on); try { localStorage.setItem('idw-teacher', on ? '1' : ''); } catch (e) {} }
  const SUN = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="5"/><path d="M12 1v3M12 20v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M1 12h3M20 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/></svg>';
  const MOON = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';
  const sysDark = () => window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  const curTheme = () => document.documentElement.dataset.theme || (sysDark() ? 'dark' : 'light');
  function paintThemeBtn() { const b = $('#themeToggle'); if (!b) return; const dark = curTheme() === 'dark'; b.innerHTML = dark ? SUN : MOON; b.setAttribute('aria-label', dark ? '切換成淺色模式' : '切換成深色模式'); b.title = b.getAttribute('aria-label'); }
  function setTheme(t) { document.documentElement.dataset.theme = t; try { localStorage.setItem('idw-theme', t); } catch (e) {} paintThemeBtn(); }
  window.addEventListener('DOMContentLoaded', () => {
    try { setTeacher(!!localStorage.getItem('idw-teacher')); const th = localStorage.getItem('idw-theme'); if (th) setTheme(th); } catch (e) {}
    $('#teacherToggle').addEventListener('click', () => { setTeacher(!document.body.classList.contains('teacher')); toast(document.body.classList.contains('teacher') ? '已切換到教師版：顯示參考答案與教案' : '已切換到學生版'); });
    $('#themeToggle').addEventListener('click', () => { const next = curTheme() === 'dark' ? 'light' : 'dark'; setTheme(next); toast(next === 'dark' ? '已切換成深色模式' : '已切換成淺色模式'); });
    paintThemeBtn();
    window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', paintThemeBtn);
    $('#menuBtn').addEventListener('click', () => $('.nav').classList.toggle('open'));
    window.addEventListener('scroll', () => { const h = document.documentElement; $('.progress-line').style.width = (h.scrollTop / Math.max(1, h.scrollHeight - h.clientHeight) * 100) + '%'; }, { passive: true });
    window.addEventListener('hashchange', route);
    route();
  });
})();
