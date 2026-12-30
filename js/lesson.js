// AI 지도안: 조건을 적으면 서버(Lesson.gs)가 만들어 준 한 차시 지도안을 보여 준다.
import { CONFIG } from './config.js';
import { h, reduced } from './dom.js';

const SUBJECTS = ['국어', '수학', '영어', '사회', '역사', '과학', '도덕', '실과', '기술·가정', '정보', '체육', '음악', '미술', '한문', '제2외국어', '진로', '창체', '융합'];
const GRADES = { '초등학교': 6, '중학교': 3, '고등학교': 3 };
const kept = { form: { achievement: '', subject: '', level: '', grade: '' }, tools: [], result: null };   // 탭을 옮겨 다녀도 남긴다

export function lesson(main, data, params) {
  const off = new AbortController();
  let clock = 0, busy = false;
  const first = params.get('tool');
  if (first && !kept.tools.includes(first)) kept.tools.push(first.slice(0, 60));

  const field = (label, control, hint) => { const id = control.id; return h('div', { class: 'field' }, h('label', { for: id }, label), hint && h('p', { class: 'hint', id: id + '-hint' }, hint), control); };
  const select = (id, list, empty) => { const s = h('select', { id, required: true }, h('option', { value: '' }, empty), ...list.map(x => h('option', { value: x }, x))); return s; };
  const achievement = h('textarea', { id: 'l-goal', rows: 3, minlength: 10, maxlength: 600, required: true, placeholder: '예: [9국05-08] 근거를 바탕으로 작품을 해석하고 평가하며 작품의 가치를 발견한다.' });
  const subject = select('l-subject', SUBJECTS, '교과 고르기'), level = select('l-level', Object.keys(GRADES), '학교급 고르기');
  const grade = h('select', { id: 'l-grade', required: true });
  const fillGrades = () => { const was = grade.value; grade.replaceChildren(h('option', { value: '' }, '학년 고르기'), ...Array.from({ length: GRADES[level.value] || 0 }, (_, i) => h('option', { value: i + 1 }, `${i + 1}학년`))); grade.value = Number(was) <= (GRADES[level.value] || 0) ? was : ''; };
  level.addEventListener('change', fillGrades);

  // 도구 고르기: 마켓맵 이름을 제안하고, 목록에 없는 도구도 적을 수 있다
  const chips = h('ul', { class: 'chips' });
  const toolIn = h('input', { id: 'l-tools', type: 'text', list: 'l-names', autocomplete: 'off', maxlength: 60, placeholder: '예: 패들렛', 'aria-describedby': 'l-tools-hint' });
  const names = h('datalist', { id: 'l-names' }, data.tools.map(t => h('option', { value: t.name })));
  const drawChips = () => chips.replaceChildren(...kept.tools.map(t => h('li', {}, h('button', { type: 'button', 'aria-label': `${t} 빼기`, onclick: () => { kept.tools = kept.tools.filter(x => x !== t); drawChips(); toolIn.focus(); } }, t, h('span', { 'aria-hidden': 'true' }, '✕')))));
  const addTool = () => {
    for (const t of toolIn.value.split(',').map(x => x.trim()).filter(Boolean)) if (!kept.tools.includes(t) && kept.tools.length < 5) kept.tools.push(t);
    toolIn.value = ''; toolIn.setCustomValidity(''); drawChips();
  };
  toolIn.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing && toolIn.value.trim()) { e.preventDefault(); addTool(); } });
  toolIn.addEventListener('input', e => { toolIn.setCustomValidity(''); if ((!e.inputType || e.inputType === 'insertReplacementText') && data.tools.some(t => t.name === toolIn.value)) addTool(); });

  const go = h('button', { type: 'submit', class: 'btn' }, '지도안 만들기');
  const note = h('p', { class: 'l-note', role: 'status' });
  const form = h('form', { class: 'l-form', novalidate: true, onsubmit: e => { e.preventDefault(); make(false); } },
    field('성취기준', achievement, '학생 이름이나 성적 같은 개인정보는 적지 마세요.'),
    h('div', { class: 'row' }, field('교과', subject), field('학교급', level), field('학년', grade)),
    h('div', { class: 'field' }, h('label', { for: 'l-tools' }, '활용할 도구'), h('p', { class: 'hint', id: 'l-tools-hint' }, '5개까지 넣을 수 있습니다. 목록에 없는 도구도 됩니다.'),
      h('div', { class: 'add' }, toolIn, h('button', { type: 'button', class: 'btn light', onclick: () => { addTool(); toolIn.focus(); } }, '추가')), names, chips),
    go, note);
  const out = h('div', { class: 'l-out' });
  main.append(h('section', { class: 'block page lesson' }, h('div', { class: 'l-head' }, h('h1', {}, 'AI 지도안'), h('p', { class: 'intro' }, '성취기준과 도구를 적으면 한 차시 지도안 초안을 만듭니다. 만드는 데 30초에서 1분쯤 걸립니다.')), h('div', { class: 'l-grid' }, form, out)));

  achievement.value = kept.form.achievement; subject.value = kept.form.subject; level.value = kept.form.level; fillGrades(); grade.value = kept.form.grade;
  drawChips(); show();
  form.addEventListener('input', () => { kept.form = { achievement: achievement.value, subject: subject.value, level: level.value, grade: grade.value }; });

  async function make(fresh) {
    if (busy) return;
    if (toolIn.value.trim()) addTool();
    toolIn.setCustomValidity(kept.tools.length ? '' : '활용할 도구를 하나 이상 넣어 주세요.');
    achievement.setCustomValidity(achievement.value.trim().length < 10 ? '성취기준을 10자 이상 적어 주세요.' : '');
    if (!form.reportValidity()) { setTimeout(() => achievement.setCustomValidity(''), 2500); return; }
    busy = true; go.disabled = true; note.className = 'l-note';
    const start = Date.now();
    note.textContent = '지도안을 쓰고 있습니다.';
    const sec = h('span', { 'aria-hidden': 'true' }); note.append(sec);
    clock = setInterval(() => { sec.textContent = ` ${Math.round((Date.now() - start) / 1000)}초`; }, 1000);
    out.classList.add('waiting');
    try {
      const ask = { action: 'lesson', achievement: achievement.value, subject: subject.value, level: level.value, grade: Number(grade.value), tools: kept.tools.join(', '), fresh };
      const r = await firstAnswer(ask, off.signal);
      kept.result = r; show(); note.textContent = '다 만들었습니다.';
      out.querySelector('h2').focus({ preventScroll: true });
      if (innerWidth < 1000) out.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth' });
    } catch (err) {
      if (off.signal.aborted) return;
      note.classList.add('bad');
      note.textContent = err.plain ? err.message : err.name === 'TimeoutError' ? '시간이 너무 오래 걸려 멈췄습니다. 다시 시도하세요.' : '서버에 연결하지 못했습니다. 인터넷 연결을 확인하고 다시 시도하세요.';
    } finally { clearInterval(clock); busy = false; go.disabled = false; out.classList.remove('waiting'); }
  }

  function show() {
    const r = kept.result;
    if (!r) { out.replaceChildren(h('p', { class: 'l-empty' }, '만든 지도안이 여기에 나옵니다.')); return; }
    const p = r.plan, i = r.input, by = Object.fromEntries(data.tools.map(t => [t.name, t]));
    const copy = h('button', { type: 'button', class: 'btn light', onclick: async () => { try { await navigator.clipboard.writeText(plain(r)); copy.textContent = '복사했습니다'; } catch { copy.textContent = '복사하지 못했습니다'; } setTimeout(() => { copy.textContent = '글자 복사'; }, 2000); } }, '글자 복사');
    out.replaceChildren(h('article', { class: 'plan' },
      h('h2', { tabindex: '-1' }, p.title),
      h('p', { class: 'plan-meta' }, `${i.level} ${i.grade}학년 ${i.subject}, ${r.minutes}분, ${i.tools}`),
      h('dl', {}, h('dt', {}, '성취기준'), h('dd', {}, i.achievement), h('dt', {}, '교사 수준 성취기준'), h('dd', {}, p.goal)),
      h('h3', {}, '수업 활동'),
      h('table', { class: 'plan-flow' }, h('thead', {}, h('tr', {}, ...['단계', '교사', '학생'].map(x => h('th', { scope: 'col' }, x)))),
        h('tbody', {}, p.flow.map(f => h('tr', {}, h('th', { scope: 'row' }, f.stage, h('span', {}, `${f.minutes}분`)), h('td', { 'data-l': '교사' }, f.teacher), h('td', { 'data-l': '학생' }, f.student))))),
      h('h3', {}, '도구 활용 방법'), ...p.toolUse.map(t => h('div', {}, h('h4', {}, t.tool), h('ol', {}, t.steps.map(s => h('li', {}, s))))),
      h('h3', {}, '유의사항'), h('ul', { class: 'dot' }, p.cautions.map(c => h('li', {}, c))),
      p.alternatives.length > 0 && [h('h3', {}, '함께 쓸 만한 도구'), h('ul', { class: 'dot' }, p.alternatives.map(a => h('li', {}, by[a.name] ? h('a', { href: `#/market?t=${encodeURIComponent(by[a.name].id)}` }, a.name) : a.name, `: ${a.why}`)))],
      h('p', { class: 'plan-warn' }, 'AI가 쓴 초안입니다. 성취기준 해석, 도구의 기능과 이용 연령은 수업 전에 직접 확인하세요.'),
      h('div', { class: 'plan-do' }, h('button', { type: 'button', class: 'btn', onclick: () => print() }, '인쇄·PDF 저장'), copy, h('button', { type: 'button', class: 'btn light', onclick: () => make(true) }, '다시 만들기'))));
  }
  return { get busy() { return true; }, destroy() { off.abort(); clearInterval(clock); } };
}

