// 클릭 휠. 테두리를 문지르면 넘어가고, 네 방향과 가운데는 진짜 버튼이다.
import { h } from './dom.js';

const STEP = 17;   // 한 칸 넘기는 데 필요한 각도

export function wheel({ onStep, onMenu, onOpen, onPlay }) {
  let turned = false;
  const btn = (cls, label, text, fn) => h('button', { type: 'button', class: cls, 'aria-label': label, onclick: () => { if (!turned) fn(); } }, text);
  const play = btn('w-play', '자동으로 넘기기', '▶❙❙', onPlay);
  const el = h('div', { class: 'wheel', role: 'group', 'aria-label': '넘기기 조작' },
    btn('w-menu', '분류 고르기', 'MENU', onMenu), btn('w-prev', '이전 도구', '❙◀◀', () => onStep(-1)),
    btn('w-next', '다음 도구', '▶▶❙', () => onStep(1)), play, btn('w-ok', '자세히 보기', '', onOpen));
  let last = null, sum = 0, time = 0;
  const angle = e => { const b = el.getBoundingClientRect(); return Math.atan2(e.clientY - b.top - b.height / 2, e.clientX - b.left - b.width / 2) * 180 / Math.PI; };
  el.addEventListener('pointerdown', e => { turned = false; if (!e.target.closest('.w-ok')) { last = angle(e); sum = 0; time = e.timeStamp; } });
  addEventListener('pointermove', e => {
    if (last === null || !el.isConnected) return;
    const now = angle(e);
    let d = now - last;
    if (d > 180) d -= 360; else if (d < -180) d += 360;
    const speed = Math.abs(d) / Math.max(1, e.timeStamp - time);     // 도/ms
    last = now; time = e.timeStamp; sum += d;
    if (Math.abs(sum) >= STEP) {
      turned = true;
      onStep(Math.trunc(sum / STEP) * (speed > .9 ? 4 : speed > .5 ? 2 : 1));   // 빨리 돌리면 더 많이 넘긴다
      sum %= STEP;
    }
  });
  const stop = () => { last = null; };
  addEventListener('pointerup', stop);
  addEventListener('pointercancel', stop);
  el.setPlaying = on => { play.setAttribute('aria-pressed', on); play.setAttribute('aria-label', on ? '자동 넘기기 멈추기' : '자동으로 넘기기'); };
  return el;
}
