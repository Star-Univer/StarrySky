/* ==========================================================================
   三维天球 · 球心为观察点（2026-12-18）
   --------------------------------------------------------------------------
   · 球心 = 观察者：人站在天球中心向外看
   · 纯 canvas 2D 手工透视投影，零依赖，不加载任何库
   · 数据：assets/sky3d.js（赤经/赤纬，单位：度）
   · 操作：按住拖动旋转；滚轮 / 双指缩放；点星点打开详解
   ========================================================================== */
window.Sky3D = (function () {
  'use strict';

  var DATA = window.__sky3dData;
  var D2R = Math.PI / 180;

  var state = {
    on: false,
    yaw: 201.3,      /* 初始朝向：角宿附近 */
    pitch: -8,
    fov: 78,         /* 视场角（度） */
    active: null,
    hover: -1,
    drag: null,
    ready: false,
    mouse: { x: 0, y: 0 }
  };

  var wrap = null, canvas = null, ctx = null;
  var W = 0, H = 0, dpr = 1;
  var stars = [], groups = [], grid = [], bgStars = [], mwBand = [];
  var pointers = {};
  var pending = 0;
  var lastF = 0, lastCx = 0, lastCy = 0;

  /* ---------- 数学小工具 ---------- */
  function unit(ra, dec) {
    var r = ra * D2R, d = dec * D2R, cd = Math.cos(d);
    return [cd * Math.cos(r), cd * Math.sin(r), Math.sin(d)];
  }
  function cross(a, b) {
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  }
  function norm(v) {
    var l = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) || 1;
    return [v[0] / l, v[1] / l, v[2] / l];
  }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  /* ---------- 数据准备 ---------- */
  function build() {
    stars = []; groups = [];

    if (!DATA) return;

    DATA.mansions.forEach(function (m) {
      var idx = [];
      m.stars.forEach(function (s) {
        var v = unit(s[1], s[2]);
        stars.push({ x: v[0], y: v[1], z: v[2], mag: s[3], zh: s[0], color: s[4],
                     group: m.zh, kind: 'm' });
        idx.push(stars.length - 1);
      });
      groups.push({ key: m.zh, name: m.zh, kind: 'm', group: m.group, color: null,
                    stars: idx, lines: m.lines || [] });
    });

    DATA.systems.forEach(function (s) {
      var idx = [];
      s.stars.forEach(function (st) {
        var v = unit(st[1], st[2]);
        stars.push({ x: v[0], y: v[1], z: v[2], mag: st[3], zh: st[0], color: 'white',
                     group: s.name, kind: 's', sysColor: s.color });
        idx.push(stars.length - 1);
      });
      groups.push({ key: s.name, name: s.name, kind: 's', group: s.sub || '三垣', color: s.color,
                    stars: idx, lines: s.lines || [] });
    });

    /* 每组重心（单位向量），标签用 */
    groups.forEach(function (g) {
      var x = 0, y = 0, z = 0;
      g.stars.forEach(function (si) {
        var s = stars[si]; x += s.x; y += s.y; z += s.z;
      });
      var l = Math.sqrt(x * x + y * y + z * z) || 1;
      g.cx = x / l; g.cy = y / l; g.cz = z / l;
    });

    /* 背景微星（固定种子，弥补真实星数少） */
    var seed = 20261218;
    function rnd() { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; }
    bgStars = [];
    for (var i = 0; i < 520; i++) {
      var zz = rnd() * 2 - 1;
      var a = rnd() * Math.PI * 2;
      var rr = Math.sqrt(Math.max(0, 1 - zz * zz));
      bgStars.push({ x: rr * Math.cos(a), y: rr * Math.sin(a), z: zz,
                     r: 0.35 + rnd() * 0.65, o: 0.10 + rnd() * 0.32 });
    }

    /* 经纬网 + 黄道 + 银河带（都是单位向量的折线） */
    grid = [];
    [-60, -30, 0, 30, 60].forEach(function (d) {
      var pts = [];
      for (var ra = 0; ra <= 360; ra += 4) pts.push(unit(ra, d));
      grid.push(pts);
    });
    for (var ra2 = 0; ra2 < 360; ra2 += 30) {
      var pts2 = [];
      for (var d2 = -80; d2 <= 80; d2 += 4) pts2.push(unit(ra2, d2));
      grid.push(pts2);
    }
    /* 黄道（斜 23.44° 的大圆） */
    var eps = 23.44 * D2R, ecl = [];
    for (var l = 0; l <= 360; l += 4) {
      var lr = l * D2R;
      ecl.push([Math.cos(lr), Math.sin(lr) * Math.cos(eps), Math.sin(lr) * Math.sin(eps)]);
    }
    grid.push(ecl);

    /* 银河带：银北极在 (192.8595°, 27.1284°)，取它的垂面画大圆 */
    var gp = unit(192.8595, 27.1284);
    var a0 = Math.abs(gp[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1];
    var u = norm(cross(gp, a0));
    var v = norm(cross(gp, u));
    mwBand = [];
    for (var t = 0; t <= 360; t += 3) {
      var tr = t * D2R;
      mwBand.push([
        u[0] * Math.cos(tr) + v[0] * Math.sin(tr),
        u[1] * Math.cos(tr) + v[1] * Math.sin(tr),
        u[2] * Math.cos(tr) + v[2] * Math.sin(tr)
      ]);
    }
  }

  /* ---------- 相机基 ---------- */
  function basis() {
    var ra = state.yaw * D2R, dec = state.pitch * D2R;
    var cd = Math.cos(dec);
    var F = [cd * Math.cos(ra), cd * Math.sin(ra), Math.sin(dec)];
    /* 右向量 R = normalize(F × up)；pitch 已夹在 ±85°，不会退化 */
    var R = norm([F[1], -F[0], 0]);
    var U = cross(R, F);
    return { F: F, R: U ? R : R, U: U };
  }

  function proj(v, B, f, cx, cy) {
    /* 恒星对象是 {x,y,z}，网格/重心是 [x,y,z]，两种都认 */
    var vx = v[0] === undefined ? v.x : v[0];
    var vy = v[1] === undefined ? v.y : v[1];
    var vz = v[2] === undefined ? v.z : v[2];
    var zv = vx * B.F[0] + vy * B.F[1] + vz * B.F[2];
    if (zv <= 0.06) return null;
    var xv = vx * B.R[0] + vy * B.R[1] + vz * B.R[2];
    var yv = vx * B.U[0] + vy * B.U[1] + vz * B.U[2];
    return { x: cx + f * xv / zv, y: cy - f * yv / zv, z: zv };
  }

  /* ---------- 绘制 ---------- */
  function draw() {
    if (!ctx || !W || !H) return;
    var B = basis();
    var f = (Math.min(W, H) * 0.5) / Math.tan(state.fov * D2R * 0.5);
    var cx = W * 0.5, cy = H * 0.5;
    lastF = f; lastCx = cx; lastCy = cy;

    ctx.clearRect(0, 0, W, H);

    /* 1) 银河带：几层极淡的宽线 */
    if (mwBand.length) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(150,170,255,0.055)';
      ctx.lineWidth = Math.max(26, Math.min(W, H) * 0.085);
      strokeVecs(mwBand, B, f, cx, cy);
      ctx.strokeStyle = 'rgba(170,150,255,0.045)';
      ctx.lineWidth = Math.max(12, Math.min(W, H) * 0.038);
      strokeVecs(mwBand, B, f, cx, cy);
      ctx.restore();
    }

    /* 2) 背景微星 */
    for (var b = 0; b < bgStars.length; b++) {
      var bs = bgStars[b];
      var bp = proj(bs, B, f, cx, cy);
      if (!bp) continue;
      if (bp.x < -4 || bp.x > W + 4 || bp.y < -4 || bp.y > H + 4) continue;
      ctx.globalAlpha = bs.o;
      ctx.fillStyle = '#cfe0ff';
      ctx.beginPath();
      ctx.arc(bp.x, bp.y, bs.r, 0, 6.2832);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    /* 3) 经纬网 / 黄道 */
    ctx.lineWidth = 1;
    for (var gi = 0; gi < grid.length; gi++) {
      var isEcl = gi === grid.length - 1;
      ctx.strokeStyle = isEcl ? 'rgba(255,214,150,0.16)' : 'rgba(140,175,240,0.13)';
      strokeVecs(grid[gi], B, f, cx, cy);
    }

    /* 4) 连线：先画非激活，再画激活 */
    groups.forEach(function (g) {
      if (g.key === state.active) return;
      strokeGroupLines(g, B, f, cx, cy, false);
    });
    groups.forEach(function (g) {
      if (g.key === state.active) strokeGroupLines(g, B, f, cx, cy, true);
    });

    /* 5) 星点：先非激活，再激活（激活的最后画，压在线上） */
    drawStars(B, f, cx, cy, false);
    drawStars(B, f, cx, cy, true);

    /* 6) 标签 */
    drawLabels(B, f, cx, cy);

    /* 7) 悬停提示 */
    if (state.hover >= 0) drawTooltip(B, f, cx, cy);
  }

  function strokeVecs(pts, B, f, cx, cy) {
    ctx.beginPath();
    var started = false, px = 0, py = 0;
    for (var i = 0; i < pts.length; i++) {
      var v = pts[i];
      var zv = v[0] * B.F[0] + v[1] * B.F[1] + v[2] * B.F[2];
      if (zv <= 0.08) { started = false; continue; }
      var xv = v[0] * B.R[0] + v[1] * B.R[1] + v[2] * B.R[2];
      var yv = v[0] * B.U[0] + v[1] * B.U[1] + v[2] * B.U[2];
      var sx = cx + f * xv / zv, sy = cy - f * yv / zv;
      if (!isFinite(sx) || !isFinite(sy) || Math.abs(sx) > 60000 || Math.abs(sy) > 60000) {
        started = false; continue;
      }
      if (!started) { ctx.moveTo(sx, sy); started = true; }
      else if (Math.abs(sx - px) > W * 1.6 || Math.abs(sy - py) > H * 1.6) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
      px = sx; py = sy;
    }
    ctx.stroke();
  }

  function strokeGroupLines(g, B, f, cx, cy, active) {
    if (!g.lines || !g.lines.length) return;
    /* 三垣在平面图里是"排成一圈的示意星官"，球面上连起来会跨半张图；
       立体视图里只保留星点和名字，不画连线。 */
    if (g.kind === 's') return;
    ctx.beginPath();
    g.lines.forEach(function (pair) {
      var s1 = stars[g.stars[pair[0]]], s2 = stars[g.stars[pair[1]]];
      if (!s1 || !s2) return;
      /* 三垣的 ring 是平面图里"连成一圈"的顺序，换到球面上会跨 90° 拖出长线；
         只保留角距 < 25° 的短边，看起来才是星官而不是乱网。 */
      if (g.kind === 's') {
        var dot = s1.x * s2.x + s1.y * s2.y + s1.z * s2.z;
        if (dot < 0.906) return;
      }
      var p = proj(s1, B, f, cx, cy), q = proj(s2, B, f, cx, cy);
      if (!p || !q) return;
      if (Math.abs(p.x - q.x) > W * 1.5 || Math.abs(p.y - q.y) > H * 1.5) return;
      /* 三垣：靠近天球边缘时透视会把近 90° 的连线拉得很长，直接丢掉 */
      if (g.kind === 's' && Math.hypot(p.x - q.x, p.y - q.y) > Math.min(W, H) * 0.42) return;
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(q.x, q.y);
    });
    if (active) {
      ctx.lineWidth = g.kind === 's' ? 2.1 : 1.8;
      ctx.strokeStyle = g.kind === 's' ? g.color : '#bfe0ff';
      ctx.globalAlpha = 0.92;
      ctx.shadowColor = g.kind === 's' ? g.color : '#9ac8ff';
      ctx.shadowBlur = 8;
    } else {
      ctx.lineWidth = g.kind === 's' ? 1.2 : 1;
      ctx.strokeStyle = g.kind === 's' ? g.color : '#7fa8e0';
      ctx.globalAlpha = g.kind === 's' ? 0.42 : 0.38;
      ctx.shadowBlur = 0;
    }
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
  }

  function starColor(st) {
    if (st.kind === 's') return st.sysColor || '#cfe0ff';
    if (st.color === 'cool') return '#cfe2ff';
    if (st.color === 'warm') return '#ffe6bd';
    if (st.color === 'red') return '#ffc2a6';
    return '#ffffff';
  }

  function drawStars(B, f, cx, cy, activeOnly) {
    for (var i = 0; i < stars.length; i++) {
      var st = stars[i];
      var isActive = st.group === state.active;
      if (activeOnly !== isActive) continue;
      var p = proj(st, B, f, cx, cy);
      if (!p) continue;
      if (p.x < -30 || p.x > W + 30 || p.y < -30 || p.y > H + 30) continue;

      var mag = st.mag === undefined ? 3.2 : st.mag;
      var r = clamp((5.2 - mag) * 0.82, 0.9, 5.0);
      if (Math.min(W, H) < 520) r *= 0.86;
      var col = starColor(st);
      if (isActive) {
        r *= 1.15;
        ctx.globalAlpha = 1;
      } else {
        ctx.globalAlpha = st.kind === 's' ? 0.86 : 0.92;
      }

      /* 亮星光晕 */
      if (mag < 2.4 || isActive) {
        ctx.globalAlpha = (isActive ? 0.26 : 0.16);
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r * (isActive ? 4.2 : 3.2), 0, 6.2832);
        ctx.fill();
        ctx.globalAlpha = isActive ? 1 : 0.9;
      }
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, 6.2832);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function projectGroup(g, B, f, cx, cy) {
    return proj([g.cx, g.cy, g.cz], B, f, cx, cy);
  }

  function drawLabels(B, f, cx, cy) {
    var placed = [];
    var activeG = null;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    function tryLabel(g, force) {
      var p = projectGroup(g, B, f, cx, cy);
      if (!p) return;
      if (p.x < 10 || p.x > W - 10 || p.y < 14 || p.y > H - 14) return;
      var size = g.kind === 's' ? 15 : 12.5;
      ctx.font = '600 ' + size + 'px "Noto Serif SC","Songti SC","STSong","SimSun",serif';
      var tw = ctx.measureText(g.name).width;
      var rect = [p.x - tw / 2 - 5, p.y - size, tw + 10, size + 8];
      if (!force) {
        for (var i = 0; i < placed.length; i++) {
          var q = placed[i];
          if (!(rect[0] > q[0] + q[2] || rect[0] + rect[2] < q[0] ||
                rect[1] > q[1] + q[3] || rect[1] + rect[3] < q[1])) return;
        }
      }
      placed.push(rect);
      var isActive = g.key === state.active;
      if (isActive) {
        ctx.shadowColor = 'rgba(120,190,255,.9)';
        ctx.shadowBlur = 12;
        ctx.fillStyle = '#eaf4ff';
      } else {
        ctx.shadowBlur = 0;
        ctx.fillStyle = 'rgba(205,220,250,.70)';
      }
      ctx.strokeStyle = 'rgba(4,7,15,.75)';
      ctx.lineWidth = 3;
      ctx.strokeText(g.name, p.x, p.y - size * 0.35);
      ctx.fillText(g.name, p.x, p.y - size * 0.35);
      ctx.shadowBlur = 0;
    }

    groups.forEach(function (g) {
      if (g.key === state.active) { activeG = g; return; }
      tryLabel(g, false);
    });
    if (activeG) tryLabel(activeG, true);
  }

  function drawTooltip(B, f, cx, cy) {
    var st = stars[state.hover];
    if (!st) return;
    var p = proj(st, B, f, cx, cy);
    if (!p) return;
    /* 指到星点的圆环 */
    ctx.strokeStyle = 'rgba(169,214,255,.85)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 9, 0, 6.2832);
    ctx.stroke();

    var text = st.zh + ' · ' + st.group + (st.mag !== undefined ? ' · ' + st.mag.toFixed(2) + ' 等' : '');
    ctx.font = '500 12px "Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif';
    var tw = ctx.measureText(text).width;
    var tx = clamp(state.mouse.x + 14, 8, W - tw - 26);
    var ty = clamp(state.mouse.y - 12, 8, H - 36);
    ctx.fillStyle = 'rgba(8,14,28,.92)';
    ctx.strokeStyle = 'rgba(140,180,240,.35)';
    ctx.lineWidth = 1;
    roundRect(tx, ty, tw + 18, 26, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#e8f1ff';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, tx + 9, ty + 13.5);
    ctx.textAlign = 'center';
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function schedule() {
    if (pending) return;
    pending = window.requestAnimationFrame(function () {
      pending = 0;
      if (state.on) draw();
    });
  }

  /* ---------- 交互 ---------- */
  function hitTest(clientX, clientY) {
    if (!canvas) return -1;
    var rect = canvas.getBoundingClientRect();
    var mx = clientX - rect.left, my = clientY - rect.top;
    var B = basis();
    var f = (Math.min(W, H) * 0.5) / Math.tan(state.fov * D2R * 0.5);
    var cx = W * 0.5, cy = H * 0.5;
    var best = -1, bestD = 15 * 15;
    for (var i = 0; i < stars.length; i++) {
      var p = proj(stars[i], B, f, cx, cy);
      if (!p) continue;
      var dx = p.x - mx, dy = p.y - my;
      var d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = i; }
    }
    return best;
  }

  function openGroup(name) {
    var g = null;
    groups.forEach(function (x) { if (x.key === name) g = x; });
    if (!g) return;
    var sc = window.SkyChart;
    if (!sc) return;
    if (g.kind === 'm') {
      if (typeof sc.show === 'function') sc.show(name, true);
      return;
    }
    var lore = window.OfficialStarLore || window.LORE || {};
    var systems = lore.SYSTEMS || [];
    var sys = null;
    systems.forEach(function (s) { if (s.name === name) sys = s; });
    if (sys && typeof sc.showSystem === 'function') sc.showSystem(sys);
  }

  function resize() {
    if (!canvas) return;
    var cw = canvas.clientWidth, ch = canvas.clientHeight;
    if (!cw || !ch) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    W = cw; H = ch;
    schedule();
  }

  function bind() {
    if (!canvas) return;

    canvas.addEventListener('pointerdown', function (e) {
      if (e.button !== undefined && e.button !== 0) return;
      pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { }
      if (Object.keys(pointers).length >= 2) {
        var ids = Object.keys(pointers);
        state.pinch = {
          d: Math.hypot(pointers[ids[0]].x - pointers[ids[1]].x,
                        pointers[ids[0]].y - pointers[ids[1]].y),
          fov: state.fov
        };
        state.drag = null;
        return;
      }
      state.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0 };
      canvas.classList.add('is-dragging');
    });

    canvas.addEventListener('pointermove', function (e) {
      var rect = canvas.getBoundingClientRect();
      state.mouse.x = e.clientX - rect.left;
      state.mouse.y = e.clientY - rect.top;

      if (pointers[e.pointerId]) {
        pointers[e.pointerId].x = e.clientX;
        pointers[e.pointerId].y = e.clientY;
      }

      if (state.pinch) {
        var ids = Object.keys(pointers);
        if (ids.length >= 2) {
          var d = Math.hypot(pointers[ids[0]].x - pointers[ids[1]].x,
                             pointers[ids[0]].y - pointers[ids[1]].y);
          if (d > 0) {
            state.fov = clamp(state.pinch.fov * state.pinch.d / d, 22, 105);
            schedule();
          }
        }
        return;
      }

      if (state.drag && state.drag.id === e.pointerId) {
        var dx = e.clientX - state.drag.x;
        var dy = e.clientY - state.drag.y;
        state.drag.x = e.clientX; state.drag.y = e.clientY;
        state.drag.moved += Math.abs(dx) + Math.abs(dy);
        var k = state.fov / Math.min(W, H);
        state.yaw -= dx * k;
        state.pitch = clamp(state.pitch + dy * k, -85, 85);
        schedule();
        return;
      }

      /* 悬停检测 */
      var hit = hitTest(e.clientX, e.clientY);
      if (hit !== state.hover) {
        state.hover = hit;
        canvas.style.cursor = hit >= 0 ? 'pointer' : '';
        schedule();
      }
    });

    function endPointer(e) {
      delete pointers[e.pointerId];
      if (Object.keys(pointers).length < 2) state.pinch = null;
      if (state.drag && state.drag.id === e.pointerId) {
        var wasClick = state.drag.moved < 5;
        state.drag = null;
        canvas.classList.remove('is-dragging');
        if (wasClick && e.type === 'pointerup') {
          var hit = hitTest(e.clientX, e.clientY);
          if (hit >= 0) openGroup(stars[hit].group);
        }
      }
    }
    canvas.addEventListener('pointerup', endPointer);
    canvas.addEventListener('pointercancel', endPointer);
    canvas.addEventListener('pointerleave', function () {
      if (state.hover !== -1) { state.hover = -1; schedule(); }
    });

    canvas.addEventListener('wheel', function (e) {
      e.preventDefault();
      state.fov = clamp(state.fov * Math.exp((e.deltaY || 0) * 0.0014), 22, 105);
      schedule();
    }, { passive: false });

    if (window.ResizeObserver) {
      var ro = new ResizeObserver(function () { resize(); });
      ro.observe(canvas);
    }
    window.addEventListener('resize', resize);

    /* 键盘：方向键旋转、+/- 缩放 */
    canvas.addEventListener('keydown', function (e) {
      var step = 6 * state.fov / 78;
      if (e.key === 'ArrowLeft') { state.yaw += step; }
      else if (e.key === 'ArrowRight') { state.yaw -= step; }
      else if (e.key === 'ArrowUp') { state.pitch = clamp(state.pitch + step, -85, 85); }
      else if (e.key === 'ArrowDown') { state.pitch = clamp(state.pitch - step, -85, 85); }
      else if (e.key === '+' || e.key === '=') { state.fov = clamp(state.fov * 0.9, 22, 105); }
      else if (e.key === '-' || e.key === '_') { state.fov = clamp(state.fov * 1.1, 22, 105); }
      else return;
      e.preventDefault();
      schedule();
    });
  }

  /* ---------- 开关 ---------- */
  function setOn(on) {
    init();
    if (!wrap) return;
    state.on = !!on;
    var host = wrap.parentNode;
    if (host) host.classList.toggle('is-3d', state.on);
    var btn = document.getElementById('view3dBtn');
    if (btn) {
      btn.setAttribute('aria-pressed', state.on ? 'true' : 'false');
      btn.textContent = state.on ? '平面摹本' : '立体天球';
      btn.title = state.on ? '回到古籍平面摹本' : '切换到三维天球（球心为观察点）';
    }
    if (state.on) {
      setTimeout(resize, 0);
    }
  }

  function toggle() { setOn(!state.on); }

  /* 重置三维视角（供顶部「重置」按钮调用） */
  function reset() {
    state.yaw = 201.3;
    state.pitch = -8;
    state.fov = 78;
    if (state.on) schedule();
  }

  function setActive(name) {
    state.active = name || null;
    if (state.on) schedule();
  }

  function zoom(dir) {
    state.fov = clamp(state.fov * (dir > 0 ? 0.86 : 1.16), 22, 105);
    if (state.on) schedule();
  }

  function init() {
    if (state.ready) return;
    wrap = document.getElementById('sky3dWrap');
    canvas = document.getElementById('sky3dCanvas');
    if (!wrap || !canvas) return;
    ctx = canvas.getContext('2d');
    if (!ctx) return;
    build();
    /* 初始高亮：从左侧目录的 is-active 或图里的 is-lit 拿当前星宿 */
    var lit = document.querySelector('#chartList .chart-xiu.is-active, #chartStage .chart-mz.is-lit');
    if (lit && !state.active) {
      state.active = lit.getAttribute('data-xiu') || lit.getAttribute('data-mz');
    }
    bind();
    state.ready = true;

    var btn = document.getElementById('view3dBtn');
    if (btn) btn.addEventListener('click', toggle);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  return {
    init: init,
    toggle: toggle,
    setOn: setOn,
    isOn: function () { return state.on; },
    setActive: setActive,
    zoom: zoom,
    reset: reset,
  };
})();
