#!/usr/bin/env node
/* =============================================================================
 *  星空 · staruniver  静态星野资源生成器
 *  ---------------------------------------------------------------------------
 *  这个脚本不参与网页运行，只在「你改了星表 / 想换风格」时手动跑一次：
 *
 *      node .build/make-sky.mjs
 *
 *  它会重新生成下面这些「纯静态」文件，网页本身依旧只靠读取文件就能显示，
 *  不需要任何服务器、不需要 Node 常驻：
 *
 *      assets/sky-deep.svg     远景星野（微星海 + 银河 + 星云，移动最慢）
 *      assets/sky-mid.svg      中景星野（恒星星海，移动中速）
 *      assets/sky-near.svg     近景星野（亮星 + 二十八宿连线，移动最快）
 *      assets/chart-ink.svg    古籍风格满页星图（点右上角灰色圆点打开）
 *      assets/starcat.json     亮星目录（供 JS 做悬浮高亮 / 星宿提亮）
 *      assets/gen-manifest.json 生成清单（记录星数、体积、随机种子）
 *
 *  设计要点：
 *    1. 三层星野用不同的 --sky-* 速度变量，滚动时产生真实视差，
 *       再叠加「向左自动滑动」的循环动画，所以星星看起来又密又有深度。
 *    2. 所有随机数走固定种子的伪随机（xorshift128），
 *       同一个种子生成的星空永远一模一样，方便你反复微调。
 *    3. 银河带用「明暗两侧 + 尘埃暗带 + 星云团」四层叠加，
 *       模拟在地球上用肉眼能看到的夏季银河。
 * ========================================================================== */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'assets');

/* ------------------------------------------------------------------ 基础工具 */

/** xorshift128 固定种子伪随机：可复现，方便微调星空密度 */
function makeRng(seed) {
  let a = seed >>> 0 || 1;
  let b = 0x9e3779b9;
  let c = 0x85ebca6b;
  let d = 0xc2b2ae35;
  return function rng() {
    const t = a ^ (a << 11);
    a = b; b = c; c = d;
    d = (d ^ (d >>> 19)) ^ (t ^ (t >>> 8));
    return ((d >>> 0) % 1000000) / 1000000;
  };
}

const r1 = (rng, a, b) => a + rng() * (b - a);
const ri = (rng, a, b) => Math.floor(a + rng() * (b - a + 1));
/**
 * 保留一位小数的数字格式化。
 * 必须做三件事，否则会生成非法的 SVG 坐标：
 *   1. 把 -0 归一成 0；
 *   2. 把 |v| < 1e-9 的浮点误差直接归零 ——
 *      天极附近 sin/cos 会算出 1e-14 这种值，
 *      Math.round 之后会变成 "1e-14"，属性就写坏了；
 *   3. 万一还是指数形式（|v| 极小或极大），退回定点写法。
 */
const fx1 = (n) => {
  const v = Number(n);
  if (!isFinite(v)) return '0';
  if (Math.abs(v) < 1e-9) return '0';
  const r = Math.round(v * 10) / 10;
  if (r === 0) return '0';
  if (Math.abs(r) >= 1e-4 && Math.abs(r) < 1e7) return String(r);
  return r.toFixed(1);
};

/** 星等 → 半径（比 P 更亮的星看起来更大；指数刻意放大差异） */
function magToR(mag, boost = 1) {
  const m = Math.max(-1.5, Math.min(7.2, mag));
  const r = 1.32 * Math.pow(10, (5.2 - m) / 7.4);
  return fx1(Math.max(0.34, r * boost));
}

/** 星等 → 不透明度 */
const magToO = (mag) => {
  const t = Math.max(0, Math.min(1, (6.9 - mag) / 8.2));
  return Math.round((0.26 + t * 0.72) * 100) / 100;
};

/** 一个亮星的光晕（十字光芒 + 柔光），只给 mag < 2.2 的星用 */
function glow(x, y, r, cool, tint) {
  /* 亮星才是"高级感"的来源：一颗星星看起来贵不贵，全看它周围那圈光。
     这里叠四层：
       1. 大而极淡的外晕（#soft2）
       2. 小而亮的内晕（#soft）
       3. 十字星芒 —— 细、长、低透明度，像真实相机/肉眼看到的那样
       4. 45° 的短斜芒，只给最亮的几颗，避免每颗都一样
     全部是静态渐变 + 细线，不用滤镜，性能可控。 */
  const t = tint || '#ffffff';
  const gOut = fx1(r * (cool ? 13 : 11));
  const gIn = fx1(r * (cool ? 4.6 : 3.8));
  const s = fx1(r * (cool ? 9.2 : 7.4));
  const o = Math.round((cool ? 0.14 : 0.19) * 100) / 100;
  let out =
    `<circle cx="${x}" cy="${y}" r="${gOut}" fill="url(#soft2)" opacity="${fx1(o * 0.55)}"/>` +
    `<circle cx="${x}" cy="${y}" r="${gIn}" fill="url(#soft)" opacity="${o}"/>` +
    `<path class="flare" d="M${fx1(x - s)} ${y}H${fx1(x + s)}M${x} ${fx1(y - s)}V${fx1(y + s)}" stroke="${t}" opacity="${fx1(o * 0.68)}"/>`;
  if (r > 3.2) {
    const d = fx1(s * 0.52);
    out += `<path class="flare" d="M${fx1(x - d)} ${fx1(y - d)}L${fx1(x + d)} ${fx1(y + d)}M${fx1(x - d)} ${fx1(y + d)}L${fx1(x + d)} ${fx1(y - d)}" stroke="${t}" opacity="${fx1(o * 0.3)}"/>`;
  }
  return out;
}

/* --------------------------------------------------------- 二十八宿 / 亮星数据
 *  赤经赤纬为近似值（单位：度），只用于在画布上排版，不追求天文历元的严格精度。
 *  每个星宿给：名称、所属、季节、星表（星名 + 赤经 + 赤纬 + 星等 + 色温）、连线。
 * ------------------------------------------------------------------------- */

