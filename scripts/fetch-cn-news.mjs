/* =============================================================================
 *  星空站 · 中国天文新闻抓取（GitHub Actions 定时运行）
 *  ---------------------------------------------------------------------------
 *  为什么用 Actions 而不是在浏览器里抓：
 *    · 中文天文站（国家航天局、载人航天、国台…）都不给 CORS 头，
 *      浏览器直接 fetch 会被拦；
 *    · 公共代理（rss2json / allorigins / corsproxy）实测全部 403/500/超时；
 *    · GitHub Actions 的机器在外网，可以直接抓，然后把结果写成同源的
 *      data/cn-news.json，网页读自己的文件就不受 CORS 限制。
 *
 *  运行：node scripts/fetch-cn-news.mjs
 *  输出：data/cn-news.json
 * ========================================================================== */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const OUT = path.join(ROOT, 'data', 'cn-news.json');

const UA = 'Mozilla/5.0 (compatible; StaruniverNewsBot/1.0; +https://staruniver.dpdns.org/)';

/* 天文 / 航天关键词：标题命中才算 */
const KEYWORDS = [
  '天文', '航天', '月球', '月面', '火星', '金星', '木星', '土星', '水星',
  '太阳', '日冕', '耀斑', '星空', '星座', '行星', '卫星', '彗星', '小行星',
  '星系', '恒星', '星云', '星团', '黑洞', '中子星', '脉冲星', '引力波',
  '望远镜', '天文台', '天眼', 'FAST', '射电', '宇宙', '深空', '探测',
  '火箭', '运载', '发射', '飞船', '空间站', '神舟', '天舟', '嫦娥', '天问',
  '祝融', '玉兔', '鹊桥', '北斗', '天宫', '长征', '探月', '探火', '轨道',
  '着陆', '巡视', '航天员', '宇航员', 'NASA', 'JWST', '哈勃', '韦伯', '星际'
];

const SOURCES = [
  /* 天文 / 航天专业源：只要求 1 个关键词 */
  { name: '中国国家航天局', url: 'https://www.cnsa.gov.cn/', type: 'html', strict: false },
  { name: '中国载人航天', url: 'https://www.cmse.gov.cn/', type: 'html', strict: false },
  { name: '中国航天科技集团', url: 'https://www.spacechina.com/n25/n13529/n122944/index.html', type: 'html', strict: false },
  { name: '有趣天文奇观', url: 'https://interesting-sky.china-vo.org/feed/', type: 'rss', strict: false },
  { name: '国家天文台', url: 'https://www.nao.cas.cn/xwzx/', type: 'html', strict: false },
  { name: '天文新闻', url: 'http://www.dogstar.net/rss/rss.php?id=1', type: 'rss', strict: false },
  /* 综合源：必须命中 2 个关键词，避免混进社会新闻 */
  { name: '中国新闻网', url: 'https://www.chinanews.com.cn/rss/scroll-news.xml', type: 'rss', strict: true },
  { name: '新华网', url: 'https://www.xinhuanet.com/politics/news_politics.xml', type: 'rss', strict: true }
];

const MAX_PER_SOURCE = 15;
const MAX_TOTAL = 40;

function hitCount(text) {
  const t = String(text || '');
  let n = 0;
  for (const k of KEYWORDS) if (t.indexOf(k) >= 0) n++;
  return n;
}

function accept(title, strict) {
  const c = hitCount(title);
  return strict ? c >= 2 : c >= 1;
}

function clean(s) {
  return String(s || '')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

async function getText(url, ms = 15000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      redirect: 'follow',
      headers: { 'User-Agent': UA, 'Accept': '*/*' }
    });
    if (!res.ok) return '';
    return await res.text();
  } catch (e) {
    return '';
  } finally {
    clearTimeout(timer);
  }
}

function parseRss(xml, source, strict) {
  const out = [];
  /* <item>…</item> 或 <entry>…</entry>（Atom）都试一下 */
  const items = xml.match(/<(item|entry)[\s>][\s\S]*?<\/\1>/gi) || [];
  for (const raw of items) {
    const titleM = raw.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const linkM = raw.match(/<link[^>]*>([\s\S]*?)<\/link>/i) || raw.match(/<link[^>]*href="([^"]+)"/i);
    const dateM = raw.match(/<(pubDate|updated|published)[^>]*>([\s\S]*?)<\/\1>/i);
    const descM = raw.match(/<(description|summary)[^>]*>([\s\S]*?)<\/\1>/i);
    const title = clean(titleM ? titleM[1] : '');
    if (!title || !accept(title, strict)) continue;
    let link = linkM ? clean(linkM[1]) : '';
    const d = dateM ? new Date(clean(dateM[2])) : null;
    out.push({
      title,
      url: link,
      summary: clean(descM ? descM[2] : '').slice(0, 160),
      source,
      published: d && !isNaN(d.getTime()) ? d.toISOString() : ''
    });
    if (out.length >= MAX_PER_SOURCE) break;
  }
  return out;
}

function parseHtml(html, base, source, strict) {
  const out = [];
  const seen = new Set();
  const re = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = re.exec(html)) && out.length < MAX_PER_SOURCE) {
    const href = clean(m[1]);
    const title = clean(m[2]);
    if (title.length < 8 || title.length > 60) continue;
    if (!accept(title, strict)) continue;
    if (/^(javascript:|mailto:|#)/i.test(href)) continue;
    let url = href;
    try { url = new URL(href, base).toString(); } catch (e) { continue; }
    if (!/^https?:/i.test(url)) continue;
    /* 只要"文章页"：内容页 URL 一般带 content / 日期 / .shtml / t20xxxx，
       排除导航入口（index.html、栏目首页、外部链接）。 */
    const isArticle = /(?:content\.html|c\d+\/|\/20\d{2}[-\/]\d{2}|t20\d{6}_|\/xwzx\/|\.shtml)/i.test(url)
      && !/\/index\.html?$/i.test(url)
      && !/^http:\/\/(?:www\.)?(?!cnsa|cmse|spacechina|nao|cas).+/i.test(url);
    if (!isArticle) continue;
    const key = title.slice(0, 24);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      title,
      url,
      summary: '',
      source,
      published: ''
    });
  }
  return out;
}

async function main() {
  const all = [];
  for (const s of SOURCES) {
    const text = await getText(s.url);
    if (!text) {
      console.log('[跳过] ' + s.name + '（取不到内容）');
      continue;
    }
    let list = s.type === 'rss' ? parseRss(text, s.name, s.strict) : parseHtml(text, s.url, s.name, s.strict);
    console.log('[%s] %d 条', s.name, list.length);
    all.push(...list);
  }

  /* 去重：按标题前 24 字 */
  const seen = new Set();
  const merged = [];
  for (const n of all) {
    const key = n.title.slice(0, 24);
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(n);
  }

  /* 排序：有日期的按日期倒序，没有日期的靠后 */
  merged.sort((a, b) => {
    const ta = a.published ? Date.parse(a.published) : 0;
    const tb = b.published ? Date.parse(b.published) : 0;
    return tb - ta;
  });

  const final = merged.slice(0, MAX_TOTAL);

  if (!final.length) {
    console.log('本次一条也没抓到，保留旧文件不动。');
    if (fs.existsSync(OUT)) return;
  }

  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(final, null, 1), 'utf8');
  console.log('已写入 ' + path.relative(ROOT, OUT) + '，共 ' + final.length + ' 条');
}

main();
