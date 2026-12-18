/* ==========================================================================
   星体图鉴（群星.html 内）
   --------------------------------------------------------------------------
   从参考站的「星体探索」拆出来，揉进本页：
   搜索 / 分类筛选 / 加载更多 / 详情弹窗 / 收藏（localStorage）
   ========================================================================== */
(function () {
  'use strict';

  var DATA = window.STAR_CATALOG || [];
  var grid = document.getElementById('catalogGrid');
  if (!grid) return;

  var elSearch = document.getElementById('catalogSearch');
  var elFilters = document.getElementById('catalogFilters');
  var elMore = document.getElementById('catalogMore');
  var elAll = document.getElementById('catalogAll');
  var elEmpty = document.getElementById('catalogEmpty');
  var modal = document.getElementById('objModal');

  var CATS = {
    planet: '行星', star: '恒星', galaxy: '星系', nebula: '星云', moon: '卫星',
    constellation: '星座', dwarf: '矮行星', comet: '彗星', blackhole: '黑洞', other: '宇宙知识'
  };
  var GRADS = {
    '#ffc77d': 'radial-gradient(circle at 30% 30%,#fff2c4,#f3a45d 50%,#713b52)',
    '#aaa6a3': 'linear-gradient(135deg,#e2ded8,#77767c 65%,#34354a)',
    '#d8b87e': 'linear-gradient(135deg,#f2dfad,#bb8f56 65%,#66506a)',
    '#5b9be9': 'radial-gradient(circle at 30% 30%,#b2eaff,#3975c9 50%,#13204b)',
    '#e47b63': 'linear-gradient(135deg,#ffc18c,#b44b43 65%,#3c1e38)',
    '#d1a27b': 'linear-gradient(135deg,#f4d5a5,#bd8a67 55%,#5b4252)',
    '#d8c59a': 'linear-gradient(135deg,#fff0c8,#c8a878 60%,#66536a)',
    '#8bd9df': 'linear-gradient(135deg,#d2ffff,#67b9c9 60%,#314b75)',
    '#587ce0': 'linear-gradient(135deg,#b1d0ff,#4264c5 60%,#172044)'
  };

  function loadFav() {
    try { return JSON.parse(localStorage.getItem('sky_fav_objects') || '[]'); }
    catch (e) { return []; }
  }
  function saveFav() {
    try { localStorage.setItem('sky_fav_objects', JSON.stringify(Array.from(S.fav))); }
    catch (e) { }
  }
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  var S = { cat: 'all', q: '', visible: 12, fav: new Set(loadFav()), current: null };

  function filtered() {
    var q = S.q.toLowerCase();
    return DATA.filter(function (o) {
      if (S.cat === 'fav') {
        if (!S.fav.has(o.id)) return false;
      } else if (S.cat !== 'all' && o.category !== S.cat) {
        return false;
      }
      if (q) {
        var hay = (o.name + ' ' + o.english + ' ' + o.description + ' ' + (o.subtitle || '')).toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });
  }

  function cardHtml(o) {
    var fav = S.fav.has(o.id);
    var shape = o.shape || o.category;
    return '<article class="obj-card" data-obj="' + esc(o.id) + '" tabindex="0" role="button">' +
      '<div class="obj-art" style="--glow:' + esc(o.color || '#8d83d9') + '44;--planet:' + (GRADS[o.color] || 'radial-gradient(circle at 30% 30%,#d5c8ff,#6358a5 65%,#151c45)') + '">' +
      '<i class="obj-orb ' + esc(shape) + '"></i></div>' +
      '<div class="obj-content">' +
      '<div class="obj-top"><span class="obj-type">' + esc(CATS[o.category] || 'COSMOS') + '</span>' +
      '<button class="obj-fav' + (fav ? ' on' : '') + '" data-fav="' + esc(o.id) + '" type="button" aria-label="收藏">' + (fav ? '♥' : '♡') + '</button></div>' +
      '<h3>' + esc(o.name) + '</h3><p>' + esc(o.description) + '</p>' +
      '</div></article>';
  }

  function render() {
    var list = filtered();
    var items = list.slice(0, S.visible);
    grid.innerHTML = items.map(cardHtml).join('');
    if (elEmpty) elEmpty.hidden = list.length > 0;
    if (elMore) {
      elMore.hidden = items.length >= list.length;
      elMore.textContent = items.length >= list.length ? '已显示全部' : '加载更多 ＋';
    }
  }

  function openObject(id) {
    var o = null;
    for (var i = 0; i < DATA.length; i++) if (DATA[i].id === id) { o = DATA[i]; break; }
    if (!o || !modal) return;
    S.current = o;
    document.getElementById('objModalCat').textContent = CATS[o.category] || 'CELESTIAL OBJECT';
    document.getElementById('objModalTitle').textContent = o.name;
    document.getElementById('objModalSub').textContent = (o.english || '').toUpperCase() + (o.subtitle ? ' · ' + o.subtitle : '');
    document.getElementById('objModalDesc').textContent = o.detail || o.description || '';
    var glyph = o.category === 'planet' ? '✦' : o.category === 'star' ? '☼' : o.category === 'constellation' ? '✧' : '✺';
    var art = document.getElementById('objModalArt');
    art.textContent = glyph;
    art.style.color = o.color || '';
    document.getElementById('objModalFacts').innerHTML = [
      ['探索信息', o.fact1], ['尺寸 / 周期', o.fact2], ['类别', o.fact3], ['思考问题', o.question]
    ].filter(function (x) { return x[1]; }).map(function (x) {
      return '<div><small>' + esc(x[0]) + '</small><strong>' + esc(x[1]) + '</strong></div>';
    }).join('');
    document.getElementById('objModalFav').textContent = S.fav.has(o.id) ? '♥ 已收藏' : '♡ 收藏';
    modal.hidden = false;
    document.body.style.overflow = 'hidden';
  }

  function closeObject() {
    if (!modal) return;
    modal.hidden = true;
    document.body.style.overflow = '';
  }

  function toggleFav(id) {
    if (S.fav.has(id)) S.fav.delete(id); else S.fav.add(id);
    saveFav();
    render();
    if (modal && !modal.hidden && S.current && S.current.id === id) {
      document.getElementById('objModalFav').textContent = S.fav.has(id) ? '♥ 已收藏' : '♡ 收藏';
    }
  }

  /* 事件 */
  if (elSearch) elSearch.addEventListener('input', function () {
    S.q = elSearch.value.trim();
    S.visible = 12;
    render();
  });

  if (elFilters) elFilters.addEventListener('click', function (e) {
    var b = e.target.closest('[data-cat]');
    if (!b) return;
    S.cat = b.getAttribute('data-cat');
    S.visible = 12;
    elFilters.querySelectorAll('.catalog-chip').forEach(function (x) {
      x.classList.toggle('is-on', x === b);
    });
    render();
  });

  grid.addEventListener('click', function (e) {
    var f = e.target.closest('[data-fav]');
    if (f) { e.stopPropagation(); toggleFav(f.getAttribute('data-fav')); return; }
    var c = e.target.closest('[data-obj]');
    if (c) openObject(c.getAttribute('data-obj'));
  });
  grid.addEventListener('keydown', function (e) {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-obj]')) {
      e.preventDefault();
      openObject(e.target.getAttribute('data-obj'));
    }
  });
  if (elMore) elMore.addEventListener('click', function () { S.visible += 12; render(); });
  if (elAll) elAll.addEventListener('click', function () {
    S.cat = 'all';
    S.q = '';
    S.visible = DATA.length;
    if (elSearch) elSearch.value = '';
    if (elFilters) elFilters.querySelectorAll('.catalog-chip').forEach(function (x) {
      x.classList.toggle('is-on', x.getAttribute('data-cat') === 'all');
    });
    render();
  });

  if (modal) {
    modal.addEventListener('click', function (e) {
      if (e.target.closest('[data-obj-close]') || e.target.classList.contains('obj-modal-bg')) closeObject();
    });
    var xbtn = document.getElementById('objModalX');
    if (xbtn) xbtn.addEventListener('click', closeObject);
    var fbtn = document.getElementById('objModalFav');
    if (fbtn) fbtn.addEventListener('click', function () {
      if (S.current) toggleFav(S.current.id);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !modal.hidden) closeObject();
    });
  }

  render();
})();
