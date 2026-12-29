// 데이터 읽기: 저장본을 먼저 보여 주고, 시트에서 새로 받아 바뀌었으면 갈아 끼운다.
import { CONFIG } from './config.js';

const split = s => s.split(',').map(x => x.trim()).filter(Boolean);

function shape(raw) {
  const count = {};
  const tools = raw.tools.map(t => {
    const n = (count[t.name] = (count[t.name] || 0) + 1);
    const cats = split(t.category);
    return { ...t, id: n > 1 ? `${t.name}~${n}` : t.name, cats: cats.length ? cats : ['기타'] };
  });
  // 분류가 처음 나온 순서대로 모아, 넘길 때 무대 색이 분류 단위로 바뀌게 한다
  const cats = [...new Set(tools.flatMap(t => t.cats))];
  const ordered = cats.flatMap(c => tools.filter(t => t.cats[0] === c));
  return { tools: ordered, cats, apps: raw.apps, library: raw.library };
}

const valid = d => d && ['tools', 'apps', 'library'].every(k => Array.isArray(d[k])) && d.tools.length > 0;

function readStore() {
  try { const d = JSON.parse(localStorage.getItem(CONFIG.STORE_KEY)); return valid(d) ? d : null; } catch { return null; }
}

export async function loadFirst() {
  const raw = readStore() || await fetch(CONFIG.SNAPSHOT).then(r => r.json());
  return { raw, data: shape(raw) };
}

/** 바뀐 것이 없으면 null 을 돌려준다. */
export async function refresh(raw) {
  const res = await fetch(`${CONFIG.GAS_URL}?action=all`, { signal: AbortSignal.timeout(CONFIG.TIMEOUT_MS) });
  const body = await res.json();
  if (!body.ok || !valid(body.data)) throw new Error('bad response');
  try { localStorage.setItem(CONFIG.STORE_KEY, JSON.stringify(body.data)); } catch { /* 저장 공간이 없어도 동작한다 */ }
  return JSON.stringify(body.data) === JSON.stringify(raw) ? null : shape(body.data);
}

const sent = new Set();
/** 한 번 접속하는 동안 같은 대상은 한 번만 센다. 접속자 정보는 보내지 않는다. */
export function log(kind, target) {
  const key = kind + target;
  if (sent.has(key) || !location.hostname.endsWith('github.io')) return;
  sent.add(key);
  // Content-Type 을 지정하지 않아야 CORS 사전 요청이 생기지 않는다
  fetch(CONFIG.GAS_URL, { method: 'POST', body: JSON.stringify({ action: 'log', kind, target }), keepalive: true }).catch(() => {});
}
