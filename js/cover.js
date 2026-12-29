// 앨범 표지: 이름과 분류만으로 그린다. 시트에 행을 더하면 표지도 저절로 생긴다.
import { CONFIG } from './config.js';
import { h, safeUrl } from './dom.js';

const INK = '#14161A', WHITE = '#FFFFFF';
const NS = 'http://www.w3.org/2000/svg';

function rng(text) {
  let a = 2166136261;
  for (const c of text) a = Math.imul(a ^ c.codePointAt(0), 16777619);
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const s = (tag, attrs) => { const el = document.createElementNS(NS, tag); for (const k in attrs) el.setAttribute(k, attrs[k]); return el; };

// 무늬는 표지 아래쪽 2/3 에 놓고, 위쪽은 이름 자리로 비운다. a, b 는 색.
const ART = {
  wave: (r, a, b) => Array.from({ length: 13 }, (_, i) => { const t = 8 + r() * 46; return s('rect', { x: 4 + i * 7.2, y: 68 - t / 2, width: 4.4, height: t, rx: 2.2, fill: i % 4 === 1 ? b : a }); }),
  rings: (r, a, b) => { const x = 40 + r() * 45, y = 78 + r() * 12; return [46, 36, 26, 16, 7].map((d, i) => s('circle', { cx: x, cy: y, r: d, fill: 'none', stroke: i === 2 ? b : a, 'stroke-width': 5 })); },
  dots: (r, a, b) => Array.from({ length: 28 }, (_, i) => s('circle', { cx: 9 + (i % 7) * 13.7, cy: 48 + Math.floor(i / 7) * 13.7, r: 1.5 + r() * 5, fill: r() > .8 ? b : a })),
  tiles: (r, a, b) => Array.from({ length: 15 }, (_, i) => { const x = (i % 5) * 20, y = 40 + Math.floor(i / 5) * 20; return s('path', { d: `M${x} ${y}h20a20 20 0 0 1-20 20z`, fill: r() > .72 ? b : a, transform: `rotate(${Math.floor(r() * 4) * 90} ${x + 10} ${y + 10})` }); }),
  discs: (r, a, b) => { const x = 26 + r() * 12; return [s('circle', { cx: x, cy: 72, r: 26, fill: a }), s('circle', { cx: x + 34, cy: 72, r: 26, fill: b, style: 'mix-blend-mode:multiply' })]; },
  steps: (r, a, b) => { let y = 90; return Array.from({ length: 6 }, (_, i) => { y -= 3 + r() * 10; return s('rect', { x: i * 16.7, y, width: 16.8, height: 101 - y, fill: i === 4 ? b : a }); }); },
  rays: (r, a, b) => { const x = 20 + r() * 60; return Array.from({ length: 11 }, (_, i) => { const t = Math.PI * (1 + i / 11), u = t + Math.PI / 22; return s('path', { d: `M${x} 100L${x + 130 * Math.cos(t)} ${100 + 62 * Math.sin(t)}L${x + 130 * Math.cos(u)} ${100 + 62 * Math.sin(u)}z`, fill: i % 5 === 2 ? b : a }); }); },
  hills: (r, a, b) => [58, 72, 86].map((y, i) => s('path', { d: `M0 ${y}q${12 + r() * 16} ${-14 - r() * 12} 50 0t50 0V101H0z`, fill: i === 1 ? b : a, opacity: i === 0 ? .55 : 1 })),
  boxes: (r, a, b) => { const x = 35 + r() * 30, t = r() * 40; return [58, 44, 30, 16].map((d, i) => s('rect', { x: x - d / 2, y: 74 - d / 2, width: d, height: d, fill: i % 2 ? b : a, transform: `rotate(${t * (i + 1) / 2} ${x} 74)` })); },
  link: (r, a, b) => { const p = Array.from({ length: 6 }, (_, i) => [12 + i * 15, 50 + r() * 40]); return [s('polyline', { points: p.join(' '), fill: 'none', stroke: a, 'stroke-width': 2.4 }), ...p.map(([x, y], i) => s('circle', { cx: x, cy: y, r: 4 + r() * 5, fill: i % 3 === 1 ? b : a }))]; }
};
const BY_CATEGORY = { '음악 생성': 'wave', '회의록': 'wave', '영상 생성': 'rings', '이미지 생성': 'tiles', '빅데이터': 'steps', '데이터마이닝': 'dots', '메타버스': 'boxes', '마인드맵': 'link', '챗봇/자동화': 'link', '머신러닝': 'link', '게이미피케이션': 'discs', '참고자료': 'hills', '게임': 'boxes', '학급운영': 'discs', '교무업무': 'steps', '창작': 'tiles', '연수': 'rays', '수업': 'hills' };
const NAMES = Object.keys(ART);

export const colorOf = (cats, cat) => CONFIG.COLORS[Math.max(0, cats.indexOf(cat)) % CONFIG.COLORS.length];

/** item: {name, category, link, image?}  cats: 전체 분류 순서 */
export function cover(item, cat, cats, { icon = false } = {}) {
  if (item.image) {
    const box = h('div', { class: 'art photo' });
    const img = h('img', { src: item.image, alt: '', loading: 'lazy', draggable: 'false' });
    img.addEventListener('error', () => box.replaceWith(cover({ ...item, image: '' }, cat, cats)));
    box.append(img);
    return box;
  }
  const r = rng(item.name), at = Math.max(0, cats.indexOf(cat));
  const ground = colorOf(cats, cat);
  const other = CONFIG.COLORS[(at + 2 + Math.floor(r() * 6)) % CONFIG.COLORS.length];
  // 표지 바탕은 무대 색과 겹치지 않는 셋 중 하나
  const [bg, ink, a, b] = [[INK, WHITE, ground, WHITE], [WHITE, INK, ground, INK], [other, INK, INK, WHITE]][Math.floor(r() * 3)];
  const svg = s('svg', { viewBox: '0 0 100 100', 'aria-hidden': 'true' });
  svg.append(...ART[BY_CATEGORY[cat] || NAMES[at % NAMES.length]](r, a, b));
  // 가장 긴 낱말이 한 줄에 들어가고 전체가 두세 줄에 들어가는 크기
  const wide = t => [...t].reduce((n, c) => n + (c.charCodeAt(0) > 255 ? .95 : .7), 0);
  const word = Math.max(...item.name.split(/\s+/).map(wide)), all = wide(item.name);
  const size = Math.max(7, Math.min(17, 84 / (/[가-힣]{8,}/.test(item.name) ? word / 2 : word), 190 / all));
  const box = h('div', { class: 'art', style: { background: bg, color: ink } }, svg, h('span', { class: 'art-name', style: { 'font-size': `${size}cqw` } }, item.name));
  const url = icon && safeUrl(item.link);
  if (url) {
    const img = h('img', { class: 'art-icon', alt: '', draggable: 'false', referrerpolicy: 'no-referrer', src: `https://www.google.com/s2/favicons?sz=128&domain=${encodeURIComponent(new URL(url).hostname)}` });
    img.addEventListener('error', () => img.remove());
    box.append(img);
  }
  return box;
}
