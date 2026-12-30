// 바꿀 값은 이 파일에만 둔다.
export const CONFIG = {
  // 구글 앱스 스크립트 웹앱 주소. 새 배포를 만들면 여기만 바꾼다.
  GAS_URL: 'https://script.google.com/macros/s/AKfycbzDJZVU6ppYR01quL4DSn8bz1k_BUR5YwRjhZ8DM09r79MxGWS3SB3_QZ4QnhRJfgmf/exec',
  SNAPSHOT: 'data/snapshot.json',   // 시트 응답을 기다리는 동안 보여 줄 저장본
  STORE_KEY: 'changsun-home-v1',
  TIMEOUT_MS: 20000,
  LESSON_BACKUP_MS: 45000,          // 이만큼 기다려도 답이 없으면 안정 모델에도 함께 요청한다
  LESSON_TIMEOUT_MS: 150000,        // 지도안은 붐빌 때 1분 넘게 걸린다
  AUTOPLAY_MS: 2600,
  // 무대 색. 모두 검은 글자가 잘 읽히는 밝기다.
  COLORS: ['#FFCF33', '#5CC8F2', '#FF8FB8', '#A6D62B', '#FF9C45', '#B9A5FF', '#4FD3A8', '#FF8671', '#8FB8FF', '#E6B8F0']
};
