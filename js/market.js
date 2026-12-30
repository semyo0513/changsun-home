// 에듀테크 마켓맵: 위는 커버플로우, 아래는 함께 움직이는 목록
import { CONFIG } from './config.js';
import { h, safeUrl, firstUrl, reduced } from './dom.js';
import { cover, colorOf } from './cover.js';
import { Flow } from './flow.js';
import { wheel } from './wheel.js';
import { log } from './data.js';

export function market(main, data, params) {
  const off = new AbortController();
  const on = (t, e, f) => t.addEventListener(e, f, { signal: off.signal });
  let cat = data.cats.includes(params.get('c')) ? params.get('c') : '';
  let q = params.get('q') || '';
  let list = [], rows = [], timer = 0, saveTimer = 0, opened = false;

  // ---------- 화면 ----------
  const search = h('input', { type: 'search', placeholder: '도구 이름, 교과, 쓰임새로 찾기', 'aria-label': '도구 찾기', value: q });
  const catBtn = h('button', { type: 'button', class: 'cat-btn', 'aria-haspopup': 'dialog', onclick: () => menu.showModal() });
  const count = h('p', { class: 'count', role: 'status' });
  const name = h('h2'), kind = h('p', { class: 'kind' }), desc = h('p', { class: 'desc' });
  const openBtn = h('button', { type: 'button', class: 'btn', onclick: () => open() }, '자세히 보기');
  const flowBox = h('div', { class: 'flow', tabindex: '0', role: 'group', 'aria-roledescription': '커버플로우', 'aria-label': '도구 넘겨 보기. 좌우 화살표로 넘기고 엔터로 엽니다.' });
  const range = h('input', { type: 'range', min: 0, step: 1, 'aria-label': '위치', class: 'scrub' });
  const w = wheel({ onStep: n => { stop(); close(); flow.step(n); }, onMenu: () => menu.showModal(), onOpen: () => opened ? close() : open(), onPlay: () => timer ? stop() : play() });
  const back = h('article', { class: 'back', hidden: true, 'aria-label': '도구 설명' });
  const empty = h('div', { class: 'none', hidden: true }, h('p', {}, '찾는 도구가 없습니다.'), h('button', { type: 'button', class: 'btn', onclick: () => { q = search.value = ''; cat = ''; apply(); } }, '전체 도구 보기'));
  const stage = h('section', { class: 'stage', 'aria-label': '에듀테크 마켓맵' },
    h('div', { class: 'tools' }, h('h1', {}, '에듀테크 마켓맵'), catBtn, search),
    flowBox, empty, back, range,
    h('div', { class: 'deck' }, h('div', { class: 'now' }, kind, name, desc, openBtn), w));
  const body = h('tbody');
  const menuList = h('ul');
  const menu = h('dialog', { class: 'menu', 'aria-label': '분류 고르기' }, h('div', { class: 'menu-top' }, h('strong', {}, '분류'), h('button', { type: 'button', onclick: () => menu.close(), 'aria-label': '닫기' }, '✕')), menuList);
  on(menu, 'click', e => { if (e.target === menu) menu.close(); });
  main.append(stage, h('section', { class: 'list' }, count,
    h('table', {}, h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, '도구'), h('th', { scope: 'col' }, '분류'), h('th', { scope: 'col' }, '적용 교과'), h('th', { scope: 'col' }, h('span', { class: 'sr' }, '바로 가기')))), body)), menu);

  // ---------- 커버플로우 ----------
  const flow = new Flow(flowBox, { items: [], render: t => cover(t, t.cats[0], data.cats, { icon: true }), onChange: show, onOpen: () => open() });

  function show(i) {
    const t = list[i];
    if (!t) return;
    stage.style.setProperty('--ground', colorOf(data.cats, t.cats[0]));
    name.textContent = t.name; kind.textContent = t.cats.join(', '); desc.textContent = t.desc;
    range.value = i;
    range.setAttribute('aria-valuetext', `${list.length}개 중 ${i + 1}번째, ${t.name}`);
    rows.forEach((r, k) => r.classList.toggle('on', k === i));
    clearTimeout(saveTimer);
    saveTimer = setTimeout(save, 400);
  }

  function save() {
    const p = new URLSearchParams();
    if (cat) p.set('c', cat);
    if (q) p.set('q', q);
    const t = list[flow.current];
    if (t && flow.current > 0) p.set('t', t.id);
    history.replaceState(null, '', '#/market' + (p.size ? '?' + p : ''));
  }

  function apply(id) {
    stop(); close();
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    list = data.tools.filter(t => (!cat || t.cats.includes(cat)) &&
      words.every(x => [t.name, t.category, t.desc, t.example, t.subjects, t.pros].join(' ').toLowerCase().includes(x)));
    catBtn.textContent = cat || '전체 분류';
    count.textContent = list.length ? `${cat || '전체'} ${list.length}개` : '';
    empty.hidden = list.length > 0;
    stage.classList.toggle('is-empty', !list.length);
    range.max = Math.max(0, list.length - 1);
    rows = list.map((t, i) => {
      const url = safeUrl(t.link);
      return h('tr', {}, h('td', {}, h('button', { type: 'button', onclick: () => { stop(); close(); flow.go(i); stage.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth' }); } }, t.name)),
        h('td', {}, t.cats.join(', ')), h('td', {}, t.subjects),
        h('td', {}, url && h('a', { href: url, target: '_blank', rel: 'noopener noreferrer', 'aria-label': `${t.name} 사이트 열기`, onclick: () => log('tool', t.name) }, '열기')));
    });
    body.replaceChildren(...rows);
    flow.setItems(list, Math.max(0, list.findIndex(t => t.id === id)));
    if (!list.length) save();
  }

  menuList.append(...['', ...data.cats].map(c => h('li', {}, h('button', { type: 'button', onclick: () => { cat = c; menu.close(); apply(); } },
    h('span', {}, c || '전체 분류'), h('span', {}, String(c ? data.tools.filter(t => t.cats.includes(c)).length : data.tools.length))))));

  // ---------- 뒤집어 자세히 보기 ----------
  function open() {
    const t = list[Math.round(flow.target)];
    if (!t || opened) return;
    stop(); flow.go(flow.target);
    opened = true;
    const url = safeUrl(t.link), ref = firstUrl(t.ref);
    const part = (label, text) => text && [h('dt', {}, label), h('dd', {}, text)];
    const shut = h('button', { type: 'button', class: 'shut', 'aria-label': '닫기', onclick: close }, '✕');
    back.replaceChildren(shut, h('header', {}, h('p', {}, t.cats.join(', ')), h('h3', {}, t.name)),
      h('div', { class: 'back-body', tabindex: '0' }, h('p', { class: 'lead' }, t.desc),
        h('dl', {}, ...[part('수업에서 이렇게', t.example), part('사용 방법', t.how), part('적용 교과', t.subjects), part('강점', t.pros), part('유의사항', t.cons),
          t.ref && !(ref && ref === url) && [h('dt', {}, '참고'), h('dd', {}, ref ? h('a', { href: ref, target: '_blank', rel: 'noopener noreferrer' }, t.ref) : t.ref)]].flat().filter(Boolean))),
      h('footer', {}, url ? h('a', { class: 'btn', href: url, target: '_blank', rel: 'noopener noreferrer' }, '사이트 열기') : h('p', {}, '등록된 주소가 없습니다.'),
        h('a', { class: 'btn light', href: `#/lesson?tool=${encodeURIComponent(t.name)}` }, '이 도구로 지도안 만들기')));
    back.hidden = false;
    stage.classList.add('is-open');
    shut.focus({ preventScroll: true });
    log('tool', t.name);
  }
  function close() {
    if (!opened) return;
    opened = false;
    const had = back.contains(document.activeElement);
    stage.classList.remove('is-open');
    back.hidden = true;
    if (had) flowBox.focus({ preventScroll: true });
  }

  // ---------- 자동 넘기기 ----------
  function play() {
    if (list.length < 2) return;
    close(); w.setPlaying(true);
    timer = setInterval(() => flow.go(flow.target >= list.length - 1 ? 0 : flow.target + 1), CONFIG.AUTOPLAY_MS);
  }
  function stop() { clearInterval(timer); timer = 0; w.setPlaying(false); }

  // ---------- 입력 ----------
  on(range, 'input', () => { stop(); close(); flow.go(Number(range.value)); });
  on(flowBox, 'pointerdown', stop);
  let typing = 0;
  on(search, 'input', () => { clearTimeout(typing); typing = setTimeout(() => { q = search.value.trim(); apply(); }, 180); });
  on(document, 'keydown', e => {
    if (menu.open || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape' && opened) return close();
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    const move = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (move) { e.preventDefault(); stop(); close(); flow.step(move); }
    else if (e.target === flowBox) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); }
      else if (e.key === 'Home') { e.preventDefault(); flow.go(0); }
      else if (e.key === 'End') { e.preventDefault(); flow.go(list.length - 1); }
    }
  });

  apply(params.get('t'));
  return {
    get busy() { return opened || menu.open || document.activeElement === search; },
    destroy() { off.abort(); stop(); clearTimeout(saveTimer); clearTimeout(typing); flow.destroy(); }
  };
}