const MANSIONS = [
  /* ---- 东方苍龙 ---- */
  { zh: '角宿', en: 'Spica / α Vir', group: '东方苍龙', season: '春', gl: '室女座',
    stars: [['角宿一', 201.3, -11.16, 0.98, 'cool'], ['角宿二', 203.7, -0.6, 2.83, 'warm'], ['平道一', 197.5, 3.4, 4.4, 'white'], ['平道二', 199.2, 4.5, 4.9, 'white'], ['进贤一', 212.0, -5.2, 5.1, 'white']],
    line: [[0, 1], [1, 2], [2, 3], [0, 4]] },
  { zh: '亢宿', en: 'κ Vir', group: '东方苍龙', season: '春', gl: '室女座',
    stars: [['亢宿一', 213.2, -8.9, 4.19, 'white'], ['亢宿二', 214.6, -9.8, 4.9, 'white'], ['亢宿三', 215.4, -10.9, 4.9, 'white'], ['亢宿四', 217.0, -11.6, 5.0, 'white'], ['大角', 213.9, 19.18, -0.05, 'warm']],
    line: [[0, 1], [1, 2], [2, 3]] },
  { zh: '氐宿', en: 'α Lib', group: '东方苍龙', season: '春', gl: '天秤座',
    stars: [['氐宿一', 229.3, -9.4, 5.2, 'white'], ['氐宿二', 226.0, -16.0, 2.75, 'white'], ['氐宿三', 233.9, -14.8, 3.9, 'white'], ['氐宿四', 236.1, -19.0, 4.6, 'white'], ['亢宿增七', 222.7, -16.0, 4.1, 'white']],
    line: [[0, 1], [1, 4], [4, 2], [2, 3]] },
  { zh: '房宿', en: 'π Sco', group: '东方苍龙', season: '夏', gl: '天蝎座',
    stars: [['房宿一', 239.7, -26.1, 2.89, 'cool'], ['房宿二', 240.8, -25.6, 3.6, 'cool'], ['房宿三', 241.4, -24.5, 3.5, 'cool'], ['房宿四', 241.9, -22.6, 3.3, 'cool'], ['心宿二', 247.35, -26.43, 1.06, 'red']],
    line: [[0, 1], [1, 2], [2, 3], [0, 4]] },
  { zh: '心宿', en: 'α Sco · 心宿二', group: '东方苍龙', season: '夏', gl: '天蝎座',
    stars: [['心宿一', 245.3, -25.6, 3.0, 'cool'], ['心宿二', 247.35, -26.43, 1.06, 'red'], ['心宿三', 249.0, -28.2, 2.8, 'cool']],
    line: [[0, 1], [1, 2]] },
  { zh: '尾宿', en: 'μ Sco', group: '东方苍龙', season: '夏', gl: '天蝎座',
    stars: [['尾宿一', 253.6, -38.0, 5.2, 'white'], ['尾宿二', 253.3, -42.4, 2.4, 'cool'], ['尾宿三', 258.0, -43.2, 3.0, 'cool'], ['尾宿四', 261.3, -43.2, 2.7, 'cool'], ['尾宿五', 264.3, -43.0, 2.4, 'cool'], ['尾宿六', 265.6, -39.0, 3.3, 'cool'], ['尾宿七', 266.9, -40.1, 2.8, 'cool'], ['尾宿八', 263.4, -37.1, 1.86, 'cool'], ['尾宿九', 262.7, -37.3, 2.7, 'cool']],
    line: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8]] },
  { zh: '箕宿', en: 'γ Sgr', group: '东方苍龙', season: '夏', gl: '人马座',
    stars: [['箕宿一', 271.5, -30.4, 3.0, 'white'], ['箕宿二', 274.0, -26.3, 2.6, 'warm'], ['箕宿三', 276.0, -34.4, 2.7, 'white'], ['箕宿四', 278.4, -29.8, 3.1, 'white'], ['斗宿一', 283.8, -26.3, 2.8, 'white']],
    line: [[0, 1], [1, 3], [3, 2], [2, 0]] },
  /* ---- 北方玄武 ---- */
  { zh: '斗宿', en: 'φ Sgr', group: '北方玄武', season: '夏', gl: '人马座',
    stars: [['斗宿一', 283.8, -26.3, 2.8, 'white'], ['斗宿二', 285.7, -25.4, 3.2, 'warm'], ['斗宿三', 286.7, -27.7, 3.0, 'white'], ['斗宿四', 287.4, -21.0, 2.0, 'warm'], ['斗宿五', 288.4, -22.4, 3.0, 'white'], ['斗宿六', 291.4, -24.5, 3.2, 'white'], ['箕宿增一', 280.0, -28.0, 4.4, 'white']],
    line: [[0, 1], [1, 4], [4, 3], [3, 2], [2, 0], [4, 5], [5, 6]] },
  { zh: '牛宿', en: 'β Cap', group: '北方玄武', season: '秋', gl: '摩羯座',
    stars: [['牛宿一', 305.3, -14.8, 3.05, 'white'], ['牛宿二', 304.5, -12.5, 3.6, 'white'], ['牛宿三', 302.8, -16.4, 4.1, 'white'], ['牛宿四', 301.9, -19.0, 4.5, 'white'], ['牛宿五', 300.4, -21.0, 4.7, 'white'], ['牛宿六', 299.2, -22.9, 5.0, 'white']],
    line: [[0, 1], [0, 2], [2, 3], [3, 4], [4, 5]] },
  { zh: '女宿', en: 'ε Aqr', group: '北方玄武', season: '秋', gl: '宝瓶座',
    stars: [['女宿一', 311.9, -9.5, 3.77, 'white'], ['女宿二', 312.5, -10.3, 4.4, 'white'], ['女宿三', 313.0, -11.3, 5.0, 'white'], ['女宿四', 314.0, -12.3, 4.9, 'white'], ['虚宿一', 322.9, -5.6, 2.9, 'white']],
    line: [[0, 1], [1, 2], [2, 3], [0, 4]] },
  { zh: '虚宿', en: 'β Aqr', group: '北方玄武', season: '秋', gl: '宝瓶座',
    stars: [['虚宿一', 322.9, -5.6, 2.9, 'white'], ['虚宿二', 321.7, -4.2, 4.1, 'white'], ['危宿一', 331.4, -0.3, 3.4, 'warm']],
    line: [[0, 1], [1, 2]] },
  { zh: '危宿', en: 'α Aqr', group: '北方玄武', season: '秋', gl: '宝瓶座 / 飞马座',
    stars: [['危宿一', 331.4, -0.3, 3.4, 'warm'], ['危宿二', 333.0, 1.0, 4.0, 'warm'], ['危宿三', 334.2, 2.2, 4.3, 'warm'], ['坟墓二', 340.4, -0.0, 3.8, 'white'], ['坟墓一', 338.8, -1.0, 4.3, 'white']],
    line: [[0, 1], [1, 2], [2, 3], [3, 4]] },
  { zh: '室宿', en: 'α Peg · 室宿一', group: '北方玄武', season: '秋', gl: '飞马座',
    stars: [['室宿一', 346.2, 15.2, 2.49, 'red'], ['室宿二', 345.9, 28.1, 2.42, 'red'], ['壁宿一', 0.2, 29.1, 2.06, 'cool'], ['壁宿二', 0.1, 15.2, 2.83, 'cool']],
    line: [[0, 1], [1, 2], [2, 3], [3, 0]] },
  { zh: '壁宿', en: 'γ Peg · 壁宿一', group: '北方玄武', season: '秋', gl: '飞马座 / 仙女座',
    stars: [['壁宿一', 0.2, 29.1, 2.06, 'cool'], ['壁宿二', 0.1, 15.2, 2.83, 'cool'], ['天大将军一', 2.1, 42.3, 2.06, 'warm']],
    line: [[0, 1], [0, 2]] },
  /* ---- 西方白虎 ---- */
  { zh: '奎宿', en: 'η And', group: '西方白虎', season: '秋', gl: '仙女座 / 双鱼座',
    stars: [['奎宿一', 12.5, 30.0, 4.4, 'white'], ['奎宿二', 15.1, 26.0, 4.5, 'white'], ['奎宿三', 17.4, 24.6, 4.7, 'white'], ['奎宿四', 20.5, 22.9, 4.9, 'white'], ['奎宿五', 23.0, 21.5, 5.2, 'white'], ['奎宿六', 25.7, 20.0, 5.5, 'white'], ['奎宿七', 28.5, 18.5, 5.7, 'white'], ['奎宿八', 31.0, 17.0, 5.5, 'white'], ['奎宿九', 1.2, 35.6, 2.06, 'red']],
    line: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [0, 8]] },
  { zh: '娄宿', en: 'β Ari', group: '西方白虎', season: '秋', gl: '白羊座',
    stars: [['娄宿一', 28.4, 19.3, 3.9, 'white'], ['娄宿二', 27.4, 20.6, 4.5, 'white'], ['娄宿三', 28.7, 21.9, 2.0, 'warm'], ['胃宿一', 34.3, 24.1, 3.6, 'white']],
    line: [[0, 1], [1, 2], [0, 3]] },
  { zh: '胃宿', en: '35 Ari', group: '西方白虎', season: '秋', gl: '白羊座',
    stars: [['胃宿一', 34.3, 24.1, 3.6, 'white'], ['胃宿二', 35.6, 25.5, 4.5, 'white'], ['胃宿三', 36.9, 27.0, 4.8, 'white'], ['昴宿一', 56.9, 24.1, 2.87, 'cool']],
    line: [[0, 1], [1, 2], [0, 3]] },
  { zh: '昴宿', en: 'M45 · 昴星团', group: '西方白虎', season: '冬', gl: '金牛座',
    stars: [['昴宿一', 56.9, 24.1, 2.87, 'cool'], ['昴宿二', 56.2, 23.9, 3.7, 'cool'], ['昴宿三', 56.5, 24.6, 3.9, 'cool'], ['昴宿四', 56.4, 23.5, 4.2, 'cool'], ['昴宿五', 56.1, 24.4, 4.3, 'cool'], ['昴宿六', 56.0, 24.0, 2.85, 'cool'], ['昴宿七', 56.0, 24.9, 5.1, 'cool'], ['昴宿增一', 55.7, 24.2, 5.6, 'cool']],
    line: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0], [5, 6], [6, 7]] },
  { zh: '毕宿', en: 'ε Tau · 毕宿一', group: '西方白虎', season: '冬', gl: '金牛座',
    stars: [['毕宿一', 67.2, 19.2, 3.5, 'warm'], ['毕宿二', 66.4, 18.0, 4.3, 'warm'], ['毕宿三', 68.9, 16.5, 3.6, 'warm'], ['毕宿四', 69.0, 15.6, 4.3, 'warm'], ['毕宿五', 68.98, 16.51, 0.85, 'red'], ['毕宿六', 70.1, 12.5, 4.3, 'white'], ['毕宿七', 71.3, 10.9, 4.6, 'white']],
    line: [[0, 1], [0, 2], [2, 3], [2, 4], [0, 5], [5, 6]] },
  { zh: '觜宿', en: 'λ Ori', group: '西方白虎', season: '冬', gl: '猎户座',
    stars: [['觜宿一', 83.8, 9.9, 3.4, 'cool'], ['觜宿二', 83.0, 10.2, 4.4, 'cool'], ['参宿四', 88.79, 7.41, 0.42, 'red']],
    line: [[0, 1], [1, 2]] },
  { zh: '参宿', en: 'Orion · 猎户座', group: '西方白虎', season: '冬', gl: '猎户座',
    stars: [['参宿一', 85.19, -1.94, 1.74, 'cool'], ['参宿二', 84.05, -1.20, 1.64, 'cool'], ['参宿三', 83.00, -0.30, 2.25, 'cool'], ['参宿四', 88.79, 7.41, 0.42, 'red'], ['参宿五', 81.28, 6.35, 1.64, 'cool'], ['参宿六', 81.75, -1.20, 2.06, 'cool'], ['参宿七', 78.63, -8.20, 0.13, 'cool'], ['参宿增三', 86.94, -9.67, 2.6, 'cool'], ['参宿四增一', 90.0, 6.0, 3.4, 'white']],
    line: [[3, 4], [4, 1], [1, 0], [0, 6], [6, 5], [5, 7], [7, 0], [4, 2], [2, 0], [2, 8]] },
  { zh: '井宿', en: 'μ Gem', group: '南方朱雀', season: '冬', gl: '双子座',
    stars: [['井宿一', 95.7, 22.5, 2.9, 'red'], ['井宿二', 94.9, 21.0, 3.6, 'white'], ['井宿三', 101.0, 25.1, 3.6, 'white'], ['井宿四', 100.0, 22.0, 3.5, 'white'], ['井宿五', 99.4, 16.4, 3.0, 'white'], ['北河三', 116.3, 28.0, 1.14, 'warm'], ['北河二', 113.6, 31.9, 1.58, 'white']],
    line: [[0, 1], [0, 2], [2, 4], [0, 3], [4, 5], [5, 6]] },
  { zh: '鬼宿', en: 'M44 · 积尸气', group: '南方朱雀', season: '冬', gl: '巨蟹座',
    stars: [['鬼宿一', 131.2, 18.2, 4.7, 'white'], ['鬼宿二', 130.8, 19.5, 5.0, 'white'], ['鬼宿三', 130.0, 21.0, 5.0, 'white'], ['鬼宿四', 129.4, 22.3, 4.7, 'white']],
    line: [[0, 1], [1, 2], [2, 3]] },
  { zh: '柳宿', en: 'δ Hya', group: '南方朱雀', season: '春', gl: '长蛇座',
    stars: [['柳宿一', 133.5, 5.7, 4.2, 'white'], ['柳宿二', 134.0, 6.6, 4.3, 'white'], ['柳宿三', 134.8, 7.5, 4.5, 'white'], ['柳宿四', 135.6, 8.5, 4.8, 'white'], ['柳宿五', 136.5, 9.5, 4.9, 'white'], ['柳宿六', 137.5, 10.5, 5.0, 'white'], ['柳宿七', 138.6, 11.5, 5.2, 'white'], ['柳宿八', 139.6, 12.5, 5.3, 'white']],
    line: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7]] },
  { zh: '星宿', en: 'α Hya · 星宿一', group: '南方朱雀', season: '春', gl: '长蛇座',
    stars: [['星宿一', 141.9, -8.7, 1.98, 'warm'], ['星宿二', 141.0, -7.0, 4.1, 'white'], ['星宿三', 140.0, -5.5, 4.4, 'white'], ['星宿四', 142.5, -10.5, 4.9, 'white'], ['星宿五', 144.0, -12.0, 5.2, 'white'], ['张宿一', 145.0, -14.0, 4.7, 'white']],
    line: [[0, 1], [1, 2], [0, 3], [3, 4], [4, 5]] },
  { zh: '张宿', en: 'υ1 Hya', group: '南方朱雀', season: '春', gl: '长蛇座',
    stars: [['张宿一', 145.0, -14.0, 4.7, 'white'], ['张宿二', 146.0, -15.5, 5.0, 'white'], ['张宿三', 147.0, -17.0, 5.2, 'white'], ['张宿四', 148.0, -18.5, 5.4, 'white'], ['张宿五', 149.0, -20.0, 5.6, 'white'], ['张宿六', 150.0, -21.5, 5.7, 'white']],
    line: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5]] },
  { zh: '翼宿', en: 'α Crt', group: '南方朱雀', season: '春', gl: '巨爵座',
    stars: [['翼宿一', 165.9, -18.3, 4.1, 'warm'], ['翼宿二', 167.0, -17.0, 5.2, 'white'], ['翼宿三', 168.5, -16.0, 5.4, 'white'], ['翼宿四', 169.5, -15.0, 5.5, 'white'], ['翼宿五', 170.5, -14.0, 5.6, 'white'], ['翼宿六', 172.0, -13.0, 5.5, 'white'], ['翼宿七', 173.5, -12.0, 5.6, 'white']],
    line: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6]] },
  { zh: '轸宿', en: 'γ Crv', group: '南方朱雀', season: '春', gl: '乌鸦座',
    stars: [['轸宿一', 183.95, -17.54, 2.59, 'white'], ['轸宿二', 182.1, -22.6, 2.95, 'white'], ['轸宿三', 187.5, -16.5, 2.65, 'white'], ['轸宿四', 188.6, -23.4, 3.0, 'white'], ['长沙', 186.6, -20.0, 4.0, 'white']],
    line: [[0, 1], [1, 3], [3, 2], [2, 0], [0, 4]] },
  /* ---- 南方朱雀 ---- */
  { zh: '井宿·南河', en: 'α CMi · 南河三', group: '南方朱雀', season: '冬', gl: '小犬座',
    stars: [['南河三', 114.83, 5.22, 0.38, 'warm'], ['南河二', 113.4, 6.5, 4.3, 'white'], ['水位一', 111.0, 8.0, 4.7, 'white'], ['天狼', 101.29, -16.72, -1.46, 'cool']],
    line: [[0, 1], [1, 2], [0, 3]] },
  { zh: '天狼·军市', en: 'Sirius · 天狼星', group: '南方朱雀', season: '冬', gl: '大犬座',
    stars: [['天狼', 101.29, -16.72, -1.46, 'cool'], ['军市一', 105.0, -20.0, 3.5, 'white'], ['弧矢一', 107.0, -25.0, 3.0, 'white'], ['弧矢七', 95.7, -17.9, 1.5, 'cool'], ['老人', 95.99, -52.7, -0.72, 'warm']],
    line: [[0, 1], [1, 2], [0, 3], [3, 4]] },
  { zh: '北极·紫微', en: 'Polaris · 帝星', group: '紫微垣', season: '四季', gl: '小熊座',
    stars: [['北极星', 37.95, 89.26, 1.98, 'warm'], ['北极二', 37.0, 87.0, 2.0, 'white'], ['北极一', 36.0, 85.0, 3.0, 'white'], ['北极三', 35.5, 83.0, 3.6, 'white'], ['北极四', 35.0, 81.0, 4.2, 'white'], ['北极五', 34.5, 79.0, 4.6, 'white'], ['天枢', 165.9, 61.75, 1.79, 'warm'], ['天璇', 165.5, 56.4, 2.37, 'white'], ['天玑', 178.5, 53.7, 2.44, 'white'], ['天权', 183.9, 57.0, 3.31, 'white'], ['玉衡', 193.5, 55.96, 1.77, 'white'], ['开阳', 201.0, 54.9, 2.23, 'white'], ['摇光', 206.9, 49.3, 1.86, 'white']],
    line: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [6, 7], [7, 8], [8, 9], [9, 10], [10, 11], [11, 12]] }
];

