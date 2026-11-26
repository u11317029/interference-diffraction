/* =========================================================
   互動模擬（Canvas）
   superposition ─ 07B 規格：可調脈衝高度的疊加模擬＋36 秒分鏡動畫
   ripple        ─ 07A：雙波源水波干涉（腹線／節線、選點起伏紀錄）
   doubleslit    ─ 07A／08 M02：雙狹縫次波模型，可選 B／D
   slits         ─ 第3節：單狹縫與雙狹縫圖樣、次波源分布比較
   thinfilm      ─ 07A：薄膜上下界面兩路反射光、膜厚與色彩
   全部標示為「模型」，不可取代實拍證據。
   ========================================================= */
(function () {
  const S = (window.SIMS = {});
  const log = (type, data) => window.Store && Store.log(type, data);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* ---------- helpers ---------- */
  function fit(canvas, h) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(200, canvas.clientWidth || canvas.parentElement.clientWidth);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.height = h + 'px';
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w, h };
  }
  // rAF loop that only runs while element is on screen and in the DOM
  function loop(el, step) {
    let raf = 0, last = 0, visible = true, stopped = false;
    const io = new IntersectionObserver(es => { visible = es[0].isIntersecting; if (visible) kick(); }, { rootMargin: '100px' });
    io.observe(el);
    function frame(ts) {
      raf = 0;
      if (stopped || !el.isConnected) { io.disconnect(); return; }
      const dt = last ? Math.min(0.05, (ts - last) / 1000) : 0;
      last = ts;
      step(dt);
      if (visible) raf = requestAnimationFrame(frame); else last = 0;
    }
    function kick() { if (!raf && !stopped) { last = 0; raf = requestAnimationFrame(frame); } }
    kick();
    return { stop() { stopped = true; }, kick };
  }
  function onResize(el, fn) {
    let t; const ro = new ResizeObserver(() => { clearTimeout(t); t = setTimeout(fn, 60); });
    ro.observe(el); return ro;
  }
  // wavelength (nm) -> [r,g,b] 0..1 (Bruton approximation)
  function wl2rgb(nm) {
    let r = 0, g = 0, b = 0;
    if (nm >= 380 && nm < 440) { r = -(nm - 440) / 60; b = 1; }
    else if (nm < 490) { g = (nm - 440) / 50; b = 1; }
    else if (nm < 510) { g = 1; b = -(nm - 510) / 20; }
    else if (nm < 580) { r = (nm - 510) / 70; g = 1; }
    else if (nm < 645) { r = 1; g = -(nm - 645) / 65; }
    else if (nm <= 780) { r = 1; }
    let f = 1;
    if (nm < 420) f = 0.3 + 0.7 * (nm - 380) / 40; else if (nm > 700) f = 0.3 + 0.7 * (780 - nm) / 80;
    return [r * f, g * f, b * f];
  }
  S.wl2rgb = wl2rgb;
  const css = (rgb, a = 1) => `rgba(${Math.round(rgb[0] * 255)},${Math.round(rgb[1] * 255)},${Math.round(rgb[2] * 255)},${a})`;
  function h(tag, attrs = {}, html = '') {
    const e = document.createElement(tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    e.innerHTML = html; return e;
  }
  function labShell(title, opts = {}) {
    const root = h('div', { class: 'lab' });
    root.innerHTML = `
      <div class="lab-head"><div class="t"><span class="dotlive"></span>${title}</div>
        <div class="tags">${opts.tags || '<span class="tag model">模型・非實拍</span>'}</div></div>
      <div class="lab-body ${opts.stack ? 'stack' : ''}"><div class="lab-stage"><canvas></canvas><div class="badge-corner">${opts.corner || ''}</div></div><div class="lab-ctrl"></div></div>
      ${opts.foot ? `<div class="lab-foot">${opts.foot}</div>` : ''}`;
    return { root, canvas: root.querySelector('canvas'), ctrl: root.querySelector('.lab-ctrl'), stage: root.querySelector('.lab-stage') };
  }
  function slider(label, min, max, step, val, fmt) {
    const g = h('div', { class: 'grp' });
    g.innerHTML = `<label><span>${label}</span><span class="val"></span></label><input type="range" min="${min}" max="${max}" step="${step}" value="${val}">`;
    const inp = g.querySelector('input'), v = g.querySelector('.val');
    const upd = () => (v.textContent = fmt ? fmt(+inp.value) : inp.value);
    inp.addEventListener('input', upd); upd();
    return { el: g, inp, set(x) { inp.value = x; upd(); } };
  }
  const sgn = x => (x > 0 ? '＋' : x < 0 ? '−' : '') + Math.abs(x).toFixed(1).replace(/\.0$/, '');
  const sgn1 = x => (x > 0.004 ? '＋' : x < -0.004 ? '−' : '') + Math.abs(x).toFixed(2);

  /* =========================================================
     1. 繩波疊加模擬（07B）
     ========================================================= */
  S.superposition = function (mount) {
    const { root, canvas, ctrl, stage } = labShell('繩波疊加模擬', {
      corner: 'IDEAL LINEAR MEDIUM',
      foot: '程式固定：脈衝全寬 20%；波速每秒 5% 畫面寬度；起始位置 A 25%／B 75%；位移刻度 −3～＋3；P 在 50%。'
    });
    mount.appendChild(root);
    const cap = h('div', { class: 'caption', style: 'display:none' }); stage.after(cap);
    const st = { hA: 1, hB: 1, t: 0, playing: false, story: null };
    const sA = slider('脈衝高度 A（含正負號）', -1.5, 1.5, 0.1, 1, sgn);
    const sB = slider('脈衝高度 B（含正負號）', -1.5, 1.5, 0.1, 1, sgn);
    const caseRow = h('div', { class: 'btn-row' }, `<button class="btn ghost sm" data-c="same">同向</button><button class="btn ghost sm" data-c="opp">反向</button>`);
    const playRow = h('div', { class: 'btn-row' }, `<button class="btn sm" data-a="play">播放</button><button class="btn ghost sm" data-a="pause">暫停</button><button class="btn ghost sm" data-a="reset">重設</button>`);
    const read = h('div', { class: 'readout' });
    const story = h('button', { class: 'btn ghost sm' }, '▶ 播放 36 秒分鏡動畫（07B）');
    const tip = h('div', { class: 'small', style: 'color:var(--lab-muted);font-size:12.5px' }, '調整高度或切換案例即重置。');
    ctrl.append(sA.el, sB.el, caseRow, playRow, read, story, tip);

    function reset(keepStory) { st.t = 0; st.playing = false; if (!keepStory) endStory(); draw(); }
    sA.inp.addEventListener('input', () => { st.hA = +sA.inp.value; reset(); log('sim', { sim: 'superposition', act: 'setA', v: st.hA }); });
    sB.inp.addEventListener('input', () => { st.hB = +sB.inp.value; reset(); log('sim', { sim: 'superposition', act: 'setB', v: st.hB }); });
    caseRow.addEventListener('click', e => {
      const c = e.target.dataset.c; if (!c) return;
      st.hA = 1; st.hB = c === 'same' ? 1 : -1; sA.set(st.hA); sB.set(st.hB); reset();
      log('sim', { sim: 'superposition', act: 'case', v: c });
    });
    playRow.addEventListener('click', e => {
      const a = e.target.dataset.a; if (!a) return;
      endStory();
      if (a === 'play') { if (st.t >= 17) st.t = 0; st.playing = true; L.kick(); }
      if (a === 'pause') st.playing = false;
      if (a === 'reset') { st.hA = 1; st.hB = 1; sA.set(1); sB.set(1); reset(); }
      log('sim', { sim: 'superposition', act: a, t: +st.t.toFixed(2) });
    });
    story.addEventListener('click', () => {
      if (st.story) { endStory(); return; }
      st.story = { T: 0, start: performance.now(), saved: [st.hA, st.hB] }; story.textContent = '■ 停止分鏡動畫'; story.classList.add('on'); L.kick();
      log('sim', { sim: 'superposition', act: 'storyboard' });
    });
    function endStory() {
      if (!st.story) return;
      [st.hA, st.hB] = st.story.saved; sA.set(st.hA); sB.set(st.hB);
      st.story = null; st.t = 0; cap.style.display = 'none'; story.textContent = '▶ 播放 36 秒分鏡動畫（07B）'; story.classList.remove('on'); draw();
    }
    // storyboard timeline → sim state
    function storyStep(T) {
      const sb = DATA.storyboard; let seg = sb.findIndex(s => T >= s.t[0] && T < s.t[1]); if (seg < 0) seg = 4;
      let t = 0, hA = 1, hB = 1, nums = '', banner = '';
      if (T < 6) t = 5 * T / 6;
      else if (T < 14) { t = 5; nums = T < 7.5 ? 'A ＝ ＋1' : T < 9 ? 'A ＝ ＋1　B ＝ ＋1' : 'A ＋ B ＝ ＋1 ＋ 1 ＝ ＋2'; }
      else if (T < 20) t = 5 + 8 * (T - 14) / 6;
      else if (T < 28) { hB = -1; if (T < 21.5) { t = 0; banner = '新案例：等大反向'; } else if (T < 26) t = 5 * (T - 21.5) / 4.5; else { t = 5; nums = 'A ＋ B ＝ ＋1 − 1 ＝ 0'; } }
      else { hB = -1; t = T < 34 ? 5 + 8 * (T - 28) / 6 : 13; if (T >= 34) banner = '重疊暫時，通過後各自傳播'; }
      return { t, hA, hB, nums, banner, say: sb[seg].say, seg };
    }

    let W = 0, H = 0, ctx;
    function layout() { const r = fit(canvas, window.innerWidth < 640 ? 360 : 420); ctx = r.ctx; W = r.w; H = r.h; draw(); }
    const pulse = (x, c, hh) => (Math.abs(x - c) < 10 ? hh * 0.5 * (1 + Math.cos(Math.PI * (x - c) / 10)) : 0);
    function draw(extra = {}) {
      if (!ctx) return;
      const t = st.t, cA = 25 + 5 * t, cB = 75 - 5 * t;
      ctx.clearRect(0, 0, W, H);
      const padL = 46, padR = 18, pw = W - padL - padR;
      const panels = [{ y0: 34, label: '① 分波模型　A 細實線／B 虛線' }, { y0: H / 2 + 14, label: '② 合成繩形　粗實線' }];
      const ph = H / 2 - 58;
      const X = x => padL + (x / 100) * pw;
      panels.forEach((p, i) => {
        const Y = v => p.y0 + ph / 2 - (v / 3) * (ph / 2);
        ctx.fillStyle = '#8b93ab'; ctx.font = '12px "Noto Sans TC", sans-serif'; ctx.fillText(p.label, padL, p.y0 - 12);
        ctx.strokeStyle = 'rgba(255,255,255,.08)'; ctx.lineWidth = 1;
        [-3, 0, 3].forEach(v => { ctx.beginPath(); ctx.moveTo(padL, Y(v)); ctx.lineTo(W - padR, Y(v)); ctx.stroke(); ctx.fillStyle = '#6c7591'; ctx.font = '11px JetBrains Mono, monospace'; ctx.fillText(v > 0 ? '+3' : v, padL - 26, Y(v) + 4); });
        ctx.strokeStyle = 'rgba(255,255,255,.28)'; ctx.beginPath(); ctx.moveTo(padL, Y(0)); ctx.lineTo(W - padR, Y(0)); ctx.stroke();
        // P line
        ctx.setLineDash([2, 4]); ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.beginPath(); ctx.moveTo(X(50), p.y0); ctx.lineTo(X(50), p.y0 + ph); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = '#c9cfe2'; ctx.font = '12px JetBrains Mono'; ctx.fillText('P', X(50) + 5, p.y0 + ph - 4);
        const curve = (f, color, width, dash) => {
          ctx.strokeStyle = color; ctx.lineWidth = width; ctx.setLineDash(dash || []); ctx.beginPath();
          for (let k = 0; k <= 400; k++) { const x = k / 4; const yy = Y(f(x)); k ? ctx.lineTo(X(x), yy) : ctx.moveTo(X(x), yy); }
          ctx.stroke(); ctx.setLineDash([]);
        };
        if (i === 0) {
          curve(x => pulse(x, cA, st.hA), '#5fe0e6', 1.6);
          curve(x => pulse(x, cB, st.hB), '#f7a08f', 2, [7, 5]);
          // labels + arrows
          [[cA, st.hA, 'A', '#5fe0e6', 1], [cB, st.hB, 'B', '#f7a08f', -1]].forEach(([c, hh, n, col, dir]) => {
            if (c < -10 || c > 110) return;
            const yy = Y(hh) + (hh >= 0 ? -10 : 18);
            ctx.fillStyle = col; ctx.font = 'bold 13px JetBrains Mono'; ctx.fillText(n, X(c) - 4, yy);
            ctx.strokeStyle = col; ctx.lineWidth = 1.4; const ax = X(c) + 10 * dir, ay = yy - 4;
            ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(ax + 18 * dir, ay); ctx.lineTo(ax + 13 * dir, ay - 4); ctx.moveTo(ax + 18 * dir, ay); ctx.lineTo(ax + 13 * dir, ay + 4); ctx.stroke();
          });
        } else {
          curve(x => pulse(x, cA, st.hA) + pulse(x, cB, st.hB), '#ffffff', 3.4);
        }
      });
      // x ticks
      ctx.fillStyle = '#6c7591'; ctx.font = '11px JetBrains Mono';
      [0, 25, 50, 75, 100].forEach(v => ctx.fillText(v, X(v) - 6, H - 8));
      const a = pulse(50, cA, st.hA), b = pulse(50, cB, st.hB);
      read.innerHTML = `<div>t = <b>${t.toFixed(1)}</b> s　${st.playing || st.story ? '播放中' : '暫停中'}</div><div>④ P 點：A = <b>${sgn1(a)}</b>　B = <b>${sgn1(b)}</b></div><div>合成 = <b>${sgn1(a + b)}</b>（相對單位）</div>`;
      if (extra.nums) { ctx.fillStyle = '#fff'; ctx.font = 'bold 18px JetBrains Mono'; const tw = ctx.measureText(extra.nums).width; ctx.fillText(extra.nums, Math.min(W - tw - 20, X(50) + 14), H / 2 + 6); }
      if (extra.banner) { ctx.fillStyle = 'rgba(139,128,255,.9)'; ctx.font = 'bold 15px "Noto Sans TC"'; const tw = ctx.measureText(extra.banner).width; ctx.fillRect(W - tw - 40, 8, tw + 24, 28); ctx.fillStyle = '#fff'; ctx.fillText(extra.banner, W - tw - 28, 27); }
    }
    const L = loop(root, dt => {
      if (st.story) {
        const T = (st.story.T = (performance.now() - st.story.start) / 1000);
        if (T >= 36) { endStory(); return; }
        const s = storyStep(T); st.t = s.t; st.hA = s.hA; st.hB = s.hB;
        cap.textContent = `${DATA.storyboard[s.seg].id}｜${s.say}`; cap.style.display = 'block';
        draw(s); return;
      }
      if (st.playing) { st.t += dt; if (st.t >= 17) { st.t = 17; st.playing = false; } draw(); }
    });
    onResize(root, layout); layout();
  };

  /* =========================================================
     2. 雙波源水波干涉（俯視）
     ========================================================= */
  S.ripple = function (mount, opts = {}) {
    const { root, canvas, ctrl } = labShell('雙點波源水波干涉（俯視）', {
      tags: '<span class="tag analog">水波類比</span><span class="tag model">模型・非實拍</span>',
      corner: 'TOP VIEW · 2 COHERENT SOURCES',
      foot: '水波是類比；光學觀察才是光的證據。腹線／節線須依一段時間的起伏判讀，不能只看單張畫面的顏色。'
    });
    mount.appendChild(root);
    const st = { d: 3, lam: 46, t: 0, playing: true, view: 'inst', probe: null, hist: { A: [], B: [], P: [] } };
    const views = h('div', { class: 'seg' }, `<button data-v="inst" class="on">瞬時水面</button><button data-v="amp">一段時間的振幅</button>`);
    const sD = slider('波源距離', 1.5, 5, 0.5, 3, v => v + ' λ');
    const sL = slider('波長（頻率）', 30, 70, 2, 46, v => (v < 42 ? '短波長' : v > 54 ? '長波長' : '中等'));
    const btns = h('div', { class: 'btn-row' }, `<button class="btn sm" data-a="toggle">暫停</button><button class="btn ghost sm" data-a="lines">標出腹線／節線</button>`);
    const read = h('div', { class: 'readout' });
    const tip = h('div', { style: 'color:var(--lab-muted);font-size:12.5px' }, '點擊水面任一處，放置自己的觀察點 P，比較它和 A、B 的起伏。');
    ctrl.append(views, sD.el, sL.el, btns, read, tip);
    let showLines = false;
    views.addEventListener('click', e => { const v = e.target.dataset.v; if (!v) return; st.view = v; views.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === v)); log('sim', { sim: 'ripple', act: 'view', v }); });
    btns.addEventListener('click', e => {
      const a = e.target.dataset.a;
      if (a === 'toggle') { st.playing = !st.playing; e.target.textContent = st.playing ? '暫停' : '播放'; L.kick(); }
      if (a === 'lines') { showLines = !showLines; e.target.classList.toggle('on', showLines); }
      log('sim', { sim: 'ripple', act: a });
    });
    sD.inp.addEventListener('input', () => { st.d = +sD.inp.value; geom(); });
    sL.inp.addEventListener('input', () => { st.lam = +sL.inp.value; geom(); });

    let W, H, ctx, FH, off, octx, img, gw, gh, cell = 4, r1, r2, S1, S2, A, B;
    function layout() {
      const r = fit(canvas, window.innerWidth < 640 ? 400 : 470); ctx = r.ctx; W = r.w; H = r.h; FH = H - 96; geom();
    }
    function geom() {
      if (!W) return;
      gw = Math.ceil(W / cell); gh = Math.ceil(FH / cell);
      off = off || document.createElement('canvas'); off.width = gw; off.height = gh; octx = off.getContext('2d'); img = octx.createImageData(gw, gh);
      const sep = st.d * st.lam; S1 = { x: W / 2 - sep / 2, y: 40 }; S2 = { x: W / 2 + sep / 2, y: 40 };
      r1 = new Float32Array(gw * gh); r2 = new Float32Array(gw * gh);
      for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
        const x = i * cell + cell / 2, y = j * cell + cell / 2, k = j * gw + i;
        r1[k] = Math.hypot(x - S1.x, y - S1.y); r2[k] = Math.hypot(x - S2.x, y - S2.y);
      }
      // A on central antinode, B on nearest nodal line, same row
      const yRow = FH * 0.72; A = { x: W / 2, y: yRow, n: 'A' };
      let bx = W / 2;
      for (let x = W / 2; x < W - 10; x += 0.5) { const dr = Math.abs(Math.hypot(x - S1.x, yRow - S1.y) - Math.hypot(x - S2.x, yRow - S2.y)); if (dr >= st.lam / 2) { bx = x; break; } }
      B = { x: bx, y: yRow, n: 'B' };
      st.hist = { A: [], B: [], P: [] };
    }
    canvas.addEventListener('click', e => {
      const r = canvas.getBoundingClientRect(); const x = e.clientX - r.left, y = e.clientY - r.top;
      if (y > FH) return; st.probe = { x, y, n: 'P' }; st.hist.P = [];
      log('sim', { sim: 'ripple', act: 'probe', x: Math.round(x / W * 100), y: Math.round(y / FH * 100) }); L.kick();
    });
    const k = () => (2 * Math.PI) / st.lam, w = 2 * Math.PI * 0.9;
    const disp = p => Math.cos(k() * Math.hypot(p.x - S1.x, p.y - S1.y) - w * st.t) + Math.cos(k() * Math.hypot(p.x - S2.x, p.y - S2.y) - w * st.t);
    const ampAt = p => Math.abs(2 * Math.cos(k() * (Math.hypot(p.x - S1.x, p.y - S1.y) - Math.hypot(p.x - S2.x, p.y - S2.y)) / 2));
    function draw() {
      if (!ctx) return;
      const kk = k(), ph = w * st.t, d = img.data;
      for (let q = 0; q < r1.length; q++) {
        let v, R, G, Bc;
        if (st.view === 'inst') {
          v = (Math.cos(kk * r1[q] - ph) + Math.cos(kk * r2[q] - ph)) / 2; // -1..1
          const s = v * 0.5 + 0.5;
          R = 22 + 226 * s * s; G = 70 + 162 * s; Bc = 88 + 115 * s;
        } else {
          v = Math.abs(Math.cos(kk * (r1[q] - r2[q]) / 2)); // 0..1
          R = 22 + 218 * v; G = 56 + 89 * v * v; Bc = 71 + 55 * v * v;
        }
        const o = q * 4; d[o] = R; d[o + 1] = G; d[o + 2] = Bc; d[o + 3] = 255;
      }
      octx.putImageData(img, 0, 0);
      ctx.clearRect(0, 0, W, H);
      ctx.imageSmoothingEnabled = true; ctx.drawImage(off, 0, 0, gw * cell, gh * cell);
      if (showLines) {
        // nodal (dashed) and antinodal (solid) hyperbolas
        const sep = st.d * st.lam;
        for (let m = -Math.floor(st.d * 2); m <= Math.floor(st.d * 2); m++) {
          const dr = m * st.lam / 2; if (Math.abs(dr) >= sep) continue;
          const node = m % 2 !== 0;
          ctx.strokeStyle = node ? 'rgba(255,190,90,.9)' : 'rgba(255,255,255,.85)'; ctx.lineWidth = 1.5; ctx.setLineDash(node ? [5, 5] : []);
          ctx.beginPath(); let started = false;
          for (let y = S1.y + 2; y < FH; y += 4) {
            // solve r1 - r2 = dr for x on row y (bisection)
            let lo = -W, hi = 2 * W; const f = x => Math.hypot(x - S1.x, y - S1.y) - Math.hypot(x - S2.x, y - S2.y) - dr;
            // f increasing in x (S1 on the left)
            for (let it = 0; it < 30; it++) { const mid = (lo + hi) / 2; f(mid) > 0 ? (hi = mid) : (lo = mid); }
            const x = (lo + hi) / 2; if (x < 0 || x > W) { started = false; continue; }
            started ? ctx.lineTo(x, y) : ctx.moveTo(x, y); started = true;
          }
          ctx.stroke(); ctx.setLineDash([]);
        }
      }
      [S1, S2].forEach((s, i) => { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(s.x, s.y, 5, 0, 7); ctx.fill(); ctx.fillStyle = '#c9cfe2'; ctx.font = '12px JetBrains Mono'; ctx.fillText('S' + (i + 1), s.x - 8, s.y - 10); });
      const pts = [A, B].concat(st.probe ? [st.probe] : []);
      const colors = { A: '#f6c445', B: '#ff8f7a', P: '#ffffff' };
      pts.forEach(p => { ctx.strokeStyle = colors[p.n]; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p.x, p.y, 8, 0, 7); ctx.stroke(); ctx.fillStyle = colors[p.n]; ctx.font = 'bold 13px JetBrains Mono'; ctx.fillText(p.n, p.x + 11, p.y - 8); });
      // trace strip
      const ty = FH + 8, th = H - FH - 16;
      ctx.fillStyle = '#0a0e1a'; ctx.fillRect(0, FH, W, H - FH);
      ctx.fillStyle = '#6c7591'; ctx.font = '11px "Noto Sans TC"'; ctx.fillText('各點位移隨時間（最近約 3 個週期）', 10, ty + 10);
      ctx.strokeStyle = 'rgba(255,255,255,.12)'; ctx.beginPath(); ctx.moveTo(0, ty + th / 2 + 6); ctx.lineTo(W, ty + th / 2 + 6); ctx.stroke();
      pts.forEach(p => {
        const arr = st.hist[p.n]; if (!arr.length) return;
        ctx.strokeStyle = colors[p.n]; ctx.lineWidth = 1.8; ctx.beginPath();
        arr.forEach((v, i) => { const x = W - (arr.length - i) * (W / 200), y = ty + th / 2 + 6 - v * (th / 2 - 8) / 2; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
        ctx.stroke();
      });
      read.innerHTML = pts.map(p => `<div><span style="color:${colors[p.n]}">●</span> ${p.n} 點振幅 ≈ <b>${ampAt(p).toFixed(2)}</b>　此刻位移 <b>${sgn1(disp(p))}</b></div>`).join('') + '<div style="color:var(--lab-muted);font-size:12px;margin-top:4px">單一波源振幅 = 1（相對單位）</div>';
    }
    let acc = 0;
    const L = loop(root, dt => {
      if (st.playing) {
        st.t += dt; acc += dt;
        if (acc > 1 / 60) { acc = 0; [A, B, st.probe].forEach(p => { if (!p) return; const a = st.hist[p.n]; a.push(disp(p)); if (a.length > 200) a.shift(); }); }
      }
      draw();
    });
    onResize(root, layout); layout();
  };

  /* =========================================================
     3. 雙狹縫次波模型（08 M02）
     ========================================================= */
  S.doubleslit = function (mount, opts = {}) {
    const { root, canvas, ctrl } = labShell('M02　雙狹縫次波模型', {
      corner: 'HUYGENS · 2 COHERENT SECONDARY SOURCES',
      foot: '模型呈現波面與疊加，不是可見光路；屏幕顯示的是時間平均光強。'
    });
    mount.appendChild(root);
    const st = { nm: 633, d: 70, t: 12, playing: true, sel: opts.sel || null };
    const sN = slider('波長', 420, 680, 10, 633, v => v + ' nm');
    const sD = slider('縫距', 40, 120, 5, 70, v => (v < 65 ? '較窄' : v > 90 ? '較寬' : '中等'));
    const btns = h('div', { class: 'btn-row' }, `<button class="btn sm" data-a="play">播放</button><button class="btn ghost sm" data-a="pause">暫停</button><button class="btn ghost sm" data-a="reset">重置</button>`);
    const pick = h('div', { class: 'grp' }, `<div class="lbl"><span>比較位置</span></div><div class="seg"><button data-p="B">B 點（亮紋）</button><button data-p="D">D 點（暗紋）</button><button data-p="">都不選</button></div>`);
    const read = h('div', { class: 'readout' });
    ctrl.append(sN.el, sD.el, btns, pick, read);
    function setSel(p) { st.sel = p || null; pick.querySelectorAll('button').forEach(b => b.classList.toggle('on', (b.dataset.p || null) === st.sel)); draw(); }
    pick.addEventListener('click', e => { if (e.target.dataset.p === undefined) return; setSel(e.target.dataset.p); log('sim', { sim: 'doubleslit', act: 'select', v: st.sel || 'none' }); opts.onSelect && opts.onSelect(st.sel); });
    btns.addEventListener('click', e => {
      const a = e.target.dataset.a; if (!a) return;
      if (a === 'play') { st.playing = true; L.kick(); } if (a === 'pause') st.playing = false;
      if (a === 'reset') { st.t = 0; st.nm = 633; st.d = 70; sN.set(633); sD.set(70); geom(); st.playing = false; draw(); }
      log('sim', { sim: 'doubleslit', act: a });
    });
    sN.inp.addEventListener('input', () => { st.nm = +sN.inp.value; geom(); log('sim', { sim: 'doubleslit', act: 'wavelength', v: st.nm }); });
    sD.inp.addEventListener('input', () => { st.d = +sD.inp.value; geom(); log('sim', { sim: 'doubleslit', act: 'slitsep', v: st.d }); });

    let W, H, ctx, off, octx, img, gw, gh, cell = 3, r1, r2, bx, scrX, S1, S2, Bp, Dp, lamPx, col;
    function layout() { const r = fit(canvas, window.innerWidth < 640 ? 380 : 440); ctx = r.ctx; W = r.w; H = r.h; geom(); }
    function geom() {
      if (!W) return;
      bx = Math.round(W * 0.2); scrX = Math.round(W * 0.8);
      lamPx = 10 + (st.nm - 420) / 260 * 12; col = wl2rgb(st.nm);
      S1 = { x: bx, y: H / 2 - st.d / 2 }; S2 = { x: bx, y: H / 2 + st.d / 2 };
      gw = Math.ceil((scrX - bx) / cell); gh = Math.ceil(H / cell);
      off = off || document.createElement('canvas'); off.width = gw; off.height = gh; octx = off.getContext('2d'); img = octx.createImageData(gw, gh);
      r1 = new Float32Array(gw * gh); r2 = new Float32Array(gw * gh);
      for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) { const x = bx + i * cell, y = j * cell, q = j * gw + i; r1[q] = Math.hypot(x - S1.x, y - S1.y); r2[q] = Math.hypot(x - S2.x, y - S2.y); }
      const find = target => { for (let y = H / 2; y > 10; y -= 0.25) { const dr = Math.abs(Math.hypot(scrX - S1.x, y - S1.y) - Math.hypot(scrX - S2.x, y - S2.y)); if (dr >= target) return y; } return 20; };
      Bp = { x: scrX, y: find(lamPx), n: 'B' };
      const dy = H / 2 - find(lamPx / 2); Dp = { x: scrX, y: H / 2 + dy, n: 'D' };
      draw();
    }
    const kk = () => 2 * Math.PI / lamPx, w = 2 * Math.PI * 0.8;
    function draw() {
      if (!ctx || !img) return;
      ctx.clearRect(0, 0, W, H);
      const k = kk(), ph = w * st.t, d = img.data, [cr, cg, cb] = col;
      for (let q = 0; q < r1.length; q++) {
        const env1 = r1[q] < st.t * 60 ? 1 : 0, env2 = r2[q] < st.t * 60 ? 1 : 0; // waves spread out from t=0
        const v = (env1 * Math.cos(k * r1[q] - ph) + env2 * Math.cos(k * r2[q] - ph)) / 2;
        const s = Math.max(0, v) * 0.9 + Math.max(0, -v) * 0.12, o = q * 4;
        d[o] = 10 + 245 * s * cr; d[o + 1] = 14 + 245 * s * cg; d[o + 2] = 26 + 245 * s * cb; d[o + 3] = 255;
      }
      octx.putImageData(img, 0, 0); ctx.imageSmoothingEnabled = true; ctx.drawImage(off, bx, 0, gw * cell, gh * cell);
      // incoming plane waves
      for (let x = (ph / k) % lamPx; x < bx; x += lamPx) { ctx.strokeStyle = css(col, 0.55); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, 20); ctx.lineTo(x, H - 20); ctx.stroke(); }
      // barrier
      ctx.fillStyle = '#c9cfe2';
      ctx.fillRect(bx - 3, 0, 6, S1.y - 4); ctx.fillRect(bx - 3, S1.y + 4, 6, S2.y - S1.y - 8); ctx.fillRect(bx - 3, S2.y + 4, 6, H - S2.y - 4);
      ctx.fillStyle = '#8b93ab'; ctx.font = '12px "Noto Sans TC"'; ctx.fillText('雙狹縫', bx - 20, 16); ctx.fillText('S₁', bx - 24, S1.y + 4); ctx.fillText('S₂', bx - 24, S2.y + 4);
      // screen + time-averaged intensity
      ctx.fillStyle = '#1b2236'; ctx.fillRect(scrX, 0, W - scrX, H);
      for (let y = 0; y < H; y += 1) {
        const dr = Math.hypot(scrX - S1.x, y - S1.y) - Math.hypot(scrX - S2.x, y - S2.y);
        const I = Math.pow(Math.cos(k * dr / 2), 2);
        ctx.fillStyle = css(col, I); ctx.fillRect(scrX, y, 14, 1);
        ctx.fillStyle = css(col, 0.9); ctx.fillRect(scrX + 22 + I * (W - scrX - 34), y, 2, 1);
      }
      ctx.fillStyle = '#8b93ab'; ctx.fillText('屏幕', scrX + 2, 16); ctx.fillText('光強（時間平均）', scrX + 20, H - 8);
      // selection paths
      const pts = [Bp, Dp];
      pts.forEach(p => {
        const on = st.sel === p.n;
        ctx.fillStyle = on ? '#fff' : 'rgba(255,255,255,.55)'; ctx.beginPath(); ctx.arc(p.x, p.y, on ? 6 : 4, 0, 7); ctx.fill();
        ctx.font = 'bold 14px JetBrains Mono'; ctx.fillText(p.n, p.x - 20, p.y + 5);
        if (on) {
          ctx.setLineDash(p.n === 'D' ? [6, 5] : []); ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 1.4;
          [S1, S2].forEach(s => { ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(p.x, p.y); ctx.stroke(); }); ctx.setLineDash([]);
        }
      });
      // oscilloscope inset
      let txt = '選 B 或 D，比較兩路波在該點的振動。';
      if (st.sel) {
        const p = st.sel === 'B' ? Bp : Dp;
        const a1 = Math.hypot(p.x - S1.x, p.y - S1.y), a2 = Math.hypot(p.x - S2.x, p.y - S2.y);
        const bxW = Math.min(250, W * 0.42), bxH = 118, x0 = 12, y0 = H - bxH - 12;
        ctx.fillStyle = 'rgba(8,11,20,.88)'; ctx.strokeStyle = 'rgba(255,255,255,.15)'; ctx.fillRect(x0, y0, bxW, bxH); ctx.strokeRect(x0, y0, bxW, bxH);
        ctx.fillStyle = '#c9cfe2'; ctx.font = '11px "Noto Sans TC"'; ctx.fillText(`${p.n} 點的振動（隨時間）`, x0 + 8, y0 + 15);
        const rows = [['來自 S₁', '#5fe0e6', tt => Math.cos(k * a1 - w * tt)], ['來自 S₂', '#f7a08f', tt => Math.cos(k * a2 - w * tt)], ['合成', '#ffffff', tt => Math.cos(k * a1 - w * tt) + Math.cos(k * a2 - w * tt)]];
        rows.forEach(([lb, c, f], i) => {
          const cy = y0 + 34 + i * 30; ctx.fillStyle = c; ctx.fillText(lb, x0 + 8, cy + 4);
          ctx.strokeStyle = c; ctx.lineWidth = i === 2 ? 2 : 1.3; ctx.beginPath();
          for (let s = 0; s <= 100; s++) { const tt = st.t - (100 - s) * 0.02; const yy = cy - f(tt) * (i === 2 ? 6 : 9); const xx = x0 + 60 + s * (bxW - 70) / 100; s ? ctx.lineTo(xx, yy) : ctx.moveTo(xx, yy); }
          ctx.stroke();
        });
        txt = `${p.n} 點：兩條路徑長度差約 ${((a1 - a2) / lamPx).toFixed(2).replace('-', '')} 個波長`;
      }
      read.innerHTML = `<div>${txt}</div><div style="color:var(--lab-muted);font-size:12px;margin-top:4px">理想模型：同偏振、相干單色光，觀察處等振幅。</div>`;
    }
    const L = loop(root, dt => { if (st.playing) st.t += dt; draw(); });
    onResize(root, layout); layout(); setSel(st.sel);
    return { setSel };
  };

  /* =========================================================
     4. 單狹縫 vs 雙狹縫（圖樣與次波源分布）
     ========================================================= */
  S.slits = function (mount) {
    const { root, canvas, ctrl } = labShell('單狹縫與雙狹縫：圖樣比較', {
      corner: 'FAR FIELD · UNIFORM MONOCHROMATIC',
      foot: '理想圖樣（遠場、均勻單色照明）。不得取代實拍證據；請與實拍並列比較。「縫越窄，展開越明顯」限本教材尺度。'
    });
    mount.appendChild(root);
    const st = { mode: 'single', a: 50, nm: 640 };
    const seg = h('div', { class: 'seg' }, `<button data-m="single" class="on">單狹縫</button><button data-m="double">雙狹縫</button><button data-m="both">並列比較</button>`);
    const sA = slider('單狹縫縫寬', 25, 100, 5, 50, v => v + ' μm');
    const sN = slider('波長', 420, 680, 10, 640, v => v + ' nm');
    const read = h('div', { class: 'readout' });
    ctrl.append(seg, sA.el, sN.el, read);
    seg.addEventListener('click', e => { const m = e.target.dataset.m; if (!m) return; st.mode = m; seg.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.m === m)); draw(); log('sim', { sim: 'slits', act: 'mode', v: m }); });
    sA.inp.addEventListener('input', () => { st.a = +sA.inp.value; draw(); log('sim', { sim: 'slits', act: 'width', v: st.a }); });
    sN.inp.addEventListener('input', () => { st.nm = +sN.inp.value; draw(); });
    let W, H, ctx;
    function layout() { const r = fit(canvas, window.innerWidth < 640 ? 420 : 440); ctx = r.ctx; W = r.w; H = r.h; draw(); }
    const sinc2 = b => (Math.abs(b) < 1e-6 ? 1 : Math.pow(Math.sin(b) / b, 2));
    function I(mode, x) { // x in mm on screen, L = 1 m
      const lam = st.nm * 1e-6, th = x / 1000; // mm
      if (mode === 'single') return sinc2(Math.PI * st.a * 1e-3 * th / lam);
      const d = 0.25, a = 0.04; // mm
      return Math.pow(Math.cos(Math.PI * d * th / lam), 2) * sinc2(Math.PI * a * th / lam);
    }
    function row(mode, y0, hh, label) {
      const col = wl2rgb(st.nm), left = Math.min(200, W * 0.3), pw = W - left - 20, X = x => left + (x + 40) / 80 * pw;
      // slit diagram with sources
      ctx.fillStyle = '#8b93ab'; ctx.font = '12px "Noto Sans TC"'; ctx.fillText(label, 14, y0 + 14);
      const cx = left * 0.55, cy = y0 + hh / 2 + 6;
      ctx.fillStyle = '#c9cfe2';
      if (mode === 'single') {
        const sw = 10 + st.a * 0.4;
        ctx.fillRect(cx - 3, y0 + 24, 6, cy - sw / 2 - y0 - 24); ctx.fillRect(cx - 3, cy + sw / 2, 6, y0 + hh - cy - sw / 2);
        for (let i = 0; i < 9; i++) { ctx.fillStyle = css(col); ctx.beginPath(); ctx.arc(cx, cy - sw / 2 + 3 + i * (sw - 6) / 8, 2.2, 0, 7); ctx.fill(); }
        ctx.fillStyle = '#8b93ab'; ctx.font = '11px "Noto Sans TC"'; ctx.fillText('連續分布的次波源', 14, y0 + hh);
      } else {
        const gap = 26;
        ctx.fillRect(cx - 3, y0 + 24, 6, cy - gap / 2 - 4 - y0 - 24); ctx.fillRect(cx - 3, cy - gap / 2 + 4, 6, gap - 8); ctx.fillRect(cx - 3, cy + gap / 2 + 4, 6, y0 + hh - cy - gap / 2 - 4);
        [cy - gap / 2, cy + gap / 2].forEach(yy => { ctx.fillStyle = css(col); ctx.beginPath(); ctx.arc(cx, yy, 3, 0, 7); ctx.fill(); });
        ctx.fillStyle = '#8b93ab'; ctx.font = '11px "Noto Sans TC"'; ctx.fillText('兩個分立次波源', 14, y0 + hh);
      }
      // pattern strip
      const sy = y0 + 22, sh = hh * 0.36;
      for (let px = 0; px < pw; px++) { const x = px / pw * 80 - 40; const v = Math.pow(I(mode, x), 0.7); ctx.fillStyle = css(col, v); ctx.fillRect(left + px, sy, 1, sh); }
      ctx.strokeStyle = 'rgba(255,255,255,.1)'; ctx.strokeRect(left, sy, pw, sh);
      // intensity curve
      const gy = sy + sh + 10, gh2 = hh - sh - 34;
      ctx.strokeStyle = css(col); ctx.lineWidth = 1.8; ctx.beginPath();
      for (let px = 0; px <= pw; px++) { const x = px / pw * 80 - 40; const yy = gy + gh2 - I(mode, x) * gh2; px ? ctx.lineTo(left + px, yy) : ctx.moveTo(left + px, yy); }
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,.12)'; ctx.beginPath(); ctx.moveTo(left, gy + gh2); ctx.lineTo(left + pw, gy + gh2); ctx.stroke();
      ctx.fillStyle = '#6c7591'; ctx.font = '10px JetBrains Mono'; ctx.fillText('中央', X(0) - 10, gy + gh2 + 12);
    }
    function draw() {
      if (!ctx) return; ctx.clearRect(0, 0, W, H);
      if (st.mode === 'both') { row('single', 6, H / 2 - 10, '單狹縫'); row('double', H / 2 + 4, H / 2 - 10, '雙狹縫'); }
      else row(st.mode, 10, H - 20, st.mode === 'single' ? '單狹縫' : '雙狹縫');
      const zero = st.nm * 1e-6 / (st.a * 1e-3) * 1000;
      read.innerHTML = st.mode === 'double'
        ? '<div>雙狹縫：中央附近<b>明暗交替</b>、間距近似相等。</div><div style="color:var(--lab-muted);font-size:12px">外層亮度變化來自每條縫本身的繞射。</div>'
        : `<div>單狹縫：中央亮紋<b>較寬較亮</b>，兩側亮紋較窄、逐漸變弱。</div><div style="margin-top:4px">中央亮紋半寬 ≈ <b>${zero.toFixed(1)}</b> mm <span style="color:var(--lab-muted)">（屏距 1 m，延伸參考）</span></div>`;
    }
    onResize(root, layout); layout();
  };

  /* =========================================================
     5. 薄膜干涉
     ========================================================= */
  S.thinfilm = function (mount) {
    const { root, canvas, ctrl } = labShell('薄膜干涉：兩路反射光', {
      corner: 'SOAP FILM · NORMAL INCIDENCE',
      foot: '定性模型：肥皂膜（n≈1.33），近垂直入射；色彩計算已包含上表面反射的相位改變。本單元不要求膜厚或顏色計算。'
    });
    mount.appendChild(root);
    const st = { d: 300, light: 'white', nm: 550, t: 0 };
    const seg = h('div', { class: 'seg' }, `<button data-l="white" class="on">白光</button><button data-l="mono">單色光</button>`);
    const sD = slider('膜厚', 0, 900, 10, 300, v => (v < 80 ? '極薄' : v < 350 ? '薄' : v < 650 ? '中等' : '較厚') + `（${v} nm，延伸）`);
    const sN = slider('單色光波長', 420, 680, 10, 550, v => v + ' nm');
    sN.el.style.display = 'none';
    const read = h('div', { class: 'readout' });
    ctrl.append(seg, sD.el, sN.el, read);
    seg.addEventListener('click', e => { const l = e.target.dataset.l; if (!l) return; st.light = l; seg.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.l === l)); sN.el.style.display = l === 'mono' ? '' : 'none'; draw(); log('sim', { sim: 'thinfilm', act: 'light', v: l }); });
    sD.inp.addEventListener('input', () => { st.d = +sD.inp.value; draw(); log('sim', { sim: 'thinfilm', act: 'thickness', v: st.d }); });
    sN.inp.addEventListener('input', () => { st.nm = +sN.inp.value; draw(); });
    const n = 1.33;
    const R = (d, nm) => Math.pow(Math.sin(2 * Math.PI * n * d / nm), 2);
    function filmColor(d) {
      if (st.light === 'mono') { const c = wl2rgb(st.nm), r = R(d, st.nm); return [c[0] * r, c[1] * r, c[2] * r]; }
      let s = [0, 0, 0], w = [0, 0, 0];
      for (let nm = 390; nm <= 700; nm += 5) { const c = wl2rgb(nm), r = R(d, nm); for (let i = 0; i < 3; i++) { s[i] += c[i] * r; w[i] += c[i]; } }
      return s.map((v, i) => Math.min(1, Math.pow(v / w[i] * 1.25, 0.8)));
    }
    let W, H, ctx;
    function layout() { const r = fit(canvas, (canvas.clientWidth || 600) < 560 ? 620 : 420); ctx = r.ctx; W = r.w; H = r.h; draw(); }
    function draw() {
      if (!ctx) return; ctx.clearRect(0, 0, W, H);
      const narrow = W < 560;
      const dW = narrow ? W : W * 0.58, dH = narrow ? H * 0.55 : H;
      // cross-section
      const fy = dH * 0.46, ft = 22 + st.d / 900 * 70;
      ctx.fillStyle = 'rgba(92,200,238,.16)'; ctx.fillRect(20, fy, dW - 40, ft);
      ctx.strokeStyle = 'rgba(92,200,238,.7)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(20, fy); ctx.lineTo(dW - 20, fy); ctx.moveTo(20, fy + ft); ctx.lineTo(dW - 20, fy + ft); ctx.stroke();
      ctx.fillStyle = '#8b93ab'; ctx.font = '12px "Noto Sans TC"';
      ctx.fillText('空氣', 26, fy - 10); ctx.fillText('薄膜（肥皂水）', 26, fy + ft / 2 + 4); ctx.fillText('空氣', 26, fy + ft + 18);
      ctx.fillText('上表面', dW - 70, fy - 6); ctx.fillText('下表面', dW - 70, fy + ft + 16);
      const inc = st.light === 'mono' ? css(wl2rgb(st.nm)) : '#ffffff';
      const ix = dW * 0.3, ang = 0.42; // ray geometry
      const ray = (x1, y1, x2, y2, c, w, dash) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.setLineDash(dash || []); ctx.lineDashOffset = -st.t * 30; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.setLineDash([]); };
      const topHit = { x: ix + fy * Math.tan(ang) - 30, y: fy };
      ray(topHit.x - (fy - 20) * Math.tan(ang), 20, topHit.x, fy, inc, 2.5, [10, 6]);
      ctx.fillStyle = '#c9cfe2'; ctx.fillText('入射光', topHit.x - (fy - 20) * Math.tan(ang) - 4, 16);
      const r1End = { x: topHit.x + (fy - 20) * Math.tan(ang), y: 20 };
      ray(topHit.x, fy, r1End.x, r1End.y, '#ffd166', 2.2, [10, 6]);
      const inAng = 0.3, botHit = { x: topHit.x + ft * Math.tan(inAng), y: fy + ft };
      ray(topHit.x, fy, botHit.x, botHit.y, 'rgba(255,255,255,.6)', 1.6, [6, 5]);
      const exit = { x: botHit.x + ft * Math.tan(inAng), y: fy };
      ray(botHit.x, botHit.y, exit.x, exit.y, '#ff7a8a', 2, [6, 5]);
      const r2End = { x: exit.x + (fy - 20) * Math.tan(ang), y: 20 };
      ray(exit.x, fy, r2End.x, r2End.y, '#ff7a8a', 2.2, [10, 6]);
      ctx.fillStyle = '#ffd166'; ctx.font = 'bold 12px "Noto Sans TC"'; ctx.fillText('① 上表面反射', r1End.x - 20, 36);
      ctx.fillStyle = '#ff7a8a'; ctx.fillText('② 下表面反射', r2End.x + 6, 52);
      ctx.fillStyle = '#c9cfe2'; ctx.font = '12px "Noto Sans TC"'; ctx.fillText('①② 朝同一方向 → 重疊干涉', 24, dH - 14);
      // right: observed colour & soap-film band
      const px = narrow ? 20 : dW + 10, py = narrow ? dH + 10 : 20, pw = narrow ? W - 40 : W - dW - 30, phh = narrow ? H - dH - 20 : H - 40;
      const c = filmColor(st.d);
      ctx.fillStyle = '#8b93ab'; ctx.font = '12px "Noto Sans TC"'; ctx.fillText('看到的反射色', px, py + 10);
      ctx.fillStyle = css(c); ctx.fillRect(px, py + 18, Math.min(110, pw * 0.4), 60); ctx.strokeStyle = 'rgba(255,255,255,.2)'; ctx.strokeRect(px, py + 18, Math.min(110, pw * 0.4), 60);
      // per-wavelength bars
      const bx0 = px + Math.min(110, pw * 0.4) + 14, bw = pw - (bx0 - px);
      ctx.fillText('各波長增強／減弱', bx0, py + 10);
      for (let i = 0; i < 32; i++) { const nm = 390 + i * 10, r = R(st.d, nm), cc = wl2rgb(nm); const hb = 52 * r; ctx.fillStyle = css(cc, 0.95); ctx.fillRect(bx0 + i * bw / 32, py + 78 - hb, bw / 32 - 1, hb); }
      // soap film band: thickness increases downward
      const by = py + 104, bh = phh - 120;
      ctx.fillStyle = '#8b93ab'; ctx.fillText('肥皂膜：上薄下厚（模型示意）', px, by - 6);
      for (let y = 0; y < bh; y++) { const d = y / bh * 900; ctx.fillStyle = css(filmColor(d)); ctx.fillRect(px, by + y, pw, 1); }
      const my = by + st.d / 900 * bh; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.strokeRect(px - 2, my - 3, pw + 4, 6);
      read.innerHTML = `<div>① 與 ② 兩路反射光在觀察方向<b>重疊干涉</b>。</div><div>膜厚改變 → 不同波長的增強／減弱改變 → <b>顏色改變</b>。</div><div style="color:var(--lab-muted);font-size:12px;margin-top:4px">極薄處兩路反射光接近反相而變暗（反射相位改變的影響）。</div>`;
    }
    loop(root, dt => { st.t += dt; draw(); });
    onResize(root, layout); layout();
  };

  /* =========================================================
     Hero background：滑鼠移動第二個波源
     ========================================================= */
  /* Hero：水波槽海報 — 兩個可拖曳的同調波源，分層上色的干涉圖樣 */
  S.hero = function (canvas) {
    const hero = canvas.parentElement, ctx = canvas.getContext('2d');
    const off = document.createElement('canvas'), octx = off.getContext('2d');
    const srcEls = Array.from(hero.querySelectorAll('.src'));
    // palette bands: vanilla → petal → coral → mint → aqua
    const P = [[248, 232, 203], [244, 186, 165], [240, 145, 126], [163, 219, 207], [54, 201, 209]];
    let W, H, gw, gh, img, cell = 4, t = 0, mode = 'live';
    function size() { W = hero.clientWidth; H = hero.clientHeight; canvas.width = W; canvas.height = H; gw = Math.ceil(W / cell); gh = Math.ceil(H / cell); off.width = gw; off.height = gh; img = octx.createImageData(gw, gh); }
    size(); onResize(hero, size);
    if (W < 760) { srcEls[0].style.cssText = 'left:26%;top:72px'; srcEls[1].style.cssText = `left:84%;top:${H - 150}px`; }
    const pos = el => ({ x: el.offsetLeft, y: el.offsetTop });
    // drag sources
    srcEls.forEach(el => {
      el.addEventListener('pointerdown', e => {
        e.preventDefault(); el.setPointerCapture(e.pointerId); el.classList.add('drag');
        const mv = ev => { const r = hero.getBoundingClientRect(); el.style.left = clamp(ev.clientX - r.left, 30, W - 30) / W * 100 + '%'; el.style.top = clamp(ev.clientY - r.top, 30, H - 30) / H * 100 + '%'; };
        const up = () => { el.classList.remove('drag'); el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); log('hero', { act: 'drag' }); };
        el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up);
      });
    });
    const ui = hero.querySelector('#tankMode');
    ui && ui.addEventListener('click', e => { const m = e.target.dataset.m; if (!m) return; mode = m; ui.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.m === m)); });
    // eyes follow pointer
    const pupils = Array.from(hero.querySelectorAll('.eye i'));
    window.addEventListener('pointermove', e => {
      if (!hero.isConnected) return;
      pupils.forEach(p => { const r = p.parentElement.getBoundingClientRect(); const a = Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)); p.style.transform = `translate(${Math.cos(a) * 3.5}px, ${Math.sin(a) * 3.5}px)`; });
    });
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    loop(canvas, dt => {
      t += reduce ? 0 : dt;
      const [a, b] = srcEls.map(pos), k = 2 * Math.PI / 64, w = 2.2, d = img.data;
      for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
        const x = i * cell, y = j * cell;
        const r1 = Math.hypot(x - a.x, y - a.y), r2 = Math.hypot(x - b.x, y - b.y);
        let v = mode === 'live' ? (Math.cos(k * r1 - w * t) + Math.cos(k * r2 - w * t)) / 4 + 0.5 : Math.abs(Math.cos(k * (r1 - r2) / 2));
        const band = Math.min(4, Math.floor(v * 5)), c = P[band], o = (j * gw + i) * 4;
        d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255;
      }
      octx.putImageData(img, 0, 0); ctx.imageSmoothingEnabled = false; ctx.drawImage(off, 0, 0, gw * cell, gh * cell);
    });
  };
})();
