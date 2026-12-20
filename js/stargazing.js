/* ==========================================================================
   天文学-观测.html · 观星入门互动（2026-12-20 融入）
   --------------------------------------------------------------------------
   ① 波特尔（Bortle）暗空等级模拟器：1–9 级滑块，实时预览可见星数、
      银河可见度、极限星等与文字说明
   ② 四季星座查找器：春/夏/秋/冬 各推荐一个容易认的星座，
      用真值 points/lines 画成 SVG（数据来自 assets/constellation-guide.js）
   ========================================================================== */
(function () {
  'use strict';

  /* ------------------------------ ① Bortle ------------------------------ */
  var BORTLE = {
    1: { label: '1 级 · 极佳暗空', mag: 7.9, mw: '银河极其明亮，可见暗带与尘埃结构；黄道光、气辉肉眼可见', desc: '典型的原始暗空，常见于荒野、高山与海面。' },
    2: { label: '2 级 · 典型暗空', mag: 7.4, mw: '银河清晰可见，夏夜结构丰富；气辉隐约可见', desc: '远离城市的暗空，常见于偏远乡村与高原。' },
    3: { label: '3 级 · 乡村天空', mag: 6.9, mw: '银河肉眼可见，但细节较少', desc: '乡村环境，地平线附近仍有轻微光污染。' },
    4: { label: '4 级 · 乡村—郊区过渡', mag: 6.4, mw: '银河较淡，需要一定暗适应；明亮部分依稀可辨', desc: '乡村与近郊之间，地平线有较明显光晕。' },
    5: { label: '5 级 · 郊区天空', mag: 5.9, mw: '银河几乎不可见，仅在极暗适应下隐约可辨', desc: '郊区天空，天顶仍有可观的星空，但暗弱星被洗净。' },
    6: { label: '6 级 · 明亮郊区', mag: 5.4, mw: '银河不可见，天顶带淡灰色光', desc: '明亮郊区，肉眼只能看到较亮的星与行星。' },
    7: { label: '7 级 · 郊区—城市过渡', mag: 4.9, mw: '银河不可见', desc: '靠近城市，天空呈灰白色，暗星被光污染吞没。' },
    8: { label: '8 级 · 城市天空', mag: 4.4, mw: '银河不可见', desc: '城市天空，只有少数亮星可见。' },
    9: { label: '9 级 · 市中心天空', mag: 3.9, mw: '银河不可见', desc: '市中心最亮天空，仅能辨认少数亮星与行星。' }
  };

  var range = document.getElementById('bortleRange');
  var canvas = document.getElementById('bortleCanvas');
  if (range && canvas && canvas.getContext) {
    var ctx = canvas.getContext('2d');
    var fixedStars = [];
    (function () {
      var seed = 20261220;
      function rnd() { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; }
      for (var i = 0; i < 420; i++) {
        fixedStars.push({
          x: rnd(), y: rnd(), mag: 3.4 + rnd() * 4.6,
          tw: 0.6 + rnd() * 0.5
        });
      }
    })();

    var sortedStars = fixedStars.slice().sort(function (a, b) { return a.mag - b.mag; });

    function lerp(a, b, t) { return a + (b - a) * t; }
    function mix(c1, c2, t) {
      return [Math.round(lerp(c1[0], c2[0], t)), Math.round(lerp(c1[1], c2[1], t)), Math.round(lerp(c1[2], c2[2], t))];
    }

    function drawBortle() {
      var level = Math.max(1, Math.min(9, parseInt(range.value, 10) || 1));
      var r = canvas.getBoundingClientRect();
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var W = Math.max(1, r.width), H = Math.max(1, r.height);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      var t = (level - 1) / 8; /* 0 = class 1, 1 = class 9 */
      /* 天空底色：从近黑到城市灰蓝 */
      var top = mix([2, 3, 12], [36, 40, 62], t);
      var bot = mix([6, 9, 22], [74, 66, 78], t);
      var g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, 'rgb(' + top.join(',') + ')');
      g.addColorStop(1, 'rgb(' + bot.join(',') + ')');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);

      /* 光污染地平线光晕：城市越亮越强 */
      var glow = ctx.createRadialGradient(W * 0.5, H * 1.05, 10, W * 0.5, H * 1.05, W * 0.75);
      glow.addColorStop(0, 'rgba(255,196,120,' + (0.05 + t * 0.5) + ')');
      glow.addColorStop(0.5, 'rgba(160,150,210,' + (0.02 + t * 0.22) + ')');
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, W, H);

      /* 银河：只在 1–4 级隐约、清晰递减 */
      var B = BORTLE[level];
      var mwAlpha = level <= 4 ? (0.34 - (level - 1) * 0.09) : 0;
      if (mwAlpha > 0) {
        ctx.save();
        ctx.translate(W * 0.5, H * 0.5);
        ctx.rotate(-0.45);
        for (var k = 0; k < 3; k++) {
          var eg = ctx.createLinearGradient(-W * 0.5, 0, W * 0.5, 0);
          eg.addColorStop(0, 'rgba(170,190,255,0)');
          eg.addColorStop(0.5, 'rgba(190,205,255,' + (mwAlpha * (1 - k * 0.3)) + ')');
          eg.addColorStop(1, 'rgba(170,190,255,0)');
          ctx.fillStyle = eg;
          ctx.beginPath();
          ctx.ellipse(0, 0, W * 0.55, H * (0.07 - k * 0.018), 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      /* 星星：按暗空等级决定可见数量（等级越高，暗星被光污染吞得越多） */
      var FRAC = [1, 0.92, 0.8, 0.62, 0.42, 0.26, 0.15, 0.075, 0.03];
      var showN = Math.round(sortedStars.length * FRAC[level - 1]);
      for (var si = 0; si < showN; si++) {
        var s = sortedStars[si];
        var a = Math.max(0.2, Math.min(1, (7.9 - s.mag) * 0.42 + 0.35));
        var rad = Math.max(0.5, (8.0 - s.mag) * 0.33);
        ctx.globalAlpha = a;
        ctx.fillStyle = s.mag < 4.6 ? '#fff6dd' : '#e8efff';
        ctx.beginPath();
        ctx.arc(s.x * W, s.y * H, rad, 0, Math.PI * 2);
        ctx.fill();
        if (s.mag < 4.2) {
          ctx.globalAlpha = a * 0.18;
          ctx.beginPath();
          ctx.arc(s.x * W, s.y * H, rad * 3.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;

      var badge = document.getElementById('bortleBadge');
      var magOut = document.getElementById('bortleMag');
      var mwOut = document.getElementById('bortleMW');
      var desc = document.getElementById('bortleDesc');
      var valOut = document.getElementById('bortleVal');
      if (valOut) valOut.textContent = level;
      if (badge) badge.textContent = B.label;
      if (magOut) magOut.textContent = '约 ' + B.mag.toFixed(1) + ' 等';
      if (mwOut) mwOut.textContent = B.mw;
      if (desc) desc.textContent = B.desc;
    }

    range.addEventListener('input', drawBortle);
    window.addEventListener('resize', drawBortle);
    drawBortle();
  }

  /* --------------------------- ② 四季星座查找器 --------------------------- */
  var GUIDE = window.CONSTELLATION_GUIDE || [];
  var seasonBtns = document.getElementById('seasonBtns');
  var seasonHost = document.getElementById('seasonShow');
  if (seasonBtns && seasonHost) {
    var SEASONS = [
      { key: 'spring', label: '春', code: 'UMA', tip: '北斗七星是春季夜空最醒目的路标。' },
      { key: 'summer', label: '夏', code: 'CYG', tip: '夏夜「夏季大三角」的一角：天津四与天鹅的十字。' },
      { key: 'autumn', label: '秋', code: 'PEG', tip: '秋季四边形是飞马座的主体，好认又好用。' },
      { key: 'winter', label: '冬', code: 'ORI', tip: '猎户的三颗腰带星排成一线，冬季最易辨认。' }
    ];
    var curSeason = 'winter';

    function pickCon(code, seasonKey) {
      var s = null;
      for (var i = 0; i < GUIDE.length; i++) if (GUIDE[i].code === code) s = GUIDE[i];
      if (!s) return null;
      return { data: s, tip: (SEASONS.filter(function (x) { return x.key === seasonKey; })[0] || {}).tip || '' };
    }

    function drawSeason(key) {
      curSeason = key;
      var def = SEASONS.filter(function (x) { return x.key === key; })[0] || SEASONS[3];
      var p = pickCon(def.code, key);
      if (!p) return;
      var s = p.data;
      var W = 320, H = 220, pad = 28;
      var pts = (s.points || []).map(function (pt) {
        return [pad + pt[0] * (W - pad * 2), pad + pt[1] * (H - pad * 2)];
      });
      var lines = (s.lines || []).map(function (l) {
        return '<line x1="' + pts[l[0]][0].toFixed(1) + '" y1="' + pts[l[0]][1].toFixed(1) +
          '" x2="' + pts[l[1]][0].toFixed(1) + '" y2="' + pts[l[1]][1].toFixed(1) +
          '" stroke="rgba(148,185,255,.55)" stroke-width="1.2" />';
      }).join('');
      var dots = pts.map(function (pt, i) {
        return '<circle cx="' + pt[0].toFixed(1) + '" cy="' + pt[1].toFixed(1) + '" r="' + (i === 0 ? 4.2 : 2.4) + '" fill="' + (i === 0 ? '#fff1c5' : '#dce8ff') + '" />';
      }).join('');
      seasonHost.innerHTML =
        '<svg class="season-svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + s.name + '示意图">' +
        '<rect width="' + W + '" height="' + H + '" fill="rgba(6,12,26,.5)" rx="12" />' +
        '<g opacity=".6">' + lines + '</g><g>' + dots + '</g></svg>' +
        '<div class="season-info">' +
        '<p class="season-kicker">' + def.label + '季 · ' + s.code + '</p>' +
        '<h3>' + s.name + ' <span>' + (s.english || '') + '</span></h3>' +
        '<p>' + (s.description || '') + '</p>' +
        '<p class="season-tip">' + p.tip + '</p>' +
        '<p class="season-meta">代表恒星：' + (s.stars || '—') + ' · 最佳季节：' + (s.seasonShort || '—') + '</p>' +
        '</div>';
    }

    seasonBtns.innerHTML = SEASONS.map(function (x) {
      return '<button type="button" class="season-btn' + (x.key === curSeason ? ' is-on' : '') + '" data-season="' + x.key + '">' + x.label + '</button>';
    }).join('');
    seasonBtns.addEventListener('click', function (e) {
      var b = e.target.closest('[data-season]');
      if (!b) return;
      seasonBtns.querySelectorAll('.season-btn').forEach(function (x) { x.classList.toggle('is-on', x === b); });
      drawSeason(b.getAttribute('data-season'));
    });
    drawSeason(curSeason);
  }
})();