/* 用来把「赤经赤纬」摊到画布上；
   为了让二十八宿在横幅上均匀铺开，做一点轻微的非线性拉伸，
   视觉上更像真实全天星图，而不是挤在中间一条线上。 */
const RA0 = 0;
const W = 4000;
const H = 2000;
function project(ra, dec) {
  let d = ((ra - RA0) % 360 + 360) % 360;
  /* 把 -60°~+90° 的赤纬映射到画布 200~1820，两极附近自然压缩 */
  const x = (d / 360) * W;
  const y = 1000 - Math.sin((dec * Math.PI) / 180) * 860;
  return [fx1(x), fx1(y)];
}

function wrapX(x) {
  return (x % W + W) % W;
}

/* --------------------------------------------------------------- 星野分层绘制 */

/** 一层微星海：数量最多，尺寸最小，构成"稠密感"
 *  其中约 1/26 的星带 SMIL 闪烁动画 —— 用 <img> 方式引用外部 SVG 时，
 *  CSS 动画进不去，但 SMIL 可以，所以"星星眨眼"就靠它实现。 */
function microStars(rng, count, opts) {
  const { minO, maxO, rMin, rMax, tint, twinkle = 0 } = opts;
  /* 星色分层：真实星野不是清一色白点。
     蓝白（高温）→ 纯白 → 暖黄 → 橙红，按近似真实比例分配，
     远看还是"白"，近看能看出色彩层次 —— 这是"高级感"最省力的一步。 */
  const PALETTE = opts.palette || [
    '#ffffff', '#ffffff', '#ffffff', '#e8f1ff', '#d6e6ff',
    '#fff3dc', '#ffe2bd', '#ffd0a8'
  ];
  const out = [];
  for (let i = 0; i < count; i++) {
    const x = ri(rng, 0, W);
    const y = ri(rng, 0, H);
    const r = fx1(rMin + rng() * (rMax - rMin));
    const o = Math.round((minO + rng() * (maxO - minO)) * 100) / 100;
    const fill = PALETTE[ri(rng, 0, PALETTE.length - 1)] || tint;
    /* 闪烁：SMIL 动画对 CPU 有成本，比例压得比较低（约 1/30）。
       原来 1/11 太密，滚动时会明显掉帧。 */
    if (twinkle && i % twinkle === 0) {
      const o2 = Math.round(Math.min(1, o * 1.65) * 100) / 100;
      const dur = fx1(r1(rng, 2.6, 7.4));
      const begin = fx1(r1(rng, 0, 6));
      out.push(
        `<circle cx="${x}" cy="${y}" r="${r}" fill="${tint}" opacity="${o}">` +
        `<animate attributeName="opacity" values="${o};${o2};${o}" dur="${dur}s" begin="${begin}s" repeatCount="indefinite"/>` +
        `</circle>`
      );
    } else {
      out.push(`<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" opacity="${o}"/>`);
    }
  }
  return out.join('');
}

/** 恒星点（带色温）——只在近景层用，数量少但都看得见 */
function brightStars(rng, count, maxMagnitude) {
  const parts = [];
  for (let i = 0; i < count; i++) {
    const mag = r1(rng, -0.4, maxMagnitude);
    const r = magToR(mag, 1);
    const x = ri(rng, 20, W - 20);
    const y = ri(rng, 20, H - 20);
    const t = rng();
    let fill = '#ffffff';
    if (t < 0.16) fill = '#bcd2ff';       // 蓝白（高温）
    else if (t < 0.34) fill = '#ffe6c4';  // 暖黄（低温）
    else if (t < 0.38) fill = '#ffd0b4';  // 橙红
    const o = magToO(mag);
    if (false) {
      const o2 = Math.round(Math.min(1, o * 1.15) * 100) / 100;
      parts.push(
        `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" opacity="${o}">` +
        `<animate attributeName="opacity" values="${o};${o2};${o}" dur="${fx1(r1(rng, 3.2, 8.6))}s" begin="${fx1(r1(rng, 0, 5))}s" repeatCount="indefinite"/>` +
        `</circle>`
      );
    } else {
      parts.push(`<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" opacity="${o}"/>`);
    }
    if (mag < 1.9) parts.push(glow(x, y, r, t < 0.16, fill));
  }
  return parts.join('');
}

/** 星云团：用模糊的椭圆叠出"星云"质感。刻意压低不透明度并放大模糊，
 *  否则一层层椭圆会看成"彩色圆盘"，反而不像天。 */
function nebulaBlobs(rng, count, palette) {
  const parts = [];
  for (let i = 0; i < count; i++) {
    const cx = ri(rng, -200, W + 200);
    const cy = ri(rng, -120, H + 120);
    const rx = ri(rng, 120, 460);
    const ry = ri(rng, 80, 320);
    const rot = ri(rng, 0, 180);
    const c = palette[ri(rng, 0, palette.length - 1)];
    const o = Math.round((0.03 + rng() * 0.08) * 100) / 100;
    /* 两层：先铺一圈更大更淡的外扩，再叠一个偏心的小核心。
       单层看起来像"彩色圆盘"，两层才有星云那种厚薄不均的感觉。 */
    const ox = fx1(cx + r1(rng, -rx * 0.35, rx * 0.35));
    const oy = fx1(cy + r1(rng, -ry * 0.35, ry * 0.35));
    parts.push(
      `<ellipse cx="${cx}" cy="${cy}" rx="${fx1(rx * 1.7)}" ry="${fx1(ry * 1.7)}" fill="url(#neb-${c})" opacity="${fx1(o * 0.55)}" transform="rotate(${rot} ${cx} ${cy})"/>` +
      `<ellipse cx="${ox}" cy="${oy}" rx="${fx1(rx * 0.62)}" ry="${fx1(ry * 0.62)}" fill="url(#neb-${c})" opacity="${fx1(o * 1.25)}" transform="rotate(${rot + 20} ${ox} ${oy})"/>`
    );
  }
  return parts.join('');
}

/** 银河带：一条斜贯全画面的光带，含明侧 / 暗侧 / 尘埃暗纹 / 内部微星 */
function milkyWay(rng, cfg) {
  const { tilt, y0, thick, side } = cfg;
  const g = [];
  /* 1. 柔和主体 */
  g.push(`<g transform="rotate(${tilt} ${W / 2} ${H / 2})">`);
  /* 这三条原来是超宽 <rect>（5600×180），填充径向渐变时
     只会在左右淡出，**上下边缘是硬切的** —— 屏幕上就是三条明显的矩形色带。
     改成同尺寸 <ellipse>：径向渐变在椭圆四周都会淡出，边缘不再有硬线。 */
  g.push(`<ellipse cx="${fx1(W / 2)}" cy="${fx1(y0)}" rx="${fx1(W / 2 + 800)}" ry="${fx1(thick * 2)}" fill="url(#mw-halo)" opacity=".40"/>`);
  g.push(`<ellipse cx="${fx1(W / 2)}" cy="${fx1(y0)}" rx="${fx1(W / 2 + 800)}" ry="${fx1(thick)}" fill="url(#mw-core)" opacity=".55"/>`);
  const brightCx = side === 'left' ? W * 0.28 : W * 0.72;
  g.push(`<ellipse cx="${fx1(brightCx)}" cy="${fx1(y0)}" rx="${fx1(W / 2 + 400)}" ry="${fx1(thick * 0.9)}" fill="url(#mw-bright)" opacity=".22"/>`);
  /* 3. 尘埃暗带：细长、低对比的暗纹，轻轻切断银河。
     刻意不做粗重的大色块 —— 那样在深色天幕上会看成"灰色条纹"。 */
  for (let i = 0; i < 34; i++) {
    const cy = y0 + r1(rng, -thick * 0.8, thick * 0.8);
    const h = r1(rng, 4, 22);
    const x = ri(rng, -700, W - 200);
    const w = ri(rng, 600, 2800);
    /* 用椭圆代替圆角矩形：矩形两端的硬边在渐变淡出时会留下"刀切"的直线。
       椭圆天然四周都淡出，暗纹看起来才像尘埃而不是贴条。 */
    /* 注意别把椭圆压得太扁：rx 上千、ry 只有几十的时候，
       屏幕上会看成一条横贯全图的细直线（截图里那两条线就是它）。
       这里把横向缩到 0.62、纵向放大到 4.2 倍，并再压低一点透明度。 */
    const dRx = fx1(w * 0.31);
    const dRy = fx1(h * 4.2);
    g.push(`<ellipse cx="${fx1(x + w / 2)}" cy="${fx1(cy + h / 2)}" rx="${dRx}" ry="${dRy}" fill="url(#mw-dust)" opacity="${Math.round((0.04 + rng() * 0.10) * 100) / 100}"/>`);
  }
  /* 4. 银河内部密集微星：这部分让"银河能看见" */
  const inner = [];
  for (let i = 0; i < cfg.innerStars; i++) {
    const x = ri(rng, 0, W);
    const off = (rng() + rng() + rng() - 1.5) / 1.5; /* 近似高斯：中间密、两边疏 */
    const y = y0 + off * thick;
    const r = fx1(0.3 + rng() * 0.72);
    const o = Math.round((0.24 + rng() * 0.55) * 100) / 100;
    const t = rng();
    const fill = t < 0.2 ? '#cfe0ff' : t < 0.42 ? '#ffeccf' : '#ffffff';
    inner.push(`<circle cx="${x}" cy="${fx1(y)}" r="${r}" fill="${fill}" opacity="${o}"/>`);
  }
  g.push(inner.join(''));
  g.push('</g>');
  return g.join('');
}

/* ----------------------------------------------------------- 二十八宿图形组装 */

/** 把星宿按赤经投影画到画布上，并生成连线 */
function drawMansions(mode) {
  const groups = [];
  const catalog = [];
  MANSIONS.forEach((m, mi) => {
    const pts = m.stars.map(([zh, ra, dec, mag, color]) => {
      const [x, y] = project(ra, dec);
      return { zh, ra, dec, mag, color, x, y };
    });
    pts.forEach((p) => catalog.push({
      n: p.zh, m: m.zh, ra: fx1(p.ra), dec: fx1(p.dec),
      mag: p.mag, c: p.color, x: p.x, y: p.y
    }));

    const lines = m.line.map(([a, b]) => {
      const p = pts[a], q = pts[b];
      if (!p || !q) return '';
      /* 跨过 0° 赤经时不做环绕连线，避免一条横贯全屏的假线 */
      if (Math.abs(p.x - q.x) > W * 0.5) return '';
      return `M${p.x} ${p.y}L${q.x} ${q.y}`;
    }).join('');

    const stars = pts.map((p) => {
      const r = magToR(p.mag, mode === 'near' ? 1.9 : 1.5);
      const fill = p.color === 'cool' ? '#d6e6ff'
        : p.color === 'warm' ? '#ffe9c0'
          : p.color === 'red' ? '#ffc4a8'
            : '#ffffff';
      let s = `<circle cx="${p.x}" cy="${p.y}" r="${r}" fill="${fill}"/>`;
      if (p.mag < 1.4) {
        s += `<circle cx="${p.x}" cy="${p.y}" r="${fx1(r * 4.6)}" class="halo"/>`;
        s += `<path class="flare" d="M${fx1(p.x - r * 8)} ${p.y}H${fx1(p.x + r * 8)}M${p.x} ${fx1(p.y - r * 8)}V${fx1(p.y + r * 8)}"/>`;
      } else if (p.mag < 2.6) {
        s += `<circle cx="${p.x}" cy="${p.y}" r="${fx1(r * 3.4)}" class="halo"/>`;
      }
      return s;
    }).join('');

    /* 每个星宿单独一组，带 data-mz，JS 悬浮/定位时整组提亮。
       名字画在整组重心上方：这一层会被内联进页面（见 buildMansionLayer），
       所以名字可以跟着提亮、也可以点开古籍星图。
       站主要求首页"单纯一点"——星宿名字平时不显示，
       由 CSS 控制成"鼠标移到那片星空时才浮出来"，不打扰画面。 */
    const cxs = pts.reduce((s, p) => s + p.x, 0) / pts.length;
    const topY = Math.min.apply(null, pts.map((p) => p.y));
    groups.push(
      `<g class="mansion" id="mz-${mi}" data-mz="${m.zh}" data-group="${m.group}" data-gl="${m.gl}">` +
      `<path class="mz-line" d="${lines}"/>` +
      stars +
      `<text class="mz-name" x="${fx1(cxs)}" y="${fx1(topY - 20)}" text-anchor="middle">${m.zh}</text>` +
      `</g>`
    );
  });
  return { groups: groups.join(''), catalog };
}

