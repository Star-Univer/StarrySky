/* ==========================================================================
   天文学.html 的两块小内容（从参考站汲取）
   · 天文课堂：6 堂课，点开阅读，自动记进度（localStorage）
   · 每日宇宙：一条小知识，换一条 / 收藏
   ========================================================================== */
(function () {
  'use strict';

  var D = window.LEARNING_DATA || { lessons: [], facts: [] };
  var grid = document.getElementById('lessonGrid');
  if (!grid) return;

  var pctEl = document.getElementById('learnPct');
  var barEl = document.getElementById('learnBar');
  var factTitle = document.getElementById('factTitle');
  var factText = document.getElementById('factText');
  var nextFact = document.getElementById('nextFact');
  var saveFact = document.getElementById('saveFact');
  var modal = document.getElementById('readModal');

  function readSet(key) {
    try { return new Set(JSON.parse(localStorage.getItem(key) || '[]')); }
    catch (e) { return new Set(); }
  }
  function writeSet(key, set) {
    try { localStorage.setItem(key, JSON.stringify(Array.from(set))); } catch (e) { }
  }
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  var done = readSet('sky_learn_done');
  var favFacts = readSet('sky_fav_facts');
  var factIdx = Math.floor(Math.random() * Math.max(1, D.facts.length));

  function renderLessons() {
    grid.innerHTML = D.lessons.map(function (l) {
      var isDone = done.has(l.id);
      return '<article class="lesson-card' + (isDone ? ' is-done' : '') + '">' +
        '<div class="lesson-icon" aria-hidden="true">' + esc(l.icon) + '</div>' +
        '<p class="lesson-tag">' + esc(l.tag) + '</p>' +
        '<h3>' + esc(l.title) + '</h3>' +
        '<p class="lesson-desc">' + esc(l.description) + '</p>' +
        '<button class="lesson-btn" type="button" data-lesson="' + esc(l.id) + '">' +
        (isDone ? '✓ 已读 · 再看一遍' : '开始阅读 ↗') + '</button>' +
        '</article>';
    }).join('');
    var p = Math.round(done.size / Math.max(1, D.lessons.length) * 100);
    if (pctEl) pctEl.textContent = p + '%';
    if (barEl) barEl.style.width = p + '%';
  }

  function openLesson(id) {
    var l = null;
    for (var i = 0; i < D.lessons.length; i++) if (D.lessons[i].id === id) l = D.lessons[i];
    if (!l || !modal) return;
    document.getElementById('readTitle').textContent = l.title;
    document.getElementById('readSub').textContent = l.tag + ' · ' + l.time;
    document.getElementById('readBody').textContent = l.body || '';
    modal.hidden = false;
    document.body.style.overflow = 'hidden';
    done.add(l.id);
    writeSet('sky_learn_done', done);
    renderLessons();
  }

  function closeRead() {
    if (!modal) return;
    modal.hidden = true;
    document.body.style.overflow = '';
  }

  grid.addEventListener('click', function (e) {
    var b = e.target.closest('[data-lesson]');
    if (b) openLesson(b.getAttribute('data-lesson'));
  });

  if (modal) {
    modal.addEventListener('click', function (e) {
      if (e.target.closest('[data-read-close]') || e.target.classList.contains('read-modal-bg')) closeRead();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !modal.hidden) closeRead();
    });
  }

  /* 每日宇宙 */
  function showFact() {
    if (!D.facts.length) return;
    var f = D.facts[factIdx % D.facts.length];
    if (factTitle) factTitle.textContent = f[0];
    if (factText) factText.textContent = f[1];
    if (saveFact) {
      saveFact.textContent = favFacts.has('fact-' + factIdx) ? '♥ 已收藏' : '♡ 收藏';
    }
  }

  if (nextFact) nextFact.addEventListener('click', function () {
    factIdx = (factIdx + 1) % Math.max(1, D.facts.length);
    showFact();
  });
  if (saveFact) saveFact.addEventListener('click', function () {
    var k = 'fact-' + factIdx;
    if (favFacts.has(k)) favFacts.delete(k); else favFacts.add(k);
    writeSet('sky_fav_facts', favFacts);
    showFact();
  });

  renderLessons();
  showFact();
})();
