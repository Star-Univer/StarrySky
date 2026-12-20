/* ==========================================================================
   天文学-历史.html · 天文学史档案 + 宇宙模型对比
   --------------------------------------------------------------------------
   数据：assets/history-archive.js（40 条中文档案 + 4 个宇宙模型 + 3 条学习路线）
   交互：时期 chips / 类别 / 地区 / 搜索 / 快捷筛选 / 收藏 / 详情弹窗 /
         相关条目跳转 / 复制深链 / 随机 / 模型双选对比
   ========================================================================== */
(function () {
  'use strict';

  var D = window.HISTORY_ARCHIVE;
  if (!D) return;
  var ENTRIES = D.entries || [];
  var ERAS = D.eras || [];
  var MODELS = D.models || {};

  var elSearch = document.getElementById('histSearch');
  var elEra = document.getElementById('histEra');
  var elCat = document.getElementById('histCat');
  var elPlace = document.getElementById('histPlace');
  var elChips = document.getElementById('histChips');
  var elTimeline = document.getElementById('histTimeline');
  var elEmpty = document.getElementById('histEmpty');
  var elCount = document.getElementById('histCount');
  var elPeople = document.getElementById('histPeople');
  var elInst = document.getElementById('histInst');
  var elDisc = document.getElementById('histDisc');
  var elFav = document.getElementById('histFav');
  var modal = document.getElementById('histModal');
  var timelineEl = elTimeline;
  if (!timelineEl) return;

  function loadFav() {
    try { return JSON.parse(localStorage.getItem('sky_history_bookmarks') || '[]'); } catch (e) { return []; }
  }
  function saveFav() {
    try { localStorage.setItem('sky_history_bookmarks', JSON.stringify(Array.from(S.fav))); } catch (e) { }
  }
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function norm(v) { return String(v == null ? '' : v).toLowerCase(); }

  var S = { era: 'all', cat: 'all', place: 'all', q: '', people: false, inst: false, disc: false, favOnly: false,
            fav: new Set(loadFav()), current: null };

  /* 时间轴用的年份（公元前为负），与史档 id 对应 */
  var YEAR = {
    h01: -700, h02: -2000, h03: -1300, h04: -3000, h05: -150, h06: -250, h07: 150, h08: -240,
    h09: 900, h10: 964, h11: 1020, h12: 1437, h13: 1543, h14: 1570, h15: 1609, h16: 1609,
    h17: 1687, h18: 1676, h19: 1705, h20: 1781, h21: 1781, h22: 1814, h23: 1838, h24: 1846,
    h25: 1859, h26: 1929, h27: 1927, h28: 1910, h29: 1963, h30: 1967, h31: 1965, h32: 1974,
    h33: 1957, h34: 1969, h35: 1977, h36: 1990, h37: 2015, h38: 2019, h39: 2016, h40: 2022
  };
  S.timeline = false;

  var CATS = [];
  var PLACES = [];
  ENTRIES.forEach(function (e) {
    if (e.category && CATS.indexOf(e.category) < 0) CATS.push(e.category);
    if (e.place && PLACES.indexOf(e.place) < 0) PLACES.push(e.place);
  });
  CATS.sort(function (a, b) { return a.localeCompare(b, 'zh-CN'); });
  PLACES.sort(function (a, b) { return a.localeCompare(b, 'zh-CN'); });

  function fillSelect(sel, values, allLabel) {
    if (!sel) return;
    sel.innerHTML = '<option value="all">' + esc(allLabel) + '</option>' +
      values.map(function (v) { return '<option value="' + esc(v) + '">' + esc(v) + '</option>'; }).join('');
  }
  fillSelect(elEra, ERAS, '全部时期');
  fillSelect(elCat, CATS, '全部类别');
  fillSelect(elPlace, PLACES, '全部地区');

  if (elChips) {
    elChips.innerHTML = ['all'].concat(ERAS).map(function (e) {
      return '<button class="archive-chip' + (e === 'all' ? ' is-on' : '') + '" type="button" data-era="' + esc(e) + '">' + (e === 'all' ? '全部时期' : esc(e)) + '</button>';
    }).join('');
  }

  function filtered() {
    var q = norm(S.q);
    return ENTRIES.filter(function (e) {
      if (S.era !== 'all' && e.era !== S.era) return false;
      if (S.cat !== 'all' && e.category !== S.cat) return false;
      if (S.place !== 'all' && e.place !== S.place) return false;
      if (S.people && e.category !== '人物') return false;
      if (S.inst && !/仪器|天文台|航天任务/.test(e.category || '')) return false;
      if (S.disc && !/发现|理论|方法|概念/.test(e.category || '')) return false;
      if (S.favOnly && !S.fav.has(e.id)) return false;
      if (q) {
        var hay = norm([e.title, e.date, e.era, e.category, e.place, e.summary, e.significance, e.detail, (e.tags || []).join(' ')].join(' '));
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });
  }

  function render() {
    var list = filtered();
    if (elCount) elCount.textContent = '显示 ' + list.length + ' / ' + ENTRIES.length + ' 条';
    timelineEl.innerHTML = '';

    if (!list.length) {
      if (elEmpty) elEmpty.hidden = false;
      return;
    }
    if (elEmpty) elEmpty.hidden = true;

    if (S.timeline) {
      var sorted = list.slice().sort(function (a, b) {
        return ((YEAR[a.id] || 0) - (YEAR[b.id] || 0));
      });
      var wrap = document.createElement('div');
      wrap.className = 'hist-timeline';
      wrap.innerHTML = sorted.map(function (e) {
        return '<article class="ht-item" data-entry="' + esc(e.id) + '" tabindex="0" role="button">' +
          '<div class="ht-year">' + esc(e.date) + '</div>' +
          '<div class="ht-dot" aria-hidden="true"></div>' +
          '<div class="ht-card"><h4>' + esc(e.title) + '</h4>' +
          '<p class="ht-meta">' + esc(e.era) + ' · ' + esc(e.category) + ' · ' + esc(e.place) + '</p>' +
          '<p class="ht-sum">' + esc(e.summary) + '</p></div></article>';
      }).join('');
      timelineEl.appendChild(wrap);
      return;
    }

    var groups = {};
    list.forEach(function (e) {
      (groups[e.era] = groups[e.era] || []).push(e);
    });

    ERAS.forEach(function (era) {
      if (!groups[era] || !groups[era].length) return;
      var block = document.createElement('section');
      block.className = 'hist-era';
      block.innerHTML = '<div class="hist-era-head"><span class="hist-era-dot"></span><h3>' + esc(era) + '</h3><small>' + groups[era].length + ' 条</small></div>' +
        '<div class="hist-entry-list">' + groups[era].map(function (e) {
          return '<article class="hist-entry" data-entry="' + esc(e.id) + '" tabindex="0" role="button">' +
            '<div class="hist-entry-date">' + esc(e.date) + '</div>' +
            '<div class="hist-entry-body"><h4>' + esc(e.title) + '</h4><p>' + esc(e.summary) + '</p></div>' +
            '<span class="hist-entry-type">' + esc(e.category) + '</span>' +
            '<span class="hist-entry-arrow" aria-hidden="true">↗</span>' +
            '</article>';
        }).join('') + '</div>';
      timelineEl.appendChild(block);
    });
  }

  function openEntry(id) {
    var e = null;
    for (var i = 0; i < ENTRIES.length; i++) if (ENTRIES[i].id === id) { e = ENTRIES[i]; break; }
    if (!e || !modal) return;
    S.current = e;
    document.getElementById('histModalMeta').textContent = e.era + ' · ' + e.date + ' · ' + e.place;
    document.getElementById('histModalTitle').textContent = e.title;
    document.getElementById('histModalSum').textContent = e.summary;
    document.getElementById('histModalSig').textContent = e.significance;
    document.getElementById('histModalDetail').textContent = e.detail;
    document.getElementById('histModalTags').innerHTML = (e.tags || []).map(function (t) {
      return '<span class="hist-tag">' + esc(t) + '</span>';
    }).join('');
    var rels = (e.related || []).map(function (rid) {
      return ENTRIES.filter(function (x) { return x.id === rid; })[0];
    }).filter(Boolean);
    document.getElementById('histModalRel').innerHTML = rels.length
      ? rels.map(function (r) {
          return '<button class="hist-rel" type="button" data-rel="' + esc(r.id) + '">' + esc(r.title) + '</button>';
        }).join('')
      : '<span class="hist-rel-empty">暂无相关条目</span>';
    document.getElementById('histFavBtn').textContent = S.fav.has(e.id) ? '♥ 已收藏' : '♡ 收藏';
    document.getElementById('histCopy').textContent = '复制链接';
    modal.hidden = false;
    document.body.style.overflow = 'hidden';
    try { history.replaceState(null, '', '#entry=' + encodeURIComponent(e.id)); } catch (err) { }
  }

  function closeEntry() {
    if (!modal) return;
    modal.hidden = true;
    document.body.style.overflow = '';
    try { history.replaceState(null, '', location.pathname + location.search); } catch (err) { }
  }

  function toggleFav(id) {
    if (S.fav.has(id)) S.fav.delete(id); else S.fav.add(id);
    saveFav();
    render();
    if (modal && !modal.hidden && S.current && S.current.id === id) {
      document.getElementById('histFavBtn').textContent = S.fav.has(id) ? '♥ 已收藏' : '♡ 收藏';
    }
  }

  function copyLink() {
    if (!S.current) return;
    var url = location.href.split('#')[0] + '#entry=' + encodeURIComponent(S.current.id);
    var btn = document.getElementById('histCopy');
    function ok() { if (btn) { btn.textContent = '✓ 已复制'; setTimeout(function () { if (btn) btn.textContent = '复制链接'; }, 1500); } }
    function fb() {
      try {
        var ta = document.createElement('textarea');
        ta.value = url; ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select();
        document.execCommand('copy'); ta.remove(); ok();
      } catch (e) { if (btn) btn.textContent = '复制失败'; }
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(ok, fb);
    else fb();
  }

  /* 模型对比 */
  function initModels() {
    var a = document.getElementById('modelA'), b = document.getElementById('modelB');
    if (!a || !b) return;
    var keys = Object.keys(MODELS);
    a.innerHTML = keys.map(function (k) { return '<option value="' + esc(k) + '">' + esc(MODELS[k].name) + '</option>'; }).join('');
    b.innerHTML = a.innerHTML;
    a.value = 'geo'; b.value = 'helio';
    renderModels();
    a.addEventListener('change', renderModels);
    b.addEventListener('change', renderModels);
    var btn = document.getElementById('modelBtn');
    if (btn) btn.addEventListener('click', renderModels);
  }
  function renderModels() {
    var a = document.getElementById('modelA'), b = document.getElementById('modelB'), out = document.getElementById('modelsGrid');
    if (!a || !b || !out) return;
    var ROWS = [['period', '时期'], ['center', '宇宙中心'], ['motion', '如何运动'], ['evidence', '证据与长处'], ['limits', '局限与下一步'], ['shift', '历史转折']];
    out.innerHTML = [MODELS[a.value], MODELS[b.value]].map(function (m, i) {
      if (!m) return '';
      return '<article class="model-card">' +
        '<p class="model-kicker">观点 ' + (i + 1) + ' · ' + esc(m.period) + '</p>' +
        '<h3>' + esc(m.name) + '</h3>' +
        ROWS.slice(1).map(function (r) {
          return '<p><b>' + esc(r[1]) + '</b>' + esc(m[r[0]]) + '</p>';
        }).join('') +
        '</article>';
    }).join('');
  }

  /* 事件 */
  if (elSearch) elSearch.addEventListener('input', function () { S.q = elSearch.value.trim(); render(); });
  if (elEra) elEra.addEventListener('change', function () { S.era = elEra.value; syncChips(); render(); });
  if (elCat) elCat.addEventListener('change', function () { S.cat = elCat.value; render(); });
  if (elPlace) elPlace.addEventListener('change', function () { S.place = elPlace.value; render(); });
  function syncChips() {
    if (elChips) elChips.querySelectorAll('.archive-chip').forEach(function (c) {
      c.classList.toggle('is-on', c.getAttribute('data-era') === S.era);
    });
  }
  if (elChips) elChips.addEventListener('click', function (e) {
    var c = e.target.closest('[data-era]');
    if (!c) return;
    S.era = c.getAttribute('data-era');
    if (elEra) elEra.value = S.era;
    syncChips(); render();
  });
  ['people', 'inst', 'disc', 'favOnly'].forEach(function (k, i) {
    var el = [elPeople, elInst, elDisc, elFav][i];
    if (el) el.addEventListener('change', function () { S[k] = el.checked; render(); });
  });
  timelineEl.addEventListener('click', function (e) {
    var c = e.target.closest('[data-entry]');
    if (c) openEntry(c.getAttribute('data-entry'));
  });
  timelineEl.addEventListener('keydown', function (e) {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.closest('[data-entry]')) {
      e.preventDefault();
      openEntry(e.target.closest('[data-entry]').getAttribute('data-entry'));
    }
  });
  var rnd = document.getElementById('histRandom');
  if (rnd) rnd.addEventListener('click', function () {
    var list = filtered();
    if (!list.length) list = ENTRIES;
    if (list.length) openEntry(list[Math.floor(Math.random() * list.length)].id);
  });
  var rst = document.getElementById('histReset');
  if (rst) rst.addEventListener('click', function () {
    S.era = 'all'; S.cat = 'all'; S.place = 'all'; S.q = '';
    S.people = S.inst = S.disc = S.favOnly = false;
    if (elEra) elEra.value = 'all'; if (elCat) elCat.value = 'all'; if (elPlace) elPlace.value = 'all';
    if (elSearch) elSearch.value = '';
    [elPeople, elInst, elDisc, elFav].forEach(function (x) { if (x) x.checked = false; });
    syncChips(); render();
  });

  if (modal) {
    modal.addEventListener('click', function (e) {
      var rel = e.target.closest('[data-rel]');
      if (rel) { openEntry(rel.getAttribute('data-rel')); return; }
      if (e.target.closest('[data-hist-close]') || e.target.classList.contains('hist-modal-bg')) closeEntry();
    });
    var fbtn = document.getElementById('histFavBtn');
    if (fbtn) fbtn.addEventListener('click', function () { if (S.current) toggleFav(S.current.id); });
    var cbtn = document.getElementById('histCopy');
    if (cbtn) cbtn.addEventListener('click', copyLink);
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !modal.hidden) closeEntry();
    });
  }

  function openFromHash() {
    var m = (location.hash || '').match(/entry=([^&]+)/);
    if (!m) return;
    var id = decodeURIComponent(m[1]);
    if (ENTRIES.some(function (e) { return e.id === id; })) openEntry(id);
  }

  var toggleBtn = document.getElementById('histViewToggle');
  if (toggleBtn) {
    function syncToggle() {
      toggleBtn.textContent = S.timeline ? '☰ 分组视图' : '↕ 时间轴视图';
      toggleBtn.setAttribute('aria-pressed', S.timeline ? 'true' : 'false');
    }
    toggleBtn.addEventListener('click', function () { S.timeline = !S.timeline; syncToggle(); render(); });
    syncToggle();
  }

  render();
  initModels();
  openFromHash();
  window.addEventListener('hashchange', openFromHash);
})();