async function send(ask, signal) {
  const res = await fetch(CONFIG.GAS_URL, { method: 'POST', body: JSON.stringify(ask), signal });
  const r = await res.json();
  if (!r.ok) throw Object.assign(new Error(r.error), { plain: true });
  return r;
}

/** 첫 요청이 늦어지면 두 번째 요청을 함께 보내고, 먼저 성공한 답을 쓴다. */
async function firstAnswer(ask, leave) {
  const done = new AbortController();
  const signal = AbortSignal.any([leave, done.signal, AbortSignal.timeout(CONFIG.LESSON_TIMEOUT_MS)]);
  let timer;
  const one = send(ask, signal);
  const settled = one.then(() => true, () => true);
  const two = new Promise((ok, no) => {
    timer = setTimeout(() => send({ ...ask, fresh: true, backup: true }, signal).then(ok, no), CONFIG.LESSON_BACKUP_MS);
    // 첫 요청이 그 전에 끝나면(성공이든 실패든) 두 번째는 보내지 않는다
    settled.then(() => { if (Date.now() - start < CONFIG.LESSON_BACKUP_MS) { clearTimeout(timer); no(new Error('unused')); } });
  });
  const start = Date.now();
  try { return await Promise.any([one, two]); }
  catch (e) { throw e.errors ? e.errors[0] : e; }
  finally { clearTimeout(timer); done.abort(); }
}

function plain({ plan: p, input: i, minutes }) {
  return [p.title, `${i.level} ${i.grade}학년 ${i.subject}, ${minutes}분, ${i.tools}`, '', '성취기준', i.achievement, '', '교사 수준 성취기준', p.goal, '', '수업 활동',
    ...p.flow.flatMap(f => [`[${f.stage}] ${f.minutes}분`, `교사: ${f.teacher}`, `학생: ${f.student}`, '']), '도구 활용 방법', ...p.toolUse.flatMap(t => [t.tool, ...t.steps.map((s, n) => `${n + 1}. ${s}`), '']),
    '유의사항', ...p.cautions.map(c => `- ${c}`), '', ...(p.alternatives.length ? ['함께 쓸 만한 도구', ...p.alternatives.map(a => `- ${a.name}: ${a.why}`)] : [])].join('\n');
}
