import { glossary } from '../data/glossary.js';
import { drills } from '../data/drills.js';
import { sources } from '../data/sources.js';
import { names, observationLabel } from './diagnosis.js';

export const termButton = id => `<button type="button" class="term" data-term="${id}">${id}</button>`;
const termPattern = new RegExp(Object.keys(glossary).sort((a, b) => b.length - a.length).join('|'), 'g');
export const mark = text => text.replace(termPattern, termButton);

const list = values => `<ul>${values.map(value => `<li>${mark(value)}</li>`).join('')}</ul>`;
const sourceNames = new Map(sources.map(source => [source.id, source.name]));
export const references = ids => `<p class="muted">出典・検証設計 ${ids.map(id => `<a href="#source-${id}" data-source-link>${sourceNames.get(id)}</a>`).join(' ／ ')}</p>`;

function explanation(item) {
  return `<p>${mark(item.description)}</p>
    <dl class="explanation">
      <dt>説明できる症状</dt><dd>${item.supported.map(observationLabel).join('、') || '該当なし'}</dd>
      <dt>説明できない症状</dt><dd>${item.unexplained.map(observationLabel).join('、') || '入力された症状の範囲では該当なし'}</dd>
      ${item.conflicts.length ? `<dt>条件内で逆方向の観測</dt><dd>${item.conflicts.map(observationLabel).join('、')}</dd>` : ''}
      ${item.pairing ? `<dt>組み合わせの関係</dt><dd>${item.pairing}</dd>` : ''}
      ${item.applicabilityConditions.length ? `<dt>成立条件</dt><dd>${list(item.applicabilityConditions)}</dd>` : ''}
      ${item.courseChecks ? `<dt>コース上の確認</dt><dd>${list(item.courseChecks)}</dd>` : ''}
      <dt>検証方法</dt><dd>${list(item.verificationMethods)}</dd>
      <dt>仮説を弱める観測</dt><dd>${list(item.refutationConditions)}</dd>
      ${item.sideEffects ? `<dt>修正の副作用</dt><dd>${list(item.sideEffects)}</dd>` : ''}
    </dl>${references(item.sourceIds)}
    ${item.paths?.length ? `<details><summary>条件付きの物理経路</summary>
      ${item.paths.map(path => `<p>${path.from} → ${path.to === 'O01' ? '弾道・キャリー' : path.to} · ${mark(path.condition)}</p>${references(path.sourceIds)}`).join('')}
    </details>` : ''}`;
}

function movement({ motion, edge }) {
  return `<details class="movement"><summary>${motion.name}</summary>
    <p class="muted">${motion.category} · ${motion.evidenceType}</p>
    <p>${mark(edge.condition)}</p><p>${mark(motion.courseAdvice)}</p>
    <dl class="explanation"><dt>検証方法</dt><dd>${list(motion.verificationMethods)}</dd>
      <dt>仮説を弱める観測</dt><dd>${list(motion.refutationConditions)}</dd>
      <dt>修正の副作用</dt><dd>${list(motion.sideEffects)}</dd></dl>
    ${references(edge.sourceIds)}</details>`;
}

function causeDetails(item) {
  const linked = item.movementCandidates || [];
  return `<details data-cause="${item.id}"><summary>${item.id} ${item.name} <span class="tag">${item.rating} · ${item.evidenceType}</span></summary>
    <div class="tree">${explanation(item)}
      ${linked.length ? `<p class="tag">L4–L5 動作・設定の仮説</p>
        <p class="muted">下の候補は観測した球筋だけでは判断できません。</p>${linked.map(movement).join('')}` : ''}
    </div></details>`;
}

const drillDiagrams = {
  D01: ['同じ目標線に対して出球を左右に打ち分ける',
    '<path d="M120 83V15" class="target-line"/><path d="M120 83L80 15M120 83L160 15" class="flight-line"/><circle cx="120" cy="83" r="4"/>'],
  D05: ['球なしの素振りでフォーム材の横を通過する',
    '<rect x="139" y="36" width="54" height="18" rx="9" fill="#95c8a6"/><path d="M29 78Q110 84 174 64" class="flight-line"/><text x="123" y="27">フォーム材</text>'],
  D08: ['ティーの高さだけを変えて比較する',
    '<path d="M48 78H192M79 78V51M161 78V37" class="target-line"/><circle cx="79" cy="43" r="8"/><circle cx="161" cy="29" r="8"/><text x="58" y="20">基準</text><text x="168" y="20">比較</text>'],
};

