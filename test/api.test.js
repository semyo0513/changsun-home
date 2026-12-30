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
const props = {}; let replies = [], calls = [];
ctx.PropertiesService = { getScriptProperties: () => ({ getProperty: k => props[k] ?? null, setProperty: (k, v) => { props[k] = v; } }) };
ctx.CacheService.getScriptCache = (g => () => ({ ...g(), put: (k, v) => { store[k] = v; } }))(ctx.CacheService.getScriptCache);
Object.assign(ctx.Utilities, { sleep() {}, DigestAlgorithm: {}, Charset: {}, computeDigest: (a, s) => Buffer.from(s), base64EncodeWebSafe: b => require('crypto').createHash('sha256').update(b).digest('hex') });
ctx.UrlFetchApp = { fetch: (u, o) => { calls.push({ u, o }); const [c, b] = replies.shift(); return { getResponseCode: () => c, getContentText: () => typeof b === 'string' ? b : JSON.stringify(b) }; } };
store.hub_checked = '1';   // 자동 등록은 아래에서 따로 검사한다
vm.createContext(ctx);
// instanceof Date 가 모의 환경에서도 통하게 한다
ctx.Date = Date;
for (const f of ['Api', 'Lesson', 'GitHub']) vm.runInContext(fs.readFileSync(path.join(__dirname, `../gas/${f}.gs`), 'utf8'), ctx);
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
ok('깨진 본문', !post('{').ok); ok('긴 본문', !post('x'.repeat(6000)).ok);
// ---- AI 지도안 ----
const ask = { action: 'lesson', achievement: '자료를 분석하여 표현할 수 있다.', subject: '정보', level: '중학교', grade: 2, tools: '엔트리' };
const plan = { title: 't', goal: 'g', flow: [{ stage: '도입', minutes: 45, teacher: 'a', student: 'b' }], toolUse: [], cautions: ['c'], alternatives: [{ name: '없는도구', why: '' }, { name: '=수식', why: 'w' }, { name: '엔트리', why: '' }] };
const good = [200, { candidates: [{ content: { parts: [{ text: '생각', thought: true }, { text: JSON.stringify(plan) }] } }] }];
ok('키 없으면 안내', /키가 등록/.test(post(ask).error)); props.GEMINI_API_KEY = 'SECRET';
for (const [k, v] of [['achievement', '짧다'], ['achievement', 'x'.repeat(601)], ['subject', '마법'], ['level', 'constructor'], ['grade', 4], ['grade', 1.5], ['tools', ''], ['tools', {}]]) ok('입력 거절 ' + k, !post({ ...ask, [k]: v }).ok);
ok('거절된 입력은 AI를 부르지 않음', calls.length === 0);
replies = [[503, 'busy'], good]; let L1 = post(ask);
ok('붐비면 다시 시도', L1.ok && calls.length === 2); ok('목록에 있는 추천만', L1.plan.alternatives.length === 1 && L1.plan.alternatives[0].name === '=수식');
ok('키는 헤더로만', calls[0].o.headers['x-goog-api-key'] === 'SECRET' && !calls[0].u.includes('SECRET') && !JSON.stringify(L1).includes('SECRET'));
ok('같은 요청은 캐시', post(ask).ok && calls.length === 2); replies = [good]; ok('다시 만들기는 새로 호출', post({ ...ask, fresh: true }).ok && calls.length === 3);
replies = [[503, ''], [503, ''], good]; L1 = post({ ...ask, grade: 1 }); ok('대체 모델', L1.ok && L1.model === 'gemini-3.8-flash');
replies = [good]; ok('늦을 때는 안정 모델부터', post({ ...ask, fresh: true, backup: true }).model === 'gemini-3.8-flash');
replies = [[503, ''], [429, ''], [503, '']]; ok('모두 실패하면 실패로 답함', !post({ ...ask, grade: 3 }).ok);
replies = [[403, 'SECRET detail']]; L1 = post({ ...ask, grade: 3 }); ok('권한 오류는 바로 중단, 내부 정보 숨김', !L1.ok && !/SECRET/.test(L1.error));
props.LESSON_DAILY_LIMIT = '5'; props.LESSON_COUNT = props.LESSON_COUNT.replace(/\|.*/, '|5'); ok('하루 한도', /오늘/.test(post({ ...ask, grade: 3 }).error));
props.LESSON_COUNT = '2000-01-01|5'; replies = [good]; ok('날이 바뀌면 초기화', post({ ...ask, grade: 3 }).ok);
ok('기존 화면용 글자', ctx.lessonText_({ plan }).includes('도입 (45분)'));
// ---- 깃허브 자동 등록 ----
const A = sheets['웹앱_목록'].rows, repo = (id, name, description, o = {}) => ({ id, name, description, has_pages: true, private: false, fork: false, topics: [], ...o });
const sync = list => { delete store.hub_checked; replies = list; ctx.hubSync_(); };
const old = [repo(1, 'old', '')];
sync([[200, old]]); ok('처음에는 넣지 않고 기억만', A.length === 3 && props.GITHUB_SEEN === '1');
sync([[200, [...old, repo(2, 'vote', '모두의 투표 - 바로 하는 투표'), repo(3, 'nopage', '', { has_pages: false }), repo(4, 'hide', '', { topics: ['no-home'] })]]]);
ok('이름과 설명을 나눠 등록', A.length === 4 && A[3].join('|') === 'Y|모두의 투표|새로 만든 앱|바로 하는 투표|https://semyo0513.github.io/vote/|');
A.pop(); sync([[200, [...old, repo(2, 'vote', '')]]]); ok('지운 앱은 다시 넣지 않음', A.length === 3);
sync([[200, [repo(3, 'nopage', '')]], [200, '<title>\n새 앱 &amp; 놀이</title>']]); ok('나중에 배포해도 등록, 제목 사용', A[3][1] === '새 앱 & 놀이');
A.push(['N', '손으로', '', '', 'https://semyo0513.github.io/Hand', '']); sync([[200, [repo(5, 'hand', 'x')]]]); ok('이미 있는 링크는 건너뜀', A.length === 5);
const was = props.GITHUB_SEEN; sync([[403, 'limit']]); ok('조회 실패해도 멈추지 않음', props.GITHUB_SEEN === was); calls.length = 0; ctx.hubSync_(); ok('간격 안에는 다시 묻지 않음', !calls.length);
locked = true; ok('잠금 실패', !post({ action: 'log', kind: 'page', target: 'home' }).ok);
console.log(n + '건 통과');