/* ------------------------------------------------------------------ SVG 骨架 */

function defs() {
  return `<defs>
  <radialGradient id="mw-core" cx="50%" cy="50%" r="50%">
    <stop offset="0%" stop-color="#cfe2ff" stop-opacity=".55"/>
    <stop offset="42%" stop-color="#8fb4ee" stop-opacity=".22"/>
    <stop offset="100%" stop-color="#5b7fc4" stop-opacity="0"/>
  </radialGradient>
  <radialGradient id="mw-halo" cx="50%" cy="50%" r="50%">
    <stop offset="0%" stop-color="#9fc0ff" stop-opacity=".26"/>
    <stop offset="100%" stop-color="#6f8fd0" stop-opacity="0"/>
  </radialGradient>
  <linearGradient id="mw-bright" x1="0" y1="0" x2="1" y2="0">
    <stop offset="0%" stop-color="#ffe7c8" stop-opacity="0"/>
    <stop offset="55%" stop-color="#ffe7c8" stop-opacity=".55"/>
    <stop offset="100%" stop-color="#ffe7c8" stop-opacity="0"/>
  </linearGradient>
  <linearGradient id="mw-dust" x1="0" y1="0" x2="1" y2="0">
    <stop offset="0%" stop-color="#02040a" stop-opacity="0"/>
    <stop offset="50%" stop-color="#02040a" stop-opacity=".55"/>
    <stop offset="100%" stop-color="#02040a" stop-opacity="0"/>
  </linearGradient>
  <radialGradient id="neb-blue" cx="42%" cy="38%" r="62%">
    <stop offset="0%" stop-color="#3f86e0" stop-opacity=".46"/>
    <stop offset="40%" stop-color="#2a5aa8" stop-opacity=".20"/>
    <stop offset="100%" stop-color="#16305e" stop-opacity="0"/>
  </radialGradient>
  <radialGradient id="neb-violet" cx="46%" cy="42%" r="60%">
    <stop offset="0%" stop-color="#8a5ce6" stop-opacity=".40"/>
    <stop offset="42%" stop-color="#4d2f96" stop-opacity=".17"/>
    <stop offset="100%" stop-color="#2a1856" stop-opacity="0"/>
  </radialGradient>
  <radialGradient id="neb-rose" cx="44%" cy="40%" r="58%">
    <stop offset="0%" stop-color="#d4589a" stop-opacity=".34"/>
    <stop offset="45%" stop-color="#7a2a55" stop-opacity=".14"/>
    <stop offset="100%" stop-color="#40152c" stop-opacity="0"/>
  </radialGradient>
  <radialGradient id="neb-teal" cx="48%" cy="44%" r="58%">
    <stop offset="0%" stop-color="#35ccd2" stop-opacity=".30"/>
    <stop offset="45%" stop-color="#156a72" stop-opacity=".13"/>
    <stop offset="100%" stop-color="#0a3438" stop-opacity="0"/>
  </radialGradient>
  <radialGradient id="neb-gold" cx="45%" cy="40%" r="58%">
    <stop offset="0%" stop-color="#eec06a" stop-opacity=".28"/>
    <stop offset="45%" stop-color="#7d5518" stop-opacity=".12"/>
    <stop offset="100%" stop-color="#3d2a0c" stop-opacity="0"/>
  </radialGradient>
  <radialGradient id="soft" cx="50%" cy="50%" r="50%">
    <stop offset="0%" stop-color="#ffffff" stop-opacity=".95"/>
    <stop offset="18%" stop-color="#e6f0ff" stop-opacity=".42"/>
    <stop offset="46%" stop-color="#bcd4ff" stop-opacity=".13"/>
    <stop offset="100%" stop-color="#9fc0ff" stop-opacity="0"/>
  </radialGradient>
  <!-- 外层大光晕：亮星用，过渡比 soft 更慢 -->
  <radialGradient id="soft2" cx="50%" cy="50%" r="50%">
    <stop offset="0%" stop-color="#ffffff" stop-opacity=".85"/>
    <stop offset="22%" stop-color="#dfeaff" stop-opacity=".30"/>
    <stop offset="55%" stop-color="#9fc0ff" stop-opacity=".10"/>
    <stop offset="100%" stop-color="#6f8fd0" stop-opacity="0"/>
  </radialGradient>
  <!-- 星际薄雾：铺满全画面的一层极淡不均匀灰蓝，压住纯黑 -->
  <radialGradient id="ifn" cx="38%" cy="30%" r="78%">
    <stop offset="0%" stop-color="#1b2b48" stop-opacity=".55"/>
    <stop offset="46%" stop-color="#101c31" stop-opacity=".34"/>
    <stop offset="100%" stop-color="#050a14" stop-opacity="0"/>
  </radialGradient>
  <radialGradient id="neb-teal" cx="43%" cy="40%" r="60%">
    <stop offset="0%" stop-color="#2fb6b0" stop-opacity=".34"/>
    <stop offset="42%" stop-color="#1d6f6c" stop-opacity=".15"/>
    <stop offset="100%" stop-color="#0e3b3a" stop-opacity="0"/>
  </radialGradient>
  <radialGradient id="neb-gold" cx="45%" cy="40%" r="58%">
    <stop offset="0%" stop-color="#e8b464" stop-opacity=".30"/>
    <stop offset="44%" stop-color="#8a6226" stop-opacity=".13"/>
    <stop offset="100%" stop-color="#3a2a10" stop-opacity="0"/>
  </radialGradient>
  <filter id="soften" x="-60%" y="-60%" width="220%" height="220%">
    <feGaussianBlur stdDeviation="14"/>
  </filter>
  <filter id="soften-lg" x="-80%" y="-80%" width="260%" height="260%">
    <feGaussianBlur stdDeviation="52"/>
  </filter>
</defs>`;
}

const CSS_COMMON = `<style>
  /* 星宿连线：背景图里的这套线要很淡。
     站主要求首页"单纯一点"——只有星星和星云，不要成片的文字和线。

     警告：这段是写进 SVG 的 style 内容，属于 XML。
     注释里绝对不能出现尖括号（要写"文字标签"就直接写字，别加尖括号），
     否则 XML 解析器会把注释里的尖括号当成真标签，
     整个 SVG 解析失败、图片加载不出来（表现就是星空只剩一片底色）。
     这个坑踩过一次，所以生成器里加了 SVG 校验。 */
  .mz-line{fill:none;stroke:#9fc4ff;stroke-width:1.15;stroke-opacity:.10;stroke-linecap:round}
  /* 背景图里的星宿名字标签必须彻底隐藏：
     上一版选择器写成 ".mansion .mz-name"，但生成的文字节点是直接挂在根上的、
     没有 .mansion 祖先，选择器永远匹配不上，于是标签全亮着显示，画面才那么杂。
     现在直接选中 .mz-name 并 display:none。
     可交互的星宿图层是另一份文件，那套样式不影响这里。 */
  .mz-name{display:none}
  .halo{fill:url(#soft);opacity:.26}
  .flare{stroke:#ffffff;stroke-width:.8;stroke-opacity:.22;stroke-linecap:round}
  .tw{animation:tw 5s ease-in-out infinite alternate}
  @keyframes tw{from{opacity:.32}to{opacity:1}}
</style>`;

/* ---------------------------------------------------- 星宿图层（单独一份）
 *  为什么要单独出一份？
 *
 *  sky-near.svg 里的二十八宿是"画在图片里"的。图片里的东西，
 *  CSS 和 JS 都碰不到 —— 没法悬浮提亮、也没法从星图跳过来点亮某一宿。
 *  所以这里把同一批星官的星点与连线**再导出一份独立 SVG**，
 *  由 js/skydeck.js 内联进页面，作为叠在图片之上的一层。
 *
 *  两边用的是同一个 project / fitGroups，坐标完全一致，
 *  所以内联那层和图片里的星官严丝合缝。
 *  内联之后，hover 提亮、「在首页定位这一宿」、设置里的提亮开关才真正有效。
 * ------------------------------------------------------------------------- */
const MANSION_CSS = `<style>
  /* 星宿连线与名字默认很淡，鼠标移到星野上才浮出来。
     站主要求首页"单纯一点"，只有星星和星云，不要一堆文字。
     注意：这里是 SVG 里的 XML 内容，注释里不要出现尖括号。 */
  .mz-line{fill:none;stroke:#9fc4ff;stroke-width:1.15;stroke-opacity:.16;stroke-linecap:round;
    transition:stroke .28s ease,stroke-opacity .28s ease,stroke-width .28s ease}
  .mz-name{fill:#dce9ff;fill-opacity:0;font-size:26px;font-weight:600;
    font-family:"Noto Serif SC","Songti SC","STSong",serif;letter-spacing:.08em;
    paint-order:stroke;stroke:#050a14;stroke-width:4px;stroke-opacity:.5;
    transition:fill .28s ease,fill-opacity .4s ease}
  .halo{fill:url(#mzsoft);opacity:.30}
  .flare{stroke:#ffffff;stroke-width:.8;stroke-opacity:.26;stroke-linecap:round}
</style>`;

function buildMansionLayer() {
  const { groups } = drawMansions('near');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" ` +
    `preserveAspectRatio="none" id="mansionLayer" aria-hidden="true" focusable="false">` +
    `<defs>` +
    `<radialGradient id="mzsoft" cx="50%" cy="50%" r="50%">` +
    `<stop offset="0%" stop-color="#ffffff" stop-opacity=".95"/>` +
    `<stop offset="18%" stop-color="#e6f0ff" stop-opacity=".42"/>` +
    `<stop offset="46%" stop-color="#bcd4ff" stop-opacity=".13"/>` +
    `<stop offset="100%" stop-color="#9fc0ff" stop-opacity="0"/>` +
    `</radialGradient>` +
    `</defs>` + MANSION_CSS +
    `<g class="mansion-layer">${groups}</g>` +
    `</svg>`;
}

/* ------------------------------------------------ 地球上肉眼可见的深空天体
 *  只用「肉眼 / 双筒能看到的星云星团」，不含行星、卫星、人造天体。
 *  type: 弥漫星云 diffuse / 疏散星团 open / 球状星团 globular / 星系 galaxy
 * ------------------------------------------------------------------------- */

