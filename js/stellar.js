/* ==========================================================================
   天文学.html · 恒星光谱型与恒星生命周期（2026-12-20 融入）
   ========================================================================== */
(function () {
  'use strict';
  var D = window.STELLAR_DATA;
  if (!D) return;

  var specStrip = document.getElementById('specStrip');
  var specInfo = document.getElementById('specInfo');
  var lifeStrip = document.getElementById('lifeStrip');
  var lifeInfo = document.getElementById('lifeInfo');

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  if (specStrip) {
    specStrip.innerHTML = D.spectral.map(function (s, i) {
      return '<button type="button" class="spec-btn" data-spec="' + i + '" style="background:' + esc(s.color) + '">' + esc(s.cls) + '</button>';
    }).join('');
    var showSpec = function (i) {
      var s = D.spectral[i];
      if (!s || !specInfo) return;
      specInfo.innerHTML = '<b style="color:' + esc(s.color) + '">' + esc(s.cls) + ' 型</b>（' + esc(s.temp) + '）：' + esc(s.desc) + ' 例：' + esc(s.ex);
      specStrip.querySelectorAll('.spec-btn').forEach(function (b) {
        b.classList.toggle('is-on', +b.getAttribute('data-spec') === i);
      });
    };
    specStrip.addEventListener('click', function (e) {
      var b = e.target.closest('[data-spec]');
      if (b) showSpec(+b.getAttribute('data-spec'));
    });
    showSpec(4);
  }

  if (lifeStrip) {
    lifeStrip.innerHTML = D.lifecycle.map(function (s, i) {
      return '<button type="button" class="life-btn" data-life="' + i + '">' + esc(s.name) + '</button>';
    }).join('');
    var showLife = function (i) {
      var s = D.lifecycle[i];
      if (!s || !lifeInfo) return;
      lifeInfo.innerHTML = '<b>' + esc(s.name) + '：</b>' + esc(s.desc);
      lifeStrip.querySelectorAll('.life-btn').forEach(function (b) {
        b.classList.toggle('is-on', +b.getAttribute('data-life') === i);
      });
    };
    lifeStrip.addEventListener('click', function (e) {
      var b = e.target.closest('[data-life]');
      if (b) showLife(+b.getAttribute('data-life'));
    });
    showLife(0);
  }
})();
