/**
 * 깃허브에 새로 배포한 웹앱을 '웹앱_목록' 탭에 자동으로 넣는다.
 * - 홈페이지가 목록을 읽을 때 30분에 한 번만 확인한다(별도 트리거와 추가 권한이 필요 없다).
 * - 처음 실행할 때 이미 있던 저장소는 '본 것'으로만 적어 두고 넣지 않는다.
 * - 한 번 넣은 저장소는 다시 넣지 않는다. 시트에서 지우거나 N 으로 바꿔도 그대로 유지된다.
 * - 저장소 설명을 "이름 - 설명" 으로 적으면 그대로 나뉘어 들어간다. 설명이 없으면 페이지 제목을 쓴다.
 * - 저장소 토픽에 no-home 을 달면 넣지 않는다.
 */
const HUB = { USER: 'semyo0513', EVERY_SECONDS: 1800, NEW_CATEGORY: '새로 만든 앱', SKIP_TOPIC: 'no-home', SEEN: 'GITHUB_SEEN' };

function hubSync_() {
  const cache = CacheService.getScriptCache();
  if (cache.get('hub_checked')) return;
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;
  try {
    if (cache.get('hub_checked')) return;
    cache.put('hub_checked', '1', HUB.EVERY_SECONDS);
    const res = UrlFetchApp.fetch('https://api.github.com/users/' + HUB.USER + '/repos?per_page=100&sort=pushed',
      { muteHttpExceptions: true, headers: { Accept: 'application/vnd.github+json' } });
    if (res.getResponseCode() !== 200) {
      console.warn('깃허브 조회 실패', res.getResponseCode());
      cache.put('hub_checked', '1', 300);          // 5분 뒤 다시 확인한다
      return;
    }
    const live = JSON.parse(res.getContentText()).filter(function (r) { return r.has_pages && !r.private && !r.fork; });
    const props = PropertiesService.getScriptProperties();
    const saved = props.getProperty(HUB.SEEN);
    const seen = saved ? saved.split(',') : [];
    const fresh = live.filter(function (r) { return seen.indexOf(String(r.id)) < 0; });
    if (saved && fresh.length) hubAdd_(fresh.filter(function (r) { return (r.topics || []).indexOf(HUB.SKIP_TOPIC) < 0; }));
    if (fresh.length) props.setProperty(HUB.SEEN, seen.concat(fresh.map(function (r) { return String(r.id); })).join(','));
  } catch (err) {
    console.error('hubSync_', err);                // 실패해도 홈페이지 목록은 그대로 나간다
  } finally { lock.releaseLock(); }
}

/** 지금까지 확인한 저장소 수. 0 이면 아직 깃허브를 한 번도 읽지 못한 것이다. */
function hubCount_() {
  const saved = PropertiesService.getScriptProperties().getProperty(HUB.SEEN);
  return saved ? saved.split(',').length : 0;
}

function hubAdd_(repos) {
  const sheet = SpreadsheetApp.openById(HOME.SHEET_ID).getSheetByName(HOME.TABS.apps.name);
  if (!sheet || !repos.length) return;
  const rows = sheet.getRange(1, 1, sheet.getLastRow(), sheet.getLastColumn()).getValues();
  const head = rows[0].map(function (h) { return String(h).trim(); });
  const same = function (u) { return String(u).toLowerCase().replace(/\/+$/, ''); };
  const have = rows.slice(1).map(function (r) { return same(r[head.indexOf('링크')]); });
  repos.forEach(function (repo) {
    const link = 'https://' + HUB.USER + '.github.io/' + repo.name + '/';
    if (have.indexOf(same(link)) >= 0) return;     // 손으로 먼저 넣은 앱
    const info = hubName_(repo, link);
    const row = { '공개': 'Y', '이름': info.name, '분류': HUB.NEW_CATEGORY, '설명': info.desc, '링크': link };
    sheet.appendRow(head.map(function (h) { const v = row[h] || ''; return /^[=+\-@]/.test(v) ? "'" + v : v; }));
  });
  SpreadsheetApp.flush();
}

function hubName_(repo, link) {
  const text = String(repo.description || '').trim();
  const cut = text.match(/^(.{1,30}?)\s+[-–—:|]\s+(.+)$/);
  if (cut) return { name: cut[1], desc: cut[2] };
  let title = '';
  try {
    const page = UrlFetchApp.fetch(link, { muteHttpExceptions: true });
    const m = page.getResponseCode() === 200 && page.getContentText().match(/<title[^>]*>([^<]*)<\/title>/i);
    if (m) title = m[1].replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim().slice(0, 40);
  } catch (err) { /* 페이지가 아직 준비되지 않았으면 저장소 이름을 쓴다 */ }
  return { name: title || repo.name, desc: text };
}
