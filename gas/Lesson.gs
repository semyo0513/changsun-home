/**
 * AI 지도안 만들기
 * - 키는 코드에 적지 않는다. 프로젝트 설정 → 스크립트 속성 → GEMINI_API_KEY
 * - 누구나 부를 수 있는 주소이므로 하루 한도를 둔다. 스크립트 속성 LESSON_DAILY_LIMIT 로 바꿀 수 있다.
 * - 실패하면 실패라고 답한다. 샘플 지도안을 대신 내보내지 않는다.
 */
const LESSON = {
  MODELS: ['gemini-helium', 'gemini-helium', 'gemini-3.8-flash'],   // 앞에서부터 시도하고, 붐비면 다음으로 넘어간다
  DAILY_LIMIT: 100,
  CACHE_SECONDS: 21600,
  MINUTES: { '초등학교': 40, '중학교': 45, '고등학교': 50 },
  GRADES: { '초등학교': 6, '중학교': 3, '고등학교': 3 },
  SUBJECTS: ['국어', '수학', '영어', '사회', '역사', '과학', '도덕', '실과', '기술·가정', '정보', '체육', '음악', '미술', '한문', '제2외국어', '진로', '창체', '융합']
};

function lessonCreate_(req) {
  const input = lessonInput_(req);
  if (input.error) return { ok: false, error: input.error };

  const cache = CacheService.getScriptCache();
  const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, JSON.stringify(input), Utilities.Charset.UTF_8);
  const cacheKey = 'lesson_' + Utilities.base64EncodeWebSafe(digest);
  const hit = req.fresh === true ? null : cache.get(cacheKey);
  if (hit) return JSON.parse(hit);

  const key = PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY');
  if (!key) return { ok: false, error: '아직 AI 키가 등록되지 않았습니다. 관리자에게 알려 주세요.' };
  if (!lessonTake_()) return { ok: false, error: '오늘 만들 수 있는 지도안 수를 모두 썼습니다. 내일 다시 이용하세요.' };

  const tools = homeLoad_().tools;
  const result = lessonAsk_(key, lessonPrompt_(input, tools), req.backup === true);
  if (!result.ok) return result;
  const names = {};
  tools.forEach(function (t) { names[t.name] = true; });
  // 추천 도구는 마켓맵에 실제로 있는 것만 남긴다
  result.plan.alternatives = result.plan.alternatives.filter(function (a) { return names[a.name] && input.tools.indexOf(a.name) < 0; }).slice(0, 4);
  result.input = input;
  result.minutes = LESSON.MINUTES[input.level];
  try { cache.put(cacheKey, JSON.stringify(result), LESSON.CACHE_SECONDS); } catch (err) { console.warn('지도안 캐시 실패', err); }
  return result;
}

function lessonInput_(req) {
  const text = function (v) { return typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : ''; };
  const x = { achievement: text(req.achievement), subject: text(req.subject), level: text(req.level), grade: Number(req.grade), tools: text(req.tools) };
  if (x.achievement.length < 10 || x.achievement.length > 600) return { error: '성취기준을 10자 이상 600자 이하로 적어 주세요.' };
  if (LESSON.SUBJECTS.indexOf(x.subject) < 0) return { error: '교과를 골라 주세요.' };
  if (!Object.prototype.hasOwnProperty.call(LESSON.GRADES, x.level)) return { error: '학교급을 골라 주세요.' };
  if (!(x.grade >= 1 && x.grade <= LESSON.GRADES[x.level] && x.grade % 1 === 0)) return { error: '학년을 골라 주세요.' };
  if (!x.tools || x.tools.length > 200) return { error: '활용할 도구를 200자 이내로 적어 주세요.' };
  return x;
}

/** 오늘 남은 횟수를 하나 쓴다. */
function lessonTake_() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return false;
  try {
    const p = PropertiesService.getScriptProperties();
    const today = Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd');
    const saved = (p.getProperty('LESSON_COUNT') || '').split('|');
    const used = saved[0] === today ? Number(saved[1]) : 0;
    const limit = Number(p.getProperty('LESSON_DAILY_LIMIT')) || LESSON.DAILY_LIMIT;
    if (used >= limit) return false;
    p.setProperty('LESSON_COUNT', today + '|' + (used + 1));
    return true;
  } finally { lock.releaseLock(); }
}

