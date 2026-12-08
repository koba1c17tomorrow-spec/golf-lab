import { causes } from './data/causes.js';
import { interventionById } from './data/interventions.js';
import { adverseOutcome, canRetry, evaluateAttempt, outcomes, reviewAttempts, snapshot } from './engine/intervention-session.js';
import { historyDetail, interventionDetails, renderTrial } from './engine/intervention-view.js';
import { glossary as terms } from './data/glossary.js';
import { diagnose, names, options as opts } from './engine/diagnosis.js';
import { recommend } from './engine/recommendation.js';
import { mark, renderResult } from './engine/result-view.js';

const $ = id => document.getElementById(id);
const namesById = new Map(causes.map(cause => [cause.id, cause.name]));
const sessionKey = 'golf-lab-intervention-session';
const unknownShot = { shot: null, height: '不明', dist: '不明', repeat: '単発・不明', wind: '弱風・不明' };
let state = { ...unknownShot };
const newId = () => crypto.randomUUID();
const newSession = mode => ({ id: newId(), mode, pending: null });
let session = newSession('course');
try {
  const saved = JSON.parse(localStorage.getItem(sessionKey));
  if (saved?.id && ['course','practice'].includes(saved.mode)) session = saved;
} catch {
  // An unavailable or invalid session does not affect legacy shot history.
}

function persistSession() {
  try {
    localStorage.setItem(sessionKey, JSON.stringify(session));
  } catch {
    $('storage').textContent = 'このブラウザでは検証セッションを保存できません。';
  }
}

function applyState(shot) {
  state = snapshot(shot);
  for (const field of ['strike','face','path','spin']) {
    $('practice-' + field).value = state.practice?.[field] ?? '';
  }
}

function jump(id) {
  const element = $(id);
  element.focus({ preventScroll: true });
  element.scrollIntoView({ block: 'start' });
}

function render() {
  const diagnosis = diagnose(state);
  const advice = recommend(state, diagnosis, { records, sessionId: session.id, resetAttemptId: session.resetAttemptId });
  $('result').innerHTML = renderResult(state, diagnosis, advice, {
    adviceDetails: advice.canTry ? interventionDetails(advice) : '',
    flow: renderTrial(state, diagnosis, session, records, namesById),
    pending: Boolean(session.pending),
  });
  const enteringTrialResult = session.pending && !session.pending.collectingBaseline;
  $('shot-heading').textContent = enteringTrialResult ? '対策後の球を入力' : '出球と曲がり';
  $('show-result').textContent = enteringTrialResult ? '記録内容を確認' : '診断結果を見る';
  $('trial-input-hint').hidden = !enteringTrialResult;
  $('save').disabled = !historyReadable || Boolean(session.pending) ||
    (state.shot === null && state.height === '不明' && state.dist === '不明');
  $('undo').disabled = $('clear').disabled = Boolean(session.pending) || records.length === 0;
  $('practice-inputs').hidden = session.mode !== 'practice';
  for (const button of document.querySelectorAll('[data-mode]')) {
    button.setAttribute('aria-pressed', button.dataset.mode === session.mode);
  }
  document.querySelectorAll('[data-shot]').forEach(button => {
    button.setAttribute('aria-pressed', Number(button.dataset.shot) === state.shot);
  });
  $('unknown').setAttribute('aria-pressed', state.shot === null);
  document.querySelectorAll('[data-key]').forEach(button => {
    button.setAttribute('aria-pressed', button.dataset.val === state[button.dataset.key]);
  });
}

$('result').addEventListener('click', event => {
  const link = event.target.closest('[data-source-link]');
  if (link) $('diagnosis-sources').open = true;
  const drillLink = event.target.closest('[data-drill-link]');
  if (drillLink) {
    $('practice-drills').open = true;
    const drill = document.getElementById(drillLink.hash.slice(1));
    if (drill) {
      drill.parentElement.closest('details').open = true;
      drill.open = true;
    }
  }
});

$('mode-controls').addEventListener('click', event => {
  const mode = event.target.closest('[data-mode]')?.dataset.mode;
  if (!mode || session.mode === mode) return;
  if (session.pending && !confirm('この比較を中止してモードを切り替えますか？')) return;
  session.mode = mode;
  session.pending = null;
  delete session.draft;
  if (mode === 'course') delete state.practice;
  else readPractice();
  persistSession();
  render();
});

function readPractice() {
  if (session.mode !== 'practice') return;
  const practice = {};
  const strike = $('practice-strike').value;
  if (strike) practice.strike = strike;
  for (const field of ['face','path','spin']) {
    const input = $('practice-' + field);
    if (input.value && input.validity.valid) practice[field] = input.valueAsNumber;
  }
  state.practice = practice;
}

function changedShot(observed = false) {
  if (session.pending) {
    if (observed) session.pending.entered = true;
    session.draft = snapshot(state);
    persistSession();
  }
  render();
}

$('practice-inputs').addEventListener('change', () => {
  readPractice();
  changedShot();
});

