/* =========================================================
   互動模擬 v2（Canvas）— 「海報實驗卡」設計
   每個模擬都是一張實驗卡：上方任務晶片、中間舞台、右側控制、下方延伸區。
   SIM 01 superposition ─ 07B 規格繩波疊加＋時間軸刷桿、拍立得快照、先猜再看
   SIM 02 ripple        ─ 水波槽：丟浮標，看哪裡不動、哪裡起伏最大
   SIM 03 doubleslit    ─ 暗房：拖曳觀察點、兩路步調錶、底片慢慢曝光（08 M02，可選 B／D）
   SIM 04 slits         ─ 直接拉縫的邊緣、次波源發出小波、單雙縫並列
   SIM 05 thinfilm      ─ 吹泡泡：膜厚隨時間往下流、點一點看兩路反射光
   全部標示為「模型」，不可取代實拍證據。
   ========================================================= */
(function () {
  const S = (window.SIMS = {});
  const log = (type, data) => window.Store && Store.log(type, data);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const C = { ink: '#1e3a4c', grid: 'rgba(30,58,76,.12)', mute: '#7a8b93', aqua: '#36c9d1', aquaD: '#1d9ea6', coral: '#f0917e', coralD: '#e2664f', mint: '#a3dbcf', petal: '#f4baa5', van: '#f8e8cb', sun: '#f6c445', mustard: '#ae8300', paper: '#fffaf1' };
  const FONT = '"Noto Sans TC", sans-serif', MONO = '"JetBrains Mono", monospace', ROUND = '"Huninn", "Noto Sans TC", sans-serif';

  /* ---------- helpers ---------- */
  function fit(canvas, h) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(220, canvas.clientWidth || canvas.parentElement.clientWidth);
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); canvas.style.height = h + 'px';
    const ctx = canvas.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w, h };
  }
  function loop(el, step) {
    let raf = 0, last = 0, visible = true, stopped = false;
    const io = new IntersectionObserver(es => { visible = es[0].isIntersecting; if (visible) kick(); }, { rootMargin: '100px' });
    io.observe(el);
    function frame(ts) {
      raf = 0;
      if (stopped || !el.isConnected) { io.disconnect(); return; }
      const dt = last ? Math.min(0.05, (ts - last) / 1000) : 0; last = ts;
      step(dt);
      if (visible) raf = requestAnimationFrame(frame); else last = 0;
    }
    function kick() { if (!raf && !stopped) { last = 0; raf = requestAnimationFrame(frame); } }
    kick();
    return { stop() { stopped = true; }, kick };
  }
  function onResize(el, fn) { let t; const ro = new ResizeObserver(() => { clearTimeout(t); t = setTimeout(fn, 60); }); ro.observe(el); return ro; }
  function wl2rgb(nm) {
    let r = 0, g = 0, b = 0;
    if (nm >= 380 && nm < 440) { r = -(nm - 440) / 60; b = 1; }
    else if (nm < 490) { g = (nm - 440) / 50; b = 1; }
    else if (nm < 510) { g = 1; b = -(nm - 510) / 20; }
    else if (nm < 580) { r = (nm - 510) / 70; g = 1; }
    else if (nm < 645) { r = 1; g = -(nm - 645) / 65; }
    else if (nm <= 780) { r = 1; }
    let f = 1; if (nm < 420) f = 0.3 + 0.7 * (nm - 380) / 40; else if (nm > 700) f = 0.3 + 0.7 * (780 - nm) / 80;
    return [r * f, g * f, b * f];
  }
  S.wl2rgb = wl2rgb;
  const css = (rgb, a = 1) => `rgba(${Math.round(rgb[0] * 255)},${Math.round(rgb[1] * 255)},${Math.round(rgb[2] * 255)},${a})`;
  function h(tag, attrs = {}, html = '') { const e = document.createElement(tag); for (const k in attrs) e.setAttribute(k, attrs[k]); e.innerHTML = html; return e; }
  function slider(label, min, max, step, val, fmt) {
    const g = h('div', { class: 'grp' });
    g.innerHTML = `<label><span>${label}</span><span class="val"></span></label><input type="range" min="${min}" max="${max}" step="${step}" value="${val}">`;
    const inp = g.querySelector('input'), v = g.querySelector('.val');
    const upd = () => (v.textContent = fmt ? fmt(+inp.value) : inp.value);
    inp.addEventListener('input', upd); upd();
    return { el: g, inp, set(x) { inp.value = x; upd(); }, upd };
  }
  const sgn = x => (x > 0 ? '＋' : x < 0 ? '−' : '') + Math.abs(x).toFixed(1).replace(/\.0$/, '');
  const sgn1 = x => (x > 0.004 ? '＋' : x < -0.004 ? '−' : '') + Math.abs(x).toFixed(2);

  // 會看人的圓形小角色（波源、浮標共用）
  function buddy(ctx, x, y, r, fill, look) {
    ctx.save();
    ctx.fillStyle = 'rgba(30,58,76,.18)'; ctx.beginPath(); ctx.arc(x + 3, y + 3, r, 0, 7); ctx.fill();
    ctx.fillStyle = fill; ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.stroke();
    const er = r * 0.28, a = look ? Math.atan2(look.y - y, look.x - x) : Math.PI / 2;
    [-1, 1].forEach(s => {
      const ex = x + s * r * 0.36, ey = y - r * 0.12;
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ex, ey, er, 0, 7); ctx.fill(); ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = C.ink; ctx.beginPath(); ctx.arc(ex + Math.cos(a) * er * 0.45, ey + Math.sin(a) * er * 0.45, er * 0.5, 0, 7); ctx.fill();
    });
    ctx.restore();
  }
  function chip(ctx, x, y, text, bg = '#fff', fg = C.ink) {
    ctx.save(); ctx.font = `600 12px ${MONO}`; const w = ctx.measureText(text).width + 14;
    ctx.fillStyle = bg; ctx.strokeStyle = C.ink; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x - w / 2, y - 10, w, 20, 10) : ctx.rect(x - w / 2, y - 10, w, 20); ctx.fill(); ctx.stroke();
    ctx.fillStyle = fg; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, x, y + 1); ctx.restore();
  }

  /* ---------- 實驗卡外殼＋任務晶片 ---------- */
  function shell(no, title, o) {
    const root = h('div', { class: 'lab2' });
    root.innerHTML = `
      <div class="lab2-head"><div class="lab2-title"><span class="lab2-no">${no}</span><h4>${title}</h4></div><div class="tags">${o.tags || '<span class="tag model">模型・非實拍</span>'}</div></div>
      ${o.missions ? `<div class="missions"><span class="mlabel">任務</span>${o.missions.map((m, i) => `<span class="mis" data-i="${i}"><i></i>${m}</span>`).join('')}<span class="mcount"></span></div>` : ''}
      <div class="lab2-body"><div class="lab2-stage ${o.dark ? 'dark' : ''}"><canvas></canvas>${o.corner ? `<span class="stage-tag">${o.corner}</span>` : ''}</div><div class="lab2-ctrl"></div></div>
      <div class="lab2-extra"></div>
      ${o.foot ? `<div class="lab2-foot">${o.foot}</div>` : ''}`;
    const St = window.Store, key = o.key;
    if (St) { St.d.missions = St.d.missions || {}; St.d.missions[key] = St.d.missions[key] || []; }
    const chips = Array.from(root.querySelectorAll('.mis')), count = root.querySelector('.mcount');
    const paint = () => { if (!count) return; const n = chips.filter(c => c.classList.contains('ok')).length; count.textContent = `${n}／${chips.length}`; root.classList.toggle('all-done', n === chips.length); };
    chips.forEach((c, i) => St && St.d.missions[key][i] && c.classList.add('ok')); paint();
    function done(i) {
      const c = chips[i]; if (!c || c.classList.contains('ok')) return;
      c.classList.add('ok'); confetti(c); paint();
      if (St) { St.d.missions[key][i] = true; St.save(); } log('mission', { sim: key, i, text: o.missions[i] });
    }
    return { root, canvas: root.querySelector('canvas'), ctrl: root.querySelector('.lab2-ctrl'), stage: root.querySelector('.lab2-stage'), extra: root.querySelector('.lab2-extra'), done };
  }
  function confetti(el) {
    const cols = [C.aqua, C.coral, C.sun, C.mint, C.petal];
    for (let i = 0; i < 14; i++) {
      const s = document.createElement('span'); s.className = 'cf';
      const a = Math.random() * Math.PI * 2, d = 30 + Math.random() * 40;
      s.style.cssText = `--dx:${Math.cos(a) * d}px;--dy:${Math.sin(a) * d}px;background:${cols[i % 5]}`;
      el.appendChild(s); setTimeout(() => s.remove(), 900);
    }
  }

  /* =========================================================
     SIM 01 繩波疊加（07B）
     ========================================================= */
  S.superposition = function (mount) {
    const L = shell('SIM 01', '繩波疊加：兩個脈衝相遇', {
      key: 'sup', corner: '理想線性介質',
      missions: ['播放「同向」並看完通過後', '播放「反向」：合成為 0 之後繼續看', '拍下相遇前、完全重疊、通過後'],
      foot: '程式固定（07B）：脈衝全寬 20%；波速每秒 5% 畫面寬度；起始位置 A 25%／B 75%；位移刻度 −3～＋3；P 在 50%。'
    });
    const { root, canvas, ctrl, extra, done } = L; mount.appendChild(root);
    const st = { hA: 1, hB: 1, t: 0, playing: false, story: null, guess: null, peak: 0, run: null, snaps: [] };
    const sA = slider('脈衝高度 A（含正負號）', -1.5, 1.5, 0.1, 1, sgn);
    const sB = slider('脈衝高度 B（含正負號）', -1.5, 1.5, 0.1, 1, sgn);
    const caseRow = h('div', { class: 'btn-row' }, `<button class="btn ghost sm" data-c="same">同向</button><button class="btn ghost sm" data-c="opp">反向</button>`);
    const playRow = h('div', { class: 'btn-row' }, `<button class="btn sm" data-a="play">▶ 播放</button><button class="btn ghost sm" data-a="pause">暫停</button><button class="btn ghost sm" data-a="reset">重設</button>`);
    const sG = slider('先猜：P 點合成最多會到', -3, 3, 0.5, 0, v => (st.guess === null ? '拖一下來猜' : sgn(v)));
    const read = h('div', { class: 'readout' });
    const story = h('button', { class: 'btn ghost sm' }, '🎬 36 秒分鏡動畫（07B）');
    ctrl.append(sA.el, sB.el, caseRow, playRow, sG.el, read, story);
    extra.innerHTML = `<div class="caption2" hidden></div>
      <div class="scrub"><span class="lbl">時間軸</span><input type="range" min="0" max="17" step="0.1" value="0"><span class="mono tlabel">t = 0.0 s</span><button class="btn sm accent snapbtn">📸 拍下這一刻</button></div>
      <div class="film"><span class="film-empty">拍下的畫面會出現在這裡。試著拍相遇前、完全重疊、通過後三張。</span></div>`;
    const cap = extra.querySelector('.caption2'), scrub = extra.querySelector('.scrub input'), tlabel = extra.querySelector('.tlabel'), film = extra.querySelector('.film');

    const pulse = (x, c, hh) => (Math.abs(x - c) < 10 ? hh * 0.5 * (1 + Math.cos(Math.PI * (x - c) / 10)) : 0);
    const atP = () => pulse(50, 25 + 5 * st.t, st.hA) + pulse(50, 75 - 5 * st.t, st.hB);
    function reset() { st.t = 0; st.playing = false; st.run = null; st.peak = 0; endStory(); draw(); }
    sA.inp.addEventListener('input', () => { st.hA = +sA.inp.value; reset(); log('sim', { sim: 'superposition', act: 'setA', v: st.hA }); });
    sB.inp.addEventListener('input', () => { st.hB = +sB.inp.value; reset(); log('sim', { sim: 'superposition', act: 'setB', v: st.hB }); });
    sG.inp.addEventListener('input', () => { st.guess = +sG.inp.value; sG.upd(); draw(); });
    caseRow.addEventListener('click', e => { const c = e.target.dataset.c; if (!c) return; st.hA = 1; st.hB = c === 'same' ? 1 : -1; sA.set(st.hA); sB.set(st.hB); reset(); log('sim', { sim: 'superposition', act: 'case', v: c }); });
    playRow.addEventListener('click', e => {
      const a = e.target.dataset.a; if (!a) return; endStory();
      if (a === 'play') { if (st.t >= 17) st.t = 0; if (st.t < 0.2) { st.peak = 0; st.run = st.hA * st.hB; } st.playing = true; LP.kick(); }
      if (a === 'pause') st.playing = false;
      if (a === 'reset') { st.hA = 1; st.hB = 1; sA.set(1); sB.set(1); reset(); }
      log('sim', { sim: 'superposition', act: a, t: +st.t.toFixed(2) });
    });
    scrub.addEventListener('input', () => { endStory(); st.playing = false; st.t = +scrub.value; draw(); });
    extra.querySelector('.snapbtn').addEventListener('click', snap);
    story.addEventListener('click', () => {
      if (st.story) { endStory(); return; }
      st.story = { start: performance.now(), saved: [st.hA, st.hB] }; story.textContent = '■ 停止分鏡動畫'; story.classList.add('on'); cap.hidden = false; LP.kick();
      log('sim', { sim: 'superposition', act: 'storyboard' });
    });
    function endStory() {
      if (!st.story) return;
      [st.hA, st.hB] = st.story.saved; sA.set(st.hA); sB.set(st.hB);
      st.story = null; st.t = 0; cap.hidden = true; story.textContent = '🎬 36 秒分鏡動畫（07B）'; story.classList.remove('on'); draw();
    }
    function storyStep(T) {
      const sb = DATA.storyboard; let seg = sb.findIndex(s => T >= s.t[0] && T < s.t[1]); if (seg < 0) seg = 4;
      let t = 0, hA = 1, hB = 1, nums = '', banner = '';
      if (T < 6) t = 5 * T / 6;
      else if (T < 14) { t = 5; nums = T < 7.5 ? 'A ＝ ＋1' : T < 9 ? 'A ＝ ＋1　B ＝ ＋1' : 'A ＋ B ＝ ＋1 ＋ 1 ＝ ＋2'; }
      else if (T < 20) t = 5 + 8 * (T - 14) / 6;
      else if (T < 28) { hB = -1; if (T < 21.5) { t = 0; banner = '新案例：等大反向'; } else if (T < 26) t = 5 * (T - 21.5) / 4.5; else { t = 5; nums = 'A ＋ B ＝ ＋1 − 1 ＝ 0'; } }
      else { hB = -1; t = T < 34 ? 5 + 8 * (T - 28) / 6 : 13; if (T >= 34) banner = '重疊暫時，通過後各自傳播'; }
      return { t, hA, hB, nums, banner, seg };
    }
    // 拍立得快照
    function snap() {
      const t = st.t, v = atP(), tagTxt = t < 3 ? '相遇前' : Math.abs(t - 5) < 0.35 ? '完全重疊' : t > 7 ? '通過後' : '';
      const card = h('button', { class: 'polaroid', type: 'button', style: `--r:${(Math.random() * 6 - 3).toFixed(1)}deg` }, `<canvas width="300" height="168"></canvas><span>t = ${t.toFixed(1)} s｜P ${sgn1(v)}</span>${tagTxt ? `<em>${tagTxt}</em>` : ''}`);
      const c = card.querySelector('canvas').getContext('2d'); c.scale(2, 2); mini(c, 150, 84, t);
      card.addEventListener('click', () => { endStory(); st.playing = false; st.t = t; draw(); });
      film.querySelector('.film-empty')?.remove(); film.prepend(card);
      st.snaps.push(tagTxt); if (film.children.length > 6) film.lastChild.remove();
      if (['相遇前', '完全重疊', '通過後'].every(k => st.snaps.includes(k))) done(2);
      log('sim', { sim: 'superposition', act: 'snapshot', t: +t.toFixed(1), tag: tagTxt });
    }
    function mini(c, w, hh, t) {
      c.fillStyle = C.paper; c.fillRect(0, 0, w, hh);
      const X = x => 6 + x / 100 * (w - 12), Y = v => hh / 2 - v * (hh / 7);
      c.strokeStyle = C.grid; c.beginPath(); c.moveTo(0, Y(0)); c.lineTo(w, Y(0)); c.stroke();
      c.setLineDash([2, 3]); c.beginPath(); c.moveTo(X(50), 0); c.lineTo(X(50), hh); c.stroke(); c.setLineDash([]);
      c.strokeStyle = C.ink; c.lineWidth = 2.4; c.beginPath();
      for (let k = 0; k <= 200; k++) { const x = k / 2, y = Y(pulse(x, 25 + 5 * t, st.hA) + pulse(x, 75 - 5 * t, st.hB)); k ? c.lineTo(X(x), y) : c.moveTo(X(x), y); }
      c.stroke();
    }

    let W = 0, H = 0, ctx;
    function layout() { const r = fit(canvas, window.innerWidth < 640 ? 360 : 400); ctx = r.ctx; W = r.w; H = r.h; draw(); }
    function draw(extraTxt = {}) {
      if (!ctx) return;
      const t = st.t, cA = 25 + 5 * t, cB = 75 - 5 * t;
      ctx.fillStyle = C.paper; ctx.fillRect(0, 0, W, H);
      const padL = 44, padR = 16, pw = W - padL - padR, ph = H / 2 - 56, X = x => padL + (x / 100) * pw;
      [{ y0: 44, label: '① 分波模型　A 實線／B 虛線' }, { y0: H / 2 + 22, label: '② 合成繩形' }].forEach((p, i) => {
        const Y = v => p.y0 + ph / 2 - (v / 3) * (ph / 2);
        ctx.fillStyle = i ? C.van : '#fff'; ctx.strokeStyle = C.ink; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.roundRect ? ctx.roundRect(padL - 6, p.y0 - 4, pw + 12, ph + 8, 12) : ctx.rect(padL - 6, p.y0 - 4, pw + 12, ph + 8); ctx.fill(); ctx.stroke();
        ctx.fillStyle = C.ink; ctx.font = `13px ${FONT}`; ctx.fillText(p.label, padL, p.y0 - 12);
        ctx.font = `11px ${MONO}`; ctx.fillStyle = C.mute;[-3, 0, 3].forEach(v => ctx.fillText(v > 0 ? '+3' : String(v), padL - 30, Y(v) + 4));
        ctx.strokeStyle = 'rgba(30,58,76,.35)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(padL, Y(0)); ctx.lineTo(W - padR, Y(0)); ctx.stroke();
        ctx.setLineDash([3, 4]); ctx.beginPath(); ctx.moveTo(X(50), p.y0); ctx.lineTo(X(50), p.y0 + ph); ctx.stroke(); ctx.setLineDash([]);
        const curve = (f, color, width, dash) => { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.setLineDash(dash || []); ctx.beginPath(); for (let k = 0; k <= 400; k++) { const x = k / 4, yy = Y(f(x)); k ? ctx.lineTo(X(x), yy) : ctx.moveTo(X(x), yy); } ctx.stroke(); ctx.setLineDash([]); };
        if (i === 0) {
          curve(x => pulse(x, cA, st.hA), C.aquaD, 2.4);
          curve(x => pulse(x, cB, st.hB), C.coralD, 2.4, [8, 6]);
          [[cA, st.hA, 'A', C.aqua, 1], [cB, st.hB, 'B', C.coral, -1]].forEach(([c, hh, n, col, dir]) => {
            if (c < -8 || c > 108) return; const yy = Y(hh) + (hh >= 0 ? -16 : 18);
            buddy(ctx, X(c), yy, 10, col, { x: X(c) + dir * 30, y: yy });
            ctx.fillStyle = C.ink; ctx.font = `bold 12px ${MONO}`; if (dir > 0) ctx.fillText(n + ' →', X(c) + 14, yy + 4); else ctx.fillText('← ' + n, X(c) - 42, yy + 4);
          });
        } else {
          if (st.guess !== null) { ctx.strokeStyle = C.mustard; ctx.lineWidth = 2; ctx.setLineDash([6, 5]); ctx.beginPath(); ctx.moveTo(X(36), Y(st.guess)); ctx.lineTo(X(64), Y(st.guess)); ctx.stroke(); ctx.setLineDash([]); ctx.fillStyle = C.mustard; ctx.font = `12px ${FONT}`; ctx.fillText('我的猜測', X(64) + 6, Y(st.guess) + 4); }
          curve(x => pulse(x, cA, st.hA) + pulse(x, cB, st.hB), C.ink, 4);
          const v = pulse(50, cA, st.hA) + pulse(50, cB, st.hB); ctx.fillStyle = C.coral; ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(X(50), Y(v), 6, 0, 7); ctx.fill(); ctx.stroke();
          chip(ctx, X(50), p.y0 + ph - 10, 'P');
        }
      });
      ctx.fillStyle = C.mute; ctx.font = `11px ${MONO}`;[0, 25, 50, 75, 100].forEach(v => ctx.fillText(v, X(v) - 6, H - 6));
      const a = pulse(50, cA, st.hA), b = pulse(50, cB, st.hB);
      let cmp = '';
      if (st.guess !== null && st.run !== null && st.t > 5.4) cmp = `<div class="hit">你猜 <b>${sgn(st.guess)}</b>，實際最多 <b>${sgn1(st.peak)}</b> ${Math.abs(st.guess - st.peak) < 0.3 ? '🎯' : ''}</div>`;
      read.innerHTML = `<div>t = <b>${t.toFixed(1)}</b> s・${st.playing || st.story ? '播放中' : '暫停中'}</div><div>P 點：A <b>${sgn1(a)}</b>　B <b>${sgn1(b)}</b></div><div>合成 <b>${sgn1(a + b)}</b>（相對單位）</div>${cmp}`;
      scrub.value = t; tlabel.textContent = `t = ${t.toFixed(1)} s`;
      if (extraTxt.nums) { ctx.font = `20px ${ROUND}`; const tw = ctx.measureText(extraTxt.nums).width; const x0 = Math.min(W - tw - 30, X(50) + 16); ctx.fillStyle = C.sun; ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x0 - 10, H / 2 - 16, tw + 20, 32, 16) : ctx.rect(x0 - 10, H / 2 - 16, tw + 20, 32); ctx.fill(); ctx.stroke(); ctx.fillStyle = C.ink; ctx.fillText(extraTxt.nums, x0, H / 2 + 7); }
      if (extraTxt.banner) chip(ctx, W / 2, 18, extraTxt.banner, C.coral, '#fff');
    }
    const LP = loop(root, dt => {
      if (st.story) {
        const T = (performance.now() - st.story.start) / 1000; if (T >= 36) { endStory(); return; }
        const s = storyStep(T); st.t = s.t; st.hA = s.hA; st.hB = s.hB; cap.textContent = `${DATA.storyboard[s.seg].id}｜${DATA.storyboard[s.seg].say}`; draw(s); return;
      }
      if (st.playing) {
        st.t += dt; const v = atP(); if (Math.abs(v) > Math.abs(st.peak)) st.peak = v;
        if (st.t >= 12 && st.run !== null) { if (st.run > 0) done(0); if (st.run < 0) done(1); }
        if (st.t >= 17) { st.t = 17; st.playing = false; }
        draw();
      }
    });
    onResize(root, layout); layout();
  };

  /* =========================================================
     SIM 02 水波槽＋浮標
     ========================================================= */
  S.ripple = function (mount) {
    const L = shell('SIM 02', '水波槽：丟浮標找腹線與節線', {
      key: 'rip', corner: '俯視・兩個同步波源',
      tags: '<span class="tag analog">水波類比</span><span class="tag model">模型・非實拍</span>',
      missions: ['放一個幾乎不動的浮標（振幅 < 0.3）', '放一個起伏最大的浮標（振幅 > 1.7）', '切到「振幅分布」，對照你的浮標'],
      foot: '水波是類比；光學觀察才是光的證據。腹線／節線須依一段時間的起伏判讀，不能只看單張畫面的顏色。'
    });
    const { root, canvas, ctrl, done } = L; mount.appendChild(root);
    const st = { d: 3, lam: 48, t: 0, playing: true, view: 'inst', buoys: [] };
    const views = h('div', { class: 'seg' }, `<button data-v="inst" class="on">即時水面</button><button data-v="amp">振幅分布</button>`);
    const sD = slider('波源距離', 1.5, 5, 0.5, 3, v => v + ' λ');
    const sL = slider('波長', 34, 70, 2, 48, v => (v < 42 ? '短' : v > 56 ? '長' : '中'));
    const btns = h('div', { class: 'btn-row' }, `<button class="btn sm" data-a="toggle">暫停</button><button class="btn ghost sm" data-a="lines">畫出腹線／節線</button><button class="btn ghost sm" data-a="clear">收回浮標</button>`);
    const read = h('div', { class: 'readout' });
    const tip = h('div', { class: 'tip' }, '👆 點水面丟浮標（最多 3 個）。A、B 是老師放好的浮標。');
    ctrl.append(views, sD.el, sL.el, btns, tip, read);
    let showLines = false;
    views.addEventListener('click', e => {
      const v = e.target.dataset.v; if (!v) return; st.view = v; views.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
      if (v === 'amp' && st.buoys.length) done(2); log('sim', { sim: 'ripple', act: 'view', v });
    });
    btns.addEventListener('click', e => {
      const a = e.target.dataset.a; if (!a) return;
      if (a === 'toggle') { st.playing = !st.playing; e.target.textContent = st.playing ? '暫停' : '播放'; LP.kick(); }
      if (a === 'lines') { showLines = !showLines; e.target.classList.toggle('on', showLines); }
      if (a === 'clear') st.buoys = [];
      log('sim', { sim: 'ripple', act: a });
    });
    sD.inp.addEventListener('input', () => { st.d = +sD.inp.value; geom(); });
    sL.inp.addEventListener('input', () => { st.lam = +sL.inp.value; geom(); });
    const BC = ['#ae8300', '#7c5cff', '#1e3a4c'];
    let W, H, ctx, FH, off, octx, img, gw, gh, cell = 4, r1, r2, S1, S2, A, B, hist = {};
    function layout() { const r = fit(canvas, window.innerWidth < 640 ? 420 : 480); ctx = r.ctx; W = r.w; H = r.h; FH = H - 100; geom(); }
    function geom() {
      if (!W) return;
      gw = Math.ceil(W / cell); gh = Math.ceil(FH / cell);
      off = off || document.createElement('canvas'); off.width = gw; off.height = gh; octx = off.getContext('2d'); img = octx.createImageData(gw, gh);
      const sep = st.d * st.lam; S1 = { x: W / 2 - sep / 2, y: 34 }; S2 = { x: W / 2 + sep / 2, y: 34 };
      r1 = new Float32Array(gw * gh); r2 = new Float32Array(gw * gh);
      for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) { const x = i * cell + cell / 2, y = j * cell + cell / 2, q = j * gw + i; r1[q] = Math.hypot(x - S1.x, y - S1.y); r2[q] = Math.hypot(x - S2.x, y - S2.y); }
      const yRow = FH * 0.74; A = { x: W / 2, y: yRow, n: 'A', col: C.coral, fixed: 1 };
      let bx = W / 2; for (let x = W / 2; x < W - 10; x += 0.5) { const dr = Math.abs(Math.hypot(x - S1.x, yRow - S1.y) - Math.hypot(x - S2.x, yRow - S2.y)); if (dr >= st.lam / 2) { bx = x; break; } }
      B = { x: bx, y: yRow, n: 'B', col: C.aqua, fixed: 1 }; hist = {};
    }
    const k = () => (2 * Math.PI) / st.lam, w = 2 * Math.PI * 0.9;
    const disp = p => Math.cos(k() * Math.hypot(p.x - S1.x, p.y - S1.y) - w * st.t) + Math.cos(k() * Math.hypot(p.x - S2.x, p.y - S2.y) - w * st.t);
    const ampAt = p => Math.abs(2 * Math.cos(k() * (Math.hypot(p.x - S1.x, p.y - S1.y) - Math.hypot(p.x - S2.x, p.y - S2.y)) / 2));
    canvas.addEventListener('click', e => {
      const r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; if (y > FH - 6 || y < 56) return;
      const n = ['①', '②', '③'][st.buoys.length % 3]; const b = { x, y, n, col: BC[st.buoys.length % 3] };
      if (st.buoys.length >= 3) st.buoys.shift(); st.buoys.push(b); hist[b.n] = [];
      const amp = ampAt(b); if (amp < 0.3) done(0); if (amp > 1.7) done(1); if (st.view === 'amp') done(2);
      log('sim', { sim: 'ripple', act: 'buoy', amp: +amp.toFixed(2) }); LP.kick();
    });
    const WAT = [[30, 90, 110], [29, 158, 166], [54, 201, 209], [163, 219, 207], [248, 232, 203]];
    const AMP = [[30, 58, 76], [74, 104, 118], [244, 186, 165], [240, 145, 126], [226, 102, 79]];
    function draw() {
      if (!ctx) return;
      const kk = k(), ph = w * st.t, d = img.data, pal = st.view === 'inst' ? WAT : AMP;
      for (let q = 0; q < r1.length; q++) {
        const v = st.view === 'inst' ? (Math.cos(kk * r1[q] - ph) + Math.cos(kk * r2[q] - ph)) / 4 + 0.5 : Math.abs(Math.cos(kk * (r1[q] - r2[q]) / 2));
        const c = pal[Math.min(4, Math.floor(v * 5))], o = q * 4; d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255;
      }
      octx.putImageData(img, 0, 0); ctx.imageSmoothingEnabled = false; ctx.drawImage(off, 0, 0, gw * cell, gh * cell);
      if (showLines) {
        const sep = st.d * st.lam;
        for (let m = -Math.floor(st.d * 2); m <= Math.floor(st.d * 2); m++) {
          const dr = m * st.lam / 2; if (Math.abs(dr) >= sep) continue; const node = m % 2 !== 0;
          ctx.strokeStyle = node ? C.coralD : '#fff'; ctx.lineWidth = 2.5; ctx.setLineDash(node ? [6, 6] : []); ctx.beginPath(); let on = false;
          for (let y = S1.y + 2; y < FH; y += 4) {
            let lo = -W, hi = 2 * W; const f = x => Math.hypot(x - S1.x, y - S1.y) - Math.hypot(x - S2.x, y - S2.y) - dr;
            for (let it = 0; it < 30; it++) { const mid = (lo + hi) / 2; f(mid) > 0 ? (hi = mid) : (lo = mid); }
            const x = (lo + hi) / 2; if (x < 0 || x > W) { on = false; continue; } on ? ctx.lineTo(x, y) : ctx.moveTo(x, y); on = true;
          }
          ctx.stroke(); ctx.setLineDash([]);
        }
      }
      const pts = [A, B, ...st.buoys];
      const lookAt = st.buoys[st.buoys.length - 1] || A;
      buddy(ctx, S1.x, S1.y, 14, C.aqua, lookAt); buddy(ctx, S2.x, S2.y, 14, C.coral, lookAt);
      pts.forEach(p => {
        const v = disp(p), r = 9 + 2.2 * v;
        ctx.fillStyle = 'rgba(30,58,76,.25)'; ctx.beginPath(); ctx.ellipse(p.x + 2, p.y + 4 + Math.max(0, -v) * 2, 11, 5, 0, 0, 7); ctx.fill();
        ctx.fillStyle = p.col; ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p.x, p.y - v * 2, Math.max(5, r), 0, 7); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(p.x - r * 0.35, p.y - v * 2 - r * 0.35, Math.max(1.5, r * 0.25), 0, 7); ctx.fill();
        chip(ctx, p.x, p.y + 22, p.n, '#fff');
      });
      // trace strip
      const ty = FH, th = H - FH;
      ctx.fillStyle = C.paper; ctx.fillRect(0, ty, W, th); ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, ty); ctx.lineTo(W, ty); ctx.stroke();
      ctx.fillStyle = C.ink; ctx.font = `12px ${FONT}`; ctx.fillText('浮標上下起伏紀錄（最近約 3 個週期）', 10, ty + 16);
      const mid = ty + th / 2 + 8; ctx.strokeStyle = C.grid; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, mid); ctx.lineTo(W, mid); ctx.stroke();
      pts.forEach(p => { const arr = hist[p.n]; if (!arr || !arr.length) return; ctx.strokeStyle = p.col === C.aqua ? C.aquaD : p.col === C.coral ? C.coralD : p.col; ctx.lineWidth = 2.2; ctx.beginPath(); arr.forEach((v, i) => { const x = W - (arr.length - i) * (W / 200), y = mid - v * (th / 2 - 16) / 2; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.stroke(); });
      read.innerHTML = pts.map(p => `<div><span class="dot" style="background:${p.col}"></span>${p.n} 振幅 ≈ <b>${ampAt(p).toFixed(2)}</b>　此刻 <b>${sgn1(disp(p))}</b>${ampAt(p) < 0.3 ? '　😴 幾乎不動' : ampAt(p) > 1.7 ? '　🌊 起伏最大' : ''}</div>`).join('') + '<div class="muted-s">單一波源振幅 = 1（相對單位）</div>';
    }
    let acc = 0;
    const LP = loop(root, dt => {
      if (st.playing) { st.t += dt; acc += dt; if (acc > 1 / 60) { acc = 0;[A, B, ...st.buoys].forEach(p => { const a = (hist[p.n] = hist[p.n] || []); a.push(disp(p)); if (a.length > 200) a.shift(); }); } }
      draw();
    });
    onResize(root, layout); layout();
  };

  /* =========================================================
     SIM 03 暗房：雙狹縫（08 M02）
     ========================================================= */
  S.doubleslit = function (mount, opts = {}) {
    const L = shell('SIM 03', 'M02 暗房：雙狹縫次波模型', {
      key: 'ds', dark: true, corner: '暗房・兩個相干次波源',
      missions: ['把觀察點拖到亮紋，看兩個步調錶', '再拖到暗紋，比較步調錶', '曝光底片，看條紋慢慢出現'],
      foot: '模型呈現波面與疊加，不是可見光路。底片累積的是一段時間的光強，眼睛看到的也是時間平均。'
    });
    const { root, canvas, ctrl, done } = L; mount.appendChild(root);
    const st = { nm: 633, d: 70, t: 12, playing: true, obs: null, sel: opts.sel || null, exp: null, expT: 0, exposing: false, user: false };
    const sN = slider('波長', 420, 680, 10, 633, v => v + ' nm');
    const sD = slider('縫距', 40, 120, 5, 70, v => (v < 65 ? '較窄' : v > 90 ? '較寬' : '中等'));
    const btns = h('div', { class: 'btn-row' }, `<button class="btn sm" data-a="play">▶ 播放</button><button class="btn ghost sm" data-a="pause">暫停</button><button class="btn ghost sm" data-a="reset">重置</button>`);
    const pick = h('div', { class: 'grp' }, `<div class="lbl"><span>比較位置（也可以直接拖屏幕上的觀察點）</span></div><div class="seg"><button data-p="B">B 點（亮紋）</button><button data-p="D">D 點（暗紋）</button></div>`);
    const dials = h('canvas', { class: 'dials' });
    const read = h('div', { class: 'readout' });
    const expBtn = h('button', { class: 'btn sm accent' }, '📷 曝光底片 6 秒');
    ctrl.append(sN.el, sD.el, btns, pick, dials, read, expBtn);
    function setSel(p) { st.sel = p || null; pick.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.p === st.sel)); if (p && Bp) { st.obs = (p === 'B' ? Bp : Dp).y; st.user = true; check(); } draw(); }
    pick.addEventListener('click', e => { const p = e.target.dataset.p; if (!p) return; setSel(p); log('sim', { sim: 'doubleslit', act: 'select', v: p }); opts.onSelect && opts.onSelect(p); });
    btns.addEventListener('click', e => {
      const a = e.target.dataset.a; if (!a) return;
      if (a === 'play') { st.playing = true; LP.kick(); } if (a === 'pause') st.playing = false;
      if (a === 'reset') { st.t = 0; st.nm = 633; st.d = 70; sN.set(633); sD.set(70); st.exp = null; geom(); st.playing = true; LP.kick(); }
      log('sim', { sim: 'doubleslit', act: a });
    });
    expBtn.addEventListener('click', () => { st.exp = new Float32Array(Math.ceil(H)); st.expT = 0; st.exposing = true; st.playing = true; expBtn.disabled = true; LP.kick(); log('sim', { sim: 'doubleslit', act: 'expose' }); });
    sN.inp.addEventListener('input', () => { st.nm = +sN.inp.value; st.exp = null; geom(); log('sim', { sim: 'doubleslit', act: 'wavelength', v: st.nm }); });
    sD.inp.addEventListener('input', () => { st.d = +sD.inp.value; st.exp = null; geom(); log('sim', { sim: 'doubleslit', act: 'slitsep', v: st.d }); });

    let W, H, ctx, off, octx, img, gw, gh, cell = 3, r1, r2, bx, scrX, S1, S2, Bp, Dp, lamPx, col, dctx;
    function layout() { const r = fit(canvas, window.innerWidth < 640 ? 400 : 450); ctx = r.ctx; W = r.w; H = r.h; const d = fit(dials, 128); dctx = d; geom(); }
    function geom() {
      if (!W) return;
      bx = Math.round(W * 0.17); scrX = Math.round(W * 0.7);
      lamPx = 11 + (st.nm - 420) / 260 * 12; col = wl2rgb(st.nm);
      S1 = { x: bx, y: H / 2 - st.d / 2 }; S2 = { x: bx, y: H / 2 + st.d / 2 };
      gw = Math.ceil((scrX - bx) / cell); gh = Math.ceil(H / cell);
      off = off || document.createElement('canvas'); off.width = gw; off.height = gh; octx = off.getContext('2d'); img = octx.createImageData(gw, gh);
      r1 = new Float32Array(gw * gh); r2 = new Float32Array(gw * gh);
      for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) { const x = bx + i * cell, y = j * cell, q = j * gw + i; r1[q] = Math.hypot(x - S1.x, y - S1.y); r2[q] = Math.hypot(x - S2.x, y - S2.y); }
      const find = target => { for (let y = H / 2; y > 10; y -= 0.25) { if (Math.abs(dr(y)) >= target) return y; } return 20; };
      Bp = { y: find(lamPx) }; Dp = { y: H / 2 + (H / 2 - find(lamPx / 2)) };
      if (st.sel) st.obs = (st.sel === 'B' ? Bp : Dp).y;
      draw();
    }
    const dr = y => Math.hypot(scrX - S1.x, y - S1.y) - Math.hypot(scrX - S2.x, y - S2.y);
    const kk = () => 2 * Math.PI / lamPx, w = 2 * Math.PI * 0.8;
    const Iavg = y => Math.pow(Math.cos(kk() * dr(y) / 2), 2);
    function check() { if (!st.user || st.obs == null) return; const I = Iavg(st.obs); if (I > 0.92) done(0); if (I < 0.06) done(1); }
    // drag observation point on screen
    let dragging = false;
    const setObs = e => { const r = canvas.getBoundingClientRect(); st.obs = clamp(e.clientY - r.top, 8, H - 8); st.user = true; st.sel = null; pick.querySelectorAll('button').forEach(b => b.classList.remove('on')); check(); draw(); };
    canvas.addEventListener('pointerdown', e => { const r = canvas.getBoundingClientRect(); if (e.clientX - r.left < scrX - 30) return; dragging = true; canvas.setPointerCapture(e.pointerId); setObs(e); });
    canvas.addEventListener('pointermove', e => { if (dragging) setObs(e); });
    canvas.addEventListener('pointerup', () => { if (dragging) { dragging = false; log('sim', { sim: 'doubleslit', act: 'drag-obs', I: +Iavg(st.obs).toFixed(2) }); } });
    function draw() {
      if (!ctx || !img) return;
      const k = kk(), ph = w * st.t, d = img.data, [cr, cg, cb] = col;
      ctx.fillStyle = '#0f1d26'; ctx.fillRect(0, 0, W, H);
      for (let q = 0; q < r1.length; q++) {
        const e1 = r1[q] < st.t * 60 ? 1 : 0, e2 = r2[q] < st.t * 60 ? 1 : 0;
        const v = (e1 * Math.cos(k * r1[q] - ph) + e2 * Math.cos(k * r2[q] - ph)) / 2, s = Math.max(0, v) * 0.95 + Math.max(0, -v) * 0.08, o = q * 4;
        d[o] = 15 + 240 * s * cr; d[o + 1] = 29 + 226 * s * cg; d[o + 2] = 38 + 217 * s * cb; d[o + 3] = 255;
      }
      octx.putImageData(img, 0, 0); ctx.imageSmoothingEnabled = true; ctx.drawImage(off, bx, 0, gw * cell, gh * cell);
      for (let x = (ph / k) % lamPx; x < bx; x += lamPx) { ctx.strokeStyle = css(col, 0.6); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, 24); ctx.lineTo(x, H - 24); ctx.stroke(); }
      ctx.fillStyle = C.van; ctx.strokeStyle = C.ink;
      [[0, S1.y - 4], [S1.y + 4, S2.y - 4], [S2.y + 4, H]].forEach(([a, b]) => { ctx.fillRect(bx - 4, a, 8, b - a); });
      buddy(ctx, bx - 22, S1.y, 9, C.aqua, st.obs != null ? { x: scrX, y: st.obs } : null); buddy(ctx, bx - 22, S2.y, 9, C.coral, st.obs != null ? { x: scrX, y: st.obs } : null);
      // screen: instantaneous strip + exposed plate + curve
      const sx1 = scrX, sx2 = scrX + 16, sx3 = scrX + 40;
      ctx.fillStyle = '#081218'; ctx.fillRect(scrX - 2, 0, W - scrX + 2, H);
      let mx = 0; if (st.exp) for (let y = 0; y < st.exp.length; y++) mx = Math.max(mx, st.exp[y]);
      for (let y = 0; y < H; y++) {
        const a1 = Math.hypot(scrX - S1.x, y - S1.y), a2 = Math.hypot(scrX - S2.x, y - S2.y), e = Math.cos(k * a1 - ph) + Math.cos(k * a2 - ph), inst = e * e / 4;
        ctx.fillStyle = css(col, inst); ctx.fillRect(sx1, y, 10, 1);
        if (st.exp && mx > 0) { ctx.fillStyle = css(col, st.exp[y] / mx); ctx.fillRect(sx2, y, 18, 1); }
        if (st.exp && !st.exposing && mx > 0) { ctx.fillStyle = css(col, 0.95); ctx.fillRect(sx3 + 4 + (st.exp[y] / mx) * (W - sx3 - 14), y, 2, 1); }
      }
      ctx.fillStyle = '#a9c3c9'; ctx.font = `11px ${FONT}`; ctx.fillText('瞬間', sx1 - 4, 14); if (st.exp) ctx.fillText('底片', sx2, 30);
      if (!st.exp) { ctx.save(); ctx.translate(sx2 + 14, H / 2); ctx.rotate(-Math.PI / 2); ctx.fillText('按「曝光底片」', -40, 4); ctx.restore(); }
      if (st.exp && !st.exposing) ctx.fillText('光強（時間平均）', sx3 + 6, H - 8);
      if (st.exposing) { ctx.fillStyle = C.sun; ctx.fillRect(scrX, H - 6, (W - scrX) * st.expT / 6, 6); }
      // B / D markers + observation point
      [['B', Bp.y], ['D', Dp.y]].forEach(([n, y]) => { ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.font = `bold 13px ${MONO}`; ctx.fillText(n, scrX - 18, y + 5); });
      if (st.obs != null) {
        ctx.setLineDash([6, 5]); ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 1.5;
        [S1, S2].forEach(s => { ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(scrX, st.obs); ctx.stroke(); }); ctx.setLineDash([]);
        ctx.fillStyle = C.sun; ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(scrX - 4, st.obs); ctx.lineTo(scrX - 18, st.obs - 9); ctx.lineTo(scrX - 18, st.obs + 9); ctx.closePath(); ctx.fill(); ctx.stroke();
      } else { ctx.fillStyle = '#a9c3c9'; ctx.font = `12px ${FONT}`; ctx.fillText('↕ 拖曳屏幕', scrX - 76, H / 2 + 4); }
      drawDials(k, ph);
    }
    function drawDials(k, ph) {
      if (!dctx) return; const c = dctx.ctx, Wd = dctx.w, Hd = dctx.h;
      c.fillStyle = '#fff'; c.fillRect(0, 0, Wd, Hd);
      if (st.obs == null) { c.fillStyle = C.mute; c.font = `13px ${FONT}`; c.textAlign = 'center'; c.fillText('選 B／D 或拖曳屏幕上的觀察點，', Wd / 2, Hd / 2 - 6); c.fillText('就能看到兩路波的「步調錶」', Wd / 2, Hd / 2 + 14); c.textAlign = 'left'; read.innerHTML = '<div>步調錶：指針轉到哪裡，代表那一路波振動到哪個階段。</div>'; return; }
      const a1 = Math.hypot(scrX - S1.x, st.obs - S1.y), a2 = Math.hypot(scrX - S2.x, st.obs - S2.y);
      const p1 = k * a1 - ph, p2 = k * a2 - ph, R = Math.min(34, Hd / 2 - 18);
      [[p1, C.aqua, 'S₁ 來的波', Wd * 0.2], [p2, C.coral, 'S₂ 來的波', Wd * 0.5]].forEach(([p, color, lb, cx]) => {
        const cy = Hd / 2 - 6; c.fillStyle = C.paper; c.strokeStyle = C.ink; c.lineWidth = 2; c.beginPath(); c.arc(cx, cy, R, 0, 7); c.fill(); c.stroke();
        for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; c.beginPath(); c.moveTo(cx + Math.cos(a) * R * 0.82, cy + Math.sin(a) * R * 0.82); c.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); c.lineWidth = 1; c.stroke(); }
        c.strokeStyle = color; c.lineWidth = 4; c.lineCap = 'round'; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(-p) * R * 0.78, cy + Math.sin(-p) * R * 0.78); c.stroke();
        c.fillStyle = C.ink; c.beginPath(); c.arc(cx, cy, 4, 0, 7); c.fill();
        c.font = `12px ${FONT}`; c.textAlign = 'center'; c.fillText(lb, cx, Hd - 6); c.textAlign = 'left';
      });
      const e = Math.cos(p1) + Math.cos(p2), bxx = Wd * 0.8, cy = Hd / 2 - 6, bh = (Hd / 2 - 18);
      c.fillStyle = C.paper; c.strokeStyle = C.ink; c.lineWidth = 2; c.fillRect(bxx - 12, cy - bh, 24, bh * 2); c.strokeRect(bxx - 12, cy - bh, 24, bh * 2);
      c.fillStyle = C.sun; c.fillRect(bxx - 10, cy, 20, -e / 2 * bh); c.strokeStyle = C.ink; c.beginPath(); c.moveTo(bxx - 14, cy); c.lineTo(bxx + 14, cy); c.stroke();
      c.fillStyle = C.ink; c.font = `12px ${FONT}`; c.textAlign = 'center'; c.fillText('合成', bxx, Hd - 6); c.textAlign = 'left';
      read.innerHTML = `<div>兩路長度差 ≈ <b>${Math.abs(dr(st.obs) / lamPx).toFixed(2)}</b> 個波長</div><div class="muted-s">理想模型：同偏振、相干單色光，觀察處等振幅。</div>`;
    }
    const LP = loop(root, dt => {
      if (st.playing) st.t += dt;
      if (st.exposing && st.exp) {
        const k = kk(), ph = w * st.t;
        for (let y = 0; y < st.exp.length; y++) { const e = Math.cos(k * Math.hypot(scrX - S1.x, y - S1.y) - ph) + Math.cos(k * Math.hypot(scrX - S2.x, y - S2.y) - ph); st.exp[y] += e * e * dt; }
        st.expT += dt; if (st.expT >= 6) { st.exposing = false; expBtn.disabled = false; expBtn.textContent = '📷 再曝光一次'; done(2); }
      }
      draw();
    });
    onResize(root, layout); layout(); setSel(st.sel);
    return { setSel };
  };

  /* =========================================================
     SIM 04 單縫 vs 雙縫：拉縫、看次波
     ========================================================= */
  S.slits = function (mount) {
    const L = shell('SIM 04', '拉一拉狹縫：單縫與雙縫', {
      key: 'sl', corner: '遠場・均勻單色照明',
      missions: ['拖動縫的邊緣，把單縫變窄（≤ 35 μm）', '再把單縫拉寬（≥ 90 μm），比較中央亮紋', '切到「並列比較」，找出共同原理'],
      foot: '理想圖樣（遠場、均勻單色照明），不得取代實拍；「縫越窄、展開越明顯」限本教材尺度。'
    });
    const { root, canvas, ctrl, done } = L; mount.appendChild(root);
    const st = { mode: 'single', a: 50, nm: 640, t: 0, narrowed: false };
    const seg = h('div', { class: 'seg' }, `<button data-m="single" class="on">單狹縫</button><button data-m="double">雙狹縫</button><button data-m="both">並列比較</button>`);
    const sA = slider('單狹縫縫寬', 25, 100, 5, 50, v => v + ' μm');
    const sN = slider('波長', 420, 680, 10, 640, v => v + ' nm');
    const tip = h('div', { class: 'tip' }, '✋ 也可以直接拖曳左邊單縫的上下邊緣。黃點是次波源，每個都在發出小波。');
    const read = h('div', { class: 'readout' });
    ctrl.append(seg, sA.el, sN.el, tip, read);
    const setA = v => { st.a = clamp(Math.round(v / 5) * 5, 25, 100); sA.set(st.a); if (st.a <= 35) { st.narrowed = true; done(0); } if (st.a >= 90 && st.narrowed) done(1); };
    seg.addEventListener('click', e => { const m = e.target.dataset.m; if (!m) return; st.mode = m; seg.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.m === m)); if (m === 'both') done(2); log('sim', { sim: 'slits', act: 'mode', v: m }); });
    sA.inp.addEventListener('input', () => { setA(+sA.inp.value); log('sim', { sim: 'slits', act: 'width', v: st.a }); });
    sN.inp.addEventListener('input', () => { st.nm = +sN.inp.value; });
    let W, H, ctx, rows = [];
    function layout() { const r = fit(canvas, window.innerWidth < 640 ? 440 : 460); ctx = r.ctx; W = r.w; H = r.h; }
    const sinc2 = b => (Math.abs(b) < 1e-6 ? 1 : Math.pow(Math.sin(b) / b, 2));
    const I = (mode, x) => { const lam = st.nm * 1e-6, th = x / 1000; if (mode === 'single') return sinc2(Math.PI * st.a * 1e-3 * th / lam); return Math.pow(Math.cos(Math.PI * 0.25 * th / lam), 2) * sinc2(Math.PI * 0.04 * th / lam); };
    let drag = null;
    canvas.addEventListener('pointerdown', e => { const r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; const row = rows.find(o => o.mode === 'single' && x < o.left && y > o.y0 && y < o.y0 + o.hh); if (row) { drag = row; canvas.setPointerCapture(e.pointerId); } });
    canvas.addEventListener('pointermove', e => { if (!drag) return; const r = canvas.getBoundingClientRect(), y = e.clientY - r.top; setA((Math.abs(y - drag.cy) * 2 - 14) / 0.7); });
    canvas.addEventListener('pointerup', () => { if (drag) { drag = null; log('sim', { sim: 'slits', act: 'drag-width', v: st.a }); } });
    function row(mode, y0, hh, label) {
      const col = wl2rgb(st.nm), left = Math.min(220, W * 0.34), pw = W - left - 18, cx = left * 0.3, cy = y0 + hh / 2;
      ctx.fillStyle = '#fff'; ctx.strokeStyle = C.ink; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(8, y0 + 4, left - 16, hh - 8, 14) : ctx.rect(8, y0 + 4, left - 16, hh - 8); ctx.fill(); ctx.stroke();
      chip(ctx, 50, y0 + 20, label, mode === 'single' ? C.sun : C.mint);
      const srcs = [];
      ctx.save(); ctx.beginPath(); ctx.rect(9, y0 + 5, left - 18, hh - 10); ctx.clip();
      if (mode === 'single') {
        const sw = 14 + st.a * 0.7; ctx.fillStyle = C.ink;
        ctx.fillRect(cx - 4, y0 + 34, 8, cy - sw / 2 - y0 - 34); ctx.fillRect(cx - 4, cy + sw / 2, 8, y0 + hh - 10 - cy - sw / 2);
        [cy - sw / 2, cy + sw / 2].forEach(yy => { ctx.fillStyle = C.coral; ctx.beginPath(); ctx.arc(cx, yy, 6, 0, 7); ctx.fill(); ctx.lineWidth = 2; ctx.stroke(); });
        for (let i = 0; i < 7; i++) srcs.push(cy - sw / 2 + 5 + i * (sw - 10) / 6);
      } else {
        const gap = 34; ctx.fillStyle = C.ink;
        ctx.fillRect(cx - 4, y0 + 34, 8, cy - gap / 2 - 5 - y0 - 34); ctx.fillRect(cx - 4, cy - gap / 2 + 5, 8, gap - 10); ctx.fillRect(cx - 4, cy + gap / 2 + 5, 8, y0 + hh - 10 - cy - gap / 2 - 5);
        srcs.push(cy - gap / 2, cy + gap / 2);
      }
      srcs.forEach(yy => { for (let k = 0; k < 4; k++) { const R = (st.t * 34 + k * 22) % 88; ctx.strokeStyle = css(col, (1 - R / 88) * 0.8); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(cx + 4, yy, R, -Math.PI / 2, Math.PI / 2); ctx.stroke(); } });
      srcs.forEach(yy => { ctx.fillStyle = C.sun; ctx.strokeStyle = C.ink; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(cx + 4, yy, 3.4, 0, 7); ctx.fill(); ctx.stroke(); });
      ctx.restore();
      ctx.fillStyle = C.ink; ctx.font = `11px ${FONT}`; ctx.fillText(mode === 'single' ? `連續的次波源（${st.a} μm）` : '兩個分立次波源', 16, y0 + hh - 14);
      // screen strip (dark) + curve
      const sy = y0 + 10, sh = hh * 0.34;
      ctx.fillStyle = '#0f1d26'; ctx.fillRect(left, sy, pw, sh);
      for (let px = 0; px < pw; px++) { const x = px / pw * 80 - 40; ctx.fillStyle = css(col, Math.pow(I(mode, x), 0.7)); ctx.fillRect(left + px, sy, 1, sh); }
      ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.strokeRect(left, sy, pw, sh);
      const gy = sy + sh + 12, gh2 = hh - sh - 36;
      ctx.fillStyle = css(col, 0.28); ctx.beginPath(); ctx.moveTo(left, gy + gh2);
      for (let px = 0; px <= pw; px++) ctx.lineTo(left + px, gy + gh2 - I(mode, px / pw * 80 - 40) * gh2); ctx.lineTo(left + pw, gy + gh2); ctx.fill();
      ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.beginPath(); for (let px = 0; px <= pw; px++) { const yy = gy + gh2 - I(mode, px / pw * 80 - 40) * gh2; px ? ctx.lineTo(left + px, yy) : ctx.moveTo(left + px, yy); } ctx.stroke();
      ctx.strokeStyle = C.grid; ctx.beginPath(); ctx.moveTo(left, gy + gh2); ctx.lineTo(left + pw, gy + gh2); ctx.stroke();
      chip(ctx, left + pw / 2, gy + gh2 + 12, '中央');
      rows.push({ mode, y0, hh, left, cy });
    }
    function draw() {
      if (!ctx) return; rows = [];
      ctx.fillStyle = C.paper; ctx.fillRect(0, 0, W, H);
      if (st.mode === 'both') { row('single', 4, H / 2 - 6, '單狹縫'); row('double', H / 2 + 2, H / 2 - 6, '雙狹縫'); }
      else row(st.mode, 6, H - 12, st.mode === 'single' ? '單狹縫' : '雙狹縫');
      const zero = st.nm * 1e-6 / (st.a * 1e-3) * 1000;
      read.innerHTML = st.mode === 'double'
        ? '<div>雙狹縫：中央附近<b>明暗交替</b>、間距近似相等。</div><div class="muted-s">外層亮度起伏來自每條縫本身的繞射。</div>'
        : `<div>單狹縫：中央亮紋<b>較寬較亮</b>，兩側較窄、漸弱。</div><div>中央亮紋半寬 ≈ <b>${zero.toFixed(1)}</b> mm <span class="muted-s">（屏距 1 m，延伸）</span></div>`;
    }
    loop(root, dt => { st.t += dt; draw(); });
    onResize(root, () => { layout(); draw(); }); layout(); draw();
  };

  /* =========================================================
     SIM 05 吹泡泡：薄膜干涉
     ========================================================= */
  S.thinfilm = function (mount) {
    const L = shell('SIM 05', '吹泡泡：會流動的薄膜色彩', {
      key: 'tf', corner: '肥皂膜 n ≈ 1.33・近垂直入射',
      missions: ['吹一個泡泡，看色帶往下流', '等到泡泡頂端變暗（膜極薄）', '點泡泡上一點，看那裡的兩路反射光'],
      foot: '定性模型：色彩計算包含反射相位改變；膜厚數值為延伸參考，本單元不要求膜厚或顏色計算。'
    });
    const { root, canvas, ctrl, done } = L; mount.appendChild(root);
    const st = { mode: 'bubble', age: 0, popped: 0, probe: null, d: 300, light: 'white', nm: 550, t: 0 };
    const seg = h('div', { class: 'seg' }, `<button data-m="bubble" class="on">🫧 泡泡</button><button data-m="section">剖面</button>`);
    const blow = h('button', { class: 'btn sm' }, '🫧 再吹一個');
    const sD = slider('膜厚（剖面）', 0, 900, 10, 300, v => `${v} nm`);
    const lseg = h('div', { class: 'seg' }, `<button data-l="white" class="on">白光</button><button data-l="mono">單色光</button>`);
    const sN = slider('單色光波長', 420, 680, 10, 550, v => v + ' nm');
    const read = h('div', { class: 'readout' });
    ctrl.append(seg, blow, sD.el, lseg, sN.el, read);
    const sync = () => { const b = st.mode === 'bubble'; blow.hidden = !b; sD.el.hidden = b; lseg.hidden = b; sN.el.hidden = b || st.light !== 'mono'; };
    sync();
    seg.addEventListener('click', e => { const m = e.target.dataset.m; if (!m) return; st.mode = m; seg.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.m === m)); sync(); log('sim', { sim: 'thinfilm', act: 'mode', v: m }); });
    lseg.addEventListener('click', e => { const l = e.target.dataset.l; if (!l) return; st.light = l; lseg.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.l === l)); sync(); });
    blow.addEventListener('click', () => { st.age = 0; st.popped = 0; st.probe = null; log('sim', { sim: 'thinfilm', act: 'blow' }); });
    sD.inp.addEventListener('input', () => { st.d = +sD.inp.value; log('sim', { sim: 'thinfilm', act: 'thickness', v: st.d }); });
    sN.inp.addEventListener('input', () => { st.nm = +sN.inp.value; });
    const n = 1.33, R = (d, nm) => Math.pow(Math.sin(2 * Math.PI * n * d / nm), 2);
    function colorAt(d, mono) {
      if (mono) { const c = wl2rgb(st.nm), r = R(d, st.nm); return [c[0] * r, c[1] * r, c[2] * r]; }
      let s = [0, 0, 0], w = [0, 0, 0];
      for (let nm = 390; nm <= 700; nm += 10) { const c = wl2rgb(nm), r = R(d, nm); for (let i = 0; i < 3; i++) { s[i] += c[i] * r; w[i] += c[i]; } }
      return s.map((v, i) => Math.min(1, Math.pow(v / w[i] * 1.25, 0.8)));
    }
    const LUT = []; for (let d = 0; d <= 1400; d += 4) LUT.push(colorAt(d, false).map(v => Math.round(v * 255)));
    const lut = d => LUT[clamp(Math.round(d / 4), 0, LUT.length - 1)];
    const dTop = () => Math.max(0, 700 - st.age * 55), dBot = () => 1250 - st.age * 22;
    const thick = (xN, yN) => { const sw = 38 * Math.sin(xN * 6 + yN * 7 + st.age * 0.9) * Math.min(1, yN * 6); return Math.max(0, dTop() + (dBot() - dTop()) * Math.pow(yN, 0.9) + sw); };
    let W, H, ctx, off, octx, bub = {};
    function layout() { const r = fit(canvas, (canvas.clientWidth || 600) < 560 ? 620 : 440); ctx = r.ctx; W = r.w; H = r.h; }
    canvas.addEventListener('click', e => {
      if (st.mode !== 'bubble' || st.popped) return; const r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      if (Math.hypot(x - bub.cx, y - bub.cy) < bub.R) { st.probe = { xN: (x - bub.cx + bub.R) / (2 * bub.R), yN: (y - bub.cy + bub.R) / (2 * bub.R) }; done(2); log('sim', { sim: 'thinfilm', act: 'probe' }); }
    });
    function section(x0, y0, w, hh, d, mono) {
      ctx.fillStyle = '#fff'; ctx.strokeStyle = C.ink; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x0, y0, w, hh, 14) : ctx.rect(x0, y0, w, hh); ctx.fill(); ctx.stroke();
      const fy = y0 + hh * 0.46, ft = 18 + clamp(d, 0, 1000) / 1000 * hh * 0.22;
      ctx.fillStyle = css(colorAt(d, mono), 0.55); ctx.fillRect(x0 + 10, fy, w - 20, ft); ctx.strokeStyle = C.aquaD; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x0 + 10, fy); ctx.lineTo(x0 + w - 10, fy); ctx.moveTo(x0 + 10, fy + ft); ctx.lineTo(x0 + w - 10, fy + ft); ctx.stroke();
      ctx.fillStyle = C.mute; ctx.font = `11px ${FONT}`; ctx.fillText('空氣', x0 + 14, fy - 8); ctx.fillText('肥皂水薄膜', x0 + 14, fy + ft / 2 + 4); ctx.fillText('空氣', x0 + 14, fy + ft + 16);
      const ang = 0.42, top = y0 + 26, hx = x0 + w * 0.38, len = fy - top;
      const ray = (a, b, c, e, color, wd) => { ctx.strokeStyle = color; ctx.lineWidth = wd; ctx.setLineDash([9, 6]); ctx.lineDashOffset = -st.t * 30; ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(c, e); ctx.stroke(); ctx.setLineDash([]); };
      ray(hx - len * Math.tan(ang), top, hx, fy, mono ? css(wl2rgb(st.nm)) : C.ink, 2.5);
      ray(hx, fy, hx + len * Math.tan(ang), top, C.mustard, 3);
      const bx = hx + ft * 0.3; ray(hx, fy, bx, fy + ft, 'rgba(30,58,76,.5)', 1.6); const ex = bx + ft * 0.3; ray(bx, fy + ft, ex, fy, C.coralD, 2.4); ray(ex, fy, ex + len * Math.tan(ang), top, C.coralD, 3);
      chip(ctx, hx + len * Math.tan(ang) - 6, top - 4, '①', C.sun); chip(ctx, ex + len * Math.tan(ang) + 14, top + 10, '②', C.coral, '#fff');
      ctx.fillStyle = C.ink; ctx.font = `12px ${FONT}`; ctx.fillText('① 上表面反射　② 下表面反射 → 同方向重疊干涉', x0 + 12, y0 + hh - 12);
    }
    function bars(x0, y0, w, d, mono) {
      ctx.fillStyle = C.ink; ctx.font = `12px ${FONT}`; ctx.fillText('各波長增強／減弱', x0, y0);
      for (let i = 0; i < 32; i++) { const nm = 390 + i * 10, r = R(d, nm), cc = wl2rgb(nm), hb = 46 * r; ctx.fillStyle = css(cc, mono && Math.abs(nm - st.nm) > 5 ? 0.15 : 0.95); ctx.fillRect(x0 + i * w / 32, y0 + 56 - hb, w / 32 - 1, hb); }
      ctx.strokeStyle = C.ink; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x0, y0 + 57); ctx.lineTo(x0 + w, y0 + 57); ctx.stroke();
    }
    function draw() {
      if (!ctx) return; ctx.fillStyle = C.paper; ctx.fillRect(0, 0, W, H);
      const narrow = W < 560;
      if (st.mode === 'section') {
        const sw = narrow ? W - 20 : W * 0.58, sh = narrow ? H * 0.56 : H - 20; section(10, 10, sw - 10, sh, st.d, st.light === 'mono');
        const px = narrow ? 14 : sw + 14, py = narrow ? sh + 26 : 26, pw = narrow ? W - 28 : W - sw - 28;
        const c = colorAt(st.d, st.light === 'mono'); ctx.fillStyle = C.ink; ctx.font = `12px ${FONT}`; ctx.fillText('看到的反射色', px, py);
        ctx.fillStyle = css(c); ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(px + 34, py + 42, 30, 0, 7); ctx.fill(); ctx.stroke();
        bars(px + 80, py, pw - 80, st.d, st.light === 'mono');
        read.innerHTML = '<div>① 與 ② 兩路反射光在觀察方向<b>重疊干涉</b>。</div><div>膜厚改變 → 各波長增強／減弱改變 → <b>顏色改變</b>。</div>';
        return;
      }
      // bubble
      const bw = narrow ? W : W * 0.56; bub.R = Math.min(narrow ? W * 0.38 : bw * 0.4, H * 0.4); bub.cx = bw / 2; bub.cy = narrow ? bub.R + 26 : H / 2;
      const Rr = bub.R, cell = 3, n2 = Math.ceil(2 * Rr / cell);
      if (!off || off.width !== n2) { off = document.createElement('canvas'); off.width = off.height = n2; octx = off.getContext('2d'); }
      if (!st.popped) {
        const im = octx.createImageData(n2, n2), dd = im.data;
        for (let j = 0; j < n2; j++) for (let i = 0; i < n2; i++) {
          const x = i / n2, y = j / n2, rr = Math.hypot(x - 0.5, y - 0.5); if (rr > 0.5) continue;
          const c = lut(thick(x, y)), o = (j * n2 + i) * 4, edge = rr > 0.46 ? 0.85 : 1;
          dd[o] = c[0] * edge + 20; dd[o + 1] = c[1] * edge + 24; dd[o + 2] = c[2] * edge + 34; dd[o + 3] = 235;
        }
        octx.putImageData(im, 0, 0); ctx.imageSmoothingEnabled = true; ctx.drawImage(off, bub.cx - Rr, bub.cy - Rr, 2 * Rr, 2 * Rr);
        ctx.strokeStyle = C.ink; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(bub.cx, bub.cy, Rr, 0, 7); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(bub.cx, bub.cy, Rr * 0.78, Math.PI * 1.08, Math.PI * 1.4); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.beginPath(); ctx.arc(bub.cx - Rr * 0.42, bub.cy - Rr * 0.5, 5, 0, 7); ctx.fill();
        // wand
        ctx.strokeStyle = C.ink; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(bub.cx, bub.cy + Rr); ctx.lineTo(bub.cx + 6, bub.cy + Rr + 22); ctx.stroke();
        if (st.probe) { const px = bub.cx - Rr + st.probe.xN * 2 * Rr, py = bub.cy - Rr + st.probe.yN * 2 * Rr; ctx.fillStyle = C.sun; ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(px, py, 7, 0, 7); ctx.fill(); ctx.stroke(); }
      } else {
        const p = Math.min(1, st.popped / 0.8);
        for (let i = 0; i < 18; i++) { const a = i * Math.PI / 9; ctx.fillStyle = [C.aqua, C.coral, C.sun, C.mint][i % 4]; ctx.globalAlpha = 1 - p; ctx.beginPath(); ctx.arc(bub.cx + Math.cos(a) * Rr * (0.6 + p * 0.7), bub.cy + Math.sin(a) * Rr * (0.6 + p * 0.7), 6, 0, 7); ctx.fill(); }
        ctx.globalAlpha = 1; ctx.fillStyle = C.ink; ctx.font = `22px ${ROUND}`; ctx.textAlign = 'center'; ctx.fillText('啵！泡泡破了', bub.cx, bub.cy); ctx.font = `13px ${FONT}`; ctx.fillText('按「再吹一個」', bub.cx, bub.cy + 24); ctx.textAlign = 'left';
      }
      chip(ctx, bub.cx, 16, st.popped ? '破掉了' : dTop() < 40 ? '頂端快破了：膜極薄、反射變暗' : `泡泡年齡 ${st.age.toFixed(0)} 秒`, dTop() < 40 ? C.coral : '#fff', dTop() < 40 ? '#fff' : C.ink);
      // probe panel
      const px = narrow ? 14 : bw + 6, py = narrow ? bub.cy + Rr + 34 : 20, pw = narrow ? W - 28 : W - bw - 20;
      if (st.probe && !st.popped) {
        const d = thick(st.probe.xN, st.probe.yN); section(px, py, pw, narrow ? H - py - 92 : H * 0.62, d, false);
        bars(px + 4, (narrow ? H - 76 : py + H * 0.62 + 24), pw - 8, d, false);
        read.innerHTML = `<div>這一點膜厚約 <b>${Math.round(d)}</b> nm <span class="muted-s">（延伸）</span></div><div>兩路反射光干涉，使某些波長增強、某些減弱。</div>`;
      } else {
        ctx.fillStyle = C.mute; ctx.font = `14px ${FONT}`; ctx.textAlign = 'center'; ctx.fillText('👆 點泡泡上任一點', px + pw / 2, py + 60); ctx.fillText('看那裡的兩路反射光', px + pw / 2, py + 82); ctx.textAlign = 'left';
        read.innerHTML = '<div>重力讓肥皂水往下流：上面越來越薄、下面較厚，色帶跟著往下移。</div>';
      }
    }
    loop(root, dt => {
      st.t += dt;
      if (st.mode === 'bubble') {
        if (st.popped) st.popped += dt; else { st.age += dt; if (st.age > 5) done(0); if (dTop() < 40) done(1); if (dTop() <= 0 && st.age > 16) { st.popped = 0.001; st.probe = null; log('sim', { sim: 'thinfilm', act: 'pop' }); } }
      }
      draw();
    });
    onResize(root, layout); layout();
  };

  /* =========================================================
     Hero：水波槽海報 — 兩個可拖曳的同調波源
     ========================================================= */
  S.hero = function (canvas) {
    const hero = canvas.parentElement, ctx = canvas.getContext('2d');
    const off = document.createElement('canvas'), octx = off.getContext('2d');
    const srcEls = Array.from(hero.querySelectorAll('.src'));
    const P = [[248, 232, 203], [244, 186, 165], [240, 145, 126], [163, 219, 207], [54, 201, 209]];
    let W, H, gw, gh, img, cell = 4, t = 0, mode = 'live';
    function size() { W = hero.clientWidth; H = hero.clientHeight; canvas.width = W; canvas.height = H; gw = Math.ceil(W / cell); gh = Math.ceil(H / cell); off.width = gw; off.height = gh; img = octx.createImageData(gw, gh); }
    size(); onResize(hero, size);
    if (W < 760) { srcEls[0].style.cssText = 'left:26%;top:72px'; srcEls[1].style.cssText = `left:84%;top:${H - 150}px`; }
    const pos = el => ({ x: el.offsetLeft, y: el.offsetTop });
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
        const x = i * cell, y = j * cell, r1 = Math.hypot(x - a.x, y - a.y), r2 = Math.hypot(x - b.x, y - b.y);
        const v = mode === 'live' ? (Math.cos(k * r1 - w * t) + Math.cos(k * r2 - w * t)) / 4 + 0.5 : Math.abs(Math.cos(k * (r1 - r2) / 2));
        const c = P[Math.min(4, Math.floor(v * 5))], o = (j * gw + i) * 4; d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255;
      }
      octx.putImageData(img, 0, 0); ctx.imageSmoothingEnabled = false; ctx.drawImage(off, 0, 0, gw * cell, gh * cell);
    });
  };
})();