function lessonPrompt_(x, tools) {
  const picked = tools.filter(function (t) { return x.tools.indexOf(t.name) >= 0; }).slice(0, 5).map(function (t) {
    return '- ' + t.name + ': ' + t.desc + ' / 사용 방법: ' + t.how + ' / 유의사항: ' + t.cons;
  });
  return [
    '당신은 한국의 ' + x.level + ' ' + x.subject + ' 수업을 설계하는 교사입니다. 아래 조건으로 ' + LESSON.MINUTES[x.level] + '분 한 차시 교수학습지도안을 간결한 한국어로 작성하세요.',
    '교과: ' + x.subject, '학급: ' + x.level + ' ' + x.grade + '학년', '성취기준: ' + x.achievement, '활용 도구: ' + x.tools,
    picked.length ? '활용 도구 정보:\n' + picked.join('\n') : '',
    '작성 규칙:',
    '- goal: 성취기준을 이 수업에 맞게 다시 쓴 교사 수준 성취기준 한 문장.',
    '- flow: 도입, 전개, 정리 순서. 전개는 활동별로 나누어도 된다. minutes 의 합은 정확히 ' + LESSON.MINUTES[x.level] + '. teacher 와 student 는 실제로 하는 말과 행동을 구체적으로 쓴다.',
    '- toolUse: 활용 도구마다 교사가 준비할 것과 수업 중 쓰는 순서. 확실하지 않은 메뉴 이름이나 기능은 지어내지 않는다.',
    '- cautions: 이 수업에서 도구를 쓸 때 주의할 점. 이용 연령과 개인정보를 포함한다.',
    '- alternatives: 같은 성취기준에 쓸 수 있는 다른 도구 3개를 아래 목록에서만, 이름을 똑같이 적어 고른다.',
    '도구 목록: ' + tools.map(function (t) { return t.name; }).join(' | ')
  ].filter(Boolean).join('\n');
}

function lessonSchema_() {
  const S = { type: 'STRING' };
  const list = function (props) { return { type: 'ARRAY', items: { type: 'OBJECT', properties: props, required: Object.keys(props) } }; };
  const props = {
    title: S, goal: S,
    flow: list({ stage: S, minutes: { type: 'INTEGER' }, teacher: S, student: S }),
    toolUse: list({ tool: S, steps: { type: 'ARRAY', items: S } }),
    cautions: { type: 'ARRAY', items: S },
    alternatives: list({ name: S, why: S })
  };
  return { type: 'OBJECT', properties: props, required: Object.keys(props) };
}

function lessonAsk_(key, prompt, backup) {
  // 화면이 오래 기다리다 다시 부를 때(backup)는 안정 모델부터 쓴다
  const models = backup ? LESSON.MODELS.slice().reverse() : LESSON.MODELS;
  const options = {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true, headers: { 'x-goog-api-key': key },
    payload: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: 'application/json', responseSchema: lessonSchema_(), thinkingConfig: { thinkingLevel: 'low' } }
    })
  };
  let error = 'AI가 응답하지 않습니다. 잠시 뒤 다시 시도하세요.';
  for (let i = 0; i < models.length; i++) {
    if (i) Utilities.sleep(1500);
    let code = 0, body = '';
    try {
      const res = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models/' + models[i] + ':generateContent', options);
      code = res.getResponseCode(); body = res.getContentText();
    } catch (err) { console.warn('AI 연결 실패', models[i]); continue; }
    if (code === 200) {
      const plan = lessonParse_(body);
      if (plan) return { ok: true, plan: plan, model: models[i] };
      error = 'AI가 지도안을 끝까지 쓰지 못했습니다. 다시 시도하세요.';
      continue;
    }
    console.warn('AI 오류', models[i], code, body.slice(0, 300));
    if (code === 400 || code === 401 || code === 403) return { ok: false, error: 'AI 설정에 문제가 있습니다. 관리자에게 알려 주세요.' };
    error = code === 429 ? 'AI 사용량이 한도에 닿았습니다. 잠시 뒤 다시 시도하세요.' : '지금 AI 이용자가 많습니다. 잠시 뒤 다시 시도하세요.';
  }
  return { ok: false, error: error };
}

function lessonParse_(body) {
  try {
    const c = JSON.parse(body).candidates[0];
    const p = JSON.parse(c.content.parts.filter(function (x) { return x.text && !x.thought; }).map(function (x) { return x.text; }).join(''));
    const lists = [p.flow, p.toolUse, p.cautions, p.alternatives];
    return p.goal && lists.every(Array.isArray) && p.flow.length ? p : null;
  } catch (err) { return null; }
}

/** 기존 구글 웹앱 화면(google.script.run)이 쓰는 글자 형태 */
function lessonText_(r) {
  const p = r.plan;
  return [p.title, '', '1. 교사 수준 성취기준', p.goal, '', '2. 수업 활동']
    .concat(p.flow.map(function (f) { return '□ ' + f.stage + ' (' + f.minutes + '분)\n- 교사: ' + f.teacher + '\n- 학생: ' + f.student; }))
    .concat(['', '3. 도구 활용 방법'], p.toolUse.map(function (t) { return '□ ' + t.tool + '\n- ' + t.steps.join('\n- '); }))
    .concat(['', '4. 유의사항'], p.cautions.map(function (c) { return '- ' + c; }))
    .concat(['', '5. 함께 쓸 만한 도구'], p.alternatives.map(function (a) { return '- ' + a.name + ': ' + a.why; })).join('\n');
}