$('result').addEventListener('change', event => {
  if (!session.pending) return;
  const factor = event.target.dataset.factor;
  if (factor === 'wind' || factor === 'fatigue') session.pending.factors[factor] = event.target.checked;
  if (event.target.id === 'trial-impression') {
    const value = event.target.value;
    session.pending.factors.impression = outcomes.includes(value) ? value : '';
  }
  persistSession();
});

$('result').addEventListener('click', event => {
  const button = event.target.closest('[data-trial]');
  if (!button) return;
  const action = button.dataset.trial;
  const pending = session.pending;
  const last = records.findLast(record => record.intervention?.sessionId === session.id);
  const latestTrial = last?.intervention;
  const needsReset = latestTrial && adverseOutcome(latestTrial.outcome) &&
    latestTrial.attemptId !== session.resetAttemptId;
  if (action === 'reset' && needsReset) session.resetAttemptId = latestTrial.attemptId;
  if (needsReset && ['start','repeat','new'].includes(action)) return;
  if (action === 'start') {
    const item = interventionById.get(button.dataset.intervention);
    if (!item || (item.interventionLevel === 'C' && session.mode !== 'practice') || pending ||
        !canRetry(reviewAttempts(records, session.id, item.id))) return;
    const collectingBaseline = session.mode === 'practice';
    session.pending = {
      attemptId: newId(), comparisonId: newId(), interventionId: item.id, baseline: [snapshot(state)], collectingBaseline, factors: {}, entered: false,
    };
    if (!collectingBaseline) applyState(unknownShot);
  }
  if (action === 'baseline' && pending?.collectingBaseline) pending.baseline.push(snapshot(state));
  if (action === 'begin' && pending?.collectingBaseline) {
    pending.collectingBaseline = false;
    pending.entered = false;
    applyState(unknownShot);
  }
  if (action === 'repeat' && last && !pending &&
      canRetry(reviewAttempts(records, session.id, latestTrial.id, latestTrial.comparisonId)) &&
      canRetry(reviewAttempts(records, session.id, latestTrial.id))) {
    session.pending = {
      attemptId: newId(), comparisonId: last.intervention.comparisonId, interventionId: last.intervention.id, baseline: last.intervention.baseline,
      collectingBaseline: false, factors: {}, entered: false,
    };
    applyState(unknownShot);
  }
  if (action === 'inputs') {
    jump('shot-input');
    return;
  }
  if (action === 'record' && pending?.entered && !pending.collectingBaseline) {
    const after = snapshot(state);
    const outcome = evaluateAttempt(pending.baseline, after, pending.factors);
    const record = { ...after, at: new Date().toISOString(), intervention: {
      id: pending.interventionId, attemptId: pending.attemptId, comparisonId: pending.comparisonId, sessionId: session.id,
      baseline: pending.baseline, outcome, factors: pending.factors,
    } };
    if (!commitHistory([...records, record])) {
      $('trial-save-error').textContent = '端末に保存できませんでした。入力は保持されています。';
      return;
    }
    session.pending = null;
  }
  if (action === 'cancel' && pending) {
    applyState(pending.baseline.at(-1));
    session.pending = null;
  }
  if (action === 'new') session = newSession(session.mode);
  if (session.pending) session.draft = snapshot(state);
  else delete session.draft;
  persistSession();
  render();
  jump(['start','repeat','begin'].includes(action) && !session.pending?.collectingBaseline ? 'shot-input' : 'result');
});

const directions = ['左', '中央', '右'];
const bends = ['左', '小', '右'];

$('shots').innerHTML = names.map((name, index) => {
  const start = index % 3 - 1;
  const bend = Math.floor(index / 3) - 1;
  const label = `出球${directions[start + 1]}・曲がり${bends[bend + 1]}`;
  const first = 50 + 9 * start;
  const second = 50 + 18 * start;
  const end = 50 + 27 * start + 18 * bend;
  return `<button data-shot="${index}">
    <svg viewBox="0 0 100 80" aria-hidden="true">
      <path d="M50 74 V8" class="target-line"/>
      <path d="M50 74 C${first} 52 ${second} 30 ${end} 8" class="flight-line"/>
      <circle cx="50" cy="74" r="4" class="flight-start"/>
    </svg>
    <span class="shot-name">${name}</span>
    <span class="shot-label">${label}</span>
  </button>`;
}).join('');
$('show-result').onclick = () => {
  $('result').focus({ preventScroll: true });
  $('result').scrollIntoView({ block: 'start' });
};
for(let k in opts)$(k).innerHTML=opts[k].map(v=>`<button data-key="${k}" data-val="${v}">${v}</button>`).join('');document.addEventListener('click',e=>{let b=e.target.closest('button');if(!b)return;if(b.dataset.shot!==undefined){state.shot=+b.dataset.shot;changedShot(true)}if(b.dataset.key){state[b.dataset.key]=b.dataset.val;changedShot(['height','dist'].includes(b.dataset.key))}if(b.dataset.term){$('mt').textContent=b.dataset.term;$('md').textContent=terms[b.dataset.term];$('modal').showModal()}});$('unknown').onclick=()=>{state.shot=null;changedShot(true)};function dict(){let q=$('search').value; $('dictionary').innerHTML=Object.entries(terms).filter(([k,v])=>(k+v).includes(q)).map(([k,v])=>`<details><summary>${k}</summary><p>${v}</p></details>`).join('')};$('search').oninput=dict;let records = [];
let historyReadable = true;
try {
  const saved = JSON.parse(localStorage.getItem('driverlab03') || '[]');
  if (Array.isArray(saved)) records = saved;
  else historyReadable = false;
} catch {
  historyReadable = false;
}
$('storage').textContent = historyReadable ? 'この端末内に保存されます。' :
  '既存の履歴を読み込めません。データを保護するため書き込みを停止しました。';

