/* ==========================================================================
   古星图 · 现代星图页签（2026-12-20 升级）
   --------------------------------------------------------------------------
   汲取新版 Starry Night Sky 的 Planetarium：
   北天 / 南天切换、极限星等滑杆、连线 / 名称 / 深空 / 黄道 图层开关、
   悬停标签、拖动平移、滚轮缩放、点击跳图鉴条目（群星.html#atlas=id）
   ========================================================================== */
window.SkyModern = (function () {
  'use strict';

  var SCENES = {"north": {"stars": [{"id": "star-polaris", "name": "北极星", "x": 0.5, "y": 0.16, "mag": 1.98, "c": "#fef3c7"}, {"id": "star-vega", "name": "织女星", "x": 0.36, "y": 0.42, "mag": 0.03, "c": "#7ee8fa"}, {"id": "star-deneb", "name": "天津四", "x": 0.62, "y": 0.38, "mag": 1.25, "c": "#f0f4ff"}, {"id": "star-altair", "name": "牛郎星", "x": 0.52, "y": 0.68, "mag": 0.77, "c": "#bae6fd"}, {"id": "star-arcturus", "name": "大角星", "x": 0.18, "y": 0.45, "mag": -0.05, "c": "#fb923c"}, {"id": "star-capella", "name": "五车二", "x": 0.8, "y": 0.28, "mag": 0.08, "c": "#ffd166"}, {"id": "star-betelgeuse", "name": "参宿四", "x": 0.78, "y": 0.58, "mag": 0.5, "c": "#f87171"}, {"id": "star-rigel", "name": "参宿七", "x": 0.86, "y": 0.76, "mag": 0.13, "c": "#7ee8fa"}, {"id": "star-sirius", "name": "天狼星", "x": 0.7, "y": 0.84, "mag": -1.46, "c": "#e0f2fe"}, {"id": "star-antares", "name": "心宿二", "x": 0.28, "y": 0.82, "mag": 0.96, "c": "#f87171"}, {"id": "star-spica", "name": "角宿一", "x": 0.14, "y": 0.7, "mag": 0.97, "c": "#93c5fd"}, {"id": "star-aldebaran", "name": "毕宿五", "x": 0.68, "y": 0.5, "mag": 0.86, "c": "#fb923c"}], "lines": [[1, 2], [2, 3], [3, 1], [4, 10], [6, 7], [7, 8], [6, 11]], "dsos": [{"id": "deep-m31", "name": "仙女座星系", "x": 0.82, "y": 0.42, "mag": 3.4}, {"id": "deep-m42", "name": "猎户座大星云", "x": 0.82, "y": 0.68, "mag": 4.0}, {"id": "deep-m13", "name": "武仙座大星团", "x": 0.28, "y": 0.34, "mag": 5.8}, {"id": "deep-m45", "name": "昴星团", "x": 0.72, "y": 0.45, "mag": 1.6}, {"id": "deep-m57", "name": "环状星云", "x": 0.42, "y": 0.46, "mag": 8.8}]}, "south": {"stars": [{"id": "", "name": "南门二", "x": 0.38, "y": 0.55, "mag": -0.27, "c": "#ffd166"}, {"id": "star-canopus", "name": "老人星", "x": 0.68, "y": 0.38, "mag": -0.74, "c": "#fef3c7"}, {"id": "star-sirius", "name": "天狼星", "x": 0.78, "y": 0.64, "mag": -1.46, "c": "#7ee8fa"}, {"id": "star-antares", "name": "心宿二", "x": 0.22, "y": 0.44, "mag": 0.96, "c": "#f87171"}, {"id": "star-fomalhaut", "name": "北落师门", "x": 0.52, "y": 0.78, "mag": 1.16, "c": "#f0f4ff"}, {"id": "star-rigel", "name": "参宿七", "x": 0.84, "y": 0.48, "mag": 0.13, "c": "#93c5fd"}], "lines": [[0, 1], [1, 2], [2, 5], [0, 3]], "dsos": [{"id": "deep-omega-cen", "name": "半人马座 ω", "x": 0.32, "y": 0.4, "mag": 3.7}, {"id": "deep-lmc", "name": "大麦哲伦云", "x": 0.58, "y": 0.28, "mag": 0.9}, {"id": "deep-smc", "name": "小麦哲伦云", "x": 0.44, "y": 0.24, "mag": 2.7}, {"id": "deep-m8", "name": "M8 礁湖星云", "x": 0.2, "y": 0.62, "mag": 6.0}]}};
  var INFO = {"star-polaris": {"name": "北极星", "desc": "经典造父变星与多星系统；位置接近北天极但并非永远如此。", "english": "Polaris"}, "star-vega": {"name": "织女星", "desc": "夏季大三角的一角，曾被用作光度零点的重要参考。", "english": "Vega"}, "star-deneb": {"name": "天津四", "desc": "极高光度的白色超巨星，夏季大三角的一角。", "english": "Deneb"}, "star-altair": {"name": "牛郎星", "desc": "自转很快的主序星，与织女星、天津四构成夏季大三角。", "english": "Altair"}, "star-arcturus": {"name": "大角星", "desc": "一颗演化中的橙巨星，沿北斗斗柄弧线延长容易找到。", "english": "Arcturus"}, "star-capella": {"name": "五车二", "desc": "由两颗演化恒星组成的系统，是北半球冬季亮星。", "english": "Capella"}, "star-betelgeuse": {"name": "参宿四", "desc": "红超巨星，亮度会明显变化，是恒星晚期演化研究对象。", "english": "Betelgeuse"}, "star-rigel": {"name": "参宿七", "desc": "高光度蓝超巨星，位于猎户座脚部。", "english": "Rigel"}, "star-sirius": {"name": "天狼星", "desc": "夜空视星等最亮恒星；它是双星系统，伴星为白矮星天狼星 B。", "english": "Sirius"}, "star-antares": {"name": "心宿二", "desc": "红超巨星，名字意为火星的对手，颜色与火星相似。", "english": "Antares"}, "star-spica": {"name": "角宿一", "desc": "近距离双星系统，位于黄道附近。", "english": "Spica"}, "star-aldebaran": {"name": "毕宿五", "desc": "金牛座的橙巨星，视线上靠近毕星团但并非星团成员。", "english": "Aldebaran"}, "deep-m31": {"name": "仙女座星系", "desc": "本星系群的大型螺旋星系；在极暗天空下可肉眼看到。", "english": "M31"}, "deep-m42": {"name": "猎户座大星云", "desc": "恒星形成区，中央梯形星团照亮周围气体。", "english": "M42"}, "deep-m13": {"name": "武仙座大星团", "desc": "北半球著名球状星团，包含数十万颗恒星。", "english": "M13"}, "deep-m45": {"name": "昴星团", "desc": "明亮的年轻恒星群，常被称为七姊妹星团。", "english": "M45"}, "deep-m57": {"name": "环状星云", "desc": "恒星晚期抛出的气体外壳，望远镜中呈小环状。", "english": "M57"}, "star-canopus": {"name": "老人星", "desc": "南天极亮星，常用于航海与天文定位。", "english": "Canopus"}, "star-fomalhaut": {"name": "北落师门", "desc": "周围有尘埃碎屑盘，是行星形成研究目标。", "english": "Fomalhaut"}, "deep-omega-cen": {"name": "半人马座 ω", "desc": "全天最壮观的球状星团之一，南半球观测佳。", "english": "Omega Cen"}, "deep-lmc": {"name": "大麦哲伦云", "desc": "银河系的卫星星系，南半球肉眼可见。", "english": "LMC"}, "deep-smc": {"name": "小麦哲伦云", "desc": "银河系的卫星星系，南天著名弥散目标。", "english": "SMC"}, "deep-m8": {"name": "M8 礁湖星云", "desc": "银河中心方向的大型恒星形成区。", "english": "M8"}, "__alpha-cen": {"name": "南门二", "desc": "半人马座 α 星，是离太阳最近的恒星系统，由三颗恒星组成；南半球可见。", "english": "Alpha Centauri"}};

  var paneRef = null, bound = false, resizeRef = null;
  var S = {
    hemi: 'north', limit: 2.5, scale: 1, ox: 0, oy: 0,
    overlays: { lines: true, labels: true, dso: true, ecliptic: false },
    cur: null, hover: null
  };

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function resetView() { S.scale = 1; S.ox = 0; S.oy = 0; }

  function render(pane) {
    if (!pane) return;
    paneRef = pane;
    S.hemi = 'north'; S.limit = 2.5; S.cur = null; S.hover = null;
    S.overlays = { lines: true, labels: true, dso: true, ecliptic: false };
    resetView();

    pane.innerHTML =
      '<div class="sm-wrap">' +
      '<div class="sm-box">' +
      '<div class="sm-ctrl">' +
      '<div class="sm-hemi"><button type="button" data-sm-hemi="north" class="is-on">北天</button><button type="button" data-sm-hemi="south">南天</button></div>' +
      '<div class="sm-toggles">' +
      '<button type="button" data-sm-toggle="lines" class="is-on">连线</button>' +
      '<button type="button" data-sm-toggle="labels" class="is-on">名称</button>' +
      '<button type="button" data-sm-toggle="dso" class="is-on">深空</button>' +
      '<button type="button" data-sm-toggle="ecliptic">黄道</button>' +
      '</div>' +
      '<button type="button" class="sm-reset" id="smReset">重置</button>' +
      '</div>' +
      '<div class="sm-canvas-wrap">' +
      '<canvas id="smCanvas" aria-label="现代示意星图，可拖动缩放"></canvas>' +
      '<div class="sm-hover" id="smHover" hidden></div>' +
      '</div>' +
      '<div class="sm-mag">' +
      '<label>极限星等 <input id="smMag" type="range" min="-1.5" max="2.5" step="0.5" value="2.5"><output id="smMagOut">2.5 等</output></label>' +
      '<span class="sm-hint">拖动平移 · 滚轮缩放 · 点击标记看图鉴</span>' +
      '</div>' +
      '</div>' +
      '<div class="sm-info">' +
      '<p class="sm-kicker" id="smKicker">北天 · 示意星图，并非实时星历</p>' +
      '<h4 id="smTitle">选一颗星开始</h4>' +
      '<p id="smDesc">拖动或点击星图上的标记，看看它在图鉴里的条目。</p>' +
      '<a id="smLink" class="sm-link" href="群星.html#atlas=star-sirius">去图鉴看详解 →</a>' +
      '</div></div>';

    var canvas = pane.querySelector('#smCanvas');
    var ctx = canvas.getContext('2d');
    var hoverEl = pane.querySelector('#smHover');
    var W = 0, H = 0;

    function isNarrow() { return Math.min(W, H) < 300; }

    function resize() {
      var r = canvas.getBoundingClientRect();
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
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
      if (!id) return;
      var o = INFO[id];
      S.cur = id;
      var title = pane.querySelector('#smTitle'), desc = pane.querySelector('#smDesc'), link = pane.querySelector('#smLink');
      var kicker = pane.querySelector('#smKicker');
      if (kicker) kicker.textContent = (S.hemi === 'north' ? '北天' : '南天') + ' · 示意星图，并非实时星历';
      if (o) {
        if (title) title.textContent = o.name + (o.english ? ' · ' + o.english : '');
        if (desc) desc.textContent = o.desc || '';
      } else {
        if (title) title.textContent = '';
        if (desc) desc.textContent = '';
      }
      if (link) {
        if (id) { link.href = '群星.html#atlas=' + encodeURIComponent(id); link.style.display = ''; }
        else { link.style.display = 'none'; }
      }
      draw();
    }

    function draw() {
      var scene = SCENES[S.hemi];
      ctx.clearRect(0, 0, W, H);
      var g = ctx.createRadialGradient(W * 0.5, H * 0.48, 10, W * 0.5, H * 0.48, Math.max(W, H) * 0.7);
      g.addColorStop(0, 'rgba(51,69,145,.22)');
      g.addColorStop(1, 'rgba(5,9,24,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);

      for (var i = 0; i < 110; i++) {
        var x = (i * 137.5) % W, y = (i * 89.1) % H;
        ctx.fillStyle = 'rgba(190,205,255,' + (0.10 + (i % 5) * 0.045) + ')';
        ctx.fillRect(x, y, 1, 1);
      }

      if (S.overlays.ecliptic) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255,209,102,.38)';
        ctx.setLineDash([8, 6]);
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(0, H * 0.78);
        ctx.quadraticCurveTo(W * 0.5, H * 0.25, W, H * 0.72);
        ctx.stroke();
        ctx.restore();
      }

      if (S.overlays.lines) {
        ctx.strokeStyle = 'rgba(126,232,250,.38)';
        ctx.lineWidth = 1.25;
        scene.lines.forEach(function (pr) {
          var s1 = scene.stars[pr[0]], s2 = scene.stars[pr[1]];
          if (!s1 || !s2) return;
          var a = project(s1), b = project(s2);
          ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        });
      }

      scene.stars.forEach(function (p) {
        if (p.mag > S.limit) return;
        var q = project(p);
        var rad = Math.max(1.2, (2.6 - p.mag) * 1.25);
        ctx.beginPath();
        ctx.fillStyle = p.c || '#e5edff';
        ctx.globalAlpha = 0.16;
        ctx.arc(q.x, q.y, rad * 3.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.beginPath();
        ctx.fillStyle = S.cur === p.id && p.id ? '#fff1c5' : (p.c || '#e5edff');
        ctx.arc(q.x, q.y, rad, 0, Math.PI * 2);
        ctx.fill();
        if (S.overlays.labels) {
          ctx.fillStyle = 'rgba(214,226,255,.86)';
          ctx.font = '11px "Noto Sans SC","PingFang SC",sans-serif';
          ctx.fillText(p.name, q.x + rad + 6, q.y - 6);
        }
      });

      if (S.overlays.dso) {
        scene.dsos.forEach(function (p) {
          var q = project(p);
          ctx.beginPath();
          ctx.strokeStyle = S.cur === p.id ? '#fff1c5' : 'rgba(140,231,245,.85)';
          ctx.lineWidth = 1.5;
          ctx.arc(q.x, q.y, 7, 0, Math.PI * 2);
          ctx.stroke();
          ctx.beginPath();
          ctx.fillStyle = 'rgba(140,231,245,.3)';
          ctx.arc(q.x, q.y, 3, 0, Math.PI * 2);
          ctx.fill();
          if (S.overlays.labels) {
            ctx.fillStyle = '#b9f3f5';
            ctx.font = '11px "Noto Sans SC","PingFang SC",sans-serif';
            ctx.fillText(p.name, q.x + 10, q.y - 8);
          }
        });
      }

      if (S.hover) {
        ctx.beginPath();
        ctx.strokeStyle = 'rgba(255,241,197,.8)';
        ctx.lineWidth = 1;
        ctx.arc(S.hover.x, S.hover.y, 10, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    function getPos(e) {
      var r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    }

    function hitAt(pos) {
      var scene = SCENES[S.hemi];
      var list = [];
      if (S.overlays.dso) list = list.concat(scene.dsos.map(function (d) { return { kind: 'dso', p: d }; }));
      list = list.concat(scene.stars.map(function (s) { return { kind: 'star', p: s }; }));
      var best = null, dmin = 18;
      list.forEach(function (it) {
        if (it.kind === 'star' && it.p.mag > S.limit) return;
        var q = project(it.p);
        var d = Math.hypot(q.x - pos.x, q.y - pos.y);
        if (d < dmin) { dmin = d; best = it; }
      });
      return best;
    }

    var dragging = false, lastX = 0, lastY = 0, moved = 0;
    canvas.addEventListener('pointerdown', function (e) {
      dragging = true; moved = 0; lastX = e.clientX; lastY = e.clientY;
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { }
    });
    canvas.addEventListener('pointermove', function (e) {
      if (dragging) {
        var dx = e.clientX - lastX, dy = e.clientY - lastY;
        moved += Math.abs(dx) + Math.abs(dy);
        S.ox += dx; S.oy += dy;
        lastX = e.clientX; lastY = e.clientY;
        draw();
        return;
      }
      var pos = getPos(e);
      var hit = hitAt(pos);
      canvas.style.cursor = hit ? 'pointer' : '';
      if (hit) {
        S.hover = project(hit.p);
        if (hoverEl) {
          hoverEl.textContent = hit.p.name;
          hoverEl.style.left = Math.min(pos.x + 12, W - 120) + 'px';
          hoverEl.style.top = Math.max(4, pos.y - 10) + 'px';
          hoverEl.hidden = false;
        }
        draw();
      } else if (S.hover) {
        S.hover = null;
        if (hoverEl) hoverEl.hidden = true;
        draw();
      }
    });
    function endPointer(e) {
      if (!dragging) return;
      dragging = false;
      if (moved > 5) return;
      var hit = hitAt(getPos(e));
      if (hit) select(hit.p.id || '');
    }
    canvas.addEventListener('pointerup', endPointer);
    canvas.addEventListener('pointercancel', function () { dragging = false; });
    canvas.addEventListener('pointerleave', function () {
      if (S.hover) { S.hover = null; if (hoverEl) hoverEl.hidden = true; draw(); }
    });
    canvas.addEventListener('wheel', function (e) {
      e.preventDefault();
      S.scale = Math.max(0.65, Math.min(2.5, S.scale * (e.deltaY < 0 ? 1.1 : 0.9)));
      draw();
    }, { passive: false });

    pane.querySelectorAll('[data-sm-hemi]').forEach(function (b) {
      b.addEventListener('click', function () {
        S.hemi = b.getAttribute('data-sm-hemi');
        resetView(); S.cur = null; S.hover = null;
        pane.querySelectorAll('[data-sm-hemi]').forEach(function (x) { x.classList.toggle('is-on', x === b); });
        if (hoverEl) hoverEl.hidden = true;
        var kicker = pane.querySelector('#smKicker');
        if (kicker) kicker.textContent = (S.hemi === 'north' ? '北天' : '南天') + ' · 示意星图，并非实时星历';
        var title = pane.querySelector('#smTitle'), desc = pane.querySelector('#smDesc'), link = pane.querySelector('#smLink');
        if (title) title.textContent = '选一颗星开始';
        if (desc) desc.textContent = '拖动或点击星图上的标记，看看它在图鉴里的条目。';
        if (link) link.style.display = 'none';
        draw();
      });
    });
    pane.querySelectorAll('[data-sm-toggle]').forEach(function (b) {
      b.addEventListener('click', function () {
        var k = b.getAttribute('data-sm-toggle');
        S.overlays[k] = !S.overlays[k];
        b.classList.toggle('is-on', S.overlays[k]);
        draw();
      });
    });
    var mag = pane.querySelector('#smMag');
    if (mag) mag.addEventListener('input', function () {
      S.limit = +mag.value;
      var out = pane.querySelector('#smMagOut');
      if (out) out.textContent = S.limit.toFixed(1) + ' 等';
      draw();
    });
    pane.querySelector('#smReset').addEventListener('click', function () {
      resetView();
      if (hoverEl) hoverEl.hidden = true;
      S.hover = null;
      draw();
    });

    resizeRef = resize;
    if (!bound) {
      bound = true;
      window.addEventListener('resize', function () {
        if (resizeRef && paneRef && document.body.contains(paneRef)) resizeRef();
      });
    }
    resize();
  }

  return { render: render };
})();
