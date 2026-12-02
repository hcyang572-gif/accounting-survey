/*
 * 설문 사이트 설정 — 이 파일만 고치면 된다 (README.md ① 참고).
 *
 * APPS_SCRIPT_URL: 구글 Apps Script 웹 앱 주소 (https://script.google.com/macros/s/…/exec)
 *   비어 있으면 응답 페이지에 "설정 필요" 안내가 나오고 제출되지 않는다.
 *
 * 카카오톡 미리보기용 공개 주소(og:url, og:image)는 크롤러가 이 파일을 읽지 않으므로
 * index.html 머리말의 https://YOUR-ID.github.io/YOUR-REPO/ 부분을 직접 바꾼다.
 */
window.SURVEY_CONFIG = {
  APPS_SCRIPT_URL: '',
  // 응답 마감 안내 문구(선택). 예: '2026. 12. 19.(금)까지'
  DEADLINE_TEXT: ''
};
