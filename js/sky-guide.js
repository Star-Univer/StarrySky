/* ==========================================================================
   古星图 · 星座指南页签（从参考站汲取）
   --------------------------------------------------------------------------
   在 古星图.html 的底部标签页里加一个「星座指南」：
   左边 canvas 画星座连线，右边是简介 / 代表恒星 / 季节 + 星座选择
   ========================================================================== */
window.SkyGuide = (function () {
  'use strict';

  var DATA = window.CONSTELLATION_GUIDE || [];
  var cur = 0;
  var paneRef = null;
  var bound = false;

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function draw() {
    if (!paneRef || !document.body.contains(paneRef)) return;
    var c = paneRef.querySelector('#sgCanvas');
    if (!c) return;
    var ctx = c.getContext('2d');
    var r = c.getBoundingClientRect();
    var d = Math.min(window.devicePixelRatio || 1, 2);
    var w = Math.max(1, r.width), h = Math.max(1, r.height);
    c.width = Math.round(w * d);
    c.height = Math.round(h * d);
    ctx.setTransform(d, 0, 0, d, 0, 0);
    ctx.clearRect(0, 0, w, h);

    /* 背景星点：固定分布 */
    for (var i = 0; i < 130; i++) {
      ctx.fillStyle = 'rgba(208,218,255,' + (0.10 + (i % 5) * 0.07) + ')';
      ctx.beginPath();
      ctx.arc(i * 83.17 % w, i * 47.91 % h, i % 7 === 0 ? 1.3 : 0.6, 0, Math.PI * 2);
      ctx.fill();
    }

    if (!DATA.length) return;
    var s = DATA[cur % DATA.length];
    ctx.strokeStyle = 'rgba(148,185,255,.55)';
    ctx.lineWidth = 1;
    ctx.shadowColor = '#7e9fff';
    ctx.shadowBlur = 8;
    (s.lines || []).forEach(function (pair) {
      var a = s.points[pair[0]], b = s.points[pair[1]];
      if (!a || !b) return;
      ctx.beginPath();
      ctx.moveTo(a[0] * w, a[1] * h);
      ctx.lineTo(b[0] * w, b[1] * h);
      ctx.stroke();
    });
    ctx.shadowBlur = 14;
    (s.points || []).forEach(function (p, idx) {
      ctx.fillStyle = idx === 0 ? '#fff1c5' : '#dce8ff';
      ctx.beginPath();
      ctx.arc(p[0] * w, p[1] * h, idx === 0 ? 4 : 2.5, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.shadowBlur = 0;
  }

  function fill(pane) {
    if (!DATA.length) return;
    var s = DATA[cur % DATA.length];
    var q = function (id) { return pane.querySelector('#' + id); };
    if (q('sgCode')) q('sgCode').textContent = s.code || '';
    if (q('sgName')) q('sgName').textContent = s.name || '';
    if (q('sgSeason')) q('sgSeason').textContent = s.season || '';
    if (q('sgDesc')) q('sgDesc').textContent = s.description || '';
    if (q('sgStars')) q('sgStars').textContent = s.stars || '';
    if (q('sgSeasonShort')) q('sgSeasonShort').textContent = s.seasonShort || '';
    if (q('sgSeasons')) {
      q('sgSeasons').querySelectorAll('button').forEach(function (b) {
        b.classList.toggle('is-on', String(s.seasonShort || '').indexOf(b.getAttribute('data-season')) >= 0);
      });
    }
    if (q('sgPicker')) {
      q('sgPicker').innerHTML = DATA.map(function (x, j) {
        return '<button type="button" data-con="' + j + '"' + (j === cur ? ' class="is-on"' : '') + '>' + esc(x.name) + '</button>';
      }).join('');
    }
    draw();
  }

  function render(pane) {
    if (!pane) return;
    paneRef = pane;
    pane.innerHTML =
      '<div class="sg-wrap">' +
      '<div class="sg-stage"><canvas id="sgCanvas" aria-label="星座连线图"></canvas>' +
      '<div class="sg-cap"><small id="sgCode"></small><b id="sgName"></b><span id="sgSeason"></span></div></div>' +
      '<div class="sg-info">' +
      '<p class="sg-desc" id="sgDesc"></p>' +
      '<div class="sg-facts"><div><small>代表恒星</small><strong id="sgStars"></strong></div>' +
      '<div><small>最佳观测季节</small><strong id="sgSeasonShort"></strong></div></div>' +
      '<div class="sg-seasons" id="sgSeasons">' +
      ['春', '夏', '秋', '冬'].map(function (x) { return '<button type="button" data-season="' + x + '">' + x + '季</button>'; }).join('') +
      '</div>' +
      '<div class="sg-picker" id="sgPicker"></div>' +
      '<button class="sg-random" id="sgRandom" type="button">随机认识一个星座 ✧</button>' +
      '</div></div>';

    var picker = pane.querySelector('#sgPicker');
    picker.addEventListener('click', function (e) {
      var b = e.target.closest('[data-con]');
      if (!b) return;
      cur = parseInt(b.getAttribute('data-con'), 10) || 0;
      fill(pane);
    });
    var seasons = pane.querySelector('#sgSeasons');
    if (seasons) seasons.addEventListener('click', function (e) {
      var b = e.target.closest('[data-season]');
      if (!b || !DATA.length) return;
      var ch = b.getAttribute('data-season');
      for (var k = 0; k < DATA.length; k++) {
        if (String(DATA[k].seasonShort || '').indexOf(ch) >= 0) { cur = k; fill(pane); break; }
      }
    });
    var rnd = pane.querySelector('#sgRandom');
    rnd.addEventListener('click', function () {
      if (DATA.length < 2) return;
      var i = Math.floor(Math.random() * DATA.length);
      if (i === cur) i = (i + 1) % DATA.length;
      cur = i;
      fill(pane);
    });

    fill(pane);
    if (!bound) {
      bound = true;
      window.addEventListener('resize', function () {
        if (paneRef && document.body.contains(paneRef)) draw();
      });
    }
  }

  return { render: render };
})();