const DSO = [
  ['M31 仙女座大星系', 10.7, 41.3, 'galaxy', 150, 62, -35],
  ['M33 三角座星系', 23.5, 30.7, 'galaxy', 96, 44, 18],
  ['M42 猎户座大星云', 83.8, -5.4, 'diffuse', 132, 96, 0],
  ['M45 昴星团', 56.9, 24.1, 'open', 108, 88, 0],
  ['M44 鬼宿星团', 130.1, 19.7, 'open', 92, 74, 0],
  ['M7 托勒密星团', 268.5, -34.8, 'open', 86, 66, 0],
  ['M6 蝴蝶星团', 265.1, -32.2, 'open', 64, 52, 0],
  ['M11 野鸭星团', 282.8, -6.3, 'open', 66, 54, 0],
  ['M13 武仙座大球状星团', 250.4, 36.5, 'globular', 74, 74, 0],
  ['M22 人马座球状星团', 279.1, -23.9, 'globular', 68, 68, 0],
  ['M8 礁湖星云', 270.9, -24.4, 'diffuse', 118, 86, -12],
  ['M20 三叶星云', 270.7, -23.0, 'diffuse', 82, 66, 24],
  ['M16 鹰状星云', 274.7, -13.8, 'diffuse', 88, 70, 0],
  ['M17 天鹅星云', 275.2, -16.2, 'diffuse', 96, 62, -20],
  ['M27 哑铃星云', 299.9, 22.7, 'diffuse', 62, 48, 0],
  ['M57 环状星云', 283.4, 33.0, 'diffuse', 44, 44, 0],
  ['M51 涡状星系', 202.5, 47.2, 'galaxy', 68, 50, 30],
  ['M81 波德星系', 148.9, 69.1, 'galaxy', 82, 46, -28],
  ['M82 雪茄星系', 148.9, 69.7, 'galaxy', 74, 30, -28],
  ['M101 风车星系', 210.8, 54.3, 'galaxy', 74, 68, 0],
  ['M104 草帽星系', 189.9, -11.6, 'galaxy', 70, 34, 18],
  ['M83 南风车星系', 204.3, -29.9, 'galaxy', 76, 58, 0],
  ['M64 黑眼星系', 194.2, 21.7, 'galaxy', 62, 40, -14],
  ['M97 猫头鹰星云', 168.7, 55.0, 'diffuse', 46, 46, 0],
  ['M76 小哑铃星云', 25.6, 51.6, 'diffuse', 40, 40, 0],
  ['M1 蟹状星云', 83.6, 22.0, 'diffuse', 56, 42, 0],
  ['M15 飞马座球状星团', 322.5, 12.2, 'globular', 62, 62, 0],
  ['M5 巨蛇座球状星团', 229.6, 2.1, 'globular', 64, 64, 0],
  ['M3 猎犬座球状星团', 205.5, 28.4, 'globular', 60, 60, 0],
  ['M4 天蝎座球状星团', 245.9, -26.5, 'globular', 58, 58, 0],
  ['NGC 7000 北美洲星云', 313.0, 44.3, 'diffuse', 128, 74, 10],
  ['IC 1396 象鼻星云', 324.0, 57.4, 'diffuse', 86, 74, 0],
  ['NGC 869/884 英仙双星团', 34.7, 57.1, 'open', 116, 60, 12],
  ['M35 双子座疏散星团', 92.3, 24.3, 'open', 62, 54, 0],
  ['Mel 111 后发星团', 186.0, 26.0, 'open', 180, 120, 0],
  ['M39 天鹅座疏散星团', 322.9, 48.4, 'open', 76, 62, 0],
  ['NGC 752 仙女座疏散星团', 29.2, 37.8, 'open', 78, 58, 0],
  ['M41 大犬座疏散星团', 101.5, -20.8, 'open', 56, 48, 0],
  ['M46 / M47 船尾座星团', 115.4, -14.8, 'open', 92, 52, 0],
  ['IC 2602 南十字座昴星团', 160.8, -64.4, 'open', 84, 66, 0],
  ['NGC 4755 珠宝盒星团', 193.4, -60.4, 'open', 52, 46, 0],
  ['NGC 6231 天蝎座星团', 253.6, -41.8, 'open', 58, 50, 0],
  ['M24 人马座星云', 274.0, -18.5, 'open', 130, 78, 0],
  ['M25 人马座疏散星团', 277.9, -19.2, 'open', 66, 56, 0],
  ['M23 人马座疏散星团', 269.2, -19.0, 'open', 70, 58, 0],
  ['M21 人马座疏散星团', 271.0, -22.5, 'open', 46, 40, 0],
  ['M18 人马座疏散星团', 273.1, -17.1, 'open', 42, 36, 0],
  ['M26 盾牌座疏散星团', 281.6, -9.4, 'open', 44, 38, 0],
  ['M34 英仙座疏散星团', 48.5, 42.7, 'open', 60, 52, 0],
  ['M36 / M37 / M38 御夫座星团', 84.0, 34.0, 'open', 120, 60, 0],
  ['M48 长蛇座疏散星团', 123.4, -5.8, 'open', 68, 56, 0],
  ['M50 麒麟座疏散星团', 105.7, -8.4, 'open', 54, 46, 0],
  ['M67 巨蟹座疏散星团', 132.8, 11.8, 'open', 62, 54, 0],
  ['M93 船尾座疏散星团', 116.1, -23.9, 'open', 54, 46, 0],
  ['M103 仙后座疏散星团', 23.6, 60.7, 'open', 44, 38, 0],
  ['NGC 457 猫头鹰星团', 19.9, 58.3, 'open', 42, 38, 0],
  ['M52 仙后座疏散星团', 351.2, 61.6, 'open', 46, 40, 0],
  ['M29 天鹅座疏散星团', 305.9, 38.5, 'open', 42, 36, 0],
  ['M56 天琴座球状星团', 289.1, 30.2, 'globular', 48, 48, 0],
  ['M2 宝瓶座球状星团', 323.4, -0.8, 'globular', 54, 54, 0],
  ['M55 人马座球状星团', 294.9, -30.9, 'globular', 52, 52, 0],
  ['M69 / M70 人马座球状星团', 277.0, -30.0, 'globular', 60, 46, 0],
  ['M10 / M12 蛇夫座球状星团', 254.0, -2.0, 'globular', 96, 62, 0],
  ['M92 武仙座球状星团', 259.3, 43.1, 'globular', 52, 52, 0],
  ['M14 蛇夫座球状星团', 264.4, -3.2, 'globular', 50, 50, 0],
  ['M79 天兔座球状星团', 81.0, -24.5, 'globular', 48, 48, 0],
  ['NGC 253 玉夫座星系', 11.9, -25.3, 'galaxy', 108, 46, 32],
  ['NGC 5128 半人马座A', 201.4, -43.0, 'galaxy', 104, 84, 0],
  ['M87 室女座A', 187.7, 12.4, 'galaxy', 62, 54, 0],
  ['M49 / M60 / M84 室女座星系团', 187.0, 11.0, 'galaxy', 150, 110, 0],
  ['M65 / M66 狮子座三重星系', 169.5, 13.0, 'galaxy', 120, 62, -14],
  ['M95 / M96 / M105 狮子座星系群', 161.0, 12.0, 'galaxy', 118, 66, 0],
  ['M106 猎犬座星系', 184.7, 47.3, 'galaxy', 76, 44, 0],
  ['NGC 2903 狮子座星系', 143.0, 21.5, 'galaxy', 66, 40, 0],
  ['M74 双鱼座星系', 24.2, 15.8, 'galaxy', 58, 44, 0],
  ['M77 鲸鱼座星系', 40.7, -0.0, 'galaxy', 54, 40, 0],
  ['M110 仙女座伴星系', 10.1, 41.7, 'galaxy', 62, 34, 0]
];

/** 深空天体：按类型分色，用柔光椭圆 + 云絮画出"肉眼可见"的朦胧感
 *  透明度要够高 —— 星野是叠加在纯黑天幕上的，太淡就完全看不见了。 */
function drawDSO() {
  const colorOf = (t) =>
    t === 'galaxy' ? 'neb-gold'
      : t === 'globular' ? 'neb-teal'
        : t === 'open' ? 'neb-blue'
          : 'neb-violet';
  const out = [];
  const catalog = [];
  DSO.forEach(([name, ra, dec, type, rx, ry, rot]) => {
    const [x, y] = project(ra, dec);
    const c = colorOf(type);
    const op = type === 'open' ? 0.34 : type === 'galaxy' ? 0.32 : 0.42;
    const core = type === 'open' ? 0.14 : 0.18;
    out.push(
      `<g class="dso" data-dso="${name}" data-type="${type}" data-ra="${ra}" data-dec="${dec}">` +
      `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="url(#${c})" opacity="${op}" transform="rotate(${rot} ${x} ${y})"/>` +
      `<ellipse cx="${x}" cy="${y}" rx="${fx1(rx * 0.36)}" ry="${fx1(ry * 0.36)}" fill="url(#soft)" opacity="${core}"/>` +
      (type === 'open' || type === 'globular'
        ? clusterDots(x, y, Math.max(rx, ry) * 0.5, name)
        : '') +
      `</g>`
    );
    catalog.push({ n: name, t: type, ra, dec, x, y, rx, ry });
  });
  return { html: out.join(''), catalog };
}

/** 星团内部再撒几颗小星，让它看起来"真的是一团星" */
function clusterDots(cx, cy, spread, seedName) {
  let h = 0;
  for (let i = 0; i < seedName.length; i++) h = (h * 31 + seedName.charCodeAt(i)) >>> 0;
  const rng = makeRng(h || 1);
  const n = 10 + Math.floor(rng() * 12);
  const dots = [];
  for (let i = 0; i < n; i++) {
    const a = rng() * Math.PI * 2;
    const r = Math.sqrt(rng()) * spread;
    const x = fx1(cx + Math.cos(a) * r);
    const y = fx1(cy + Math.sin(a) * r * 0.78);
    const rr = fx1(0.7 + rng() * 1.1);
    const o = Math.round((0.5 + rng() * 0.5) * 100) / 100;
    dots.push(`<circle cx="${x}" cy="${y}" r="${rr}" fill="#ffffff" opacity="${o}"/>`);
  }
  return `<g class="dso-dots">${dots.join('')}</g>`;
}

/* ---------------------------------------------------------------- 生成三层星野 */

function buildSky(seed, cfg) {
  const rng = makeRng(seed);
  const { mz } = cfg;
  /* 远景以冷蓝为主（大气散射感），中景开始出现暖色，近景色彩最丰富 */
  const PAL_FAR = ['#cfe0ff', '#cfe0ff', '#dbe7ff', '#bcd2ff', '#ffffff', '#ffe9cc'];
  const PAL_MID = ['#e8f0ff', '#ffffff', '#ffffff', '#cfe0ff', '#ffe3c0', '#ffd0a8'];
  const PAL_NEAR = ['#ffffff', '#ffffff', '#eaf2ff', '#bcd2ff', '#ffe6c4', '#ffd0a8', '#ffbe9a'];
  const bg = microStars(rng, cfg.bgStars, { minO: 0.10, maxO: 0.42, rMin: 0.3, rMax: 0.85, tint: '#cfe0ff', palette: PAL_FAR, twinkle: 0 });
  const mid = microStars(rng, cfg.midStars, { minO: 0.16, maxO: 0.66, rMin: 0.35, rMax: 1.05, tint: '#e8f0ff', palette: PAL_MID, twinkle: 0 });
  const near = microStars(rng, cfg.nearStars, { minO: 0.2, maxO: 0.86, rMin: 0.4, rMax: 1.25, tint: '#ffffff', palette: PAL_NEAR, twinkle: 0 });
  const bright = brightStars(rng, cfg.brightStars, cfg.brightMax);
  const nebs = nebulaBlobs(rng, cfg.nebulae, cfg.palette);
  const mw = milkyWay(rng, cfg.mw);
  const mansions = cfg.mansions ? drawMansions(cfg.mode) : { groups: '', catalog: [] };
  const dso = cfg.dso ? drawDSO() : { html: '', catalog: [] };

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" ` +
    `width="${W}" height="${H}" role="img" aria-label="星空星野">` +
    defs() + CSS_COMMON +
    /* 最底层：一层极淡的不均匀薄雾。
       纯黑的底会显得"廉价"，加一层灰蓝渐变之后画面立刻有纵深。 */
    `<rect class="layer-ifn" x="0" y="0" width="${W}" height="${H}" fill="url(#ifn)"/>` +
    `<g class="layer-nebula">${nebs}</g>` +
    `<g class="layer-mw">${mw}</g>` +
    `<g class="layer-dso">${dso.html}</g>` +
    `<g class="layer-bg">${bg}</g>` +
    `<g class="layer-mid">${mid}</g>` +
    `<g class="layer-near">${near}</g>` +
    `<g class="layer-bright">${bright}</g>` +
    (mansions.groups ? `<g class="layer-mansions">${mansions.groups}</g>` : '') +
    `</svg>`;

  return { svg, catalog: mansions.catalog, dso: dso.catalog };
}

