/* ==========================================================================
   天文学-天体力学.html · 太阳系仪（Orrery）示意动画（2026-12-20 融入）
   --------------------------------------------------------------------------
   · 内行星转得快、外行星慢（压缩比例，只做趋势示意，不是真实距离/周期）
   · 暂停/播放、速度滑杆、行星按钮、点画布上的行星也可选中
   ========================================================================== */
(function () {
  'use strict';

  var canvas = document.getElementById('orreryCanvas');
  if (!canvas || !canvas.getContext) return;
  var ctx = canvas.getContext('2d');

  var PLANETS = [
    { id: 'mercury', name: '水星', period: '88 天', r: 30, sz: 3, spd: 2.2, c: '#cbd5e1', fact: '离太阳最近、公转最快：一个「水星年」只有 88 个地球日。' },
    { id: 'venus', name: '金星', period: '225 天', r: 46, sz: 4.5, spd: 1.6, c: '#fde68a', fact: '轨道近乎正圆，公转一圈约 225 天。' },
    { id: 'earth', name: '地球', period: '365.25 天', r: 64, sz: 5, spd: 1.15, c: '#38bdf8', fact: '距离太阳约 1 AU，公转一周 365.25 天——这就是我们的一年。' },
    { id: 'mars', name: '火星', period: '687 天', r: 82, sz: 4, spd: 0.85, c: '#f87171', fact: '公转一周约 687 天，比地球的一年长近一倍。' },
    { id: 'jupiter', name: '木星', period: '11.86 年', r: 108, sz: 9, spd: 0.48, c: '#fb923c', fact: '离太阳越远，走完一圈越慢：木星绕日约 11.86 年。' },
    { id: 'saturn', name: '土星', period: '29.46 年', r: 134, sz: 7.5, spd: 0.34, c: '#ffd166', ring: true, fact: '公转一周约 29.46 年，以壮丽的光环闻名。' },
    { id: 'uranus', name: '天王星', period: '84.01 年', r: 156, sz: 5.5, spd: 0.24, c: '#7ee8fa', fact: '公转一周约 84 年，自转轴几乎侧躺。' },
    { id: 'neptune', name: '海王星', period: '164.8 年', r: 174, sz: 5.5, spd: 0.18, c: '#60a5fa', fact: '最远的行星，绕太阳一周约 164.8 年。' }
  ];

  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var playing = !reduced;
  var speed = 1;
  var angle = 0;
  var cur = 'earth';
  var W = 0, H = 0, raf = 0;

  var toggleBtn = document.getElementById('orreryToggle');
  var speedInput = document.getElementById('orrerySpeed');
  var planetsHost = document.getElementById('orreryPlanets');
  var infoHost = document.getElementById('orreryInfo');

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function resize() {
    var r = canvas.getBoundingClientRect();
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.max(1, r.width); H = Math.max(1, r.height);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
  }

  function scale() { return Math.min(W, H) / 390; }

  function posOf(p, idx) {
    var cx = W / 2, cy = H / 2, s = scale();
    var rad = p.r * s;
    var ang = angle * p.spd + idx * 1.1;
    return { x: cx + Math.cos(ang) * rad, y: cy + Math.sin(ang) * rad, r: p.sz * s };
  }

  function draw() {
    if (!W || !H) return;
    var cx = W / 2, cy = H / 2, s = scale();
    ctx.clearRect(0, 0, W, H);

    /* 太阳 */
    var sg = ctx.createRadialGradient(cx, cy, 2, cx, cy, 28 * s);
    sg.addColorStop(0, '#fff7cc');
    sg.addColorStop(0.4, '#ffd166');
    sg.addColorStop(1, 'rgba(255,209,102,0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(cx, cy, 28 * s, 0, Math.PI * 2);
    ctx.fill();

    PLANETS.forEach(function (p, idx) {
      var rad = p.r * s;
      ctx.strokeStyle = 'rgba(126,232,250,.14)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.stroke();

      var q = posOf(p, idx);
      if (p.ring) {
        ctx.strokeStyle = 'rgba(255,209,102,.55)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(q.x, q.y, p.sz * 1.8 * s, p.sz * 0.7 * s, 0.4, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (cur === p.id) {
        ctx.strokeStyle = 'rgba(255,241,197,.85)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(q.x, q.y, p.sz * s + 6, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = p.c;
      ctx.beginPath();
      ctx.arc(q.x, q.y, p.sz * s, 0, Math.PI * 2);
      ctx.fill();

      if (cur === p.id) {
        ctx.fillStyle = 'rgba(230,240,255,.9)';
        ctx.font = '11px "Noto Sans SC","PingFang SC",sans-serif';
        ctx.fillText(p.name + ' · ' + p.period, Math.min(q.x + 12, W - 100), q.y - 10);
      }
    });
  }

  function select(id) {
    for (var i = 0; i < PLANETS.length; i++) if (PLANETS[i].id === id) cur = id;
    if (infoHost) {
      var p = PLANETS.filter(function (x) { return x.id === cur; })[0];
      infoHost.innerHTML = '<b>' + esc(p.name) + '</b> <span>公转周期 ' + esc(p.period) + '</span><p>' + esc(p.fact) + '</p>';
    }
    if (planetsHost) {
      planetsHost.querySelectorAll('button').forEach(function (b) {
        b.classList.toggle('is-on', b.getAttribute('data-planet') === cur);
      });
    }
    if (!playing) draw();
  }

  function tick() {
    if (!playing) return;
    angle += 0.012 * speed;
    draw();
    raf = window.requestAnimationFrame(tick);
  }

  if (planetsHost) {
    planetsHost.innerHTML = PLANETS.map(function (p) {
      return '<button type="button" class="orrery-pbtn' + (p.id === cur ? ' is-on' : '') + '" data-planet="' + p.id + '">' + esc(p.name) + '</button>';
    }).join('');
    planetsHost.addEventListener('click', function (e) {
      var b = e.target.closest('[data-planet]');
      if (b) select(b.getAttribute('data-planet'));
    });
  }

  if (toggleBtn) toggleBtn.addEventListener('click', function () {
    playing = !playing;
    toggleBtn.classList.toggle('is-on', playing);
    toggleBtn.textContent = playing ? '⏸ 暂停' : '▶ 播放';
    if (playing) { window.cancelAnimationFrame(raf); raf = window.requestAnimationFrame(tick); }
    else window.cancelAnimationFrame(raf);
  });

  if (speedInput) speedInput.addEventListener('input', function () {
    speed = Math.max(0.2, Math.min(4, +speedInput.value || 1));
  });

  canvas.addEventListener('click', function (e) {
    var r = canvas.getBoundingClientRect();
    var x = e.clientX - r.left, y = e.clientY - r.top;
    var best = null, dmin = 22;
    PLANETS.forEach(function (p, idx) {
      var q = posOf(p, idx);
      var d = Math.hypot(q.x - x, q.y - y);
      if (d < dmin) { dmin = d; best = p; }
    });
    if (best) select(best.id);
  });

  window.addEventListener('resize', resize);

  if (toggleBtn) {
    toggleBtn.textContent = playing ? '⏸ 暂停' : '▶ 播放';
    toggleBtn.classList.toggle('is-on', playing);
  }
  resize();
  select(cur);
  if (playing) raf = window.requestAnimationFrame(tick);
})();
