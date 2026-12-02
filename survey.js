/* 회계과 업무 불편 설문 — 응답 페이지 동작 (외부 라이브러리 없음) */
(function () {
  'use strict';

  var S = window.SURVEY;
  var CFG = window.SURVEY_CONFIG || {};
  var URL_ = String(CFG.APPS_SCRIPT_URL || '').trim();
  var DRAFT_KEY = 'acct-survey-draft:' + S.version;
  var DONE_KEY = 'acct-survey-done:' + S.version;
  var SECTIONS = S.sections;
  var COLS = S.columns();
  var SENSITIVE = [
    { re: /\d{6}\s?-\s?[1-4]\d{6}/, what: '주민등록번호' },
    { re: /\b\d{3}\s?-\s?\d{2}\s?-\s?\d{5}\b/, what: '사업자등록번호' },
    { re: /01[016789]\s?-?\s?\d{3,4}\s?-?\s?\d{4}/, what: '휴대전화 번호' },
    { re: /[\w.+-]+@[\w-]+\.[\w.]+/, what: '이메일 주소' },
    { re: /\d{2,6}-\d{2,6}-\d{2,8}/, what: '계좌번호로 보이는 숫자' }
  ];

  var state = { answers: {}, step: 0, skipped: {}, savedAt: 0 };
  var warnedStep = -1;
  var sending = false;

  // ---------- 저장소 (실패해도 동작) ----------
  function store(k, v) { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 저장 불가 환경 */ } }
  function load(k) { try { var t = localStorage.getItem(k); return t ? JSON.parse(t) : null; } catch (e) { return null; } }

  var saveTimer = 0;
  function saveDraft() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      state.savedAt = Date.now();
      store(DRAFT_KEY, state);
      var d = new Date(state.savedAt);
      $('saved-at').textContent = '임시 저장 ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
    }, 250);
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  // ---------- 단계 계산 ----------
  function anyRole() { return ['K1_contract', 'K1_expend', 'K1_revenue', 'K1_closing', 'K1_other_on'].some(function (c) { return state.answers[c] === '1'; }); }
  function autoSkipped(sec) { return !!sec.role && anyRole() && state.answers[sec.role] !== '1'; }
  function steps() { return SECTIONS.filter(function (s) { return !autoSkipped(s); }); }
  function curSection() { var st = steps(); if (state.step >= st.length) state.step = st.length - 1; return st[state.step]; }

  // ---------- 화면 전환 ----------
  function show(id) {
    ['screen-intro', 'screen-steps', 'screen-done'].forEach(function (s) { $(s).hidden = s !== id; });
    $('navbar').hidden = id !== 'screen-steps';
  }

  function initIntro() {
    var draft = load(DRAFT_KEY);
    if (!URL_) $('config-missing').hidden = false;
    if (CFG.DEADLINE_TEXT) { $('deadline').hidden = false; $('deadline').textContent = '응답 기한: ' + CFG.DEADLINE_TEXT; }
    if (load(DONE_KEY)) $('already').hidden = false;
    if (draft && draft.answers && Object.keys(draft.answers).length) {
      $('btn-resume').hidden = false; $('btn-restart').hidden = false; $('btn-start').hidden = true;
      $('btn-resume').addEventListener('click', function () { state = draft; state.skipped = state.skipped || {}; begin(); });
    }
    $('btn-start').addEventListener('click', function () { begin(); });
    $('btn-restart').addEventListener('click', function () {
      if (!confirm('임시 저장된 응답을 지우고 처음부터 시작할까요?')) return;
      store(DRAFT_KEY, null); state = { answers: {}, step: 0, skipped: {}, savedAt: 0 }; begin();
    });
    show('screen-intro');
  }

  function begin() { show('screen-steps'); render(); }

  // ---------- 렌더링 ----------
  function chip(type, name, v, label, checked, extraCls) {
    return '<label class="chip' + (extraCls ? ' ' + extraCls : '') + '"><input type="' + type + '" name="' + esc(name) + '" value="' + esc(v) + '"' +
      (checked ? ' checked' : '') + '><span>' + esc(label) + '</span></label>';
  }
  function radios(name, opts, cur, extra) {
    return '<div class="chips">' + (extra || '') + opts.map(function (o) { return chip('radio', name, o.v, o.label, cur === o.v); }).join('') + '</div>';
  }

  function renderPain(q) {
    var a = state.answers, sev = a[q.id + '_sev'];
    var cls = 'q' + (sev === 'NA' ? ' na' : '') + (isDone(q) ? ' done' : '');
    return '<div class="' + cls + '" id="q-' + q.id + '" data-q="' + q.id + '">' +
      '<div><span class="q-id">' + q.id + '</span><span class="q-text">' + esc(q.text) + '</span></div>' +
      '<fieldset><legend>① 겪는 정도</legend>' +
        '<div class="chips">' + chip('radio', q.id + '_sev', 'NA', '해당 없음 (맡지 않는 일)', sev === 'NA', 'chip-na') + '</div>' +
        '<div class="chips chips-scale">' + S.scales.sev.map(function (o) { return chip('radio', q.id + '_sev', o.v, o.label, sev === o.v); }).join('') + '</div>' +
        '<div class="scale-ends" aria-hidden="true"><span>1 전혀 불편하지 않다</span><span>5 매우 불편하다</span></div></fieldset>' +
      '<div class="sub-rest">' +
        '<fieldset><legend>② 얼마나 자주 하나요</legend>' + radios(q.id + '_freq', S.scales.freq, a[q.id + '_freq']) + '</fieldset>' +
        '<fieldset><legend>③ 한 번 할 때 걸리는 시간</legend>' + radios(q.id + '_time', S.scales.time, a[q.id + '_time']) + '</fieldset>' +
        '<fieldset><legend>④ 실수하거나 감사·점검에서 지적받은 적</legend>' + radios(q.id + '_err', S.scales.err, a[q.id + '_err']) + '</fieldset>' +
      '</div></div>';
  }

  function renderNeed(q) {
    var cur = state.answers[q.col];
    return '<div class="q' + (cur ? ' done' : '') + '" id="q-' + q.id + '"><fieldset style="margin:0"><legend class="q-text" style="color:var(--c-ink);font-size:var(--fs-md)">' +
      '<span class="q-id">' + q.id + '</span>' + esc(q.text) + '</legend>' +
      '<div class="chips chips-scale">' + S.scales.need.map(function (o) { return chip('radio', q.col, o.v, o.label, cur === o.v); }).join('') + '</div>' +
      '<div class="scale-ends" aria-hidden="true"><span>1 필요 없다</span><span>5 꼭 있으면 좋겠다</span></div></fieldset></div>';
  }

  function renderMulti(q) {
    var a = state.answers;
    return '<div class="q" id="q-' + q.id + '"><fieldset style="margin:0"><legend class="q-text" style="color:var(--c-ink);font-size:var(--fs-md)">' +
      '<span class="q-id">' + q.id + '</span>' + esc(q.text) + '</legend>' + (q.help ? '<div class="q-help">' + esc(q.help) + '</div>' : '') +
      '<div class="chips chips-col" style="margin-top:var(--sp-2)">' + q.options.map(function (o) {
        var key = o.withText ? o.col + '_on' : o.col;
        var on = a[key] === '1';
        var html = chip('checkbox', key, '1', o.label, on);
        if (o.withText) {
          html += '<div class="other-text" ' + (on ? '' : 'hidden') + ' id="wrap-' + o.col + '"><label class="sr-only" for="f-' + o.col + '">' + esc(o.label) + ' 내용</label>' +
            '<input type="text" id="f-' + o.col + '" name="' + o.col + '" maxlength="' + S.otherMax + '" placeholder="직접 적어 주십시오" value="' + esc(a[o.col] || '') + '"></div>';
        }
        return html;
      }).join('') + '</div></fieldset></div>';
  }

  function renderSingle(q) {
    var cur = state.answers[q.col];
    return '<div class="q" id="q-' + q.id + '"><fieldset style="margin:0"><legend class="q-text" style="color:var(--c-ink);font-size:var(--fs-md)">' +
      '<span class="q-id">' + q.id + '</span>' + esc(q.text) + '</legend>' + (q.help ? '<div class="q-help">' + esc(q.help) + '</div>' : '') +
      '<div class="chips chips-lg" style="margin-top:var(--sp-2)">' + q.options.map(function (o) { return chip('radio', q.col, o.v, o.label, cur === o.v); }).join('') +
      '</div></fieldset></div>';
  }

  function renderText(q) {
    var v = state.answers[q.col] || '';
    return '<div class="q" id="q-' + q.id + '"><label for="f-' + q.col + '"><span class="q-id">' + q.id + '</span><span class="q-text">' + esc(q.text) + '</span></label>' +
      (q.help ? '<div class="q-help">' + esc(q.help) + '</div>' : '') +
      '<textarea id="f-' + q.col + '" name="' + q.col + '" maxlength="' + S.textMax + '" placeholder="선택 응답입니다. 예: OO공사, A업체처럼 적어 주십시오." style="margin-top:var(--sp-2)">' + esc(v) + '</textarea>' +
      '<div class="note note-warn" id="warn-' + q.col + '" role="status" hidden></div>' +
      '<div class="count num" id="cnt-' + q.col + '">' + v.length + ' / ' + S.textMax + '</div></div>';
  }

  function render() {
    var st = steps(), sec = curSection(), idx = state.step, total = st.length;
    var skipped = !!state.skipped[sec.id];
    var html = '<div class="sec-head"><h2 tabindex="-1" id="sec-title">' + esc(sec.title) + '</h2>' +
      '<p class="sec-desc">' + esc(sec.desc) + '</p>';
    if (sec.pain) {
      html += '<div class="note note-info"><svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8v.01"/></svg>' +
        '<div>항목마다 ① 겪는 정도를 고르면 나머지가 나옵니다. 맡지 않는 일은 <b>해당 없음</b>만 고르고 넘어가십시오.</div></div>';
      if (skipped) {
        html += '<div class="skip-box"><span>이 영역은 맡지 않는 업무로 건너뛰었습니다.</span><button type="button" class="btn" data-act="unskip">이 영역 답하기</button></div>';
      } else {
        html += '<div class="skip-box"><span>이 영역 업무를 맡고 있지 않습니까?</span><button type="button" class="btn" data-act="skip">이 영역 건너뛰기</button></div>';
      }
    }
    html += '</div>';
    if (!skipped) {
      html += sec.questions.map(function (q) {
        return q.type === 'pain' ? renderPain(q) : q.type === 'need' ? renderNeed(q) : q.type === 'multi' ? renderMulti(q) : q.type === 'single' ? renderSingle(q) : renderText(q);
      }).join('');
    }
    html += '<div id="step-msg"></div>';
    $('step-form').innerHTML = html;

    var pct = Math.round((idx / total) * 100);
    $('prog-label').textContent = sec.title;
    $('prog-num').textContent = (idx + 1) + ' / ' + total;
    $('prog-bar').setAttribute('aria-valuenow', pct);
    $('prog-bar').firstElementChild.style.width = pct + '%';
    $('btn-prev').textContent = idx === 0 ? '처음 화면' : '이전';
    $('btn-next').textContent = idx === total - 1 ? '제출하기' : '다음';
    warnedStep = -1;
    sec.questions.forEach(function (q) { if (q.type === 'text') checkSensitive(q.col); });
  }

  function isDone(q) {
    var a = state.answers, sev = a[q.id + '_sev'];
    if (sev === 'NA') return true;
    return !!(sev && a[q.id + '_freq'] && a[q.id + '_time'] && a[q.id + '_err']);
  }

  function checkSensitive(col) {
    var el = $('warn-' + col); if (!el) return;
    var v = state.answers[col] || '';
    var hit = SENSITIVE.filter(function (p) { return p.re.test(v); }).map(function (p) { return p.what; });
    el.hidden = !hit.length;
    if (hit.length) el.textContent = hit.join(', ') + '이(가) 들어 있는 것 같습니다. 개인이나 업체를 알 수 있는 정보는 지워 주십시오.';
  }

  // ---------- 입력 처리 ----------
  function onInput(e) {
    var t = e.target; if (!t.name) return;
    var a = state.answers;
    if (t.type === 'checkbox') {
      if (t.checked) a[t.name] = '1'; else delete a[t.name];
      var wrap = $('wrap-' + t.name.replace(/_on$/, ''));
      if (wrap) { wrap.hidden = !t.checked; if (t.checked) wrap.querySelector('input').focus(); }
    } else if (t.type === 'radio') {
      a[t.name] = t.value;
      var m = /^([A-Z]\d\d)_(sev|freq|time|err)$/.exec(t.name);
      if (m) {
        var box = $('q-' + m[1]);
        box.classList.toggle('na', a[m[1] + '_sev'] === 'NA');
        box.classList.toggle('done', isDone({ id: m[1] }));
        box.classList.remove('missing');
      } else {
        var qb = t.closest('.q'); if (qb) qb.classList.add('done');
      }
    } else {
      var val = t.value.slice(0, t.maxLength > 0 ? t.maxLength : S.textMax);
      if (val) a[t.name] = val; else delete a[t.name];
      var c = $('cnt-' + t.name); if (c) c.textContent = val.length + ' / ' + S.textMax;
      checkSensitive(t.name);
    }
    saveDraft();
  }

  function missingInStep(sec) {
    if (!sec.pain || state.skipped[sec.id]) return [];
    return sec.questions.filter(function (q) { return q.type === 'pain' && !isDone(q); });
  }

  function msg(kind, html) {
    var icon = kind === 'err' ? '<circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 16v.01"/>' : '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.01"/>';
    $('step-msg').innerHTML = '<div class="note note-' + kind + '" role="alert"><svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">' + icon + '</svg><div>' + html + '</div></div>';
  }

  function go(delta) {
    state.step += delta;
    render(); saveDraft();
    window.scrollTo(0, 0);
    var h = $('sec-title'); if (h) h.focus({ preventScroll: true });
  }

  function next() {
    var st = steps(), sec = curSection();
    var miss = missingInStep(sec);
    if (miss.length && warnedStep !== state.step) {
      miss.forEach(function (q) { $('q-' + q.id).classList.add('missing'); });
      warnedStep = state.step;
      msg('warn', '다 답하지 않은 항목이 <b>' + miss.length + '개</b> 있습니다(주황 테두리). 맡지 않는 일이면 <b>해당 없음</b>을 고르시거나, 그대로 넘어가려면 <b>' + esc($('btn-next').textContent) + '</b>를 한 번 더 누르십시오.');
      $('q-' + miss[0].id).scrollIntoView({ block: 'center' });
      return;
    }
    if (state.step < st.length - 1) go(1);
    else submit();
  }

  function prev() {
    if (state.step === 0) { saveDraft(); initIntroFresh(); return; }
    go(-1);
  }
  function initIntroFresh() {
    $('btn-resume').hidden = true; $('btn-restart').hidden = true; $('btn-start').hidden = false;
    $('btn-start').textContent = '설문 계속';
    show('screen-intro');
  }

  // ---------- 제출 ----------
  function buildPayload() {
    var a = state.answers, out = {};
    var off = {};
    SECTIONS.forEach(function (s) {
      if (s.pain && (autoSkipped(s) || state.skipped[s.id])) s.questions.forEach(function (q) { off[q.id] = true; });
    });
    COLS.forEach(function (c) {
      var qid = c.slice(0, 3);
      if (off[qid]) return;                         // 건너뛴 영역 = 해당 없음(빈칸)
      var v = a[c];
      if (/_other$/.test(c) && a[c + '_on'] !== '1') return;
      if (/_other$/.test(c) && a[c + '_on'] === '1') v = (v || '').trim() || '(기타)';
      if (v === undefined || v === null || v === '' || v === 'NA') return;
      out[c] = String(v).slice(0, /_text$/.test(c) ? S.textMax : S.otherMax);
    });
    return { v: S.version, answers: out };
  }

  function submit() {
    if (sending) return;
    if (!URL_) {
      msg('err', '<b>설정 필요</b> — 응답을 받을 주소(<code>config.js</code>의 <code>APPS_SCRIPT_URL</code>)가 비어 있어 제출할 수 없습니다. 응답은 이 기기에 임시 저장되어 있습니다. 관리자에게 알려 주십시오.');
      return;
    }
    var payload = buildPayload();
    if (!Object.keys(payload.answers).length) { msg('warn', '답한 항목이 없습니다. 한 항목 이상 답해 주십시오.'); return; }
    sending = true;
    var btn = $('btn-next'); btn.disabled = true; btn.textContent = '보내는 중…';
    fetch(URL_, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload) })
      .then(function () {
        store(DRAFT_KEY, null); store(DONE_KEY, Date.now());
        show('screen-done'); window.scrollTo(0, 0); $('screen-done').focus();
      })
      .catch(function () {
        msg('err', '보내지 못했습니다. 인터넷 연결을 확인하고 <b>제출하기</b>를 다시 눌러 주십시오. 응답은 이 기기에 임시 저장되어 있습니다.');
      })
      .then(function () { sending = false; btn.disabled = false; if (!$('screen-done').hidden) return; btn.textContent = '제출하기'; });
  }

  // ---------- 이벤트 ----------
  var form = $('step-form');
  form.addEventListener('change', onInput);
  form.addEventListener('input', function (e) { if (e.target.tagName === 'TEXTAREA' || e.target.type === 'text') onInput(e); });
  form.addEventListener('submit', function (e) { e.preventDefault(); });
  form.addEventListener('click', function (e) {
    var b = e.target.closest('[data-act]'); if (!b) return;
    var sec = curSection();
    if (b.dataset.act === 'skip') { state.skipped[sec.id] = true; saveDraft(); if (state.step < steps().length - 1) go(1); else render(); }
    if (b.dataset.act === 'unskip') { delete state.skipped[sec.id]; saveDraft(); render(); }
  });
  $('btn-next').addEventListener('click', next);
  $('btn-prev').addEventListener('click', prev);
  window.addEventListener('pagehide', function () { if (!$('screen-steps').hidden) { state.savedAt = Date.now(); store(DRAFT_KEY, state); } });

  initIntro();
})();
