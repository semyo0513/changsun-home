/**
 * 창순기획 홈페이지용 데이터 API
 * - 기존 웹앱 코드(Code.gs)는 그대로 두고 이 파일만 추가한다.
 * - Code.gs 의 doGet 첫 줄에서 action 이 있을 때 homeApiGet_(e) 로 넘긴다.
 * - 읽기 전용이다. 자료 추가·수정은 구글 시트에서 직접 한다.
 *
 *   GET  ?action=ping   연결 확인
 *   GET  ?action=all    도구·웹앱·자료실 전체
 *   POST {"action":"lesson", ...}   AI 지도안 (Lesson.gs)
 *   POST {"action":"log","kind":"tool","target":"캔바"}   하루 단위 횟수 누적
 */
const HOME = {
  SHEET_ID: '1yjOeWE7x0BTq-p72RE5_FhBPpmjamFl0ntBvGAKYPF0',
  CACHE_KEY: 'home_all_v1',
  CACHE_SECONDS: 300,        // 시트를 고치면 늦어도 5분 뒤 반영된다
  CACHE_CHUNK: 90000,        // CacheService 는 키 하나에 100KB 까지
  LOG_SCAN_ROWS: 1000,       // 오늘 기록을 찾을 때 뒤에서부터 읽을 행 수
  LOG_HEADERS: ['날짜', '구분', '대상', '횟수'],
  PAGES: ['home', 'market', 'lesson', 'apps', 'library'],
  TABS: {
    tools: { name: '에듀테크 목록', required: '도구명', open: false,
      cols: { category: '분류', name: '도구명', desc: '설명', example: '사용 예시', how: '사용 방법',
              link: '링크', subjects: '적용 가능 교과', pros: '강점', cons: '유의사항', ref: '참고 링크' } },
    apps: { name: '웹앱_목록', required: '이름', open: true,
      cols: { name: '이름', category: '분류', desc: '설명', link: '링크', image: '이미지' } },
    library: { name: '자료실', required: '제목', open: true,
      cols: { date: '등록일', category: '분류', name: '제목', desc: '설명', link: '링크', format: '형식' } }
  },
  LOG_TAB: '접속_로그'
};

function homeApiGet_(e) {
  try {
    const action = String((e && e.parameter && e.parameter.action) || '');
    if (action === 'ping') return homeJson_({ ok: true, app: 'changsun-home', version: 2, hub: hubCount_() });
    if (action === 'all') return homeJson_({ ok: true, data: homeLoad_() });
    return homeJson_({ ok: false, error: '알 수 없는 요청입니다.' });
  } catch (err) {
    console.error('homeApiGet_', err);   // 내부 정보는 응답에 담지 않는다
    return homeJson_({ ok: false, error: '시트를 읽지 못했습니다. 잠시 뒤 다시 시도하세요.' });
  }
}

function doPost(e) {
  try {
    const raw = (e && e.postData && e.postData.contents) || '';
    if (raw.length > 5000) return homeJson_({ ok: false, error: '요청이 너무 깁니다.' });
    const req = JSON.parse(raw);
    if (req && req.action === 'log') return homeJson_(homeLog_(req));
    if (req && req.action === 'lesson') return homeJson_(lessonCreate_(req));   // Lesson.gs
    return homeJson_({ ok: false, error: '알 수 없는 요청입니다.' });
  } catch (err) {
    console.error('doPost', err);
    return homeJson_({ ok: false, error: '요청을 처리하지 못했습니다.' });
  }
}

/** 세 탭을 한 번에 읽고 압축해 캐시한다. */
function homeLoad_() {
  const cached = homeCacheGet_();
  if (cached) return cached;
  hubSync_();                              // GitHub.gs: 새로 배포한 웹앱을 목록에 넣는다
  const ss = SpreadsheetApp.openById(HOME.SHEET_ID);
  const data = {};
  Object.keys(HOME.TABS).forEach(function (key) { data[key] = homeReadTab_(ss, HOME.TABS[key]); });
  homeCachePut_(data);
  return data;
}