/* ---------------------------------------------------------- 古籍风格满页星图 */

/** 三垣：紫微垣 / 太微垣 / 天市垣 的示意星官布局（用夸张的古典排布，重在意象） */
function drawEnclosures(rng) {
  const out = [];
  /* 紫微垣：环绕北极的一片方城 */
  const ziwei = [
    [37.95, 89.26, '北极星'], [37, 87, '北极二'], [36, 85, '北极一'], [35.5, 83, '北极三'],
    [34.8, 81, '北极四'], [34.2, 79, '北极五'], [33.5, 77, '四辅一'], [32.8, 75, '四辅二'],
    [40, 80, '天乙'], [41, 78, '太乙'], [42, 76, '左垣一'], [43, 74, '左垣二'],
    [30, 76, '右垣一'], [29, 74, '右垣二'], [44, 72, '上丞'], [28, 72, '少丞'],
    [36, 70, '天床一'], [37, 68, '天床二'], [38, 66, '天床三'], [35, 64, '天床四'],
    [33, 62, '天厨一'], [34, 60, '天厨二'], [35, 58, '天厨三'], [36, 56, '天厨四'],
    [39, 54, '天厨五'], [40, 52, '天厨六'], [38, 50, '天牢一'], [37, 48, '天牢二'],
    [36, 46, '天牢三'], [35, 44, '天牢四'], [34, 42, '天牢五'], [33, 40, '天牢六']
  ];
  /* 太微垣：五帝座为中心的正方形官署 */
  const taiwei = [
    [178, 15, '五帝座一'], [180, 17, '五帝座二'], [182, 15, '五帝座三'], [180, 13, '五帝座四'],
    [185, 12, '五帝座五'], [186, 18, '内屏一'], [188, 16, '内屏二'], [190, 14, '内屏三'],
    [192, 12, '内屏四'], [194, 16, '幸臣'], [196, 14, '从官'], [198, 12, '太子'],
    [174, 20, '谒者'], [172, 18, '三公一'], [170, 16, '三公二'], [168, 14, '三公三'],
    [167, 12, '九卿一'], [166, 10, '九卿二'], [165, 8, '九卿三'], [176, 24, '左执法'],
    [200, 22, '右执法'], [202, 20, '上将'], [204, 18, '次将'], [206, 16, '下将'],
    [164, 22, '上相'], [162, 20, '次相'], [160, 18, '下相']
  ];
  /* 天市垣：帝座为中心的市场，左右垣像两排店铺 */
  const tianshi = [
    [252, 25, '帝座'], [253, 23, '侯'], [251, 21, '宦者一'], [250, 19, '宦者二'],
    [249, 17, '宦者三'], [248, 15, '宦者四'], [256, 26, '宗正一'], [258, 24, '宗正二'],
    [260, 22, '宗人一'], [262, 20, '宗人二'], [264, 18, '宗星一'], [266, 16, '宗星二'],
    [246, 28, '市楼一'], [244, 26, '市楼二'], [242, 24, '市楼三'], [240, 22, '市楼四'],
    [238, 20, '市楼五'], [236, 18, '市楼六'], [270, 24, '左垣一'], [272, 22, '左垣二'],
    [274, 20, '左垣三'], [276, 18, '左垣四'], [278, 16, '左垣五'], [280, 14, '左垣六'],
    [232, 16, '右垣一'], [230, 14, '右垣二'], [228, 12, '右垣三'], [226, 10, '右垣四'],
    [224, 8, '右垣五'], [222, 6, '右垣六'], [220, 4, '右垣七'], [218, 2, '右垣八'],
    [216, 0, '右垣九'], [214, -2, '右垣十'], [212, -4, '右垣十一']
  ];

  /* 每个三垣画成"方框连一圈"的古典官署，再配星官名 */
  const encl = [
    { id: 'ziwei', name: '紫微垣', sub: '中宫 · 天帝之居', color: '#a8482f', pts: ziwei,
      ring: [[0, 7], [7, 10], [10, 11], [11, 13], [13, 15], [15, 19], [19, 23], [23, 27], [27, 31], [31, 3], [3, 1], [1, 0]] },
    { id: 'taiwei', name: '太微垣', sub: '上垣 · 天子之朝', color: '#8c5a20', pts: taiwei,
      ring: [[0, 3], [3, 7], [7, 10], [10, 13], [13, 16], [16, 19], [19, 23], [23, 26], [26, 22], [22, 18], [18, 14], [14, 12], [12, 9], [9, 5], [5, 1], [1, 0]] },
    { id: 'tianshi', name: '天市垣', sub: '下垣 · 天之市集', color: '#2f6a58', pts: tianshi,
      ring: [[0, 4], [4, 8], [8, 12], [12, 16], [16, 20], [20, 24], [24, 28], [28, 32], [32, 0],
        [0, 5], [5, 9], [9, 13], [13, 17], [17, 21], [21, 25], [25, 29], [29, 33], [33, 0]] }
  ];

  let html = '';
  const catalog = [];
  const labels = [];
  const fitted = fitGroups(encl.map((e) => ({
    pts: e.pts.map(([ra, dec, zh]) => {
      const [x, y] = chartProject(ra, dec);
      return { x, y, zh };
    })
  })), { safe: 0.78 });

  encl.forEach((e, ei) => {
    const pts = fitted[ei].pts;
    const rings = e.ring.map(([a, b]) => {
      const p = pts[a], q = pts[b];
      if (!p || !q) return '';
      if (Math.hypot(p.x - q.x, p.y - q.y) > CH / 3) return '';
      return `M${fx1(p.x)} ${fx1(p.y)}L${fx1(q.x)} ${fx1(q.y)}`;
    }).join('');
    const dots = pts.map((p) => `<circle cx="${fx1(p.x)}" cy="${fx1(p.y)}" r="5.6" fill="${e.color}"/>`).join('');
    html += `<g class="asterism" data-name="${e.name}" data-sub="${e.sub}">
      <path class="ast-ring" d="${rings}" stroke="${e.color}"/>
      <g class="ast-stars">${dots}</g>
    </g>`;
    /* 名字的位置交给 buildChart 统一做防重叠；三垣都把名字放到星官上方 */
    const lx = pts.reduce((s, p) => s + p.x, 0) / pts.length;
    const topY = Math.min.apply(null, pts.map((p) => p.y));
    labels.push({ text: e.name, x: fx1(lx), y: fx1(topY - 40) });
    pts.forEach((p) => catalog.push({ n: p.zh, m: e.name, x: fx1(p.x), y: fx1(p.y) }));
  });
  return { html, catalog, labels };
}

/* 星图用「摩尔威投影」把整个天球摊到一张椭圆上 ——
   这是摹绘全天星图的经典做法，好处是：
     · 两极不再被压成一条横线，紫微垣一带能舒展开
     · 天球轮廓是圆的，像古籍抄本里那种"圆图"
     · 等积，各天区疏密比例接近真实
   投影结果铺在 2400×1800 的画布上，椭圆左右略满、上下留白。 */
const CW = 2400;
const CH = 1900;
const MAP_RX = 1080;
const MAP_RY = 790;

function chartProject(ra, dec) {
  /* 经度换算到 -180~180，0 对应图像左侧 */
  const lon = ((((ra - 180) % 360) + 540) % 360) - 180;
  const lat = Math.max(-89.9, Math.min(89.9, dec));
  const phi = (lat * Math.PI) / 180;
  const lam = (lon * Math.PI) / 180;
  const theta = phi;
  /* Mollweide 的隐式方程用两次牛顿迭代解足够精确 */
  let th = theta;
  for (let i = 0; i < 4; i++) {
    const denom = 2 + 2 * Math.cos(2 * th);
    if (Math.abs(denom) < 1e-9) break;
    th = th - (2 * th + Math.sin(2 * th) - Math.PI * Math.sin(phi)) / denom;
  }
  const x = (2 * Math.SQRT2 / Math.PI) * lam * Math.cos(th);
  const y = Math.SQRT2 * Math.sin(th);
  return [
    fx1(CW / 2 + x * MAP_RX * 0.5),
    fx1(CH / 2 - y * MAP_RY)
  ];
}

/** 天球椭圆在该纬度处的半宽，用来把边缘标签压在椭圆内 */
function mapEdgeX(dec, pad) {
  const p = 1 - Math.pow(Math.min(1, Math.abs(dec) / 90), 2) * 0.62;
  return MAP_RX * 0.5 * p - (pad || 0);
}

/**
 * 把一组投影后的点"塞进"天球椭圆里。
 *
 * 为什么需要：
 *   · 二十八宿里的紫微垣几乎贴着北天极，摩尔威投影会把它们堆到椭圆顶点，
 *     直接画就会溢出到椭圆外面；
 *   · 而高度压缩的纬度带，又会让本来挺大的星官挤成一条小线。
 *
 * 做法：对每一组**x / y 分别**缩放（不是等高缩放），
 * 让星官的"内部比例"保持住，同时把整组摊开到该纬度允许的范围内。
 * 缩放系数有上限（1.75 倍），避免个别星官被拉成蜘蛛网。
 */
const FIT_MIN = 0.72;
const FIT_MAX = 1.40;

function fitGroups(groups, opts) {
  const { safe = 0.86 } = opts || {};
  return groups.map((g) => {
    const xs = g.pts.map((p) => p.x);
    const ys = g.pts.map((p) => p.y);
    const x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs);
    const y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys);
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;

    /* 该纬度允许的半宽；纵向统一按整个天球椭圆留出余量 */
    const t = Math.max(-1, Math.min(1, (cy - CH / 2) / MAP_RY));
    const availX = MAP_RX * 0.5 * Math.sqrt(Math.max(0.05, 1 - t * t)) * safe;
    const availY = MAP_RY * safe;

    const halfX = Math.max(1, (x1 - x0) / 2);
    const halfY = Math.max(1, (y1 - y0) / 2);

    const clamp01 = (v) => Math.max(FIT_MIN, Math.min(FIT_MAX, v));
    /* 先取一个"基准倍率"，再让两个方向只在基准的 ±30% 内浮动 ——
       这样既能把星官摊开，又不至于把形状拉变形 */
    const base = clamp01(Math.min(availX / halfX, availY / halfY));
    const sx = Math.max(FIT_MIN, Math.min(FIT_MAX, Math.min(availX / halfX, base * 1.30)));
    const sy = Math.max(FIT_MIN, Math.min(FIT_MAX, Math.min(availY / halfY, base * 1.30)));

    const pts = g.pts.map((p) => ({
      x: fx1(cx + (p.x - cx) * sx),
      y: fx1(cy + (p.y - cy) * sy),
      zh: p.zh,
      mag: p.mag
    }));
    return Object.assign({}, g, { pts, sx, sy, cx, cy, top: Math.min.apply(null, pts.map((p) => p.y)) });
  });
}

