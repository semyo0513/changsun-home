/** 요소 만들기. 문자열은 언제나 글자로만 들어간다(innerHTML 을 쓰지 않는다). */
export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style') for (const [p, x] of Object.entries(v)) el.style.setProperty(p, x);
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat().filter(x => x !== null && x !== undefined && x !== false));
  return el;
}

/** http(s) 주소만 통과시킨다. */
export function safeUrl(s) {
  try { const u = new URL(s); return /^https?:$/.test(u.protocol) ? u.href : ''; } catch { return ''; }
}
export const firstUrl = s => safeUrl((String(s).match(/https?:\/\/[^\s,()]+/) || [''])[0]);
export const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
