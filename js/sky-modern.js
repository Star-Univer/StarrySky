/* ==========================================================================
   古星图 · 现代星图页签（从 starry-night-sky.html 汲取）
   --------------------------------------------------------------------------
   示意星图：12 颗亮星 + 5 个深空目标 + 手绘连线；
   支持拖动平移、滚轮缩放、图层切换（亮星 / 星座连线 / 深空目标）；
   点击标记显示简介，并可跳到 群星.html 的图鉴条目（#atlas=<id>）。
   ========================================================================== */
window.SkyModern = (function () {
  'use strict';

  var STARS = [{"x": 0.18, "y": 0.32, "name": "北极星", "id": "star-polaris", "r": 3.6}, {"x": 0.31, "y": 0.24, "name": "五车二", "id": "star-capella", "r": 4.3}, {"x": 0.46, "y": 0.42, "name": "参宿四", "id": "star-betelgeuse", "r": 4.2}, {"x": 0.52, "y": 0.54, "name": "参宿七", "id": "star-rigel", "r": 4.3}, {"x": 0.61, "y": 0.28, "name": "织女星", "id": "star-vega", "r": 4.5}, {"x": 0.78, "y": 0.38, "name": "天津四", "id": "star-deneb", "r": 4}, {"x": 0.83, "y": 0.62, "name": "牛郎星", "id": "star-altair", "r": 4}, {"x": 0.38, "y": 0.68, "name": "天狼星", "id": "star-sirius", "r": 5}, {"x": 0.69, "y": 0.75, "name": "大角星", "id": "star-arcturus", "r": 4.3}, {"x": 0.24, "y": 0.77, "name": "南河三", "id": "star-procyon", "r": 3.5}, {"x": 0.57, "y": 0.78, "name": "角宿一", "id": "star-spica", "r": 3.3}, {"x": 0.43, "y": 0.16, "name": "北河三", "id": "star-pollux", "r": 3.4}];
  var DEEP = [{"x": 0.47, "y": 0.5, "name": "猎户座大星云", "id": "deep-m42"}, {"x": 0.28, "y": 0.4, "name": "仙女座星系", "id": "deep-m31"}, {"x": 0.72, "y": 0.53, "name": "环状星云", "id": "deep-m57"}, {"x": 0.15, "y": 0.6, "name": "昴星团", "id": "deep-m45"}, {"x": 0.8, "y": 0.2, "name": "武仙座大星团", "id": "deep-m13"}];
  var LINES = [[0, 1], [1, 3], [3, 2], [2, 7], [7, 9], [4, 5], [5, 6], [4, 6], [2, 3], [8, 10]];
  var INFO = {"star-polaris": {"name": "北极星", "desc": "经典造父变星与多星系统；位置接近北天极但并非永远如此。", "type": "恒星", "english": "Polaris"}, "star-capella": {"name": "五车二", "desc": "由两颗演化恒星组成的系统，是北半球冬季亮星。", "type": "恒星", "english": "Capella"}, "star-betelgeuse": {"name": "参宿四", "desc": "红超巨星，亮度会明显变化，是恒星晚期演化研究对象。", "type": "恒星", "english": "Betelgeuse"}, "star-rigel": {"name": "参宿七", "desc": "高光度蓝超巨星，位于猎户座脚部。", "type": "恒星", "english": "Rigel"}, "star-vega": {"name": "织女星", "desc": "夏季大三角的一角，曾被用作光度零点的重要参考。", "type": "恒星", "english": "Vega"}, "star-deneb": {"name": "天津四", "desc": "极高光度的白色超巨星，夏季大三角的一角。", "type": "恒星", "english": "Deneb"}, "star-altair": {"name": "牛郎星", "desc": "自转很快的主序星，与织女星、天津四构成夏季大三角。", "type": "恒星", "english": "Altair"}, "star-sirius": {"name": "天狼星", "desc": "夜空视星等最亮恒星；它是双星系统，伴星为白矮星天狼星 B。", "type": "恒星", "english": "Sirius"}, "star-arcturus": {"name": "大角星", "desc": "一颗演化中的橙巨星，沿北斗斗柄弧线延长容易找到。", "type": "恒星", "english": "Arcturus"}, "star-procyon": {"name": "南河三", "desc": "与天狼星、参宿四组成冬季大三角；伴星是白矮星。", "type": "恒星", "english": "Procyon"}, "star-spica": {"name": "角宿一", "desc": "近距离双星系统，位于黄道附近。", "type": "恒星", "english": "Spica"}, "star-pollux": {"name": "北河三", "desc": "橙巨星，已知拥有一颗系外行星。", "type": "恒星", "english": "Pollux"}, "deep-m42": {"name": "猎户座大星云", "desc": "恒星形成区，中央梯形星团照亮周围气体。", "type": "发射星云", "english": "M42"}, "deep-m31": {"name": "仙女座星系", "desc": "本星系群的大型螺旋星系；在极暗天空下可肉眼看到。", "type": "星系", "english": "M31"}, "deep-m57": {"name": "环状星云", "desc": "恒星晚期抛出的气体外壳，望远镜中呈小环状。", "type": "行星状星云", "english": "M57"}, "deep-m45": {"name": "昴星团", "desc": "明亮的年轻恒星群，常被称为七姊妹星团。", "type": "疏散星团", "english": "M45"}, "deep-m13": {"name": "武仙座大星团", "desc": "北半球著名球状星团，包含数十万颗恒星。", "type": "球状星团", "english": "M13"}};

  var paneRef = null, bound = false;
  var S = { scale: 1, ox: 0, oy: 0, layer: 'stars', cur: null };

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function initState() { S.scale = 1; S.ox = 0; S.oy = 0; S.layer = 'stars'; S.cur = null; }

  function render(pane) {
    if (!pane) return;
    paneRef = pane;
    initState();
    pane.innerHTML =
      '<div class="sm-wrap">' +
      '<div class="sm-box">' +
      '<canvas id="smCanvas" aria-label="现代示意星图，可拖动缩放"></canvas>' +
      '<div class="sm-controls">' +
      '<button type="button" data-sm-layer="stars" class="is-on">亮星</button>' +
      '<button type="button" data-sm-layer="constellations">星座连线</button>' +
      '<button type="button" data-sm-layer="deep">深空目标</button>' +
      '<button type="button" id="smReset">重置视野</button>' +
      '</div>' +
      '<div class="sm-hint">拖动平移 · 滚轮缩放 · 点击标记查看</div>' +
      '</div>' +
      '<div class="sm-info">' +
      '<p class="sm-kicker">A MODERN SKY · 示意星图，并非实时星历</p>' +
      '<h4 id="smTitle">选一颗星开始</h4>' +
      '<p id="smDesc">拖动或点击星图上的标记，看看它在图鉴里的条目。</p>' +
      '<a id="smLink" class="sm-link" href="群星.html#atlas=star-sirius">去图鉴看详解 →</a>' +
      '</div></div>';

    var canvas = pane.querySelector('#smCanvas');
    var ctx = canvas.getContext('2d');
    var W = 0, H = 0, dpr = 1;

    function resize() {
      var r = canvas.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = Math.max(1, r.width); H = Math.max(1, r.height);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw();
    }

    function project(p) {
      return { x: (p.x * W - W / 2) * S.scale + W / 2 + S.ox,
               y: (p.y * H - H / 2) * S.scale + H / 2 + S.oy };
    }

    function select(id) {
      var o = INFO[id];
      if (!o) return;
      S.cur = id;
      var title = pane.querySelector('#smTitle'), desc = pane.querySelector('#smDesc'), link = pane.querySelector('#smLink');
      if (title) title.textContent = o.name + (o.english ? ' · ' + o.english : '');
      if (desc) desc.textContent = o.desc || '';
      if (link) { link.href = '群星.html#atlas=' + encodeURIComponent(id); link.style.display = ''; }
      draw();
    }

    function draw() {
      ctx.clearRect(0, 0, W, H);
      var g = ctx.createRadialGradient(W * 0.5, H * 0.48, 10, W * 0.5, H * 0.48, Math.max(W, H) * 0.7);
      g.addColorStop(0, 'rgba(51,69,145,.22)');
      g.addColorStop(1, 'rgba(5,9,24,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);

      for (var i = 0; i < 90; i++) {
        var x = (i * 97.31) % W, y = (i * 53.17) % H;
        ctx.fillStyle = 'rgba(190,205,255,' + (0.12 + (i % 5) * 0.04) + ')';
        ctx.fillRect(x, y, 1, 1);
      }

      if (S.layer === 'constellations') {
        ctx.strokeStyle = 'rgba(142,171,255,.55)';
        ctx.lineWidth = 1.2;
        LINES.forEach(function (pr) {
          var a = project(STARS[pr[0]]), b = project(STARS[pr[1]]);
          ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        });
      }

      if (S.layer !== 'deep') {
        STARS.forEach(function (p) {
          var q = project(p);
          ctx.beginPath(); ctx.fillStyle = 'rgba(186,211,255,.14)';
          ctx.arc(q.x, q.y, p.r * 3.4, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.fillStyle = S.cur === p.id ? '#fff1c5' : '#e5edff';
          ctx.arc(q.x, q.y, p.r, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = 'rgba(204,215,255,.85)';
          ctx.font = '11px "Noto Sans SC","PingFang SC",sans-serif';
          ctx.fillText(p.name, q.x + 8, q.y - 8);
        });
      }

      if (S.layer === 'deep') {
        DEEP.forEach(function (p) {
          var q = project(p);
          ctx.beginPath(); ctx.strokeStyle = S.cur === p.id ? '#fff1c5' : 'rgba(140,231,245,.85)';
          ctx.lineWidth = 1.5; ctx.arc(q.x, q.y, 7, 0, Math.PI * 2); ctx.stroke();
          ctx.beginPath(); ctx.fillStyle = 'rgba(140,231,245,.3)';
          ctx.arc(q.x, q.y, 3, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#b9f3f5';
          ctx.font = '11px "Noto Sans SC","PingFang SC",sans-serif';
          ctx.fillText(p.name, q.x + 10, q.y - 8);
        });
      }
    }

    function getPos(e) {
      var r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    }

    var dragging = false, lastX = 0, lastY = 0, moved = 0;
    canvas.addEventListener('pointerdown', function (e) {
      dragging = true; moved = 0; lastX = e.clientX; lastY = e.clientY;
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { }
    });
    canvas.addEventListener('pointermove', function (e) {
      if (!dragging) return;
      var dx = e.clientX - lastX, dy = e.clientY - lastY;
      moved += Math.abs(dx) + Math.abs(dy);
      S.ox += dx; S.oy += dy;
      lastX = e.clientX; lastY = e.clientY;
      draw();
    });
    canvas.addEventListener('pointerup', function (e) {
      if (!dragging) return;
      dragging = false;
      if (moved > 5) return;
      var pos = getPos(e);
      var list = S.layer === 'deep' ? DEEP : STARS;
      var nearest = null, best = 18;
      list.forEach(function (p) {
        var q = project(p);
        var d = Math.hypot(q.x - pos.x, q.y - pos.y);
        if (d < best) { best = d; nearest = p; }
      });
      if (nearest) select(nearest.id);
    });
    canvas.addEventListener('wheel', function (e) {
      e.preventDefault();
      S.scale = Math.max(0.65, Math.min(2.5, S.scale * (e.deltaY < 0 ? 1.1 : 0.9)));
      draw();
    }, { passive: false });

    pane.querySelectorAll('[data-sm-layer]').forEach(function (b) {
      b.addEventListener('click', function () {
        S.layer = b.getAttribute('data-sm-layer');
        pane.querySelectorAll('[data-sm-layer]').forEach(function (x) { x.classList.toggle('is-on', x === b); });
        draw();
      });
    });
    pane.querySelector('#smReset').addEventListener('click', function () {
      S.scale = 1; S.ox = 0; S.oy = 0;
      draw();
    });

    resize();
    pane.__smResize = resize;
    if (!bound) {
      bound = true;
      window.addEventListener('resize', function () {
        if (paneRef && document.body.contains(paneRef) && paneRef.__smResize) paneRef.__smResize();
      });
    }
  }

  return { render: render };
})();
