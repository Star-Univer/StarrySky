/* ==========================================================================
   古星图 · 「盖图」：由星表即时生成的北极方位投影星图（2026-12-20 汲取）
   --------------------------------------------------------------------------
   来自 starry_sky_atlas.html 的思路：平面图不再只靠一张预生成的 SVG 资产，
   而是直接把同一份星表（window.__sky3dData + OfficialStarLore）在浏览器里
   渲染成 SVG —— 星表改一处，摹本、盖图、立体天球三处同步。

   · 北极在圆心：赤纬 +90° 在中心，赤纬 −60° 在外圈（r = (90−dec)/150·820）
   · 赤经按上北下南左西右东排布：RA 0h 在上，6h 在右，12h 在下，18h 在左
   · 四象配色：东方苍龙青绿、北方玄武玄蓝、西方白虎素白、南方朱雀朱红
   · 银河带、赤纬圈、时角线、三垣（紫微/太微/天市）一应俱全
   · 分组以 4 组/16ms 挂载（setTimeout，不用 rAF，避免后台标签页被节流）
   · 节点 class 与摹本一致（chart-mz / chart-mz-name / asterism / ast-name），
     所以 skychart.js 的点击委托、高亮、导航可以直接复用
   ========================================================================== */
window.SkyPlan = (function () {
  'use strict';

  var DATA = window.__sky3dData || {};
  var LORE = window.OfficialStarLore || {};
  var NS = 'http://www.w3.org/2000/svg';

  /* 四象配色：青 / 黑（玄）/ 白 / 赤 —— 古天文四象的本色 */
  var GCOL = {
    '东方苍龙': '#63b79b',
    '北方玄武': '#5fa8cf',
    '西方白虎': '#eef5ff',
    '南方朱雀': '#de7a60'
  };
  /* 三垣配色取 OfficialStarLore 里的系统色，并在深底上提亮一档 */
  var SCOL = {
    '紫微垣': '#e08b6f',
    '太微垣': '#e2b16c',
    '天市垣': '#6fc4a6'
  };
  var GROUPS4 = ['东方苍龙', '北方玄武', '西方白虎', '南方朱雀'];

  var CX = 1000, CY = 1000;
  var RMAX = 820;
  var CUT = 60;            /* 南天只画到赤纬 −60°（本页星表最南 −52.7°） */
  var D2R = Math.PI / 180;

  var built = false, building = false;

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function f(n) { return Math.round(n * 10) / 10; }

  /* 北极方位投影：赤纬 +90° → 圆心，赤纬 −60° → 外圈 */
  function P(ra, dec) {
    var d = Math.max(-CUT, Math.min(90, dec));
    var r = ((90 - d) / (90 + CUT)) * RMAX;
    var a = (ra - 90) * D2R;
    return [CX + Math.cos(a) * r, CY + Math.sin(a) * r];
  }
  function ringR(dec) {
    var d = Math.max(-CUT, Math.min(90, dec));
    return ((90 - d) / (90 + CUT)) * RMAX;
  }

  function colorOf(m) {
    if (m.group === '紫微垣') return SCOL['紫微垣'];
    return GCOL[m.group] || '#eef5ff';
  }

  /* ---------- 背景：底、银河、赤纬圈、时角线、四象方位 ---------- */
  function staticMarkup() {
    var h = [];
    h.push('<defs>' +
      '<radialGradient id="plan-bg" cx="50%" cy="50%" r="50%">' +
      '<stop offset="0%" stop-color="#12244a" stop-opacity=".95"/>' +
      '<stop offset="62%" stop-color="#081326" stop-opacity=".97"/>' +
      '<stop offset="100%" stop-color="#040810" stop-opacity="1"/>' +
      '</radialGradient>' +
      '<filter id="plan-glow" x="-60%" y="-60%" width="220%" height="220%">' +
      '<feGaussianBlur stdDeviation="5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>' +
      '</filter>' +
      '</defs>');

    /* 底盘与外圈 */
    h.push('<circle cx="1000" cy="1000" r="955" fill="url(#plan-bg)" stroke="rgba(140,180,240,.34)" stroke-width="2"/>');
    h.push('<circle cx="1000" cy="1000" r="918" fill="none" stroke="rgba(140,180,240,.14)" stroke-width="1.2"/>');

    /* 银河：由银道大圆采样后投影，而非手绘曲线 */
    var gnp = [Math.cos(27.1284 * D2R) * Math.cos(192.8595 * D2R),
               Math.cos(27.1284 * D2R) * Math.sin(192.8595 * D2R),
               Math.sin(27.1284 * D2R)];
    var ux = [-gnp[1], gnp[0], 0];
    var ul = Math.sqrt(ux[0] * ux[0] + ux[1] * ux[1] + ux[2] * ux[2]) || 1;
    ux = [ux[0] / ul, ux[1] / ul, ux[2] / ul];
    var vx = [gnp[1] * ux[2] - gnp[2] * ux[1], gnp[2] * ux[0] - gnp[0] * ux[2], gnp[0] * ux[1] - gnp[1] * ux[0]];
    var segs = [], cur = null;
    for (var t = 0; t <= 360; t += 4) {
      var a = t * D2R;
      var w = [ux[0] * Math.cos(a) + vx[0] * Math.sin(a),
               ux[1] * Math.cos(a) + vx[1] * Math.sin(a),
               ux[2] * Math.cos(a) + vx[2] * Math.sin(a)];
      var dec = Math.asin(w[2]) / D2R;
      if (dec < -58) { cur = null; continue; }
      var ra = Math.atan2(w[1], w[0]) / D2R;
      if (ra < 0) ra += 360;
      if (!cur) { cur = []; segs.push(cur); }
      cur.push(P(ra, dec));
    }
    var mw = segs.map(function (seg) {
      return seg.map(function (q, i) { return (i ? 'L' : 'M') + f(q[0]) + ' ' + f(q[1]); }).join('');
    }).join(' ');
    h.push('<g class="plan-mw" fill="none" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="' + mw + '" stroke="rgba(150,195,255,.05)" stroke-width="150"/>' +
      '<path d="' + mw + '" stroke="rgba(170,205,255,.055)" stroke-width="92"/></g>');

    /* 赤纬圈 + 时角线 */
    var grid = '<g class="plan-grid" fill="none" stroke="rgba(150,190,255,.16)" stroke-width="1.3">';
    [60, 30, 0, -30, -60].forEach(function (d) {
      grid += '<circle cx="1000" cy="1000" r="' + f(ringR(d)) + '"/>';
    });
    for (var k = 0; k < 12; k++) {
      var ang = (k * 30 - 90) * D2R;
      grid += '<line x1="' + f(CX + Math.cos(ang) * 18) + '" y1="' + f(CY + Math.sin(ang) * 18) +
        '" x2="' + f(CX + Math.cos(ang) * RMAX) + '" y2="' + f(CY + Math.sin(ang) * RMAX) + '"/>';
    }
    grid += '</g>';
    h.push(grid);

    /* 赤纬刻度说明 / 时角（0h 6h 12h 18h） */
    var gtxt = '<g class="plan-grid-text" fill="rgba(170,200,240,.55); font-size:22px; font-family:serif; text-anchor="middle">';
    [[0, '0h'], [90, '6h'], [180, '12h'], [270, '18h']].forEach(function (it) {
      var ang = (it[0] - 90) * D2R;
      var rr = RMAX + 58;
      gtxt += '<text x="' + f(CX + Math.cos(ang) * rr) + '" y="' + f(CY + Math.sin(ang) * rr + 8) + '">' + it[1] + '</text>';
    });
    /* 赤纬圈标注：沿西南方向斜线排 */
    [60, 30, 0, -30, -60].forEach(function (d) {
      var rr = ringR(d);
      var ang = 135 * D2R;
      gtxt += '<text x="' + f(CX + Math.cos(ang) * rr - 30) + '" y="' + f(CY + Math.sin(ang) * rr - 8) + '" font-size="19" fill="rgba(160,190,230,.42)">' + (d > 0 ? '+' : '') + d + '°</text>';
    });
    gtxt += '</g>';
    h.push(gtxt);

    /* 四象方位（按该象所有星的平均方向定位置，贴着外圈） */
    var card = '<g class="plan-cardinals" font-family="serif" font-size="34" letter-spacing="8" text-anchor="middle" opacity=".82">';
    var m28set = {};
    (LORE.MAN28 || []).forEach(function (x) { m28set[x.full] = 1; });
    GROUPS4.forEach(function (g) {
      var mx = 0, my = 0, n = 0;
      (DATA.mansions || []).forEach(function (m) {
        if (m.group !== g) return;
        if (LORE.MAN28 && LORE.MAN28.length && !m28set[m.zh]) return; /* 四象方位只按二十八宿算 */
        m.stars.forEach(function (s) {
          var q = P(s[1], s[2]); mx += q[0]; my += q[1]; n++;
        });
      });
      if (!n) return;
      mx /= n; my /= n;
      var ang = Math.atan2(my - CY, mx - CX);
      var rr = RMAX + 88;
      var x = CX + Math.cos(ang) * rr, y = CY + Math.sin(ang) * rr + 11;
      card += '<text x="' + f(x) + '" y="' + f(y) + '" fill="' + GCOL[g] + '" fill-opacity=".55">' + g + '</text>';
    });
    card += '</g>';
    h.push(card);

    /* 标题与落款 */
    h.push('<g class="plan-title" font-family="serif" text-anchor="middle">' +
      '<text x="1000" y="72" font-size="46" fill="#eaf2ff" letter-spacing="10" fill-opacity=".9">北极盖图</text>' +
      '<text x="1000" y="108" font-size="22" fill="#9fb6d8" letter-spacing="5" fill-opacity=".8">三垣二十八宿 · 据星表即时生成 · 北极方位投影</text>' +
      '<text x="1000" y="1958" font-size="21" fill="#7f93ad" letter-spacing="3">同心圆为赤纬（外圈 −60°）· 示意星图，非实时星历 · 零外部依赖</text>' +
      '</g>');

    return h.join('');
  }

  /* ---------- 单组星官（28 宿 + 附录，按四象配色） ---------- */
  function mansionMarkup(m, labelPos) {
    var col = colorOf(m);
    var stars = m.stars || [];
    var pts = stars.map(function (s) { return P(s[1], s[2]); });

    var lineD = (m.lines || []).map(function (pr) {
      var a = pts[pr[0]], b = pts[pr[1]];
      if (!a || !b) return '';
      return 'M' + f(a[0]) + ' ' + f(a[1]) + 'L' + f(b[0]) + ' ' + f(b[1]);
    }).join('');
    var out = '<g class="chart-mz" data-mz="' + esc(m.zh) + '">';
    out += '<title>' + esc(m.zh) + ' · ' + esc(m.group || '') + ' · ' + stars.length + ' 星</title>';
    if (lineD) out += '<path class="chart-mz-line" d="' + lineD + '" style="fill:none;stroke:' + col + ';stroke-opacity:.42;stroke-width:2.2;stroke-linecap:round"/>';

    var sx = 0, sy = 0;
    out += '<g class="chart-mz-stars">';
    stars.forEach(function (s, i) {
      var q = pts[i];
      sx += q[0]; sy += q[1];
      var r = Math.max(2.4, Math.min(8.5, (5.8 - s[3]) * 1.5));
      if (s[3] < 2.4) {
        out += '<circle cx="' + f(q[0]) + '" cy="' + f(q[1]) + '" r="' + f(r * 2.8) + '" style="fill:' + col + ';fill-opacity:.13;stroke:none"/>';
      }
      out += '<circle cx="' + f(q[0]) + '" cy="' + f(q[1]) + '" r="' + f(r) + '" style="fill:' + col + ';fill-opacity:.92;stroke:none"/>';
    });
    out += '</g>';

    if (stars.length) {
      var lx = labelPos ? labelPos[0] : sx / stars.length;
      var ly = labelPos ? labelPos[1] : sy / stars.length - 22;
      out += '<text class="chart-mz-name" data-mz="' + esc(m.zh) + '" x="' + f(lx) + '" y="' + f(ly) +
        '" text-anchor="middle" style="font-family:serif;font-size:23px;fill:' + col + ';fill-opacity:.9;paint-order:stroke;stroke:#050a14;stroke-width:5px;stroke-opacity:.82">' + esc(m.zh) + '</text>';
    }
    out += '</g>';
    return out;
  }

  /* ---------- 三垣 ---------- */
  function systemMarkup(sys, labelPos) {
    var col = SCOL[sys.name] || '#eaf2ff';
    var stars = sys.stars || [];
    var pts = stars.map(function (s) { return P(s[1], s[2]); });
    var out = '<g class="asterism" data-name="' + esc(sys.name) + '">';
    out += '<title>' + esc(sys.name) + ' · ' + (sys.sub || '垣') + ' · ' + stars.length + ' 星</title>';
    var sx = 0, sy = 0;
    out += '<g class="ast-stars">';
    stars.forEach(function (s, i) {
      var q = pts[i]; sx += q[0]; sy += q[1];
      var r = Math.max(2.2, Math.min(7.5, (5.8 - s[3]) * 1.35));
      out += '<circle cx="' + f(q[0]) + '" cy="' + f(q[1]) + '" r="' + f(r) + '" style="fill:' + col + ';fill-opacity:.88;stroke:none"/>';
    });
    out += '</g>';
    if (stars.length) {
      var lx = labelPos ? labelPos[0] : sx / stars.length;
      var ly = labelPos ? labelPos[1] : sy / stars.length;
      out += '<text class="ast-name" data-mz="' + esc(sys.name) + '" data-name="' + esc(sys.name) + '" x="' + f(lx) + '" y="' + f(ly) +
        '" text-anchor="middle" style="font-family:serif;font-size:27px;letter-spacing:4px;fill:' + col + ';fill-opacity:.92;paint-order:stroke;stroke:#050a14;stroke-width:6px;stroke-opacity:.85">' + esc(sys.name) + '</text>';
    }
    out += '</g>';
    return out;
  }

  function activeKey() {
    var b = document.querySelector('#chartList .chart-xiu.is-active');
    return (b && b.getAttribute('data-xiu')) || '角宿';
  }

  /* ---------- 标签排布：星官重心 + 贪心避让，减少 28 个名字互相压住 ---------- */
  function computeLabels() {
    var placed = [];
    var out = {};
    function centroid(stars) {
      var x = 0, y = 0;
      stars.forEach(function (s) { var q = P(s[1], s[2]); x += q[0]; y += q[1]; });
      return [x / stars.length, y / stars.length];
    }
    function place(x, y, text, size) {
      var w = text.length * size * 1.1 + 14, h = size + 14;
      var cands = [[0, 0], [0, -34], [0, 34], [40, 0], [-40, 0], [34, -30], [-34, -30],
                   [34, 30], [-34, 30], [0, -64], [0, 64], [72, 0], [-72, 0],
                   [60, -48], [-60, -48], [60, 48], [-60, 48]];
      for (var c = 0; c < cands.length; c++) {
        var px = x + cands[c][0], py = y + cands[c][1];
        var box = { x: px - w / 2, y: py - h + 6, w: w, h: h };
        var hit = false;
        for (var k = 0; k < placed.length; k++) {
          var b = placed[k];
          if (!(box.x + box.w < b.x || box.x > b.x + b.w || box.y + box.h < b.y || box.y > b.y + b.h)) { hit = true; break; }
        }
        if (!hit) { placed.push(box); return [px, py]; }
      }
      return [x, y];
    }
    (DATA.mansions || []).forEach(function (m) {
      if (!m.stars.length) return;
      var c = centroid(m.stars);
      var x = c[0], y = c[1] - 26;
      var ddx = x - CX, ddy = y - CY, dl = Math.hypot(ddx, ddy) || 1;
      if (dl < 150) { x += (ddx / dl) * 34; y += (ddy / dl) * 34; }
      out[m.zh] = place(x, y, m.zh, 23);
    });
    (DATA.systems || []).forEach(function (sys) {
      if (!sys.stars.length) return;
      var c = centroid(sys.stars);
      out[sys.name] = place(c[0], c[1] - 30, sys.name, 26);
    });
    return out;
  }

  /* ---------- 构建（一次性，分帧挂载星官组） ---------- */
  function ensure() {
    if (built || building) return;
    var stage = document.getElementById('chartStage');
    if (!stage) return;
    building = true;

    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 2000 2000');
    svg.setAttribute('class', 'chart-root plan-root');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', '数据生成的北极盖图：北极在圆心，含三垣二十八宿');
    svg.innerHTML = staticMarkup() +
      '<g class="plan-mansions"></g>' +
      '<g class="plan-systems"></g>';
    stage.appendChild(svg);

    var mhost = svg.querySelector('.plan-mansions');
    var LABELS = computeLabels();
    var queue = (DATA.mansions || []).map(function (m) { return mansionMarkup(m, LABELS[m.zh]); });
    var idx = 0;

    function frag(html) {
      var t = document.createElementNS(NS, 'svg');
      t.innerHTML = html;
      return t.firstElementChild;
    }
    function batch() {
      var end = Math.min(idx + 4, queue.length);
      for (; idx < end; idx++) {
        var node = frag(queue[idx]);
        if (node) mhost.appendChild(node);
      }
      if (idx < queue.length) setTimeout(batch, 16);
      else finish();
    }
    function finish() {
      var shost = svg.querySelector('.plan-systems');
      (DATA.systems || []).forEach(function (sys) {
        var node = frag(systemMarkup(sys, LABELS[sys.name]));
        if (node) shost.appendChild(node);
      });
      built = true;
      building = false;
      if (window.SkyChart && typeof window.SkyChart.highlight === 'function') {
        try { window.SkyChart.highlight(activeKey(), true); } catch (e) { }
      }
    }
    setTimeout(batch, 16);
  }

  return { ensure: ensure, rebuild: function () { built = false; building = false; var old = document.querySelector('#chartStage .plan-root'); if (old) old.remove(); ensure(); } };
})();