function buildChart(seed) {
  const rng = makeRng(seed);
  const TOP_M = 210;
  const BOT_M = CH - 120;

  /** 给定赤纬，返回该纬度上天球椭圆边界对应的 |x - 中心| */
  function ellipseHalfWidth(dec) {
    const p = Math.max(-90, Math.min(90, dec));
    const rel = (MAP_RY - 74) * Math.sin((p * Math.PI) / 180);
    const t = rel / MAP_RY;
    return MAP_RX * 0.5 * Math.sqrt(Math.max(0.02, 1 - t * t));
  }

  /* 1. 底纹：细网格 + 摩尔威投影的天球椭圆轮廓 */
  const grid = [];
  for (let x = 0; x <= CW; x += 60) {
    const major = x % 300 === 0;
    grid.push(`<line x1="${x}" y1="0" x2="${x}" y2="${CH}" stroke="${major ? '#8a6a45' : '#b9a184'}" stroke-opacity="${major ? 0.22 : 0.11}" stroke-width="${major ? 1.1 : 0.7}"/>`);
  }
  for (let y = 0; y <= CH; y += 60) {
    const major = y % 300 === 0;
    grid.push(`<line x1="0" y1="${y}" x2="${CW}" y2="${y}" stroke="${major ? '#8a6a45' : '#b9a184'}" stroke-opacity="${major ? 0.22 : 0.11}" stroke-width="${major ? 1.1 : 0.7}"/>`);
  }

  /* 天球轮廓 + 经纬网：赤道、南北回归线、经线弧，都按同一投影画 */
  const sphere = [];
  const RA_STEP = 15;   /* 每 15° 一条经线 */
  const DEC_LINES = [0, 20, -20, 40, -40, 60, -60];

  /* 经线：从 -88.5° 到 +88.5° */
  for (let ra = 0; ra < 360; ra += RA_STEP) {
    const pts = [];
    for (let d = -88.5; d <= 88.5; d += 2.5) {
      const [x, y] = chartProject(ra, d);
      pts.push(`${x},${y}`);
    }
    const major = ra % 90 === 0;
    sphere.push(`<polyline points="${pts.join(' ')}" fill="none" stroke="#9c7a4f" stroke-opacity="${major ? .38 : .18}" stroke-width="${major ? 1.3 : .85}"/>`);
  }
  /* 纬线：整圈 */
  DEC_LINES.forEach((d) => {
    const pts = [];
    for (let ra = 0; ra <= 360; ra += 2.5) {
      const [x, y] = chartProject(ra, d);
      pts.push(`${x},${y}`);
    }
    const major = d === 0;
    sphere.push(`<polyline points="${pts.join(' ')}" fill="none" stroke="${major ? '#8a5a2a' : '#9c7a4f'}" stroke-opacity="${major ? .58 : .28}" stroke-width="${major ? 2 : 1.1}"/>`);
  });
  /* 天球外观：椭圆（摩尔威投影的像就是椭圆） */
  sphere.push(`<ellipse cx="${CW / 2}" cy="${CH / 2}" rx="${MAP_RX * 0.5}" ry="${MAP_RY}" fill="none" stroke="#7a5c33" stroke-opacity=".72" stroke-width="3"/>`);

  const arcs = [];

  /* 2. 抄本星点：全部用墨点，大小按星等，数量刻意做多，营造"满页"观感 */
  const ink = [];
  const named = [];
  const byMag = [[], [], [], [], [], []];
  for (let i = 0; i < 5600; i++) {
    const magic = rng();
    /* 用三段合成让"暗星远多于亮星"，接近真实星等分布 */
    const mag = 0.2 + Math.pow(magic, 0.55) * 6.4;
    const ra = r1(rng, 0, 360);
    /* 纬向用 sin 采样：球面上均匀分布，两极不会堆成一坨 */
    const dec = Math.asin(r1(rng, -1, 1)) * 180 / Math.PI;
    const [x, y] = chartProject(ra, dec);
    const tier = Math.min(5, Math.floor(mag));
    byMag[tier].push(`${fx1(x)},${fx1(y)}`);
  }
  const R_TIER = [5.4, 4.4, 3.5, 2.8, 2.1, 1.6];
  const O_TIER = [1, 0.96, 0.9, 0.82, 0.72, 0.62];
  byMag.forEach((arr, t) => {
    if (!arr.length) return;
    ink.push(
      `<g class="ink-tier" fill="#1d1a17" fill-opacity="${O_TIER[t]}">` +
      arr.map(([x, y]) => {
        /* 渲染前再兜一次底：任何一个坐标不是合法数字就跳过，
           宁可少一颗星，也不能往 SVG 里写出非法属性 */
        if (!/^-?\d/.test(x) || !/^-?\d/.test(y)) return '';
        return `<circle cx="${x}" cy="${y}" r="${R_TIER[t]}"/>`;
      }).join('') +
      `</g>`
    );
  });

  /* 3. 二十八宿：先投影，再整组塞进椭圆，最后画线打点 */
  const mzGroups = [];
  const mzIndex = [];
  const labelBoxes = [];   /* 收集所有名字，最后统一做一次防重叠 */

  const rawGroups = MANSIONS.map((m) => ({
    pts: m.stars.map(([zh, ra, dec, mag]) => {
      const [x, y] = chartProject(ra, dec);
      return { x, y, zh, mag, dec };
    })
  }));
  const fitted = fitGroups(rawGroups, { safe: 0.86 });

  MANSIONS.forEach((m, mi) => {
    const pts = fitted[mi].pts;
    const lines = m.line.map(([a, b]) => {
      const p = pts[a], q = pts[b];
      if (!p || !q) return '';
      if (Math.hypot(p.x - q.x, p.y - q.y) > CW / 5) return '';
      return `M${fx1(p.x)} ${fx1(p.y)}L${fx1(q.x)} ${fx1(q.y)}`;
    }).join('');

    const dots = pts.map((p) => {
      const r = p.mag < 1.5 ? 5.8 : p.mag < 2.6 ? 4.8 : 4.0;
      return `<circle cx="${p.x}" cy="${p.y}" r="${r}" fill="#14110e"/>` +
        `<circle cx="${p.x}" cy="${p.y}" r="${fx1(r * 1.9)}" fill="#14110e" fill-opacity=".15"/>`;
    }).join('');

    /* 点击热区放在整组的重心上，比放在第一颗星更好点 */
    const gx = fx1(pts.reduce((s, p) => s + p.x, 0) / pts.length);
    const gy = fx1(pts.reduce((s, p) => s + p.y, 0) / pts.length);

    mzGroups.push(`<g class="chart-mz" id="cmz-${mi}" data-mz="${m.zh}" data-group="${m.group}" data-gl="${m.gl}" data-season="${m.season}">
      <path class="chart-mz-line" d="${lines}"/>
      <g class="chart-mz-stars">${dots}</g>
      <circle class="chart-mz-hit" cx="${gx}" cy="${gy}" r="58" fill="transparent" stroke="none"/>
    </g>`);

    labelBoxes.push({
      text: m.zh, x: gx, y: fx1(fitted[mi].top - 34), w: 78, h: 40,
      cls: 'chart-mz-name', kind: 'mz', xiu: m.zh
    });
    named.push({ zh: m.zh, group: m.group, gl: m.gl, season: m.season, x: gx, y: gy });
    mzIndex.push({ zh: m.zh, en: m.en, group: m.group, gl: m.gl, season: m.season });
  });

  /* 4. 三垣：同样整组适配到椭圆内 */
  const enc = drawEnclosures(rng);
  enc.labels.forEach((l) => {
    /* 紫微垣在北天极、太微垣与天市垣在中偏东，三者的名字统一排右列，
       免得左右两列在顶部撞在一起 */
    labelBoxes.push({
      text: l.text, x: l.x, y: l.y, w: 132, h: 42,
      cls: 'ast-name', kind: 'sys', xiu: l.text, forceSide: 'R'
    });
  });

  /* 5. 名字防重叠：按纵向贪心推开，左右分列，保证既不压图也不互相叠 */
  const placedRing = separateLabels(labelBoxes, {
    minGap: 46,
    top: 176,
    bottom: CH - 96,
    minX: 148,
    maxX: CW - 148
  });

  const ring = placedRing.map((b) => {
    const anchor = b.side === 'L' ? 'end' : 'start';
    return `<text class="${b.cls}" x="${fx1(b.px)}" y="${fx1(b.py)}" text-anchor="${anchor}" ` +
      `dominant-baseline="middle" data-mz="${b.xiu}" data-kind="${b.kind}">${b.text}</text>`;
  });

  /**
   * 把名字推到"离自己星官最近、又不互相压住"的位置。
   *  1. 星官在左半边 → 名字排左列；右半边 → 右列（分列能省一半空间）
   *  2. 每列按 y 排序后从上往下扫，间距不足就往下推
   *  3. 推到底部溢出了，再从下往上反向补偿
   *  4. 横向位置沿着"天球椭圆 + 一点外扩"放，纵向由上面的贪心决定
   */
  function separateLabels(boxes, opt) {
    const out = [];
    ['L', 'R'].forEach((side) => {
      const col = boxes.filter((b) => (b.forceSide || (b.x < CW / 2 ? 'L' : 'R')) === side)
        .sort((a, b) => a.y - b.y);
      let prev = -Infinity;
      col.forEach((b) => {
        let y = Math.max(opt.top, b.y);
        if (y - prev < opt.minGap) y = prev + opt.minGap;
        prev = y;
        b.py = y;
      });
      /* 底部溢出 → 从下往上反向补偿 */
      const overflow = prev - opt.bottom;
      if (overflow > 0) {
        let p = Infinity;
        for (let i = col.length - 1; i >= 0; i--) {
          col[i].py = Math.min(col[i].py, p - opt.minGap);
          p = col[i].py;
        }
        /* 再兜一次底，防止整列被推到画布上方 */
        p = -Infinity;
        for (let i = 0; i < col.length; i++) {
          col[i].py = Math.max(col[i].py, opt.top, p + opt.minGap);
          p = col[i].py;
        }
      }
      col.forEach((b) => {
        const t = Math.max(-1, Math.min(1, (b.py - CH / 2) / MAP_RY));
        const boundary = MAP_RX * 0.5 * Math.sqrt(Math.max(0.03, 1 - t * t)) * 0.9 + 34;
        const raw = CW / 2 + boundary;
        const px = side === 'L'
          ? Math.max(opt.minX, CW - Math.max(opt.minX, raw))
          : Math.min(opt.maxX, Math.max(opt.minX, raw));
        b.side = side;
        b.px = px;
        out.push(b);
      });
    });
    return out;
  }

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${CW} ${CH}" width="${CW}" height="${CH}" ` +
    `class="chart-root" role="img" aria-label="古籍星图 三垣二十八宿">` +
    `<defs>
      <linearGradient id="paper" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#f6efdf"/>
        <stop offset="45%" stop-color="#efe5cf"/>
        <stop offset="100%" stop-color="#e4d6ba"/>
      </linearGradient>
      <radialGradient id="vignette" cx="50%" cy="50%" r="72%">
        <stop offset="0%" stop-color="#ffffff" stop-opacity="0"/>
        <stop offset="72%" stop-color="#c8b48f" stop-opacity=".16"/>
        <stop offset="100%" stop-color="#8a7048" stop-opacity=".42"/>
      </radialGradient>
      <filter id="paperNoise">
        <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="3" seed="${seed % 9999}" result="n"/>
        <feColorMatrix in="n" type="saturate" values="0"/>
        <feComponentTransfer><feFuncA type="linear" slope=".16"/></feComponentTransfer>
        <feComposite operator="in" in2="SourceGraphic"/>
      </filter>
    </defs>
    <rect width="${CW}" height="${CH}" fill="url(#paper)"/>
    <rect width="${CW}" height="${CH}" fill="#f3ead6" filter="url(#paperNoise)" opacity=".5"/>
    <g class="chart-grid">${grid.join('')}</g>
    <g class="chart-sphere">${sphere.join('')}</g>
    <g class="chart-arcs">${arcs.join('')}</g>
    <g class="chart-ink">${ink.join('')}</g>
    ${enc.html}
    <g class="chart-mansions">${mzGroups.join('')}</g>
    <g class="chart-ring">${ring.join('')}</g>
    <rect width="${CW}" height="${CH}" fill="url(#vignette)"/>
    <g class="chart-frame">
      <rect x="26" y="26" width="${CW - 52}" height="${CH - 52}" fill="none" stroke="#7a5c33" stroke-width="3" stroke-opacity=".7"/>
      <rect x="40" y="40" width="${CW - 80}" height="${CH - 80}" fill="none" stroke="#7a5c33" stroke-width="1" stroke-opacity=".45"/>
      <rect x="52" y="52" width="${CW - 104}" height="${CH - 104}" fill="none" stroke="#7a5c33" stroke-width="1" stroke-opacity=".3" stroke-dasharray="10 8"/>
    </g>
    <g class="chart-title">
      <text x="${CW / 2}" y="96" text-anchor="middle" font-size="88" font-family="'Noto Serif SC','Songti SC','STSong',serif" font-weight="700" fill="#231c14" letter-spacing="20">星 空 全 图</text>
      <text x="${CW / 2}" y="148" text-anchor="middle" font-size="32" font-family="'Noto Serif SC','Songti SC','STSong',serif" fill="#6a5537" letter-spacing="12">三 垣 二 十 八 宿 · 摹 古 籍 抄 本</text>
      <text x="${CW - 130}" y="${CH - 84}" text-anchor="end" font-size="30" font-family="'Noto Serif SC','Songti SC','STSong',serif" fill="#8a2f22" letter-spacing="8">玄 寂 墨 羽 · 藏</text>
      <rect x="${CW - 200}" y="${CH - 168}" width="96" height="96" fill="none" stroke="#8a2f22" stroke-width="5" stroke-opacity=".85" rx="7"/>
      <text x="${CW - 152}" y="${CH - 102}" text-anchor="middle" font-size="42" font-family="'Noto Serif SC','Songti SC','STSong',serif" fill="#8a2f22">星</text>
    </g>
    ${CHART_STYLE}
    </svg>`;

  return { svg, named: mzIndex, catalog: enc.catalog };
}

