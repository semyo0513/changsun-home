import { h, safeUrl, reduced } from './dom.js';
import { loadFirst, refresh, log } from './data.js';
import { cover, colorOf } from './cover.js';
import { Flow } from './flow.js';
import { market } from './market.js';
import { lesson } from './lesson.js';

const main = document.getElementById('main');
const status = document.getElementById('status');
let data, view, pending;

// ---------- 공통 조각 ----------
const appCats = () => [...new Set(data.apps.map(a => a.category))];
const localOrWeb = s => /^images\/[\w.-]+$/.test(s) ? s : safeUrl(s);

function appItem(a, tag) {
  const url = safeUrl(a.link);
  return h('li', {}, h('a', { class: 'app', href: url || null, target: '_blank', rel: 'noopener noreferrer', onclick: () => log('app', a.name) },
    cover({ ...a, image: localOrWeb(a.image) }, a.category, appCats()), h(tag, {}, a.name), h('p', {}, a.desc)));
}
function libItem(x) {
  const url = safeUrl(x.link);
  return h('li', {}, h('a', { class: 'doc', href: url || null, target: '_blank', rel: 'noopener noreferrer', onclick: () => log('library', x.name) },
    h('span', { class: 'doc-kind' }, x.category), h('span', { class: 'doc-main' }, h('strong', {}, x.name), h('span', {}, x.desc)),
    h('span', { class: 'doc-meta' }, x.format, h('br'), x.date)));
}
const filterable = (cats, onPick) => {
  const box = h('div', { class: 'picks', role: 'group', 'aria-label': '분류' });
  box.append(...['전체', ...cats].map((c, i) => h('button', { type: 'button', 'aria-pressed': String(i === 0), onclick: e => {
    box.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
    onPick(i ? c : '');
  } }, c)));
  return box;
};

// ---------- 화면 ----------
function home() {
  // 분류마다 하나씩 뽑아, 넘어갈 때마다 무대 색이 바뀌게 한다
  const picks = data.cats.map(c => data.tools.find(t => t.cats[0] === c)).filter(Boolean);
  const box = h('div', { class: 'flow' });
  const label = h('p', { class: 'hero-name' });
  const hero = h('section', { class: 'hero' },
    h('div', { class: 'hero-text' }, h('h1', {}, '교실에서 쓸 것을 만들고 모읍니다'),
      h('p', {}, `에듀테크 ${data.tools.length}개를 앨범처럼 넘겨 보고, 직접 만든 웹앱과 자료를 바로 여세요.`),
      h('a', { class: 'btn', href: '#/market' }, '마켓맵 넘겨 보기')), box, label);
  main.append(hero,
    h('section', { class: 'block' }, h('div', { class: 'block-top' }, h('h2', {}, '직접 만든 웹앱'), h('a', { href: '#/apps' }, `${data.apps.length}개 모두 보기`)),
      h('ul', { class: 'apps' }, data.apps.slice(0, 4).map(a => appItem(a, 'h3')))),
    h('section', { class: 'block' }, h('div', { class: 'block-top' }, h('h2', {}, '자료실'), h('a', { href: '#/library' }, '자료실 열기')),
      h('ul', { class: 'docs' }, data.library.slice(0, 3).map(libItem))));
  const flow = new Flow(box, { items: picks, render: t => cover(t, t.cats[0], data.cats, { icon: true }),
    onChange: i => { hero.style.setProperty('--ground', colorOf(data.cats, picks[i].cats[0])); label.textContent = `${picks[i].cats[0]}, ${picks[i].name}`; },
    onOpen: i => { location.hash = `#/market?t=${encodeURIComponent(picks[i].id)}`; } });
  // 처음 한 번, 커버가 주르륵 넘어와 가운데 선다
  const rest = Math.min(8, picks.length - 1);
  if (reduced()) flow.go(rest); else { flow.pos = Math.min(picks.length - 1, rest + 12); flow.go(rest); }
  return { destroy: () => flow.destroy() };
}

function apps() {
  const ul = h('ul', { class: 'apps' });
  const fill = c => ul.replaceChildren(...data.apps.filter(a => !c || a.category === c).map(a => appItem(a, 'h2')));
  main.append(h('section', { class: 'block page' }, h('h1', {}, '직접 만든 웹앱'), h('p', { class: 'intro' }, '수업과 학급, 교무 업무에 쓰려고 만든 웹앱입니다. 누르면 새 창에서 열립니다.'), filterable(appCats(), fill), ul));
  fill('');
}

function library() {
  const ul = h('ul', { class: 'docs' });
  const fill = c => ul.replaceChildren(...data.library.filter(x => !c || x.category === c).map(libItem));
  main.append(h('section', { class: 'block page' }, h('h1', {}, '자료실'), h('p', { class: 'intro' }, '교안과 연수 자료, 가이드를 모았습니다.'),
    data.library.length ? [filterable([...new Set(data.library.map(x => x.category))], fill), ul] : h('p', {}, '아직 올린 자료가 없습니다.')));
  fill('');
}

const ROUTES = { '': ['창순기획', home, 'home'], market: ['에듀테크 마켓맵, 창순기획', () => market(main, data, params()), 'market'], lesson: ['AI 지도안, 창순기획', () => lesson(main, data, params()), 'lesson'], apps: ['웹앱, 창순기획', apps, 'apps'], library: ['자료실, 창순기획', library, 'library'] };
const params = () => new URLSearchParams(location.hash.split('?')[1] || '');

function route(moved) {
  const key = location.hash.replace(/^#\/?/, '').split('?')[0];
  const [title, draw, page] = ROUTES[key] || ROUTES[''];
  view?.destroy?.();
  if (pending) { data = pending; pending = null; }
  main.replaceChildren();
  document.title = title;
  document.querySelectorAll('[data-nav]').forEach(a => a.dataset.nav === key ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  view = draw();
  if (moved) { scrollTo(0, 0); main.focus({ preventScroll: true }); }
  log('page', page);
}

// ---------- 시작 ----------
document.querySelector('.skip').addEventListener('click', e => { e.preventDefault(); main.focus(); });
addEventListener('hashchange', () => { if (data) route(true); });
main.append(h('p', { class: 'wait' }, '목록을 불러오는 중입니다.'));
try {
  const first = await loadFirst();
  data = first.data;
  route(false);
  refresh(first.raw).then(fresh => {
    status.textContent = '구글 시트의 최신 목록입니다.';
    if (!fresh) return;
    pending = fresh;                       // 보고 있는 도중이면 다음 화면 이동 때 바꾼다
    if (!view?.busy && scrollY < 80) route(false);
  }).catch(() => { status.textContent = '구글 시트에 연결하지 못해 저장된 목록을 보여 줍니다.'; });
} catch (err) {
  console.error(err);
  main.replaceChildren(h('div', { class: 'wait' }, h('p', {}, '목록을 불러오지 못했습니다. 인터넷 연결을 확인하고 다시 여세요.'), h('button', { type: 'button', class: 'btn', onclick: () => location.reload() }, '다시 열기')));
}
