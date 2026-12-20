/* ==========================================================================
   星空图鉴（群星.html 内，2026-12-19 升级）
   --------------------------------------------------------------------------
   数据：assets/star-catalog.js —— 160 个天体与天区（恒星/星座/太阳系/深空/天象）
   交互：搜索 / 类别 chips（含计数）/ 细分类别 / 排序 / 分页 / 收藏 /
         随机 / 导出 CSV / 详情弹窗（参数 + 标签 + 同类跳转 + 复制链接）
   ========================================================================== */
(function () {
  'use strict';

  var DATA = window.STAR_CATALOG || [];
  var META = window.STAR_CATALOG_META || {};
  var grid = document.getElementById('catalogGrid');
  if (!grid) return;

  var PAGE = 12;
  var elSearch = document.getElementById('catalogSearch');
  var elType = document.getElementById('catalogType');
  var elSort = document.getElementById('catalogSort');
  var elFilters = document.getElementById('catalogFilters');
  var elCount = document.getElementById('catalogCount');
  var elEmpty = document.getElementById('catalogEmpty');
  var elPager = document.getElementById('catalogPagination');
  var elRandom = document.getElementById('catalogRandom');
  var elExport = document.getElementById('catalogExport');
  var elReset = document.getElementById('catalogReset');
  var modal = document.getElementById('objModal');
  var elListBtn = document.getElementById('catalogListBtn');
  var elListCount = document.getElementById('catalogListCount');
  var elRegion = document.getElementById('catalogRegion');
  var drawer = document.getElementById('obsDrawer');
  var obsItems = document.getElementById('obsItems');

  var CATS = { stars: '恒星', constellations: '星座', solar: '太阳系', deep: '深空天体', phenomena: '天象' };
  var ICONS = { stars: '✦', constellations: '✧', solar: '🪐', deep: '◉', phenomena: '☄' };
  var COLOR_STYLE = {
    '蓝白色': 'radial-gradient(circle at 30% 30%,#ffffff,#9ab8ff 55%,#2a3a7a)',
    '白色': 'radial-gradient(circle at 30% 30%,#ffffff,#cfd8ee 55%,#3a3f5a)',
    '黄色': 'radial-gradient(circle at 30% 30%,#fff6d0,#ffd166 55%,#6a4a20)',
    '橙色': 'radial-gradient(circle at 30% 30%,#ffe0c4,#ff9a5a 55%,#5a2a20)',
    '红色': 'radial-gradient(circle at 30% 30%,#ffd0c0,#ff5a4a 55%,#5a1a1a)'
  };

  var state = {
    cat: 'all', type: 'all', sort: 'name', query: '', page: 1, region: 'all',
    fav: new Set(loadFav()), current: null
  };

  function loadFav() {
    try { return JSON.parse(localStorage.getItem('sky_fav_objects') || '[]'); } catch (e) { return []; }
  }
  function saveFav() {
    try { localStorage.setItem('sky_fav_objects', JSON.stringify(Array.from(state.fav))); } catch (e) { }
  }
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function norm(v) { return String(v == null ? '' : v).toLowerCase(); }

  function filtered() {
    var q = norm(state.query);
    var list = DATA.filter(function (o) {
      if (state.cat === 'fav') {
        if (!state.fav.has(o.id)) return false;
      } else if (state.cat !== 'all' && o.category !== state.cat) {
        return false;
      }
      if (state.type !== 'all' && o.type !== state.type && o.subtype !== state.type) return false;
      if (state.cat === 'constellations' && state.region !== 'all' && o.region !== state.region) return false;
      if (q) {
        var hay = norm([o.name, o.english, o.type, o.subtype, o.constellation, o.region,
          o.abbr, o.season, o.description, (o.tags || []).join(' ')].join(' '));
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });

    if (state.sort === 'category') {
      list.sort(function (a, b) {
        return (CATS[a.category] || '').localeCompare(CATS[b.category] || '', 'zh-CN') ||
          a.name.localeCompare(b.name, 'zh-CN');
      });
    } else if (state.sort === 'type') {
      list.sort(function (a, b) {
        return String(a.type).localeCompare(String(b.type), 'zh-CN') ||
          a.name.localeCompare(b.name, 'zh-CN');
      });
    } else if (state.sort === 'bright') {
      list.sort(function (a, b) {
        var av = parseFloat(a.magnitude), bv = parseFloat(b.magnitude);
        return (isFinite(av) ? av : 99) - (isFinite(bv) ? bv : 99);
      });
    } else {
      list.sort(function (a, b) { return a.name.localeCompare(b.name, 'zh-CN'); });
    }
    return list;
  }

  function updateTypeOptions() {
    if (!elType) return;
    var list = DATA.filter(function (o) {
      return state.cat === 'all' || (state.cat !== 'fav' && o.category === state.cat) ||
        (state.cat === 'fav' && state.fav.has(o.id));
    });
    var types = [];
    list.forEach(function (o) {
      [o.type, o.subtype].forEach(function (x) { if (x && types.indexOf(x) < 0) types.push(x); });
    });
    types.sort(function (a, b) { return a.localeCompare(b, 'zh-CN'); });
    var cur = state.type;
    elType.innerHTML = '<option value="all">全部类型</option>' + types.map(function (t) {
      return '<option value="' + esc(t) + '">' + esc(t) + '</option>';
    }).join('');
    if (types.indexOf(cur) >= 0) elType.value = cur; else { elType.value = 'all'; state.type = 'all'; }
  }

  function orbOf(o) {
    if (o.category === 'constellations') return { cls: 'constellation', grad: 'transparent', glow: 'rgba(124,200,236,.18)' };
    if (o.category === 'stars') {
      return { cls: 'star', grad: COLOR_STYLE[o.color] || 'radial-gradient(circle at 30% 30%,#ffffff,#9ab8ff 55%,#2a3a7a)', glow: 'rgba(150,180,255,.3)' };
    }
    if (o.category === 'solar') {
      var isStar = o.type === '恒星';
      return { cls: 'planet', glow: 'rgba(120,190,255,.26)',
        grad: isStar ? 'radial-gradient(circle at 30% 30%,#fff6d0,#ffd166 55%,#6a4a20)' : 'radial-gradient(circle at 30% 30%,#b2eaff,#3975c9 50%,#13204b)' };
    }
    if (o.category === 'deep') {
      var neb = /星云|遗迹/.test(o.type || '');
      return neb
        ? { cls: 'nebula', grad: 'radial-gradient(ellipse at 30% 40%, #e5a5ff, transparent 30%), radial-gradient(ellipse at 70% 60%, #5e8ce7, transparent 48%), radial-gradient(ellipse, #433c91, transparent 70%)', glow: 'rgba(140,160,255,.25)' }
        : { cls: 'galaxy', grad: 'radial-gradient(ellipse,#fff 0%,#c4b6ff 9%,#6f62b5 28%,rgba(74,86,164,.4) 50%,transparent 72%)', glow: 'rgba(150,140,255,.28)' };
    }
    return { cls: 'phenom', grad: 'radial-gradient(circle at 30% 30%,#ffd6f5,#c084fc 55%,#3a1c5a)', glow: 'rgba(230,150,255,.28)' };
  }

  function cardHtml(o) {
    var fav = state.fav.has(o.id);
    var orb = orbOf(o);
    var meta = [];
    if (o.constellation && o.constellation !== '—') meta.push(o.constellation);
    else if (o.region) meta.push(o.region);
    if (o.magnitude && o.magnitude !== '—' && /^[-+]?\d/.test(String(o.magnitude))) meta.push('视星等 ' + o.magnitude);
    if (o.season && o.season !== '—') meta.push(o.season);
    var rot = 0;
    if (o.category === 'constellations') {
      for (var h = 0; h < o.id.length; h++) rot = (rot * 31 + o.id.charCodeAt(h)) % 360;
    }
    return '<article class="obj-card" data-obj="' + esc(o.id) + '" tabindex="0" role="button" aria-label="查看' + esc(o.name) + '详情">' +
      '<div class="obj-art" style="--glow:' + orb.glow + ';--planet:' + orb.grad + '"><i class="obj-orb ' + orb.cls + '" style="--rot:' + rot + 'deg"></i></div>' +
      '<div class="obj-content">' +
      '<div class="obj-top"><span class="obj-type">' + esc(o.type || CATS[o.category] || 'COSMOS') + '</span>' +
      '<button class="obj-fav' + (fav ? ' on' : '') + '" data-fav="' + esc(o.id) + '" type="button" aria-label="收藏">' + (fav ? '♥' : '♡') + '</button></div>' +
      '<h3>' + esc(o.name) + '</h3>' +
      '<p class="obj-en">' + esc(o.english || '') + (o.abbr ? ' · ' + esc(o.abbr) : '') + '</p>' +
      '<p>' + esc(o.description) + '</p>' +
      (meta.length ? '<div class="obj-meta">' + meta.map(function (x) { return '<span>' + esc(x) + '</span>'; }).join('') + '</div>' : '') +
      '</div></article>';
  }

  function renderChips() {
    if (!elFilters) return;
    var counts = { all: DATA.length, fav: state.fav.size };
    ['stars', 'constellations', 'solar', 'deep', 'phenomena'].forEach(function (c) {
      counts[c] = DATA.filter(function (o) { return o.category === c; }).length;
    });
    var labels = { all: '全部', stars: '恒星', constellations: '星座', solar: '太阳系', deep: '深空天体', phenomena: '天象', fav: '收藏' };
    elFilters.querySelectorAll('.catalog-chip').forEach(function (b) {
      var k = b.getAttribute('data-cat');
      b.textContent = labels[k] + ' ' + (counts[k] || 0);
      b.classList.toggle('is-on', k === state.cat);
    });
  }

  function pagerHtml(cur, total) {
    if (total <= 1) return '';
    var html = '<button class="catalog-page" data-page="' + (cur - 1) + '"' + (cur <= 1 ? ' disabled' : '') + '>‹</button>';
    var pages = [];
    if (total <= 9) { for (var i = 1; i <= total; i++) pages.push(i); }
    else {
      pages = [1];
      var s = Math.max(2, cur - 2), e = Math.min(total - 1, cur + 2);
      if (s > 2) pages.push('…');
      for (var j = s; j <= e; j++) pages.push(j);
      if (e < total - 1) pages.push('…');
      pages.push(total);
    }
    pages.forEach(function (p) {
      if (p === '…') html += '<span class="catalog-gap">…</span>';
      else html += '<button class="catalog-page' + (p === cur ? ' is-on' : '') + '" data-page="' + p + '">' + p + '</button>';
    });
    html += '<button class="catalog-page" data-page="' + (cur + 1) + '"' + (cur >= total ? ' disabled' : '') + '>›</button>';
    return html;
  }

  function render() {
    var list = filtered();
    var totalPages = Math.max(1, Math.ceil(list.length / PAGE));
    if (state.page > totalPages) state.page = totalPages;
    if (state.page < 1) state.page = 1;
    var start = (state.page - 1) * PAGE;
    var items = list.slice(start, start + PAGE);

    grid.innerHTML = items.map(cardHtml).join('');
    if (elEmpty) elEmpty.hidden = items.length > 0;
    if (elCount) {
      elCount.textContent = '找到 ' + list.length + ' 个天体与天区 · 第 ' + state.page + ' / ' + totalPages + ' 页';
    }
    if (elPager) elPager.innerHTML = pagerHtml(state.page, totalPages);
    renderChips();
    if (elRegion) elRegion.hidden = state.cat !== 'constellations';
    if (elListCount) elListCount.textContent = state.fav.size;
    if (drawer && !drawer.hidden) renderList();
  }

  function findObj(id) {
    for (var i = 0; i < DATA.length; i++) if (DATA[i].id === id) return DATA[i];
    return null;
  }

  function renderList() {
    if (!obsItems) return;
    var ids = Array.from(state.fav);
    if (!ids.length) {
      obsItems.innerHTML = '<p class="obs-empty">清单还是空的：在图鉴里点 ♡ 把想看的对象加进来。</p>';
      return;
    }
    obsItems.innerHTML = ids.map(function (id) {
      var o = findObj(id);
      if (!o) return '';
      return '<div class="obs-item">' +
        '<div class="obs-item-top"><b data-obs-open="' + esc(id) + '">' + esc(o.name) + '</b>' +
        '<span class="obs-item-btns"><button type="button" data-obs-open="' + esc(id) + '">看 →</button>' +
        '<button type="button" data-obs-remove="' + esc(id) + '">移除</button></span></div>' +
        '<p class="obs-item-meta">' + esc((CATS[o.category] || '') + ' · ' + (o.type || '')) + '</p>' +
        '<p>' + esc(o.description) + '</p></div>';
    }).join('');
  }

  function openDrawer() {
    if (!drawer) return;
    renderList();
    drawer.hidden = false;
    document.body.style.overflow = 'hidden';
  }
  function closeDrawer() {
    if (!drawer) return;
    drawer.hidden = true;
    document.body.style.overflow = '';
  }
  function copyListText() {
    var ids = Array.from(state.fav);
    var btn = document.getElementById('obsCopy');
    if (!ids.length) {
      if (btn) { btn.textContent = '清单是空的'; setTimeout(function () { if (btn) btn.textContent = '复制清单'; }, 1500); }
      return;
    }
    var lines = ['观测清单（' + ids.length + ' 项）', ''];
    ids.forEach(function (id, i) {
      var o = findObj(id);
      if (o) lines.push((i + 1) + '. ' + o.name + '（' + (o.type || '') + '）— ' + (o.description || ''));
    });
    var text = lines.join('\n');
    function ok() { if (btn) { btn.textContent = '✓ 已复制'; setTimeout(function () { if (btn) btn.textContent = '复制清单'; }, 1600); } }
    function fb() {
      try {
        var ta = document.createElement('textarea');
        ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); ok();
      } catch (e) { if (btn) btn.textContent = '复制失败'; }
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(ok, fb);
    else fb();
  }
  function clearList() {
    state.fav.clear();
    saveFav();
    render();
    renderList();
  }

  function openObject(id) {
    var o = null;
    for (var i = 0; i < DATA.length; i++) if (DATA[i].id === id) { o = DATA[i]; break; }
    if (!o || !modal) return;
    state.current = o;

    document.getElementById('objModalCat').textContent = (CATS[o.category] || '天体') + ' / ' + (o.type || '');
    document.getElementById('objModalTitle').textContent = o.name;
    document.getElementById('objModalSub').textContent =
      (o.english || '').toUpperCase() + (o.abbr ? ' · ' + o.abbr : '');
    document.getElementById('objModalDesc').textContent = o.description || '';

    var facts = [
      ['类别', CATS[o.category] || '—'],
      ['天体类型', o.type || '—'],
      ['所属星座 / 区域', o.constellation || o.region || '—'],
      ['光谱 / 子类型', o.subtype || '—'],
      ['颜色 / 观星季节', o.color || o.season || '—'],
      ['距离 / 视星等', [o.distance && o.distance !== '—' ? o.distance : '', o.magnitude && o.magnitude !== '—' && /^[-+]?\d/.test(String(o.magnitude)) ? '视星等 ' + o.magnitude : ''].filter(Boolean).join(' · ') || '—']
    ];
    document.getElementById('objModalFacts').innerHTML = facts.map(function (x) {
      return '<div><small>' + esc(x[0]) + '</small><strong>' + esc(x[1]) + '</strong></div>';
    }).join('');

    var tagsEl = document.getElementById('objModalTags');
    if (tagsEl) {
      tagsEl.innerHTML = (o.tags || []).map(function (t) {
        return '<span class="obj-tag">' + esc(t) + '</span>';
      }).join('');
    }

    var art = document.getElementById('objModalArt');
    art.textContent = ICONS[o.category] || '✦';
    art.style.color = '';

    document.getElementById('objModalFav').textContent = state.fav.has(o.id) ? '♥ 已收藏' : '♡ 收藏';
    var copyBtn = document.getElementById('objModalCopy');
    if (copyBtn) copyBtn.textContent = '复制链接';

    modal.hidden = false;
    document.body.style.overflow = 'hidden';
    try { history.replaceState(null, '', '#atlas=' + encodeURIComponent(o.id)); } catch (e) { }
  }

  function closeObject() {
    if (!modal) return;
    modal.hidden = true;
    document.body.style.overflow = '';
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { }
  }

  function toggleFav(id) {
    if (state.fav.has(id)) state.fav.delete(id); else state.fav.add(id);
    saveFav();
    render();
    if (modal && !modal.hidden && state.current && state.current.id === id) {
      document.getElementById('objModalFav').textContent = state.fav.has(id) ? '♥ 已收藏' : '♡ 收藏';
    }
  }

  function openRelated() {
    if (!state.current) return;
    var same = DATA.filter(function (o) { return o.category === state.current.category; })
      .sort(function (a, b) { return a.name.localeCompare(b.name, 'zh-CN'); });
    if (same.length < 2) return;
    var idx = same.indexOf(state.current);
    var next = same[(idx + 1) % same.length];
    openObject(next.id);
  }

  function copyLink() {
    if (!state.current) return;
    var url = location.href.split('#')[0] + '#atlas=' + encodeURIComponent(state.current.id);
    var btn = document.getElementById('objModalCopy');
    function ok() { if (btn) { btn.textContent = '✓ 已复制'; setTimeout(function () { if (btn) btn.textContent = '复制链接'; }, 1500); } }
    function fallback() {
      try {
        var ta = document.createElement('textarea');
        ta.value = url; ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select();
        document.execCommand('copy'); ta.remove(); ok();
      } catch (e) { if (btn) btn.textContent = '复制失败'; }
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(ok, fallback);
    } else fallback();
  }

  function exportCsv() {
    var list = filtered();
    var header = ['name', 'english', 'category', 'type', 'subtype', 'constellation', 'magnitude', 'distance', 'description'];
    function q(v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; }
    var rows = list.map(function (o) {
      return header.map(function (k) { return q(k === 'category' ? (CATS[o.category] || o.category) : o[k]); }).join(',');
    });
    var csv = header.join(',') + '\r\n' + rows.join('\r\n');
    try {
      var blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url; a.download = '星体图鉴-' + list.length + '条.csv';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      if (elExport) { elExport.textContent = '✓ 已导出 ' + list.length + ' 条'; setTimeout(function () { elExport.textContent = '↓ 导出 CSV'; }, 1600); }
    } catch (e) {
      if (elExport) elExport.textContent = '导出失败';
    }
  }

  /* ---------- 事件 ---------- */
  if (elSearch) elSearch.addEventListener('input', function () {
    state.query = elSearch.value.trim(); state.page = 1; render();
  });
  if (elFilters) elFilters.addEventListener('click', function (e) {
    var b = e.target.closest('[data-cat]');
    if (!b) return;
    state.cat = b.getAttribute('data-cat'); state.type = 'all'; state.page = 1; state.region = 'all';
    if (elRegion) elRegion.value = 'all';
    updateTypeOptions(); render();
  });
  if (elType) elType.addEventListener('change', function () {
    state.type = elType.value; state.page = 1; render();
  });
  if (elSort) elSort.addEventListener('change', function () {
    state.sort = elSort.value; state.page = 1; render();
  });
  if (elRegion) elRegion.addEventListener('change', function () {
    state.region = elRegion.value; state.page = 1; render();
  });
  if (elListBtn) elListBtn.addEventListener('click', openDrawer);
  if (elPager) elPager.addEventListener('click', function (e) {
    var b = e.target.closest('[data-page]');
    if (!b || b.disabled) return;
    state.page = parseInt(b.getAttribute('data-page'), 10) || 1;
    render();
    if (grid) grid.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  grid.addEventListener('click', function (e) {
    var f = e.target.closest('[data-fav]');
    if (f) { e.stopPropagation(); toggleFav(f.getAttribute('data-fav')); return; }
    var c = e.target.closest('[data-obj]');
    if (c) openObject(c.getAttribute('data-obj'));
  });
  grid.addEventListener('keydown', function (e) {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-obj]')) {
      e.preventDefault(); openObject(e.target.getAttribute('data-obj'));
    }
  });
  if (elRandom) elRandom.addEventListener('click', function () {
    var list = filtered();
    if (!list.length) list = DATA;
    if (!list.length) return;
    openObject(list[Math.floor(Math.random() * list.length)].id);
  });
  if (elExport) elExport.addEventListener('click', exportCsv);
  if (elReset) elReset.addEventListener('click', function () {
    state.cat = 'all'; state.type = 'all'; state.sort = 'name'; state.query = ''; state.page = 1; state.region = 'all';
    if (elSearch) elSearch.value = '';
    if (elSort) elSort.value = 'name';
    if (elRegion) { elRegion.value = 'all'; elRegion.hidden = true; }
    updateTypeOptions(); render();
  });

  if (modal) {
    modal.addEventListener('click', function (e) {
      if (e.target.closest('[data-obj-close]') || e.target.classList.contains('obj-modal-bg')) closeObject();
    });
    var xbtn = document.getElementById('objModalX');
    if (xbtn) xbtn.addEventListener('click', closeObject);
    var fbtn = document.getElementById('objModalFav');
    if (fbtn) fbtn.addEventListener('click', function () { if (state.current) toggleFav(state.current.id); });
    var rbtn = document.getElementById('objModalRelated');
    if (rbtn) rbtn.addEventListener('click', openRelated);
    var cbtn = document.getElementById('objModalCopy');
    if (cbtn) cbtn.addEventListener('click', copyLink);
  }
  if (drawer) {
    drawer.addEventListener('click', function (e) {
      var open = e.target.closest('[data-obs-open]');
      if (open) { closeDrawer(); openObject(open.getAttribute('data-obs-open')); return; }
      var rm = e.target.closest('[data-obs-remove]');
      if (rm) { toggleFav(rm.getAttribute('data-obs-remove')); return; }
      if (e.target.closest('[data-obs-close]') || e.target.classList.contains('obs-drawer-bg')) closeDrawer();
    });
    var copyBtn = document.getElementById('obsCopy');
    if (copyBtn) copyBtn.addEventListener('click', copyListText);
    var clearBtn = document.getElementById('obsClear');
    if (clearBtn) clearBtn.addEventListener('click', clearList);
  }
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      if (modal && !modal.hidden) closeObject();
      else if (drawer && !drawer.hidden) closeDrawer();
    }
  });

  /* 深链：#atlas=<id> 直接打开详情 */
  function openFromHash() {
    var m = (location.hash || '').match(/atlas=([^&]+)/);
    if (!m) return;
    var id = decodeURIComponent(m[1]);
    if (DATA.some(function (o) { return o.id === id; })) openObject(id);
  }

  /* 初始 */
  if (elType) { updateTypeOptions(); }
  render();
  openFromHash();
  window.addEventListener('hashchange', openFromHash);
})();
