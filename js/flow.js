// 커버플로우. 화면 근처 커버만 만들어 수백 개여도 가볍다.
import { h, reduced } from './dom.js';

const REACH = 8;          // 양옆으로 그릴 커버 수
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export class Flow {
  /** render(item) 은 표지 요소, onChange(i) 는 가운데가 바뀔 때, onOpen(i) 는 가운데 커버를 눌렀을 때 */
  constructor(root, { items, render, onChange = () => {}, onOpen = () => {} }) {
    Object.assign(this, { root, render, onChange, onOpen });
    this.rail = h('div', { class: 'rail', 'aria-hidden': 'true' });
    root.append(this.rail);
    this.live = new Map();
    this.pos = this.target = 0;
    this.current = -1;
    this.tick = this.tick.bind(this);
    this.bindDrag();
    this.resize = new ResizeObserver(() => this.measure());
    this.resize.observe(root);
    this.setItems(items, 0);
  }

  measure() { this.size = this.rail.offsetHeight || 260; this.draw(); }

  setItems(items, index = 0) {
    this.items = items;
    this.live.forEach(el => el.remove());
    this.live.clear();
    this.current = -1;
    this.pos = this.target = clamp(index, 0, Math.max(0, items.length - 1));
    this.measure();
  }

  go(index) {
    this.target = clamp(Math.round(index), 0, Math.max(0, this.items.length - 1));
    // 멀리 뛸 때는 가까운 곳까지 건너뛴 뒤 미끄러져 도착한다
    if (Math.abs(this.target - this.pos) > 14) this.pos = this.target - 14 * Math.sign(this.target - this.pos);
    if (reduced()) { this.pos = this.target; this.draw(); } else this.start();
  }
  step(n) { this.go(this.target + n); }

  start() { if (!this.raf) { this.last = performance.now(); this.raf = requestAnimationFrame(this.tick); } }
  tick(now) {
    const dt = Math.min(.05, Math.max(0, (now - this.last) / 1000));   // 첫 프레임은 시각이 거꾸로 올 수 있다
    this.last = now;
    const gap = this.target - this.pos;
    this.pos = Math.abs(gap) < .002 ? this.target : this.pos + gap * (1 - Math.exp(-dt * 9));
    this.draw();
    this.raf = this.pos === this.target || this.dragging ? 0 : requestAnimationFrame(this.tick);
  }

  draw() {
    const S = this.size, mid = Math.round(this.pos), n = this.items.length;
    if (!S) return;
    for (const [i, el] of this.live) if (Math.abs(i - mid) > REACH) { el.remove(); this.live.delete(i); }
    for (let i = Math.max(0, mid - REACH); i <= Math.min(n - 1, mid + REACH); i++) {
      let el = this.live.get(i);
      if (!el) {
        const art = this.render(this.items[i]);
        el = h('div', { class: 'cover' }, art, h('div', { class: 'mirror' }, art.cloneNode(true)));
        el.dataset.i = i;
        this.rail.append(el);
        this.live.set(i, el);
      }
      const d = i - this.pos, near = clamp(d, -1, 1), far = d - near;
      const x = near * S * .74 + far * S * .3;
      el.style.transform = `perspective(${S * 3.2}px) translate3d(${x}px,0,${-Math.abs(near) * S * .55}px) rotateY(${-near * 62}deg)`;
      el.style.zIndex = 100 - Math.round(Math.abs(d) * 10);
      el.style.opacity = clamp(REACH - Math.abs(d), 0, 1);
    }
    if (n && mid !== this.current) { this.current = mid; this.onChange(mid); }
  }

  bindDrag() {
    const el = this.rail;
    let from = null;
    el.addEventListener('pointerdown', e => {
      if (e.button) return;
      from = { x: e.clientX, y: e.clientY, pos: this.pos, moved: false, hit: e.target.closest('.cover') };
      from.trail = [[e.timeStamp, e.clientX]];
    });
    el.addEventListener('pointermove', e => {
      if (!from) return;
      const dx = e.clientX - from.x;
      if (!from.moved && Math.abs(dx) > 7) { from.moved = this.dragging = true; el.setPointerCapture(e.pointerId); el.classList.add('grab'); }
      if (!from.moved) return;
      from.trail.push([e.timeStamp, e.clientX]);
      if (from.trail.length > 6) from.trail.shift();
      this.pos = this.target = clamp(from.pos - dx / (this.size * .38), -.4, this.items.length - .6);
      this.draw();
    });
    const end = e => {
      if (!from) return;
      const f = from; from = null; this.dragging = false; el.classList.remove('grab');
      if (f.moved) {
        const [t, x] = f.trail[0];
        const speed = (e.clientX - x) / Math.max(16, e.timeStamp - t);   // px/ms
        this.go(this.pos - speed * 260 / (this.size * .38));
      } else if (e.type === 'pointerup' && f.hit) {
        const i = Number(f.hit.dataset.i);
        i === Math.round(this.target) ? this.onOpen(i) : this.go(i);
      }
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    // 트랙패드 가로 밀기. 세로 스크롤은 페이지에 그대로 둔다.
    let sum = 0;
    el.addEventListener('wheel', e => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      e.preventDefault();
      sum += e.deltaX;
      if (Math.abs(sum) > 40) { this.step(Math.trunc(sum / 40)); sum %= 40; }
    }, { passive: false });
  }

  destroy() { cancelAnimationFrame(this.raf); this.resize.disconnect(); }
}
