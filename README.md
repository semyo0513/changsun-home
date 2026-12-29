# 창순기획 홈페이지

에듀테크 마켓맵과 직접 만든 웹앱, 자료를 모은 홈페이지입니다.
화면은 GitHub Pages, 데이터는 구글 시트와 Apps Script가 맡습니다.

바로 가기: https://semyo0513.github.io/changsun-home/

## 내용 고치기

구글 시트만 고치면 됩니다. 늦어도 5분 뒤 홈페이지에 반영됩니다.

| 시트 탭 | 홈페이지 | 열 |
|---|---|---|
| 에듀테크 목록 | 마켓맵 | 분류, 도구명, 설명, 사용 예시, 사용 방법, 링크, 적용 가능 교과, 강점, 유의사항, 참고 링크 |
| 웹앱_목록 | 웹앱 | 공개(Y/N), 이름, 분류, 설명, 링크, 이미지 |
| 자료실 | 자료실 | 공개(Y/N), 등록일, 분류, 제목, 설명, 링크, 형식 |
| 접속_로그 | (보이지 않음) | 날짜, 구분, 대상, 횟수 |

- 시트에 적힌 순서대로 나옵니다. 홈에는 웹앱 위 4개, 자료 위 3개가 보입니다.
- 웹앱의 `이미지`는 비워도 됩니다. 비우면 표지를 자동으로 그립니다. 넣으려면 `images/` 폴더에 정사각형 그림을 올리고 `images/파일이름.webp`처럼 적거나 `https://` 주소를 적습니다.
- 접속 로그는 하루 단위 횟수만 셉니다. 접속자 정보는 받지 않습니다.

## 파일

| 파일 | 하는 일 |
|---|---|
| `js/config.js` | Apps Script 주소와 색. 바꿀 값은 여기에만 있습니다 |
| `js/flow.js`, `js/wheel.js` | 커버플로우와 클릭 휠 |
| `js/cover.js` | 표지 자동 그리기 |
| `js/market.js`, `js/main.js` | 마켓맵 화면, 나머지 화면 |
| `data/snapshot.json` | 시트 응답을 기다리거나 연결이 끊겼을 때 보여 줄 저장본 |
| `gas/Api.gs` | 기존 Apps Script 프로젝트에 추가한 데이터 API |

## Apps Script를 고쳤을 때

`배포 → 배포 관리 → "창순기획 홈페이지 데이터 API" → 연필 → 새 버전 → 배포` 순서로 누릅니다. 주소는 그대로입니다.
기존 `doGet` 첫 줄에는 아래 한 줄이 필요합니다.

```js
if (e && e.parameter && e.parameter.action) return homeApiGet_(e);
```

## 확인

```
node test/api.test.js
node test/serve.mjs          # http://127.0.0.1:8791
python test/ui.test.py       # Playwright와 크롬 필요
```

ⓒ 2026. 창순기획 Co. All rights reserved.