function homeReadTab_(ss, tab) {
  const sheet = ss.getSheetByName(tab.name);
  if (!sheet || sheet.getLastRow() < 2) return [];
  const values = sheet.getRange(1, 1, sheet.getLastRow(), sheet.getLastColumn()).getValues();
  const head = values[0].map(function (h) { return String(h).trim(); });
  const openAt = head.indexOf('공개');
  const nameAt = head.indexOf(tab.required);
  if (nameAt < 0) return [];
  const keys = Object.keys(tab.cols);
  return values.slice(1).filter(function (row) {
    if (!homeText_(row[nameAt])) return false;
    // '공개' 열이 있는 탭은 Y 인 행만 내보낸다
    return !tab.open || (openAt >= 0 && homeText_(row[openAt]).toUpperCase() === 'Y');
  }).map(function (row) {
    const item = {};
    keys.forEach(function (k) {
      const at = head.indexOf(tab.cols[k]);
      item[k] = at < 0 ? '' : homeText_(row[at]);
    });
    return item;
  });
}

function homeText_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, 'Asia/Seoul', 'yyyy-MM-dd');
  return v === null || v === undefined ? '' : String(v).trim();
}

/** 날짜·구분·대상별 횟수만 센다. 접속자 정보는 받지도 남기지도 않는다. */
function homeLog_(req) {
  const kind = String(req.kind || '');
  const target = String(req.target || '');
  let known = false;                       // 목록에 있는 이름만 받아 시트가 불어나지 않게 한다
  if (kind === 'page') known = HOME.PAGES.indexOf(target) >= 0;
  else if (kind === 'tool' || kind === 'app' || kind === 'library') {
    const list = homeLoad_()[{ tool: 'tools', app: 'apps', library: 'library' }[kind]];
    known = list.some(function (x) { return x.name === target; });
  }
  if (!known) return { ok: false, error: '기록할 수 없는 대상입니다.' };

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return { ok: false, error: '요청이 몰려 기록하지 못했습니다.' };
  try {
    const ss = SpreadsheetApp.openById(HOME.SHEET_ID);
    let sheet = ss.getSheetByName(HOME.LOG_TAB);
    if (!sheet) { sheet = ss.insertSheet(HOME.LOG_TAB); sheet.appendRow(HOME.LOG_HEADERS); }
    const today = Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd');
    const safe = /^[=+\-@]/.test(target) ? "'" + target : target;   // 수식 주입 방지
    const last = sheet.getLastRow();
    const start = Math.max(2, last - HOME.LOG_SCAN_ROWS + 1);
    const rows = last >= 2 ? sheet.getRange(start, 1, last - start + 1, 4).getValues() : [];
    for (let i = rows.length - 1; i >= 0; i--) {
      if (homeText_(rows[i][0]) === today && rows[i][1] === kind && String(rows[i][2]) === target) {
        sheet.getRange(start + i, 4).setValue(Number(rows[i][3]) + 1);
        return { ok: true };
      }
    }
    sheet.appendRow([today, kind, safe, 1]);
    return { ok: true };
  } finally {
    SpreadsheetApp.flush();
    lock.releaseLock();
  }
}

function homeCachePut_(data) {
  try {
    const zip = Utilities.gzip(Utilities.newBlob(JSON.stringify(data), 'application/json'));
    const text = Utilities.base64Encode(zip.getBytes());
    const parts = {};
    let n = 0;
    for (let i = 0; i < text.length; i += HOME.CACHE_CHUNK) {
      parts[HOME.CACHE_KEY + '_' + n++] = text.substr(i, HOME.CACHE_CHUNK);
    }
    parts[HOME.CACHE_KEY] = String(n);
    CacheService.getScriptCache().putAll(parts, HOME.CACHE_SECONDS);
  } catch (err) { console.warn('캐시 저장 실패', err); }   // 캐시는 없어도 동작한다
}

function homeCacheGet_() {
  try {
    const cache = CacheService.getScriptCache();
    const n = Number(cache.get(HOME.CACHE_KEY));
    if (!n) return null;
    let text = '';
    for (let i = 0; i < n; i++) {
      const part = cache.get(HOME.CACHE_KEY + '_' + i);
      if (!part) return null;
      text += part;
    }
    const blob = Utilities.newBlob(Utilities.base64Decode(text), 'application/x-gzip');
    return JSON.parse(Utilities.ungzip(blob).getDataAsString('UTF-8'));
  } catch (err) { return null; }
}

function homeJson_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
