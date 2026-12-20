/* Shared navigation, search, reading tools and local reading list. */
(function () {
  'use strict';
  const data = window.StarSiteData;
  const entries = window.StarSiteIndex || [];
  const page = decodeURIComponent(location.pathname.split('/').pop() || 'index.html');
  const links = [['首页', 'index.html'], ['天文学', '天文学.html'], ['群星', '群星.html'],
    ['古星图', '古星图.html'], ['新闻', 'news.html'], ['主题', '探索.html'], ['我的星空', '我的星空.html'], ['关于', '玄寂墨羽.html']];

  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  }
  function link(text, href) {
    const node = element('a', text);
    node.href = href;
    return node;
  }
  function read(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
  }
  function write(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
  }
  function matches(query) {
    const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    return entries.filter(entry => words.every(word =>
      [entry.title, entry.category, entry.description, ...entry.tags].join(' ').toLowerCase().includes(word)));
  }
  function renderResults(container, results) {
    container.replaceChildren();
    if (!results.length) { container.append(element('p', '没有找到相关内容，试试其他关键词。')); return; }
    const groups = new Map();
    results.forEach(entry => {
      if (!groups.has(entry.category)) groups.set(entry.category, []);
      groups.get(entry.category).push(entry);
    });
    groups.forEach((items, category) => {
      const group = element('section', '', 'site-result-group');
      group.append(element('h3', `${category} · ${items.length}`));
      items.forEach(entry => {
        const row = element('div', '', 'site-result-row');
        const item = link(entry.title, entry.url);
        item.className = 'site-result-link';
        const save = element('button', '收藏');
        save.type = 'button';
        const isSaved = () => read('star_site_saved_entries', []).some(value => value.url === entry.url);
        const refresh = () => { save.textContent = isSaved() ? '取消收藏' : '收藏'; };
        refresh();
        save.addEventListener('click', () => { saveEntry(entry); refresh(); });
        row.append(item, save);
        group.append(row);
      });
      container.append(group);
    });
  }
  function saveEntry(entry) {
    const key = 'star_site_saved_entries';
    const saved = read(key, []);
    const exists = saved.some(item => item.url === entry.url);
    write(key, exists ? saved.filter(item => item.url !== entry.url) : [...saved, entry]);
    return !exists;
  }
  function installSearch(nav) {
    const dialog = element('dialog', '', 'site-search-dialog');
    const title = element('h2', '全站搜索');
    title.id = 'site-search-title';
    dialog.setAttribute('aria-labelledby', title.id);
    const close = element('button', '关闭');
    close.type = 'button';
    close.addEventListener('click', () => dialog.close());
    const input = element('input');
    input.type = 'search';
    input.placeholder = '搜索章节、术语、星官、新闻';
    input.setAttribute('aria-label', '搜索关键词');
    const results = element('div', '', 'site-search-results');
    results.append(element('p', '输入关键词开始搜索。'));
    let selected = -1;
    function select(index) {
      const items = [...results.querySelectorAll('a')];
      selected = items.length ? (index + items.length) % items.length : -1;
      items.forEach((item, i) => item.classList.toggle('is-selected', i === selected));
      if (selected >= 0) items[selected].scrollIntoView({ block: 'nearest' });
    }
    input.addEventListener('input', () => {
      selected = -1;
      if (input.value.trim()) renderResults(results, matches(input.value));
      else results.replaceChildren(element('p', '输入关键词开始搜索。'));
    });
    input.addEventListener('keydown', event => {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        select(selected + (event.key === 'ArrowDown' ? 1 : selected < 0 ? 0 : -1));
      }
      if (event.key === 'Enter' && selected >= 0) results.querySelectorAll('a')[selected].click();
    });
    const head = element('div', '', 'site-dialog-head');
    head.append(title, close);
    dialog.append(head, input, results);
    document.body.append(dialog);
    const trigger = element('button', '搜索');
    trigger.type = 'button';
    trigger.title = '全站搜索 (Ctrl+K)';
    trigger.className = nav ? 'site-search-trigger' : 'site-search-trigger site-floating-search';
    const open = () => { if (!dialog.open) dialog.showModal(); input.focus(); };
    trigger.addEventListener('click', open);
    (nav || document.body).append(trigger);
    document.addEventListener('keydown', event => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault(); open();
      }
    });
  }
  function navigation() {
    const old = document.querySelector('.top-bar');
    const chartHead = document.querySelector('.paper-head');
    const nav = element('nav', '', 'site-nav site-nav-u');
    nav.setAttribute('aria-label', '网站导航');
    const standalone = page === 'news.html' || page === '玄寂墨羽.html';
    if (old || chartHead || document.querySelector('[data-site-nav]') || standalone) {
      links.forEach(([label, href]) => {
        const item = link(label, href);
        if (page === href) item.setAttribute('aria-current', 'page');
        nav.append(item);
      });
      if (old) old.replaceWith(nav);
      else if (chartHead) chartHead.before(nav);
      else if (standalone) document.body.prepend(nav);
      else document.querySelector('[data-site-nav]').append(nav);
      installSearch(nav);
    } else installSearch(null);
  }
  function reading() {
    const volume = data.volumes.find(name => page === `天文学-${name}.html`);
    const main = document.querySelector('main');
    if (!volume || !main) return;
    const headings = [...main.querySelectorAll('h2')];
    headings.forEach((heading, index) => { if (!heading.id) heading.id = `section-${index + 1}`; });
    if (volume === '知识') {
      headings.filter(heading => heading.textContent.includes('术语')).forEach(heading => {
        heading.parentElement.querySelectorAll('li').forEach(item => {
            const bold = item.querySelector('b');
            if (bold) item.id = `term-${bold.textContent.trim()}`;
        });
      });
      /* 本站在 知识 卷用 #glossaryGrid + .glossary-item 渲染术语表（assets/glossary.js） */
      document.querySelectorAll('#glossaryGrid .glossary-item').forEach(item => {
        const strong = item.querySelector('strong');
        if (strong) item.id = `term-${strong.textContent.trim()}`;
      });
    }
    const tools = element('div', '', 'site-reading-tools');
    const toc = element('details');
    toc.append(element('summary', '卷目录与章节'));
    const volumes = element('div', '', 'site-volume-links');
    data.volumes.forEach(name => volumes.append(link(name, `天文学-${name}.html`)));
    const list = element('ol', '', 'site-toc');
    headings.forEach(heading => {
      const item = element('li');
      item.append(link(heading.textContent, `#${encodeURIComponent(heading.id)}`));
      list.append(item);
    });
    toc.append(volumes, list);
    const save = element('button', '收藏本卷');
    save.type = 'button';
    const key = 'star_site_bookmarks';
    function updateSave() { save.textContent = read(key, []).includes(page) ? '取消收藏' : '收藏本卷'; }
    updateSave();
    save.addEventListener('click', () => {
      const saved = read(key, []);
      write(key, saved.includes(page) ? saved.filter(item => item !== page) : [...saved, page]);
      updateSave();
    });
    const size = element('button', '字号');
    size.type = 'button';
    let large = read('star_site_large_text', false);
    function applySize() { main.classList.toggle('site-large-text', large); size.setAttribute('aria-pressed', String(large)); }
    applySize();
    size.addEventListener('click', () => { large = !large; write('star_site_large_text', large); applySize(); });
    tools.append(toc, save, size);
    const title = main.querySelector('h1');
    if (title) title.after(tools); else main.prepend(tools);
    const terms = entries.filter(entry => entry.category === '术语')
      .map(entry => ({ ...entry, word: entry.title.split('（')[0] }))
      .filter(entry => entry.word.length >= 2).sort((a, b) => b.word.length - a.word.length);
    const linked = new Set();
    const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
    const textNodes = [];
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (node.parentElement.closest('p, li') && !node.parentElement.closest('a, script, style, .site-reading-tools') &&
          !node.parentElement.closest('[id^="term-"]')) textNodes.push(node);
    }
    textNodes.forEach(node => {
      if (linked.size >= 12) return;
      const value = node.textContent;
      const term = terms.find(item => !linked.has(item.word) && value.includes(item.word));
      if (!term) return;
      const position = value.indexOf(term.word);
      const fragment = document.createDocumentFragment();
      fragment.append(value.slice(0, position), link(term.word, term.url), value.slice(position + term.word.length));
      node.replaceWith(fragment);
      linked.add(term.word);
    });
    const related = element('div', '', 'site-reading-footer');
    const relevant = entries.filter(entry => entry.category === '术语' &&
      linked.has(entry.title.split('（')[0]));
    if (relevant.length) {
      related.append(element('strong', '相关术语'));
      relevant.forEach(entry => related.append(link(entry.title, entry.url)));
      main.append(related);
    }
    const footer = element('div', '', 'site-reading-footer');
    const index = data.volumes.indexOf(volume);
    if (index > 0) footer.append(link(`← ${data.volumes[index - 1]}`, `天文学-${data.volumes[index - 1]}.html`));
    footer.append(link('天文学目录', '天文学.html'));
    if (index < data.volumes.length - 1) footer.append(link(`${data.volumes[index + 1]} →`, `天文学-${data.volumes[index + 1]}.html`));
    main.append(footer);
    const top = element('button', '回到顶部', 'site-back-top');
    top.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
    document.body.append(top);
    const progressKey = 'star_site_reading';
    let timer;
    window.addEventListener('scroll', () => {
      top.hidden = window.scrollY < 600;
      clearTimeout(timer);
      timer = setTimeout(() => {
        const progress = read(progressKey, {});
        progress[page] = { y: window.scrollY, updated: Date.now() };
        write(progressKey, progress);
      }, 300);
    }, { passive: true });
    top.hidden = true;
    const previous = read(progressKey, {})[page];
    if (previous && previous.y > 200 && !location.hash) {
      const resume = element('button', '继续上次阅读');
      resume.addEventListener('click', () => window.scrollTo({ top: previous.y, behavior: 'smooth' }));
      tools.append(resume);
    }
  }
  /* 2026-12-20 晚：按站主要求恢复「标签」页的原用途 ——
     首页 #tagCloud 原本是三个入口的环形标签（天文学 / 群星 / 古星图），不是主题词表；
     所以这里不再接管 #tagCloud、不再把 3 个标签换成 30 个主题。
     主题探索页（探索.html）与相关文件全部保留，从各页导航的「主题」进入；
     下方的 homeTopics 仅留作存档，不再被调用。 */
  function homeTopics() {
    return;
    const cloud = document.getElementById('tagCloud');
    if (!cloud) return;
    cloud.className = 'site-topics';
    cloud.replaceChildren();
    data.topics.forEach(topic => {
      const count = entries.filter(entry => entry.tags.includes(topic)).length;
      const item = link(`${topic} · ${count}`, `探索.html#tag=${encodeURIComponent(topic)}`);
      item.className = 'site-topic';
      cloud.append(item);
    });
    const foot = element('p', '', 'site-topics-hint');
    foot.append(link('在「我的星空」查看收藏的条目、卷册与阅读记录 →', '我的星空.html'));
    cloud.after(foot);
    if (location.hash.startsWith('#tag=')) location.href = `探索.html${location.hash}`;
  }
  function chartTools() {
    const body = document.getElementById('chartBody');
    const head = document.querySelector('.paper-head-actions');
    const stage = document.getElementById('chartStage');
    if (!body || !head || !stage) return;
    const directory = element('button', '星官目录', 'paper-btn site-chart-directory');
    directory.type = 'button';
    directory.setAttribute('aria-expanded', 'false');
    function showDirectory(open) {
      body.classList.toggle('site-chart-list-open', open);
      directory.setAttribute('aria-expanded', String(open));
    }
    directory.addEventListener('click', () => showDirectory(!body.classList.contains('site-chart-list-open')));
    head.append(directory);
    const search = document.getElementById('chartSearch');
    if (search) search.addEventListener('input', () => {
      if (search.value.trim()) showDirectory(true);
    });
    body.querySelector('.paper-side').addEventListener('click', event => {
      if (event.target.closest('button[data-xiu]') && matchMedia('(max-width: 1100px)').matches) {
        showDirectory(false);
        document.getElementById('chartDetail').scrollIntoView({ block: 'start' });
      }
    });
    const fit = element('button', '适配屏幕', 'paper-btn');
    fit.type = 'button';
    fit.setAttribute('aria-pressed', 'false');
    function setFit(enabled) {
      stage.classList.toggle('site-chart-fit', enabled);
      fit.setAttribute('aria-pressed', String(enabled));
      fit.textContent = enabled ? '退出适配' : '适配屏幕';
    }
    fit.addEventListener('click', () => setFit(!stage.classList.contains('site-chart-fit')));
    head.append(fit);
    ['zoomIn', 'zoomOut'].forEach(id => document.getElementById(id)?.addEventListener('click', () => setFit(false)));
  }
  document.addEventListener('DOMContentLoaded', () => { navigation(); reading(); chartTools(); });
  window.StarSiteTools = { entries, data, element, link, read, write, renderResults };
})();
