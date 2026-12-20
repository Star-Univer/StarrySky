/* 我的星空：把全站散落的本地收藏/进度收在一页（2026-12-20 汲取《星空网站-改进版》并扩展）
 * 收录：群星图鉴收藏（＝观测清单）、史档收藏、课堂进度/每日宇宙收藏、卷册收藏、搜索结果收藏、最近阅读。
 */
document.addEventListener('DOMContentLoaded', () => {
  const T = window.StarSiteTools;
  if (!T) return;
  const { read, link, element } = T;

  function empty(container, text) {
    container.append(element('p', '暂无记录。', 'site-empty'));
    if (text) container.append(element('p', text, 'site-empty-hint'));
  }
  function listLinks(container, items) {
    items.forEach(item => {
      const a = link(item.label, item.href);
      a.className = 'site-result-link';
      container.append(a);
    });
  }

  function render() {
    /* ---------- 群星图鉴收藏（观测清单） ---------- */
    const favBox = document.getElementById('favObjects');
    if (favBox) {
      favBox.replaceChildren();
      const ids = read('sky_fav_objects', []);
      const cat = window.STAR_CATALOG || [];
      const cnt = document.getElementById('favObjectsCount');
      if (cnt) cnt.textContent = ids.length ? `（${ids.length} 条）` : '';
      if (!ids.length) empty(favBox, '在「群星」页的星空图鉴里点 ♡ 收藏的天体会出现在这里。');
      else listLinks(favBox, ids.map(id => {
        const o = cat.find(x => x.id === id);
        return { label: o ? `${o.name} · ${o.type || ''}` : id, href: `群星.html#atlas=${encodeURIComponent(id)}` };
      }));
    }

    /* ---------- 史档收藏 ---------- */
    const hisBox = document.getElementById('favHistory');
    if (hisBox) {
      hisBox.replaceChildren();
      const ids = read('sky_history_bookmarks', []);
      const entries = (window.HISTORY_ARCHIVE && window.HISTORY_ARCHIVE.entries) || [];
      const cnt = document.getElementById('favHistoryCount');
      if (cnt) cnt.textContent = ids.length ? `（${ids.length} 条）` : '';
      if (!ids.length) empty(hisBox, '在「天文学 · 历史」的天文学史档案里收藏的条目会出现在这里。');
      else listLinks(hisBox, ids.map(id => {
        const e = entries.find(x => x.id === id);
        return { label: e ? `${e.title} · ${e.era || ''}` : id, href: `天文学-历史.html#entry=${encodeURIComponent(id)}` };
      }));
    }

    /* ---------- 学习进度（天文课堂 + 每日宇宙） ---------- */
    const learnBox = document.getElementById('learnProgress');
    if (learnBox) {
      learnBox.replaceChildren();
      const done = read('sky_learn_done', []);
      const favFacts = read('sky_fav_facts', []);
      const LD = window.LEARNING_DATA || { lessons: [], facts: [] };
      const lessons = LD.lessons || [];
      const doneTitles = done.map(id => {
        const l = lessons.find(x => x.id === id);
        return l ? l.title : id;
      });
      const p1 = element('p', `天文课堂：已读 ${done.length} / ${lessons.length} 课` + (doneTitles.length ? `（${doneTitles.join('、')}）` : ''));
      const a1 = link('去天文课堂 →', '天文学.html');
      const p2 = element('p', `每日宇宙：已收藏 ${favFacts.length} 条`);
      const a2 = link('去看每日宇宙 →', '天文学.html');
      learnBox.append(p1, a1, p2, a2);
    }

    /* ---------- 收藏的卷册 ---------- */
    const savedVolumes = document.getElementById('savedVolumes');
    if (savedVolumes) {
      savedVolumes.replaceChildren();
      const names = read('star_site_bookmarks', []);
      if (!names.length) empty(savedVolumes, '在九卷正文页顶部点「收藏本卷」即可收藏。');
      else listLinks(savedVolumes, names.map(name => ({
        label: name.replace(/^天文学-/, '').replace(/\.html$/, ''),
        href: name
      })));
    }

    /* ---------- 收藏的内容（全站搜索/主题探索里收藏的条目） ---------- */
    const saved = document.getElementById('savedEntries');
    if (saved) {
      saved.replaceChildren();
      const entries = read('star_site_saved_entries', []);
      if (!entries.length) empty(saved, '在「全站搜索」或「主题探索」的结果里点「收藏」即可收藏。');
      else listLinks(saved, entries.map(entry => ({
        label: `${entry.title} · ${entry.category}`, href: entry.url
      })));
    }

    /* ---------- 最近阅读 ---------- */
    const recent = document.getElementById('recentReading');
    if (recent) {
      recent.replaceChildren();
      const progress = read('star_site_reading', {});
      const names = Object.keys(progress).sort((a, b) => (progress[b].updated || 0) - (progress[a].updated || 0));
      if (!names.length) empty(recent, '在九卷正文页滚动阅读后，这里会记住你读到的卷册。');
      else listLinks(recent, names.map(name => ({
        label: name.replace(/^天文学-/, '').replace(/\.html$/, ''),
        href: name
      })));
    }
  }

  render();
  window.__renderPersonal = render;
});
