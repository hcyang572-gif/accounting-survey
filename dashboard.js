/* 설문 결과 현황 (관리자용) — Apps Script doGet 원자료를 받아 브라우저에서 집계한다. 외부 라이브러리 없음. */
(function () {
  'use strict';

  var S = window.SURVEY;
  var CFG = window.SURVEY_CONFIG || {};
  var URL_ = String(CFG.APPS_SCRIPT_URL || '').trim();
  var REFRESH_MS = 30000;
  var MIN_N = 3; // 해당 응답 3명 이상일 때만 점수 산출 (2명 이하 = 표본 부족)

  var key = '';
  var demo = false;
  var auto = true;
  var timer = 0;

  var FREQ = {}; S.scales.freq.forEach(function (o) { FREQ[o.v] = o; });
  var TIME = {}; S.scales.time.forEach(function (o) { TIME[o.v] = o; });
  var PAIN = [], AREA_OF = {}, NEED = [], TEXTQ = [];
  S.sections.forEach(function (s) {
    s.questions.forEach(function (q) {
      if (q.type === 'pain') { PAIN.push(q); AREA_OF[q.id] = s; }
      if (q.type === 'need') NEED.push(q);
      if (q.type === 'text') TEXTQ.push({ q: q, s: s });
    });
  });

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(n, d) { return (n === null || n === undefined || isNaN(n)) ? '–' : n.toLocaleString('ko-KR', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 }); }
  function pct(a, b) { return b ? Math.round((a / b) * 100) : 0; }
  function short(t, n) { t = String(t); return t.length > n ? t.slice(0, n - 1) + '…' : t; }
  function median(arr) {
    if (!arr.length) return null;
    var a = arr.slice().sort(function (x, y) { return x - y; }), m = a.length >> 1;
    return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
  }
  function mean(arr) { return arr.length ? arr.reduce(function (s, x) { return s + x; }, 0) / arr.length : null; }

  // ---------- 키 처리: 주소의 #key= 를 읽은 뒤 주소에서 지운다 (저장하지 않음) ----------
  function readHash() {
    var h = location.hash.replace(/^#/, '');
    var params = {};
    h.split('&').forEach(function (kv) { var i = kv.indexOf('='); if (kv) params[decodeURIComponent(i < 0 ? kv : kv.slice(0, i))] = i < 0 ? '' : decodeURIComponent(kv.slice(i + 1)); });
    if (params.key) key = params.key;
    if ('demo' in params) demo = true;
    if (h && history.replaceState) history.replaceState(null, '', location.pathname + location.search);
  }

  // ---------- 자료 받기 ----------
  function fetchData() {
    if (demo) return Promise.resolve(demoData());
    if (!URL_) return Promise.reject(new Error('config'));
    var u = URL_ + (URL_.indexOf('?') < 0 ? '?' : '&') + 'key=' + encodeURIComponent(key) + '&t=' + Date.now();
    return fetch(u, { method: 'GET', cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' })
      .then(function (r) { if (!r.ok) throw new Error('http'); return r.json(); })
      .then(function (j) { if (!j || !j.ok) throw new Error(j && j.error || 'bad'); return j; });
  }

  function setStatus(text, ok) { $('st-text').textContent = text; $('live-dot').classList.toggle('off', !ok); }

  function load() {
    clearTimeout(timer);
    setStatus('불러오는 중…', true);
    fetchData().then(function (j) {
      $('need-key').hidden = true; $('result').hidden = false;
      renderAll(toObjects(j));
      var d = new Date();
      setStatus((demo ? '[연습용 가짜 자료] ' : '') + '마지막 갱신 ' + d.toLocaleTimeString('ko-KR', { hour12: false }), true);
    }).catch(function (e) {
      var m = e && e.message;
      var text = m === 'config' ? '설정 필요: config.js 의 APPS_SCRIPT_URL 이 비어 있습니다.'
        : m === 'forbidden' ? '관리자 키가 맞지 않습니다.'
        : m === 'admin_key_not_set' ? 'Apps Script 스크립트 속성에 ADMIN_KEY(12자 이상)를 설정하십시오.'
        : '불러오지 못했습니다. 인터넷 연결 또는 웹 앱 배포 상태를 확인하십시오.';
      setStatus(text, false);
      if (m === 'forbidden' || m === 'config' || m === 'admin_key_not_set') {
        $('need-key').hidden = false;
        $('key-msg').innerHTML = '<div class="note note-err" role="alert"><div>' + esc(text) + '</div></div>';
        if (m === 'forbidden') { key = ''; auto = false; syncAuto(); }
      }
    }).then(function () { if (auto && (key || demo)) timer = setTimeout(load, REFRESH_MS); });
  }

  function toObjects(j) {
    var cols = j.columns || [];
    return (j.rows || []).map(function (r) { var o = {}; cols.forEach(function (c, i) { o[c] = r[i] === undefined ? '' : String(r[i]); }); return o; })
      .filter(function (o) { return Object.keys(o).some(function (k) { return k !== 'resp_no' && k !== 'submitted_at' && o[k] !== ''; }); });
  }

  // ---------- 집계 ----------
  function statItem(rows, id) {
    var sev = [], hours = [], errN = 0, e1 = 0, e2 = 0, sevD = [0, 0, 0, 0, 0], freqD = {}, n = 0;
    S.scales.freq.forEach(function (o) { freqD[o.v] = 0; });
    rows.forEach(function (r) {
      var s = r[id + '_sev'];
      if (!/^[1-5]$/.test(s)) return;       // 해당 없음(빈칸)은 분모에서 뺀다
      n++; sev.push(+s); sevD[+s - 1]++;
      var f = r[id + '_freq'], t = r[id + '_time'], e = r[id + '_err'];
      if (FREQ[f]) freqD[f]++;
      if (FREQ[f] && TIME[t]) hours.push(FREQ[f].perYear * TIME[t].minutes / 60);
      if (/^[012]$/.test(e)) { errN++; if (e === '1') e1++; if (e === '2') e2++; }
    });
    var avg = mean(sev), med = median(hours);
    var w = 1 + (errN ? 0.5 * e1 / errN + 1.0 * e2 / errN : 0);
    var score = (n >= MIN_N && avg !== null && med !== null) ? avg * med * w : null;
    return { id: id, n: n, avg: avg, medHours: med, weight: w, e1: e1, e2: e2, errN: errN, sevD: sevD, freqD: freqD, score: score };
  }

  // ---------- 그리기 도구 ----------
  function hbar(value, max, tip) {
    var w = max ? Math.max(2, (value / max) * 100) : 0;
    return '<div class="hbar" data-tip="' + esc(tip) + '"><i style="width:' + w.toFixed(1) + '%"></i></div>';
  }
  function stack(parts, total, label) {
    if (!total) return '<span class="badge">응답 없음</span>';
    return '<div class="stack" role="img" aria-label="' + esc(label + ': ' + parts.filter(function (p) { return p.n; }).map(function (p) { return p.name + ' ' + p.n + '명'; }).join(', ')) + '">' +
      parts.filter(function (p) { return p.n; }).map(function (p) {
        return '<i class="' + p.cls + '" style="flex:' + p.n + '" data-tip="' + esc(p.name + ': ' + p.n + '명 (' + pct(p.n, total) + '%)') + '"></i>';
      }).join('') + '</div>';
  }
  function areaName(id) { return AREA_OF[id] ? AREA_OF[id].short : ''; }

  // ---------- 화면 ----------
  function renderAll(rows) {
    var N = rows.length;
    var items = PAIN.map(function (q) { var st = statItem(rows, q.id); st.q = q; return st; });

    // 타일
    var last = rows.map(function (r) { return r.submitted_at || ''; }).sort().pop() || '–';
    var answered = items.filter(function (s) { return s.n > 0; }).length;
    var ranked = items.filter(function (s) { return s.score !== null; });
    var topItem = ranked.slice().sort(function (a, b) { return b.score - a.score; })[0];
    $('tiles').innerHTML =
      tile('응답 수', fmt(N) + '명', '무기명 제출 건수') +
      tile('최근 응답', esc(last.slice(5, 16) || '–'), '서버 기록 시각(월-일 시:분)') +
      tile('점수 산출 항목', fmt(ranked.length) + ' / ' + PAIN.length, '해당 응답 ' + MIN_N + '명 이상인 불편 항목 (응답 있는 항목 ' + answered + '개)') +
      tile('현재 1순위', topItem ? topItem.q.id : '–', topItem ? short(topItem.q.text, 34) : '아직 표본 부족');

    // 상위 10
    var top = ranked.sort(function (a, b) { return b.score - a.score; }).slice(0, 10);
    var maxS = top.length ? top[0].score : 0;
    var lacking = items.filter(function (s) { return s.n > 0 && s.score === null; }).length;
    $('tbl-top').innerHTML = '<thead><tr><th>순위</th><th>문항</th><th class="r">해당(명)</th><th class="r">겪는 정도</th><th class="r">연간 시간</th><th class="r">오류 가중</th><th class="r">불편 점수</th><th style="width:22%">비교</th></tr></thead><tbody>' +
      (top.length ? top.map(function (s, i) {
        return '<tr><td class="rank">' + (i + 1) + '</td><td class="txt"><span class="q-id">' + s.q.id + '</span> <span class="area-tag">' + esc(areaName(s.q.id)) + '</span><br>' + esc(short(s.q.text, 70)) + '</td>' +
          '<td class="r">' + s.n + '</td><td class="r">' + fmt(s.avg, 2) + '</td><td class="r">' + fmt(s.medHours, 1) + '</td><td class="r">' + fmt(s.weight, 2) + '</td>' +
          '<td class="r"><b>' + fmt(s.score, 1) + '</b></td><td>' + hbar(s.score, maxS, s.q.id + ' 불편 점수 ' + fmt(s.score, 1)) + '</td></tr>';
      }).join('') : '<tr><td colspan="8">아직 점수를 낼 수 있는 항목이 없습니다. 항목별로 해당 응답이 ' + MIN_N + '명 이상 모이면 표시됩니다.</td></tr>') +
      '</tbody>' + (lacking ? '<caption style="caption-side:bottom;text-align:left;padding-top:8px" class="cap">표본 부족(해당 2명 이하)으로 제외된 항목 ' + lacking + '개</caption>' : '');

    // 영역별
    var areas = S.sections.filter(function (s) { return s.pain; });
    var aRows = areas.map(function (s) {
      var its = items.filter(function (x) { return AREA_OF[x.id] === s; });
      var sevAll = [], hrs = [];
      its.forEach(function (x) { x.sevD.forEach(function (c, i) { for (var k = 0; k < c; k++) sevAll.push(i + 1); }); });
      rows.forEach(function (r) {
        var h = 0, any = false;
        its.forEach(function (x) { var f = r[x.id + '_freq'], t = r[x.id + '_time']; if (/^[1-5]$/.test(r[x.id + '_sev']) && FREQ[f] && TIME[t]) { h += FREQ[f].perYear * TIME[t].minutes / 60; any = true; } });
        if (any) hrs.push(h);
      });
      var resp = rows.filter(function (r) { return its.some(function (x) { return /^[1-5]$/.test(r[x.id + '_sev']); }); }).length;
      return { s: s, resp: resp, avg: mean(sevAll), med: median(hrs) };
    });
    $('tbl-area').innerHTML = '<thead><tr><th>영역</th><th class="r">응답(명)</th><th class="r">겪는 정도</th><th style="width:30%">평균(5점)</th><th class="r">1인 연간 시간(중앙값)</th></tr></thead><tbody>' +
      aRows.map(function (a) {
        return '<tr><td style="white-space:nowrap">' + esc(a.s.short) + '</td><td class="r">' + a.resp + '</td><td class="r">' + fmt(a.avg, 2) + '</td><td>' +
          (a.avg !== null ? hbar(a.avg, 5, a.s.title + ' 평균 ' + fmt(a.avg, 2)) : '–') + '</td><td class="r">' + fmt(a.med, 1) + '</td></tr>';
      }).join('') + '</tbody>';

    // 기능 선호
    var feats = NEED.map(function (q) {
      var v = rows.map(function (r) { return r[q.col]; }).filter(function (x) { return /^[1-5]$/.test(x); }).map(Number);
      return { q: q, n: v.length, avg: mean(v), hi: v.filter(function (x) { return x >= 4; }).length };
    }).sort(function (a, b) { return (b.avg || 0) - (a.avg || 0); });
    $('tbl-feat').innerHTML = '<thead><tr><th>기능</th><th class="r">평균</th><th style="width:28%">평균(5점)</th><th class="r">4점 이상</th></tr></thead><tbody>' +
      feats.map(function (f) {
        return '<tr><td class="txt"><span class="q-id">' + f.q.id + '</span> ' + esc(short(f.q.text, 46)) + (f.avg >= 4 ? ' <span class="badge">★ 선호 4.0 이상</span>' : '') + '</td><td class="r">' + fmt(f.avg, 2) + '</td><td>' +
          (f.avg !== null ? hbar(f.avg, 5, f.q.id + ' 평균 ' + fmt(f.avg, 2) + ' (' + f.n + '명)') : '–') + '</td><td class="r">' + f.hi + ' / ' + f.n + '</td></tr>';
      }).join('') + '</tbody>';

    // 문항별 분포
    var freqCls = { D: 's5', W: 's4', M: 's3', Q: 's2', Y: 's1', N: 's0' };
    $('tbl-items').innerHTML = '<thead><tr><th>문항</th><th class="r">해당</th><th class="r">평균</th><th>겪는 정도 분포</th><th>빈도 분포</th><th class="r">연간 시간</th><th class="r">실수 / 지적(명)</th></tr></thead><tbody>' +
      items.map(function (s) {
        var sevParts = s.sevD.map(function (c, i) { return { n: c, cls: 's' + (i + 1), name: (i + 1) + '점' }; });
        var fTot = 0, fParts = S.scales.freq.map(function (o) { fTot += s.freqD[o.v]; return { n: s.freqD[o.v], cls: freqCls[o.v], name: o.label }; });
        return '<tr><td class="txt"><span class="q-id">' + s.id + '</span> ' + esc(short(s.q.text, 48)) + '</td><td class="r">' + s.n + '</td><td class="r">' + fmt(s.avg, 2) + '</td>' +
          '<td>' + stack(sevParts, s.n, s.id + ' 겪는 정도') + '</td><td>' + stack(fParts, fTot, s.id + ' 빈도') + '</td>' +
          '<td class="r">' + fmt(s.medHours, 1) + '</td><td class="r">' + (s.errN ? s.e1 + ' / ' + s.e2 : '–') + '</td></tr>';
      }).join('') + '</tbody>';

    // 응답자 구성
    var basic = S.sections[0];
    var k1 = basic.questions[0], k2 = basic.questions[1];
    var whoRows = k1.options.map(function (o) { var c = rows.filter(function (r) { return r[o.col]; }).length; return ['업무: ' + o.label, c]; })
      .concat(k2.options.map(function (o) { var c = rows.filter(function (r) { return r[k2.col] === o.v; }).length; return ['경력: ' + o.label, c]; }));
    $('tbl-who').innerHTML = tableCounts(whoRows, N);
    var w1 = S.sections.filter(function (s) { return s.id === 'features'; })[0].questions.filter(function (q) { return q.id === 'W1'; })[0];
    var worry = w1.options.map(function (o) { return [o.label, rows.filter(function (r) { return r[o.col]; }).length]; }).sort(function (a, b) { return b[1] - a[1]; });
    $('tbl-worry').innerHTML = tableCounts(worry, N);

    // 서술형
    var html = TEXTQ.map(function (t) {
      var list = rows.map(function (r) { return { no: r.resp_no, v: r[t.q.col] }; }).filter(function (x) { return x.v; });
      return '<details><summary>' + esc(t.q.id + ' ' + (t.q.id.slice(1) === '99' ? t.s.title + ' — 그 밖의 불편' : short(t.q.text, 40))) + ' (' + list.length + '건)</summary>' +
        (list.length ? '<ul class="texts">' + list.map(function (x) { return '<li><b>#' + esc(x.no) + '</b>' + esc(x.v) + '</li>'; }).join('') + '</ul>' : '<p class="cap">응답 없음</p>') + '</details>';
    }).join('');
    var others = rows.map(function (r) { return [r.K1_other, r.W1_other]; });
    var k1o = others.map(function (x) { return x[0]; }).filter(Boolean), w1o = others.map(function (x) { return x[1]; }).filter(Boolean);
    html += '<details><summary>K1·W1 기타 (' + (k1o.length + w1o.length) + '건)</summary><ul class="texts">' +
      k1o.map(function (v) { return '<li><b>업무</b>' + esc(v) + '</li>'; }).join('') + w1o.map(function (v) { return '<li><b>걱정</b>' + esc(v) + '</li>'; }).join('') + '</ul></details>';
    $('texts').innerHTML = html;
  }

  function tile(lbl, val, sub) { return '<div class="tile"><div class="lbl">' + lbl + '</div><div class="val">' + val + '</div><div class="sub">' + esc(sub) + '</div></div>'; }
  function tableCounts(list, N) {
    var max = Math.max.apply(null, list.map(function (x) { return x[1]; }).concat([1]));
    return '<thead><tr><th>항목</th><th class="r">명</th><th class="r">비율</th><th style="width:36%">비교</th></tr></thead><tbody>' +
      list.map(function (x) { return '<tr><td>' + esc(x[0]) + '</td><td class="r">' + x[1] + '</td><td class="r">' + pct(x[1], N) + '%</td><td>' + hbar(x[1], max, x[0] + ': ' + x[1] + '명') + '</td></tr>'; }).join('') + '</tbody>';
  }

  // ---------- 툴팁 ----------
  var tip = $('tip');
  document.addEventListener('mousemove', function (e) {
    var t = e.target.closest && e.target.closest('[data-tip]');
    if (!t) { tip.hidden = true; return; }
    tip.textContent = t.getAttribute('data-tip'); tip.hidden = false;
    var x = Math.min(e.clientX + 14, window.innerWidth - tip.offsetWidth - 8), y = e.clientY + 16;
    if (y + tip.offsetHeight > window.innerHeight - 8) y = e.clientY - tip.offsetHeight - 10;
    tip.style.left = x + 'px'; tip.style.top = y + 'px';
  });

  // ---------- 조작 ----------
  function syncAuto() {
    $('btn-auto').setAttribute('aria-pressed', String(auto));
    $('btn-auto').textContent = auto ? '자동 새로고침 켬 (30초)' : '자동 새로고침 끔';
  }
  $('btn-auto').addEventListener('click', function () { auto = !auto; syncAuto(); if (auto) load(); else clearTimeout(timer); });
  $('btn-refresh').addEventListener('click', function () { if (key || demo) load(); });
  $('key-form').addEventListener('submit', function (e) {
    e.preventDefault(); key = $('key-input').value.trim(); $('key-input').value = ''; $('key-msg').innerHTML = '';
    if (key) { auto = true; syncAuto(); load(); }
  });
  document.addEventListener('visibilitychange', function () { if (!document.hidden && auto && (key || demo)) load(); });
  window.addEventListener('hashchange', function () { readHash(); if (key || demo) load(); });

  // ---------- 연습용 가짜 자료 (#demo) — 화면 확인용, 실제 응답 아님 ----------
  function demoData() {
    var seed = 7; function rnd() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
    function pick(a) { return a[Math.floor(rnd() * a.length)]; }
    var cols = ['resp_no'].concat(S.columns(), ['submitted_at']);
    var rows = [];
    for (var i = 1; i <= 23; i++) {
      var o = { resp_no: String(i), submitted_at: '2026-12-0' + (3 + (i % 5)) + ' 1' + (i % 8) + ':' + (10 + i) + ':00' };
      o.K1_contract = rnd() < .5 ? '1' : ''; o.K1_expend = rnd() < .6 ? '1' : ''; o.K2_career = pick(['1', '2', '3', '4', '5']);
      PAIN.forEach(function (q, qi) {
        var base = 2 + ((qi * 7) % 4) * 0.7;
        if (rnd() < 0.25) return;
        o[q.id + '_sev'] = String(Math.max(1, Math.min(5, Math.round(base + (rnd() - .5) * 2))));
        o[q.id + '_freq'] = pick(['D', 'W', 'W', 'M', 'M', 'Q', 'Y', 'N']);
        o[q.id + '_time'] = pick(['T1', 'T2', 'T2', 'T3', 'T4', 'T5']);
        o[q.id + '_err'] = pick(['0', '0', '0', '1', '2']);
      });
      NEED.forEach(function (q) { o[q.col] = pick(['2', '3', '4', '4', '5', '5']); });
      ['W1_accuracy', 'W1_input', 'W1_security', 'W1_learning'].forEach(function (c) { if (rnd() < .4) o[c] = '1'; });
      if (i % 6 === 0) o.Z1_text = '연습용 예시 문장입니다. (가짜 자료)';
      rows.push(cols.map(function (c) { return o[c] || ''; }));
    }
    return { ok: true, columns: cols, rows: rows };
  }

  // ---------- 시작 ----------
  readHash();
  syncAuto();
  if (key || demo) { load(); }
  else { $('need-key').hidden = false; setStatus(URL_ ? '관리자 키 입력 대기' : '설정 필요: config.js 의 APPS_SCRIPT_URL 이 비어 있습니다.', false); }
})();
