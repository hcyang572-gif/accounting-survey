/*
 * 회계과 업무 불편 설문 — 문항 데이터 (응답 페이지·대시보드 공용)
 * 원본: 설문지 원문(57문항). 열 이름은 응답 집계 양식(CSV)과 같다.
 * 응답 코드: _sev 1~5(해당 없음은 빈칸), _freq D/W/M/Q/Y/N, _time T1~T5, _err 0/1/2,
 *           F01~F12 1~5, K1·W1 체크 항목은 1(선택)/빈칸, *_other·*_text 는 글.
 */
(function (root) {
  'use strict';

  var SCALES = {
    sev: [
      { v: '1', label: '1', hint: '전혀 불편하지 않다' },
      { v: '2', label: '2', hint: '별로 불편하지 않다' },
      { v: '3', label: '3', hint: '보통이다' },
      { v: '4', label: '4', hint: '불편하다' },
      { v: '5', label: '5', hint: '매우 불편하다' }
    ],
    freq: [
      { v: 'D', label: '매일', perYear: 240 },
      { v: 'W', label: '매주', perYear: 50 },
      { v: 'M', label: '매월', perYear: 12 },
      { v: 'Q', label: '분기', perYear: 4 },
      { v: 'Y', label: '연', perYear: 1 },
      { v: 'N', label: '거의 없음', perYear: 0 }
    ],
    time: [
      { v: 'T1', label: '10분 미만', minutes: 5 },
      { v: 'T2', label: '10~30분', minutes: 20 },
      { v: 'T3', label: '30분~1시간', minutes: 45 },
      { v: 'T4', label: '1~3시간', minutes: 120 },
      { v: 'T5', label: '3시간 이상', minutes: 240 }
    ],
    err: [
      { v: '0', label: '없음' },
      { v: '1', label: '실수한 적 있음' },
      { v: '2', label: '지적받은 적 있음' }
    ],
    need: [
      { v: '1', label: '1', hint: '필요 없다' },
      { v: '2', label: '2' },
      { v: '3', label: '3' },
      { v: '4', label: '4' },
      { v: '5', label: '5', hint: '꼭 있으면 좋겠다' }
    ]
  };

  function pain(id, text) { return { id: id, type: 'pain', text: text }; }
  function etc(id, area) {
    return { id: id, type: 'text', col: id + '_text',
      text: '그 밖의 불편', help: area + ' 중 위에 없는 불편이 있으면 적어 주십시오.' };
  }
  function need(id, text) { return { id: id, type: 'need', col: id, text: text }; }

  var SECTIONS = [
    {
      id: 'basic', title: '기본 정보', short: '기본',
      desc: '맡은 업무에 따라 관계없는 영역은 자동으로 건너뜁니다.',
      questions: [
        { id: 'K1', type: 'multi', text: '현재 맡고 있는 업무', help: '모두 고르십시오.',
          options: [
            { col: 'K1_contract', label: '계약' },
            { col: 'K1_expend', label: '지출(경리)' },
            { col: 'K1_revenue', label: '세입' },
            { col: 'K1_closing', label: '결산' },
            { col: 'K1_other', label: '기타', withText: true }
          ] },
        { id: 'K2', type: 'single', col: 'K2_career', text: '회계 분야 경력', help: '다른 부서 회계 업무 포함',
          options: [
            { v: '1', label: '1년 미만' }, { v: '2', label: '1~3년' }, { v: '3', label: '3~5년' },
            { v: '4', label: '5~10년' }, { v: '5', label: '10년 이상' }
          ] }
      ]
    },
    {
      id: 'contract', title: '계약 업무', short: '계약', role: 'K1_contract', pain: true,
      desc: '수의계약(입찰 없이 견적을 받아 맺는 계약), 총량제, 계약방법 판단, 사전절차',
      questions: [
        pain('C01', '1인 견적 수의계약 전에, 그 업체와 올해 몇 번·얼마를 계약했는지 직접 찾아 합산한다 (총량제: 같은 업체와 1년에 맺을 수 있는 1인 견적 수의계약 한도, 기초자치단체는 연 5회·2억원)'),
        pain('C02', '금액·분야·업체 유형에 따라 1인 견적 / 2인 견적 / 입찰 중 어느 방법인지 판단하기 어렵다 (추정가격: 부가가치세를 뺀 예정 금액)'),
        pain('C03', '수의계약을 하면 안 되는 업체(지방의원 관련 업체, 부정당업자 제재 업체 등)인지 여러 명단을 따로 확인한다'),
        pain('C04', '비슷한 계약이 짧은 기간에 같은 업체로 몰려 "분할계약"(한 사업을 여러 건으로 쪼개 수의계약하는 것)으로 지적받을까 봐 과거 계약을 찾아본다'),
        pain('C05', '견적 받을 업체를 찾거나, 과거 비슷한 계약의 단가를 참고하려고 지난 자료를 찾는다'),
        pain('C06', '견적요청서·수의계약 사유서·계약서 등에 같은 내용(업체명·사업자번호·금액·기간)을 반복 입력하고, 서류끼리 맞는지 다시 대조한다'),
        pain('C07', '계약원가 심사·계약심의위원회·일상감사 등 사전절차 대상인지, 처리 기한이 며칠인지 따져 본다'),
        pain('C08', '수의계약마다 이해충돌 확인서를 받았는지 챙기고 보관한다'),
        pain('C09', '총량 한도를 넘는 계약의 계약심의위원회 심의 결과를 누리집에 공개하고 분기마다 상급기관에 보고한다'),
        etc('C99', '계약 업무')
      ]
    },
    {
      id: 'expend', title: '지출 업무', short: '지출', role: 'K1_expend', pain: true,
      desc: '원인행위(지출 약속), 지출결의, 증빙 확인, 대금 지급, 선금, 지연배상금',
      questions: [
        pain('P01', '지출결의 때 세금계산서·검사조서·계약서의 금액·업체·날짜가 맞는지, 빠진 증빙이 없는지 눈으로 대조한다'),
        pain('P02', '대금 청구를 받은 뒤 법정 지급 기한(예: 준공 대가는 청구 후 5일 이내, 토요일·공휴일 제외)을 건마다 챙긴다'),
        pain('P03', '거래처명과 예금주가 다르거나, 지급 계좌가 등록 계좌와 다른 거래가 없는지 확인한다'),
        pain('P04', '선금(일을 시작하기 전에 미리 주는 대금)의 지급 비율·보증서를 확인하고, 준공 때 선금 정산(공제)을 챙긴다'),
        pain('P05', '지연배상금(계약기간을 넘긴 업체에 물리는 돈)의 지체일수·금액·상한을 계산한다'),
        pain('P06', '긴급 복구 등으로 먼저 시행하고 나중에 계약·정산하는 건이 미지급으로 남지 않았는지 관리한다'),
        pain('P07', '거래처에 e호조+빌(업체가 직접 계좌를 등록하고 대금을 청구하는 전자 시스템) 이용을 안내하고 전환 여부를 확인한다'),
        pain('P08', '원인행위·지출 단계에서 예산과목이나 금액이 계약과 맞지 않아 고치고 다시 결재받는다'),
        etc('P99', '지출 업무')
      ]
    },
    {
      id: 'inspect', title: '검사·보증·계약변경', short: '검사', pain: true,
      desc: '검사·검수, 보증서, 하자검사, 보증금, 물가변동, 설계변경',
      questions: [
        pain('I01', '준공·납품 통지 후 검사 기한(14일) 안에 검사하고 검사조서를 작성하도록 챙긴다'),
        pain('I02', '계약·하자·선금 보증서의 만료일과, 기간을 연장할 때 보증서를 다시 받았는지 확인한다'),
        pain('I03', '하자담보 기간 동안 정기 하자검사(연 2회)와 만료 검사 일정을 챙기고 기록한다'),
        pain('I04', '입찰·계약·하자보수보증금으로 보관 중인 현금의 반환 시기를 관리한다'),
        pain('I05', '물가변동(계약 후 물가가 기준 이상 오르내려 계약금액을 조정하는 것) 요건을 검토하고 금액을 계산한다'),
        pain('I06', '설계변경·기간 연장 때 계약금액·기간·보증서·지연배상금 기준일을 함께 고친다'),
        etc('I99', '검사·보증·계약변경')
      ]
    },
    {
      id: 'report', title: '공개·보고·감사 대응', short: '보고', pain: true,
      desc: '계약정보 공개, 정기 통계·보고, 요구자료, 상급기관 점검, 대장 관리',
      questions: [
        pain('R01', '수의계약 내역을 공개 항목(사업자등록번호 등)대로 빠짐없이 정리해 누리집에 올린다'),
        pain('R02', '월·분기·연간 계약 현황, 계약실적보고 등 통계를 엑셀로 집계해 보고서를 만든다'),
        pain('R03', '감사·의회·언론 요구자료를 조건(기간·부서·업체)에 맞게 뽑아 양식에 맞춘다'),
        pain('R04', '공금 관리 점검 등 상급기관 점검 때 거래 자료를 분석하고 부서 소명·증빙을 모은다'),
        pain('R05', '계약대장·미지급 대장 등 대장을 따로 갱신한다'),
        etc('R99', '공개·보고·감사 대응')
      ]
    },
    {
      id: 'handover', title: '인수인계·시스템·일상 업무', short: '일상', pain: true,
      desc: '인사이동, 법령 개정, e-호조 조회, 부서 문의, 연말 마감',
      questions: [
        pain('H01', '인사이동 때 진행 중인 계약과 남은 기한(검사·지급·보증 만료)을 정리해 넘기거나 넘겨받는다'),
        pain('H02', '법령·지침 개정(총량제, 공개 항목 확대 등) 내용과 적용 시작일을 파악한다'),
        pain('H03', 'e-호조에서 여러 화면을 옮겨 다니며 조회하고, 엑셀로 내려받아 다시 정리한다'),
        pain('H04', '사업부서 담당자의 같은 질문("이 금액이면 수의계약 되나요?" 등)에 반복해 답한다'),
        pain('H05', '연말에 집행 마감·이월·지급 완료 일정이 몰려 기한을 챙긴다'),
        etc('H99', '인수인계·시스템·일상 업무')
      ]
    },
    {
      id: 'features', title: '있으면 좋은 기능', short: '기능',
      desc: '아래 기능이 프로그램에 있으면 얼마나 도움이 되겠습니까? (1 = 필요 없다 … 5 = 꼭 있으면 좋겠다)',
      questions: [
        need('F01', '업체별 수의계약 누계와 총량 잔여 한도(남은 횟수·금액)를 바로 조회하고, 한도에 가까우면 경고'),
        need('F02', '금액·분야를 넣으면 가능한 계약방법과 사전절차 대상, 근거 조항을 알려 주는 판정 도우미'),
        need('F03', '분할계약으로 보일 수 있는 계약(같은 업체·비슷한 계약명·짧은 기간)을 "검토 대상"으로 알림'),
        need('F04', '수의계약 공개자료를 자동으로 만들고 빠진 항목을 검사'),
        need('F05', '지급 전에 거래처명·예금주·계좌가 맞지 않는 거래를 "검토 대상"으로 표시(계좌는 조회만)'),
        need('F06', '대금 지급·검사 기한을 날짜순으로 보여 주고 임박하면 알림'),
        need('F07', '지출결의 증빙 누락과 서류 간 금액·사업자번호 불일치를 자동 점검'),
        need('F08', '보증서 만료와 하자검사 일정 알림'),
        need('F09', '지연배상금·물가변동·선금 정산 계산기(근거 조항 표시)'),
        need('F10', '월·분기 계약 현황 보고서와 통계를 자동 작성'),
        need('F11', '견적요청서·사유서·검사조서 등 서식을 계약 정보로 자동 채우기'),
        need('F12', '인사이동 때 진행 중 계약과 남은 기한을 한 문서로 자동 정리'),
        { id: 'W1', type: 'multi', text: '이런 프로그램을 쓸 때 걱정되는 점', help: '모두 고르십시오.',
          options: [
            { col: 'W1_accuracy', label: '결과가 정확할지 믿기 어렵다' },
            { col: 'W1_input', label: '입력할 것이 오히려 늘어날 것 같다' },
            { col: 'W1_security', label: '보안·개인정보가 걱정된다' },
            { col: 'W1_duplicate', label: 'e-호조 기능과 겹친다' },
            { col: 'W1_learning', label: '사용법을 익힐 시간이 없다' },
            { col: 'W1_liability', label: '프로그램 오류 때 책임 소재가 걱정된다' },
            { col: 'W1_other', label: '기타', withText: true }
          ] },
        { id: 'W2', type: 'text', col: 'W2_text', text: '걱정되는 점이나 지켜 주었으면 하는 점을 자세히 적어 주십시오.' }
      ]
    },
    {
      id: 'closing', title: '마무리', short: '마무리',
      desc: '마지막 단계입니다. 생각나는 만큼만 적어 주셔도 됩니다.',
      questions: [
        { id: 'Z1', type: 'text', col: 'Z1_text', text: '가장 시간이 아깝다고 느끼는 일은 무엇입니까?', help: '어떤 일인지, 한 번에 얼마나 걸리는지' },
        { id: 'Z2', type: 'text', col: 'Z2_text', text: '가장 실수하기 쉽다고 느끼는 일은 무엇입니까?', help: '어느 단계에서, 왜' },
        { id: 'Z3', type: 'text', col: 'Z3_text', text: '프로그램에 꼭 있었으면 하는 기능을 자유롭게 적어 주십시오.' }
      ]
    }
  ];

  var PAIN_SUFFIX = ['sev', 'freq', 'time', 'err'];

  /** 응답 열 순서(CSV 양식과 같음, resp_no 제외). */
  function columns() {
    var cols = [];
    SECTIONS.forEach(function (s) {
      s.questions.forEach(function (q) {
        if (q.type === 'pain') PAIN_SUFFIX.forEach(function (x) { cols.push(q.id + '_' + x); });
        else if (q.type === 'multi') q.options.forEach(function (o) { cols.push(o.col); });
        else cols.push(q.col);
      });
    });
    return cols;
  }

  function questionCount() {
    return SECTIONS.reduce(function (n, s) { return n + s.questions.length; }, 0);
  }

  var SURVEY = {
    version: '2026-12-02',
    title: '회계과 업무 불편 설문',
    scales: SCALES,
    sections: SECTIONS,
    columns: columns,
    questionCount: questionCount,
    textMax: 1000,
    otherMax: 60
  };

  root.SURVEY = SURVEY;
  if (typeof module !== 'undefined' && module.exports) module.exports = SURVEY;
})(typeof window !== 'undefined' ? window : globalThis);
