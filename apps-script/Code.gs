/**
 * 회계과 업무 불편 설문 — 구글 Apps Script (구글 시트에 붙여 넣어 웹 앱으로 배포)
 *
 * doPost : 설문 응답 1건을 '응답' 시트 맨 끝에 한 행으로 추가한다.
 *          저장하는 것은 응답 번호·서버 시각·문항 응답뿐이다. IP·이메일·브라우저 정보는 받지도 저장하지도 않는다.
 *          정해진 열(화이트리스트)과 정해진 값만 저장하고, 글은 길이를 자른다.
 * doGet  : ?key=관리자키 가 스크립트 속성 ADMIN_KEY 와 같을 때만 집계용 원자료(JSON)를 돌려준다.
 *
 * 설정: 프로젝트 설정(톱니바퀴) > 스크립트 속성 > ADMIN_KEY = (길고 추측하기 어려운 문자열)
 * 배포: 배포 > 새 배포 > 유형 '웹 앱' > 실행: 나 / 액세스 권한: 모든 사용자
 */

var SHEET_NAME = '응답';
var SURVEY_VERSION = '2026-12-02';
var TEXT_MAX = 1000;
var OTHER_MAX = 60;
var BODY_MAX = 40000;

/** 응답 열 순서 — 응답 집계 양식(response-template.csv)과 같다. questions.js 와 반드시 일치. */
function surveyColumns_() {
  var cols = ['K1_contract', 'K1_expend', 'K1_revenue', 'K1_closing', 'K1_other', 'K2_career'];
  var areas = [
    ['C', 9], ['P', 8], ['I', 6], ['R', 5], ['H', 5]
  ];
  areas.forEach(function (a) {
    for (var i = 1; i <= a[1]; i++) {
      var id = a[0] + (i < 10 ? '0' : '') + i;
      ['sev', 'freq', 'time', 'err'].forEach(function (x) { cols.push(id + '_' + x); });
    }
    cols.push(a[0] + '99_text');
  });
  for (var f = 1; f <= 12; f++) cols.push('F' + (f < 10 ? '0' : '') + f);
  cols = cols.concat(['W1_accuracy', 'W1_input', 'W1_security', 'W1_duplicate', 'W1_learning', 'W1_liability', 'W1_other',
    'W2_text', 'Z1_text', 'Z2_text', 'Z3_text']);
  return cols;
}

/** 시트 머리글: resp_no + 응답 열(CSV 양식 순서) + 서버 기록 시각. */
function headerRow_() { return ['resp_no'].concat(surveyColumns_(), ['submitted_at']); }

/** 열별 허용 값. 맞지 않으면 빈칸으로 저장한다. */
function cleanValue_(col, v) {
  if (v === null || v === undefined) return '';
  v = String(v).trim();
  if (v === '') return '';
  var rules = [
    [/_sev$/, /^[1-5]$/], [/_freq$/, /^[DWMQYN]$/], [/_time$/, /^T[1-5]$/], [/_err$/, /^[012]$/],
    [/^F\d\d$/, /^[1-5]$/], [/^K2_career$/, /^[1-5]$/]
  ];
  for (var i = 0; i < rules.length; i++) {
    if (rules[i][0].test(col)) return rules[i][1].test(v) ? v : '';
  }
  if (/_text$/.test(col)) return safeText_(v, TEXT_MAX);
  if (/_other$/.test(col)) return safeText_(v, OTHER_MAX);
  if (/^(K1|W1)_/.test(col)) return v === '1' ? '1' : '';
  return '';
}

/** 글 정리: 제어문자 제거, 길이 제한, 수식 주입 방지(=,+,-,@ 로 시작하면 앞에 ' ). */
function safeText_(v, max) {
  v = v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').slice(0, max);
  if (/^[=+\-@\t\r]/.test(v)) v = "'" + v;
  return v;
}

function sheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
  if (sh.getLastRow() === 0) {
    var h = headerRow_();
    sh.getRange(1, 1, 1, h.length).setValues([h]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    var body = (e && e.postData && e.postData.contents) || '';
    if (!body || body.length > BODY_MAX) return json_({ ok: false, error: 'invalid' });
    var data = JSON.parse(body);
    var ans = (data && typeof data.answers === 'object' && data.answers) || {};
    var cols = surveyColumns_();
    var row = [];
    var filled = 0;
    cols.forEach(function (c) {
      var v = Object.prototype.hasOwnProperty.call(ans, c) ? cleanValue_(c, ans[c]) : '';
      if (v !== '') filled++;
      row.push(v);
    });
    if (filled === 0) return json_({ ok: false, error: 'empty' });

    lock.waitLock(20000);
    var sh = sheet_();
    var respNo = Math.max(sh.getLastRow(), 1); // 머리글 1행 → 첫 응답은 1번
    var now = Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'Asia/Seoul', 'yyyy-MM-dd HH:mm:ss');
    var out = [respNo].concat(row, [now]);
    sh.getRange(sh.getLastRow() + 1, 1, 1, out.length).setNumberFormat('@').setValues([out]);
    return json_({ ok: true });
  } catch (err) {
    return json_({ ok: false, error: 'server' });
  } finally {
    try { lock.releaseLock(); } catch (x) { /* 잠금 없음 */ }
  }
}

function doGet(e) {
  var key = (e && e.parameter && e.parameter.key) || '';
  var admin = PropertiesService.getScriptProperties().getProperty('ADMIN_KEY') || '';
  if (!admin || admin.length < 12) return json_({ ok: false, error: 'admin_key_not_set' });
  if (!key || key !== admin) return json_({ ok: false, error: 'forbidden' });

  var sh = sheet_();
  var values = sh.getDataRange().getDisplayValues();
  var header = values.shift() || headerRow_();
  return json_({
    ok: true,
    version: SURVEY_VERSION,
    generatedAt: Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'Asia/Seoul', 'yyyy-MM-dd HH:mm:ss'),
    columns: header,
    rows: values
  });
}

/** 편집기에서 한 번 실행하면 '응답' 시트와 머리글을 미리 만든다(권한 승인용으로도 쓴다). */
function setup() {
  sheet_();
}