function commitHistory(next) {
  if (!historyReadable) return false;
  try {
    localStorage.setItem('driverlab03', JSON.stringify(next));
  } catch {
    $('storage').textContent = '端末に保存できませんでした。保存済みの履歴は保持されています。';
    return false;
  }
  records = next;
  $('storage').textContent = 'この端末内に保存されます。';
  log();
  return true;
}

function trend(){const recent=records.slice(-10);let known=recent.filter(r=>Number.isInteger(r.shot)&&r.shot>=0&&r.shot<9&&!['テンプラ','トップ・チョロ'].includes(r.height)&&r.wind!=='強風あり');let n=known.length;let left=known.filter(r=>r.shot<3).length,right=known.filter(r=>r.shot>5).length,sl=known.filter(r=>r.shot%3===0).length,sr=known.filter(r=>r.shot%3===2).length;let short=recent.filter(r=>r.dist==='短い').length,high=recent.filter(r=>r.height==='テンプラ').length,low=recent.filter(r=>r.height==='トップ・チョロ').length;let tips=[];if(n>=3){if(right>=2&&left>=2)tips.push('左右両方に曲がる：フェース・軌道・打点の再現性を確認。');else if(right/n>=.6)tips.push('右曲がりが多い：相対的なフェース開き、またはヒール打点を検証。');else if(left/n>=.6)tips.push('左曲がりが多い：相対的なフェース閉じ、またはトゥ打点を検証。');if(sr/n>=.6)tips.push('右出球が多い：アライメントとフェース角を確認。');if(sl/n>=.6)tips.push('左出球が多い：アライメントとフェース角を確認。');}if(high&&low)tips.push('テンプラとチョロが混在：上下打点やスイング半径の再現性を確認。');if(short>=3)tips.push('距離不足が複数回：芯外し、初速、スピン、風を切り分ける。');$('trend').innerHTML=`<b>直近${recent.length}球の傾向</b><p>方向分析対象 ${n}球（強風・極端な接触ミス・方向不明を除外）</p><p>左曲がり ${left} / 右曲がり ${right} / 曲がり小 ${n-left-right}球</p><p>距離不足 ${short} / テンプラ ${high} / チョロ ${low}球</p>${n<3?'<p>方向分析には最低3球を記録してください。</p>':''}${tips.map(t=>'<p>'+mark(t)+'</p>').join('')}<small>60%は暫定の傾向表示閾値。原因確率ではない。</small>`;}function log(){trend(); $('log').innerHTML=records.slice().reverse().map(r=>`<li>${r.shot===null?'方向不明':names[r.shot]} / ${r.height} / 距離：${r.dist}${historyDetail(r)}</li>`).join('')||'<li>記録なし</li>'}$('save').onclick = () => {
  if (!$('save').disabled && commitHistory([...records, { ...state, at: new Date().toISOString() }])) render();
};
$('clear').onclick = () => {
  if (!$('clear').disabled && confirm('記録をすべて消去しますか？') && commitHistory([])) {
    session = newSession(session.mode);
    persistSession();
    render();
  }
};
$('undo').onclick = () => {
  if (!$('undo').disabled && confirm('直近の記録を1件削除しますか？') &&
      commitHistory(records.slice(0, -1))) render();
};
$('export').onclick=()=>{let csv='日時,球筋,高さ,距離,再現性,風\r\n'+records.map(r=>[r.at||'',r.shot==null?'方向不明':names[r.shot],r.height,r.dist,r.repeat,r.wind].join(',')).join('\r\n');let u=URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8'}));let a=document.createElement('a');a.href=u;a.download='golf-lab-shots.csv';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)};
if (session.pending && records.some(record => record.intervention?.attemptId === session.pending.attemptId)) {
  session.pending = null;
  delete session.draft;
  persistSession();
}
if (session.pending && session.draft) {
  applyState(session.draft);
  session.pending.entered ??= state.shot !== null || state.height !== '不明' || state.dist !== '不明';
}
else {
  const latest = records.findLast(record => record.intervention?.sessionId === session.id);
  if (latest) applyState(latest);
  if (session.mode === 'course') delete state.practice;
}
$('backup').onclick = () => {
  const blob = new Blob([JSON.stringify({ version: '0.6.1', records, session }, null, 2)],
    { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'golf-lab-backup.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

dict();
log();
render();
