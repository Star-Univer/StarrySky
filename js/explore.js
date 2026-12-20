document.addEventListener('DOMContentLoaded', () => {
  const { data, entries, link, element, renderResults } = window.StarSiteTools;
  const list = document.getElementById('topicList');
  const title = document.getElementById('topicTitle');
  const results = document.getElementById('topicResults');
  data.topics.forEach(topic => {
    const count = entries.filter(entry => entry.tags.includes(topic)).length;
    const item = link(`${topic} · ${count}`, `#tag=${encodeURIComponent(topic)}`);
    item.className = 'site-topic';
    list.append(item);
  });
  function showTopic() {
    const topic = new URLSearchParams(location.hash.slice(1)).get('tag');
    list.querySelectorAll('a').forEach(item => {
      if (item.hash === `#tag=${encodeURIComponent(topic || '')}`) item.setAttribute('aria-current', 'true');
      else item.removeAttribute('aria-current');
    });
    title.textContent = topic && data.topics.includes(topic) ? topic : '选择主题';
    if (data.topics.includes(topic)) renderResults(results, entries.filter(entry => entry.tags.includes(topic)));
    else results.replaceChildren(element('p', '从上方选择主题，浏览相关章节、星官和新闻。'));
  }
  window.addEventListener('hashchange', showTopic);
  showTopic();
});