function drillDetails(drill, recommended) {
  const diagram = drillDiagrams[drill.id];
  return `<details id="drill-${drill.id}"><summary>${drill.name}${recommended ? '（今回の候補）' : ''}</summary>
    <p>${mark(drill.purpose)}</p>
    ${diagram ? `<svg class="drill-diagram" viewBox="0 0 240 96" role="img" aria-label="${diagram[0]}">${diagram[1]}</svg>` : ''}
    <dl class="explanation">
      <dt>用具</dt><dd>${mark(drill.equipment)}</dd>
      <dt>手順</dt><dd><ol>${drill.steps.map(step => `<li>${mark(step)}</li>`).join('')}</ol></dd>
      <dt>回数</dt><dd>${drill.repetitions}</dd>
      <dt>成功判定</dt><dd>${mark(drill.success)}</dd>
      <dt>観測項目</dt><dd>${mark(drill.observations)}</dd>
      <dt>副作用</dt><dd>${mark(drill.sideEffects)}</dd>
      <dt>適用条件</dt><dd>${mark(drill.conditions)}</dd>
    </dl>
    <p>${drill.glossaryIds.map(termButton).join(' ')}</p>
    ${references(drill.sourceIds)}</details>`;
}

export function renderResult(input, diagnosis, advice, trial = {}) {
  const { top, candidates, evaluations, notes, combinations, observation } = diagnosis;
  const drillIds = new Set(observation.normal ? [] : [
    advice.drillId, ...candidates.slice(0, 4).flatMap(cause => cause.practiceDrillIds),
    ...candidates.slice(0, 3).flatMap(cause => cause.movementCandidates.map(({ motion }) => motion.practiceDrillIds[0])),
  ].filter(Boolean));
  const recommended = drills.filter(drill => drillIds.has(drill.id));
  const otherDrills = drills.filter(drill => !drillIds.has(drill.id));
  const uncertain = evaluations.filter(item => !candidates.includes(item));
  return `<h2>診断結果</h2>
    <p><b>${names[input.shot] || '方向不明'} × ${input.height}</b> <span class="muted">距離：${input.dist}</span></p>
    ${trial.pending ? '' : `<div class="action">
      <h3>次のショットで試すこと</h3>
      ${advice.interventionLevel ? `<p class="tag">段階${advice.interventionLevel} · ${advice.name}</p>` : ''}
      <p>${mark(advice.action)}</p>
      ${advice.canTry ? `<button class="primary" data-trial="start" data-intervention="${advice.id}">この対策を試す</button>` : ''}
      <details><summary>理由と戻し方</summary>${trial.adviceDetails || `<dl class="explanation">
        <dt>なぜ試すか</dt><dd>${mark(advice.reason)}</dd>
        <dt>改善した場合に支持される仮説</dt><dd>${mark(advice.supports)}</dd>
        <dt>悪化時の戻し方</dt><dd>${mark(advice.reset)}</dd>
      </dl>`}<p>${advice.management}</p></details>
    </div>`}
    ${trial.flow || ''}
    <h3>原因仮説の上位候補</h3>
    <p class="muted">評価は観測症状の説明力です。発生確率は表示しません。</p>
    ${top.length ? `<ul class="top-hypotheses">${top.map(item => `<li>${item.name} <span class="tag">${item.rating}</span></li>`).join('')}</ul>` :
      '<p>観測から優先できる候補はありません。</p>'}
    <details id="analysis-tree"><summary>技術ばらしツリー・競合仮説</summary>
      <h3>原因ツリー</h3>
      <p><strong>観測</strong> ${diagnosis.observed.join('、') || '方向・高さ・距離を入力すると比較できます。'}</p>
      <p class="tag">L2–L3 条件付きの物理・インパクト・外乱の仮説</p>
      ${notes.map(note => `<p>${mark(note)}</p>`).join('')}
      ${combinations.length ? `<h4>組み合わせ候補</h4>${combinations.map(causeDetails).join('')}` : ''}
      ${candidates.length ? `<h4>個別候補</h4>${candidates.map(causeDetails).join('')}` : ''}
      <details><summary>情報不足・矛盾のある候補</summary>${uncertain.map(causeDetails).join('')}</details>
    </details>
    <details id="verification"><summary>練習場での検証</summary>
      <p>同じ目標・ボールで基準の球を記録し、一条件ずつ比較してください。</p>
      ${candidates.length ? list([...new Set(candidates.slice(0, 4).flatMap(item => item.verificationMethods))]) :
        '<p>通常の条件で球筋の再現性を観察してください。</p>'}
    </details>
    <details id="practice-drills"><summary>改善ドリル</summary>
      <p>練習は安全な打席で行い、痛みや違和感があれば中止してください。</p>
      ${recommended.map(drill => drillDetails(drill, true)).join('')}
      <details id="all-drills"><summary>${recommended.length ? 'その他のドリル' : 'ドリル一覧'}</summary>
        ${otherDrills.map(drill => drillDetails(drill, false)).join('')}
      </details>
    </details>
    <details id="diagnosis-sources"><summary>出典</summary>
      <p>登録資料の確認範囲を表示します。外部ページを開く場合は接続が必要です。</p>
      <ul>${sources.map(source => `<li id="source-${source.id}">${source.url ?
        `<a href="${source.url}">${source.name}</a>` : source.name} <span class="tag">${source.status}</span>
        <p>${mark(source.summary)}</p></li>`).join('')}</ul>
    </details>`;
}
