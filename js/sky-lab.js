/* ==========================================================================
   天文学-观测.html · 星空实验室（从参考站汲取）
   --------------------------------------------------------------------------
   一块 canvas 夜空 + 亮度 / 星点密度 / 观测时间 / 闪烁 / 连线 控制台
   纯示意模拟，不是实时星历。
   ========================================================================== */
(function () {
  'use strict';

  var canvas = document.getElementById('labSky');
  if (!canvas) return;
  var ctx = canvas.getContext('2d');

  var S = { brightness: 80, density: 65, time: 22, twinkle: true, lines: true, stars: [] };
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function el(id) { return document.getElementById(id); }

  function createStars() {
    var r = canvas.getBoundingClientRect();
    var w = Math.max(1, r.width), h = Math.max(1, r.height);
    var n = Math.floor(w * h / 2500 * (S.density / 65));
    var names = ['天狼星', '织女星', '天津四', '北极星', '参宿四', '牛郎星', '心宿二', '参宿七', '五车二', '大角星'];
    S.stars = [];
    for (var i = 0; i < Math.max(60, n); i++) {
      S.stars.push({
        x: Math.random() * w, y: Math.random() * h,
        r: Math.random() * 1.4 + 0.3,
        a: Math.random() * 0.65 + 0.25,
        p: Math.random() * Math.PI * 2,
        name: names[i % names.length],
        color: i % 13 === 0 ? '#b8dcff' : '#eef0ff'
      });
    }
  }

  function draw() {
    var rect = canvas.getBoundingClientRect();
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = Math.max(1, rect.width), h = Math.max(1, rect.height);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    var bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#050b1c');
    bg.addColorStop(1, '#101a3a');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    var neb = ctx.createRadialGradient(w * 0.6, h * 0.55, 0, w * 0.6, h * 0.55, w * 0.6);
    neb.addColorStop(0, 'rgba(91,69,166,.18)');
    neb.addColorStop(1, 'transparent');
    ctx.fillStyle = neb;
    ctx.fillRect(0, 0, w, h);

    var t = Date.now() / 900;
    for (var i = 0; i < S.stars.length; i++) {
      var s = S.stars[i];
      if (s.x > w || s.y > h) { s.x = Math.random() * w; s.y = Math.random() * h; }
      var a = s.a * S.brightness / 80;
      if (S.twinkle) a *= 0.62 + 0.38 * Math.sin(t + s.p);
      ctx.globalAlpha = Math.max(0.05, a);
      ctx.fillStyle = s.color;
      ctx.shadowColor = s.color;
      ctx.shadowBlur = s.r * 5;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      if (i % 37 === 0) {
        ctx.strokeStyle = s.color;
        ctx.beginPath();
        ctx.moveTo(s.x - 5, s.y); ctx.lineTo(s.x + 5, s.y);
        ctx.moveTo(s.x, s.y - 5); ctx.lineTo(s.x, s.y + 5);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;

    if (S.lines) {
      ctx.strokeStyle = 'rgba(133,170,245,.22)';
      ctx.lineWidth = 0.7;
      for (var k = 0; k < 5; k++) {
        var a1 = S.stars[k * 7], b1 = S.stars[k * 7 + 1];
        if (a1 && b1) {
          ctx.beginPath();
          ctx.moveTo(a1.x, a1.y);
          ctx.lineTo(b1.x, b1.y);
          ctx.stroke();
        }
      }
    }

    if (el('labClock')) {
      el('labClock').textContent = String(S.time).padStart(2, '0') + ':00:00';
    }
    if (!reduced) window.requestAnimationFrame(draw);
  }

  function bindRange(id, key, outId, fmt) {
    var input = el(id);
    if (!input) return;
    input.addEventListener('input', function () {
      S[key] = +input.value;
      if (el(outId)) el(outId).textContent = fmt ? fmt(S[key]) : S[key] + '%';
      if (key === 'density') createStars();
      if (reduced) draw();
    });
  }

  bindRange('labBright', 'brightness', 'labBrightOut');
  bindRange('labDensity', 'density', 'labDensityOut');
  bindRange('labTime', 'time', 'labTimeOut', function (v) { return String(v).padStart(2, '0') + ':00'; });

  if (el('labTwinkle')) el('labTwinkle').addEventListener('change', function (e) { S.twinkle = e.target.checked; });
  if (el('labLines')) el('labLines').addEventListener('change', function (e) { S.lines = e.target.checked; });

  if (el('labNew')) el('labNew').addEventListener('click', function () { createStars(); if (reduced) draw(); });
  if (el('labReset')) el('labReset').addEventListener('click', function () {
    S.brightness = 80; S.density = 65; S.time = 22; S.twinkle = true; S.lines = true;
    if (el('labBright')) el('labBright').value = 80;
    if (el('labDensity')) el('labDensity').value = 65;
    if (el('labTime')) el('labTime').value = 22;
    if (el('labTwinkle')) el('labTwinkle').checked = true;
    if (el('labLines')) el('labLines').checked = true;
    if (el('labBrightOut')) el('labBrightOut').textContent = '80%';
    if (el('labDensityOut')) el('labDensityOut').textContent = '65%';
    if (el('labTimeOut')) el('labTimeOut').textContent = '22:00';
    createStars();
    if (reduced) draw();
  });

  canvas.addEventListener('click', function (e) {
    var r = canvas.getBoundingClientRect();
    var x = e.clientX - r.left, y = e.clientY - r.top;
    var near = null, dist = Infinity;
    S.stars.forEach(function (s) {
      var d = Math.hypot(s.x - x, s.y - y);
      if (d < dist) { dist = d; near = s; }
    });
    var tip = el('labTip');
    if (near && dist < 30 && tip) {
      tip.textContent = near.name + ' · 示意星点';
      tip.style.left = Math.min(x + 8, r.width - 150) + 'px';
      tip.style.top = Math.max(30, y - 8) + 'px';
      tip.hidden = false;
    } else if (tip) {
      tip.hidden = true;
    }
  });

  window.addEventListener('resize', function () {
    createStars();
    if (reduced) draw();
  });

  createStars();
  draw();
})();