/* ------------------------------------------------- 给 SVG 里的 id 加统一前缀
 *  星图既可能被当作独立文件打开，也可能被 <script> 读取后内联进页面。
 *  内联时如果 id 与页面其它元素重名，滤镜/渐变就会互相串味，
 *  所以这里统一加 ck- 前缀，内联/独立两种用法都安全。
 * ------------------------------------------------------------------------- */
function prefixIds(svg, prefix) {
  const ids = [];
  const re = /\sid="([^"]+)"/g;
  let m;
  while ((m = re.exec(svg)) !== null) ids.push(m[1]);
  let out = svg;
  ids.forEach((id) => {
    /* id 定义 */
    out = out.split(`id="${id}"`).join(`id="${prefix}${id}"`);
    /* url(#id) 引用 */
    out = out.split(`url(#${id})`).join(`url(#${prefix}${id})`);
    /* in="id" / in2="id" 等滤镜管线引用 */
    out = out.split(`in="${id}"`).join(`in="${prefix}${id}"`);
    out = out.split(`in2="${id}"`).join(`in2="${prefix}${id}"`);
  });
  return out;
}

/* ------------------------------------------------------------ 星图内部样式
 *  随 SVG 一起走：这样无论独立打开 chart-ink.svg，
 *  还是把它内联进页面，样式都不会丢。
 * ------------------------------------------------------------------------- */
const CHART_STYLE = `<style>
  .chart-mz-line{fill:none;stroke:#15120f;stroke-width:1.9;stroke-opacity:.62;stroke-linecap:round;
    transition:stroke .25s ease,stroke-width .25s ease,stroke-opacity .25s ease}
  .chart-mz-name{fill:#1a1613;fill-opacity:.86;font-size:30px;font-weight:700;
    font-family:"Noto Serif SC","Songti SC","STSong",serif;letter-spacing:.1em;
    paint-order:stroke;stroke:#f2e9d6;stroke-width:5px;stroke-opacity:.85;
    transition:fill .25s ease}
  .chart-mz:hover .chart-mz-line,.chart-mz.is-lit .chart-mz-line{
    stroke:#a8321f;stroke-width:3.4;stroke-opacity:1}
  .chart-mz-name{fill:#1a1613;fill-opacity:.92;font-size:31px;font-weight:700;
    font-family:"Noto Serif SC","Songti SC","STSong",serif;letter-spacing:.12em;
    paint-order:stroke;stroke:#f2e9d6;stroke-width:5px;stroke-opacity:.88;
    cursor:pointer;transition:fill .25s ease,fill-opacity .25s ease}
  .chart-mz-name:hover,.chart-mz-name.is-lit{fill:#a8321f;fill-opacity:1;font-size:33px}
  .ast-ring{fill:none;stroke-width:2.4;stroke-opacity:.62;stroke-linecap:round;stroke-dasharray:10 7;
    transition:stroke-opacity .25s ease,stroke-width .25s ease}
  .ast-name{font-size:36px;font-weight:700;font-family:"Noto Serif SC","Songti SC","STSong",serif;
    text-anchor:middle;paint-order:stroke;stroke:#f2e9d6;stroke-width:6px;stroke-opacity:.9}
  .asterism{cursor:pointer}
  .asterism:hover .ast-ring{stroke-opacity:1;stroke-width:3.4}
  .ring-label{fill:#3a2c18;fill-opacity:.92;font-size:33px;font-weight:700;
    font-family:"Noto Serif SC","Songti SC","STSong",serif;letter-spacing:.12em;cursor:pointer;
    transition:fill .25s ease,fill-opacity .25s ease}
  .ring-label:hover,.ring-label.is-lit{fill:#a8321f;fill-opacity:1}
</style>`;

/* ------------------------------------------------------------------ 落盘 */

function writeAsset(name, content) {
  /* 落盘前先自检：SVG 里所有数值属性都必须是合法数字。
     生成器是拼字符串的，一旦有个 NaN / 科学计数法写进去，
     浏览器会静默忽略那个属性 —— 图就少一块，而且很难查。
     所以这里直接把问题拦在生成阶段。 */
  const bad = [];
  const re = /\s(cx|cy|r|x|y|x1|y1|x2|y2|rx|ry|width|height|opacity|stroke-width|font-size|dur|begin)="([^"]*)"/g;
  let m;
  while ((m = re.exec(content)) !== null) {
    const val = m[2];
    if (val === '' || val === '-' || /e[-+]/i.test(val) || val === 'NaN' || val === 'undefined') {
      bad.push(`${m[1]}="${val}"`);
      if (bad.length > 6) break;
    }
  }
  if (bad.length) {
    console.error(`  ✗ ${name} 含非法数值属性: ${bad.join(', ')}`);
    /* 打印每一处非法属性的上下文，便于定位是哪个绘制函数写坏的 */
    let i = content.indexOf('cx="-"');
    let shown = 0;
    while (i >= 0 && shown < 3) {
      console.error(`    @${i} …${content.slice(Math.max(0, i - 110), i + 40)}…`);
      i = content.indexOf('cx="-"', i + 6);
      shown++;
    }
    process.exitCode = 1;
  }

  /* 第二道自检：SVG 里的 style 内容不能出现尖括号。
     XML 解析器会把 style 里注释中的尖括号当成真标签，
     整个 SVG 直接解析失败 —— 图片加载不出来，星空只剩一片底色。
     这个坑踩过一次（在注释里写了"text 标签"），所以必须拦住。 */
  if (name.endsWith('.svg')) {
    const styleRe = /<style>([\s\S]*?)<\/style>/g;
    let sm;
    while ((sm = styleRe.exec(content)) !== null) {
      if (/[<>]/.test(sm[1])) {
        const at = sm[1].search(/[<>]/);
        console.error(`  ✗ ${name} 的 style 里出现了尖括号（会破坏 SVG 的 XML）:`);
        console.error(`    …${sm[1].slice(Math.max(0, at - 80), at + 40)}…`);
        process.exitCode = 1;
      }
    }
  }

  const p = path.join(OUT, name);
  fs.writeFileSync(p, content, 'utf8');
  const kb = Buffer.byteLength(content, 'utf8') / 1024;
  console.log(`  ✓ ${name.padEnd(24)} ${kb.toFixed(1).padStart(9)} KB`);
  return kb;
}

/* --------------------------------------------------- SVG 的 JS 包装版本
 *  为什么需要这个？
 *
 *  内联 SVG 必须先把"SVG 源码"当字符串拿到手。原先是用 fetch 去读 .svg，
 *  但浏览器在 file:// 协议下会拦掉 fetch（哪怕是同一个文件夹也不给读）——
 *  结果是：双击本地打开时，星图面板和二十八宿图层**都是空的**。
 *
 *  改成用 <script src="....js"> 加载就完全没有这个问题：
 *  script 标签不受同源限制，file:// 下照常工作，断网也照常工作。
 *  所以每个需要内联的 SVG 都额外导出一份 .js，里面就一行赋值。
 * ------------------------------------------------------------------------- */
function svgToJs(globalName, svg) {
  return '/* 由 .build/make-sky.mjs 自动生成 —— 请勿手改 */\n' +
    '/* 作用：把一段 SVG 源码交给页面内联使用，绕开 file:// 下 fetch 被拦的问题 */\n' +
    `window.${globalName} = ${JSON.stringify(svg)};\n`;
}

function main() {
  fs.mkdirSync(OUT, { recursive: true });
  console.log('生成静态星野资源 →', OUT);

  /* ---- 三层星野。每层用不同种子，避免出现重复图案 ---- */
  const deep = buildSky(0xA17C0DE, {
    mode: 'far', mansions: false, bgStars: 5200, midStars: 900, nearStars: 0,
    brightStars: 26, brightMax: 3.4,
    nebulae: 18, palette: ['blue', 'violet', 'teal', 'gold'],
    mw: { tilt: -17, y0: 1010, thick: 168, side: 'left', innerStars: 3600 }
  });
  const mid = buildSky(0xB2E5A11, {
    mode: 'mid', mansions: false, bgStars: 1200, midStars: 3600, nearStars: 400,
    brightStars: 260, brightMax: 4.6,
    nebulae: 12, palette: ['blue', 'violet', 'teal', 'rose'],
    mw: { tilt: -17, y0: 1010, thick: 250, side: 'left', innerStars: 2600 }
  });
  /* 近景层同时承载二十八宿：这里返回的 catalog 就是亮星目录 */
  const near = buildSky(0xC3F0B22, {
    mode: 'near', mansions: true, dso: false, bgStars: 400, midStars: 1100, nearStars: 3000,
    brightStars: 380, brightMax: 5.2,
    nebulae: 0, palette: ['blue', 'rose'],
    mw: { tilt: -17, y0: 1010, thick: 90, side: 'left', innerStars: 500 }
  });
  const chart = buildChart(0xD4A1C33);

  let total = 0;
  total += writeAsset('sky-deep.svg', deep.svg);
  total += writeAsset('sky-mid.svg', mid.svg);
  total += writeAsset('sky-near.svg', near.svg);

  /* 二十八宿的可交互图层 */
  const mansionSvg = buildMansionLayer();
  total += writeAsset('mansion-layer.svg', mansionSvg);
  total += writeAsset('mansion-layer.js', svgToJs('__mansionSvg', mansionSvg));

  total += writeAsset('chart-ink.svg', chart.svg);

  /* 星图（内联用）：id 加 ck- 前缀避免与页面冲突，
     同时导出一份 .js 包装版，让 file:// 下也能内联成功 */
  const chartInline = prefixIds(chart.svg, 'ck-');
  total += writeAsset('chart-ink-inline.svg', chartInline);
  total += writeAsset('chart-ink-inline.js', svgToJs('__chartSvg', chartInline));

  /* ---- 亮星目录：给 JS 做悬浮提亮 / 星宿检索 ---- */
  const cat = {
    generated: new Date().toISOString(),
    canvas: { w: W, h: H },
    chartCanvas: { w: CW, h: CH },
    dso: near.dso.map((d) => ({ n: d.n, t: d.t, ra: d.ra, dec: d.dec, x: d.x, y: d.y })),
    mansions: MANSIONS.map((m) => ({
      zh: m.zh, en: m.en, group: m.group, season: m.season, gl: m.gl,
      stars: m.stars.map(([zh, ra, dec, mag, color]) => ({ zh, ra, dec, mag, color }))
    }))
  };
  const catStr = JSON.stringify(cat, null, 1);
  total += writeAsset('starcat.json', catStr);

  const manifest = {
    generated: new Date().toISOString(),
    seeds: { deep: '0xA17C0DE', mid: '0xB2E5A11', near: '0xC3F0B22', chart: '0xD4A1C33' },
    canvas: { w: W, h: H },
    chartCanvas: { w: CW, h: CH },
    files: [
      'sky-deep.svg', 'sky-mid.svg', 'sky-near.svg',
      'mansion-layer.svg', 'mansion-layer.js',
      'chart-ink.svg', 'chart-ink-inline.svg', 'chart-ink-inline.js',
      'starcat.json'
    ],
    totalKB: Math.round(total * 10) / 10
  };
  writeAsset('gen-manifest.json', JSON.stringify(manifest, null, 2));
  console.log(`\n星野资源合计 ${(total / 1024).toFixed(2)} MB`);
}

main();
