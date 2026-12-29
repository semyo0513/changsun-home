// Api.gs 를 Apps Script 모의 환경에서 검사한다: node test/api.test.js
const fs = require('fs'), path = require('path'), vm = require('vm'), zlib = require('zlib'), assert = require('assert');
const mk = rows => ({ rows,
  getLastRow() { return rows.length; }, getLastColumn() { return rows[0].length; },
  getRange(r, c, h = 1, w = 1) { return {
    getValues: () => rows.slice(r - 1, r - 1 + h).map(x => x.slice(c - 1, c - 1 + w)),
    setValue: v => { rows[r - 1][c - 1] = v; } }; },
  appendRow(r) { rows.push(r.map(v => typeof v === 'string' && v[0] === "'" ? v.slice(1) : v)); } });
const sheets = {
  '에듀테크 목록': mk([['분류', '도구명', '설명', '사용 예시', '사용 방법', '링크', '적용 가능 교과', '강점', '유의사항', '참고 링크'],
    ['코딩 ', ' 엔트리 ', '설명', '', '', 'https://playentry.org', '정보', '', '', ''], ['', '', '', '', '', '', '', '', '', ''],
    ['x', '=수식', '', '', '', '', '', '', '', '']]),
  '웹앱_목록': mk([['공개', '이름', '분류', '설명', '링크', '이미지'], ['Y', '앱A', '수업', 'd', 'https://a', ''], ['N', '비공개앱', '수업', 'd', 'https://b', '']]),
  '자료실': mk([['공개', '등록일', '분류', '제목', '설명', '링크', '형식'], ['y', new Date('2026-12-01T00:00:00+09:00'), '교안', '자료A', '', 'https://c', '웹']]) };
const store = {}; let locked = false, reads = 0;
const blob = b => ({ getBytes: () => b, getDataAsString: () => b.toString('utf8') });
const ctx = { console: { ...console, error() {}, warn: console.warn }, 
  SpreadsheetApp: { openById: () => { reads++; return { getSheetByName: n => sheets[n] || null, insertSheet: n => (sheets[n] = mk([])) }; }, flush() {} },
  CacheService: { getScriptCache: () => ({ get: k => store[k] ?? null, putAll: o => { for (const k in o) assert(o[k].length <= 100000); Object.assign(store, o); } }) },
  LockService: { getScriptLock: () => ({ tryLock: () => !locked, releaseLock() {} }) },
  Utilities: { formatDate: d => new Date(+d + 9 * 36e5).toISOString().slice(0, 10), gzip: b => blob(zlib.gzipSync(b.getBytes())), ungzip: b => blob(zlib.gunzipSync(b.getBytes())),
    newBlob: d => blob(Buffer.from(d)), base64Encode: b => Buffer.from(b).toString('base64'), base64Decode: s => Buffer.from(s, 'base64') },
  ContentService: { MimeType: { JSON: 'json' }, createTextOutput: t => ({ t, setMimeType() { return this; } }) } };
vm.createContext(ctx);
// instanceof Date 가 모의 환경에서도 통하게 한다
ctx.Date = Date;
vm.runInContext(fs.readFileSync(path.join(__dirname, '../gas/Api.gs'), 'utf8'), ctx);
const get = a => JSON.parse(ctx.homeApiGet_({ parameter: { action: a } }).t);
const post = o => JSON.parse(ctx.doPost({ postData: { contents: typeof o === 'string' ? o : JSON.stringify(o) } }).t);
let n = 0; const ok = (name, v) => { assert(v, name); n++; };
ok('ping', get('ping').ok);
ok('모르는 action 거절', !get('drop').ok);
const d = get('all').data;
ok('빈 행 제외', d.tools.length === 2); ok('공백 정리', d.tools[0].name === '엔트리' && d.tools[0].category === '코딩');
ok('비공개 제외', d.apps.length === 1); ok('날짜 문자열', d.library[0].date === '2026-12-01');
const before = reads; ok('캐시 결과 동일', JSON.stringify(get('all').data) === JSON.stringify(d)); ok('캐시 사용', reads === before);
ok('기록', post({ action: 'log', kind: 'tool', target: '엔트리' }).ok && post({ action: 'log', kind: 'tool', target: '엔트리' }).ok);
const L = sheets['접속_로그'].rows; ok('같은 날 누적', L.length === 2 && L[1][3] === 2);
ok('수식 이름도 누적', post({ action: 'log', kind: 'tool', target: '=수식' }).ok && post({ action: 'log', kind: 'tool', target: '=수식' }).ok && L.length === 3 && L[2][3] === 2);
ok('비공개 앱 기록 거절', !post({ action: 'log', kind: 'app', target: '비공개앱' }).ok);
ok('모르는 대상 거절', !post({ action: 'log', kind: 'page', target: 'zzz' }).ok && !post({ action: 'log', kind: 'constructor', target: 'x' }).ok);
ok('깨진 본문', !post('{').ok); ok('긴 본문', !post('x'.repeat(2000)).ok);
locked = true; ok('잠금 실패', !post({ action: 'log', kind: 'page', target: 'home' }).ok);
console.log(n + '건 통과');
