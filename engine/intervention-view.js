import { interventionById } from '../data/interventions.js';
import { diagnose, names } from './diagnosis.js';
import { adverseOutcome, canRetry, measurementEvidence, outcomes, reviewAttempts } from './intervention-session.js';
import { practiceRecommendations, reviewOnlyRecommendations } from './recommendation.js';
import { mark, references, termButton } from './result-view.js';

export const shotLabel = shot => `${names[shot.shot] || '方向不明'} ／ ${shot.height} ／ 距離：${shot.dist}`;

function measurementLabel(practice) {
  if (!practice) return '';
  const values = [
    practice.strike && '打点 ' + practice.strike,
    Number.isFinite(practice.face) && 'フェース角 ' + practice.face + '°',
    Number.isFinite(practice.path) && 'クラブパス ' + practice.path + '°',
    Number.isFinite(practice.spin) && 'スピン量 ' + practice.spin + ' rpm',
  ].filter(Boolean);
  return values.length ? `<p class="muted">${mark(values.join(' ／ '))}</p>` : '';
}

export function interventionDetails(item) {
  return `<dl class="explanation">
    <dt>成立条件</dt><dd>${mark(item.conditions)}</dd>
    <dt>なぜ試すか</dt><dd>${mark(item.explanation)}</dd>
    <dt>期待する変化</dt><dd>${mark(item.expectedChanges)}</dd>
    <dt>改善した場合に考えられること</dt><dd>${mark(item.supports || item.alternativeExplanations)}</dd>
    <dt>悪化の目安・副作用</dt><dd>${mark(item.worseningSigns)}</dd>
    <dt>戻し方</dt><dd>${mark(item.resetMethod)}</dd>
  </dl><p>${item.glossaryIds.map(termButton).join(' ')}</p>
  <p class="muted">${item.practiceDrillIds.map(id => `<a href="#drill-${id}" data-drill-link>${id} の練習ドリル</a>`).join(' ／ ')}</p>
  ${references(item.sourceIds)}`;
}

function pendingView(pending, item, mode) {
  if (pending.collectingBaseline) {
    return `<section class="action" id="trial-panel" aria-label="対策前の記録">
      <h3>対策前の記録 · ${item.name}</h3>
      <p>普段の条件で打った球を入力して追加してください。変更は基準球の記録後に始めます。</p>
      <p>基準 ${pending.baseline.length} 球</p>
      <button data-trial="baseline">入力を基準球に追加</button>
      <button class="primary" data-trial="begin">対策を試して次の球を入力</button>
      <button data-trial="cancel">この比較を中止</button>
    </section>`;
  }
  return `<section class="action" id="trial-panel" aria-label="対策後の記録">
    <h3>次のショットを入力</h3>
    <p><strong>${item.name}</strong> · ${mark(item.action)}</p>
    <p>上の弾道図・高さ・距離で対策後の球を入力してください。分からない項目は不明のままで記録できます。</p>
    ${mode === 'practice' ? '<p class="muted">打点・計測は任意です。</p>' : ''}
    <button data-trial="inputs">球筋入力へ</button>
    <fieldset class="trial-factors">
      <legend>比較に影響した条件</legend>
      <label><input type="checkbox" data-factor="wind"${pending.factors.wind ? ' checked' : ''}> 風が変化した</label>
      <label><input type="checkbox" data-factor="fatigue"${pending.factors.fatigue ? ' checked' : ''}> 疲労・体調が変化した</label>
      <label>手応え（任意） <select id="trial-impression">
        <option value="">記入なし</option>
        ${outcomes.map(result => `<option${pending.factors.impression === result ? ' selected' : ''}>${result}</option>`).join('')}
      </select></label>
    </fieldset>
    <p id="trial-save-error" role="status"></p>
    <button class="primary" data-trial="record"${pending.entered ? '' : ' disabled'}>対策後の球を記録</button>
    <button data-trial="cancel">この比較を中止</button>
  </section>`;
}

function comparisonView(last, review, sessionReview, needsReset, namesById) {
  const item = interventionById.get(last.intervention.id);
  const { baseline, outcome, factors } = last.intervention;
  const targetNames = item.targetCauseIds.map(id => namesById.get(id)).filter(Boolean).join('、');
  const reasoning = review.reproducible ? '同じ対策で改善が複数球に再現しました。いまの変更を維持し、別の変更を重ねずに観察してください。' :
    outcome === '改善' ? 'この球では改善しました。同条件でもう一球試して再現性を確認できます。' :
    outcome === '判断不能' ? '比較できる観測が不足したか、交絡・症状間の相反があります。条件がそろってから再評価してください。' :
    review.noChange >= 2 ? '同じ変更で変化が繰り返し見られないため、このセッションでは別の対策を優先します。' :
    'この一打だけでは変更の効果を判断しきれません。';
  const beforeCandidates = new Set(baseline.flatMap(shot => diagnose(shot).candidates.map(cause => cause.id)));
  const afterCandidates = new Set(diagnose(last).candidates.map(cause => cause.id));
  const remaining = item.targetCauseIds.filter(id => afterCandidates.has(id)).map(id => namesById.get(id));
  const absent = item.targetCauseIds.filter(id => beforeCandidates.has(id) && !afterCandidates.has(id)).map(id => namesById.get(id));
  const retry = canRetry(review) && canRetry(sessionReview) ? '<button data-trial="repeat">同じ対策でもう一球</button>' : '';
  return `<section id="trial-summary" aria-label="対策前後の比較">
    <h3>対策前後の比較</h3>
    <p><strong>${item.name} · ${outcome}</strong></p>
    <details><summary>基準 ${baseline.length}球と対策後の詳細</summary>
      <ol>${baseline.map(shot => `<li>${shotLabel(shot)}${measurementLabel(shot.practice)}</li>`).join('')}</ol>
      <p>対策後 ${shotLabel(last)}</p>${measurementLabel(last.practice)}
      ${factors.impression ? `<p>手応え ${factors.impression}</p>` : ''}
      ${factors.wind || factors.fatigue ? '<p>風・疲労などの条件変化あり。</p>' : ''}
    </details>
    <p>同じ対策で比較 ${review.trials.length}球 ／ 改善 ${review.improved}球</p>
    <h4>原因仮説の再評価</h4>
    <p>${reasoning} 結果から原因を確定したり否定したりすることはできません。</p>
    <p class="muted">検証対象 ${targetNames}</p>
    ${remaining.length ? `<p>対策後も症状に整合 ${remaining.join('、')}</p>` : ''}
    ${absent.length ? `<p>対策後に対応症状が観測されなかった候補 ${absent.join('、')}</p>` : ''}
    <p>${mark(item.alternativeExplanations)}</p>
    ${review.adverse ? `<p>変更を戻す方法 ${mark(item.resetMethod)}</p>` : ''}
    ${needsReset ? '<button class="primary" data-trial="reset">変更前の状態に戻した</button>' : ''}
    ${retry}
  </section>`;
}

export function historyDetail(record) {
  const item = interventionById.get(record.intervention?.id);
  if (!item) return '';
  const { baseline, outcome } = record.intervention;
  return `<details><summary>対策：${item.name}（${outcome}）</summary>
    <p>基準 ${baseline.length} 球</p><ol>${baseline.map(shot => `<li>${shotLabel(shot)}${measurementLabel(shot.practice)}</li>`).join('')}</ol>
    <p>対策後 ${shotLabel(record)}</p>${measurementLabel(record.practice)}</details>`;
}

export function renderTrial(state, diagnosis, session, records, namesById) {
  const pending = session.pending && interventionById.get(session.pending.interventionId);
  if (pending) return pendingView(session.pending, pending, session.mode);
  const last = records.findLast(record => record.intervention?.sessionId === session.id);
  const trial = last?.intervention;
  const needsReset = trial && adverseOutcome(trial.outcome) && trial.attemptId !== session.resetAttemptId;
  const practiceItems = practiceRecommendations(diagnosis);
  const related = practiceItems.filter(item => item.applicableSymptoms.some(id => diagnosis.observation.symptoms.has(id)));
  const other = practiceItems.filter(item => !related.includes(item));
  function practiceItem(item) {
    const review = reviewAttempts(records, session.id, item.id);
    return `<details><summary>${item.name}</summary><p>${mark(item.action)}</p>
        ${interventionDetails(item)}
        ${!needsReset && canRetry(review) ? `<button data-trial="start" data-intervention="${item.id}">この検証を始める</button>` : ''}</details>`;
  }
  const evidence = session.mode === 'practice' ? measurementEvidence(state.practice) : [];
  return `${last ? comparisonView(last, reviewAttempts(records, session.id, trial.id, trial.comparisonId), reviewAttempts(records, session.id, trial.id), needsReset, namesById) : ''}
    ${evidence.length ? `<details id="measured-support"><summary>任意計測による支持・反証</summary>
      <ul>${evidence.map(item => `<li>${mark(item.description)} ${item.support ? '支持 ' + namesById.get(item.support) : ''}
        ${item.conflict || item.conflicts ? '反証候補 ' + (item.conflicts || [item.conflict]).map(id => namesById.get(id)).join('、') : ''}</li>`).join('')}</ul>
      </details>` : ''}
    ${session.mode === 'practice' ? `<details id="practice-interventions"><summary>段階C · 練習場での対策・検証</summary>
      ${related.map(practiceItem).join('')}
      <details id="other-practice-interventions"><summary>その他の練習対策</summary>${other.map(practiceItem).join('')}</details>
    </details>
    ${!needsReset && reviewOnlyRecommendations(diagnosis).length ? `<details><summary>原因を確認済みの場合に限る段階B</summary>
      ${reviewOnlyRecommendations(diagnosis).map(item => `<details><summary>${item.name}</summary>
        <p>${mark(item.action)}</p>${interventionDetails(item)}
        ${canRetry(reviewAttempts(records, session.id, item.id)) ? `<button data-trial="start" data-intervention="${item.id}">成立条件を確認済み・比較を始める</button>` : ''}</details>`).join('')}
    </details>` : ''}` : ''}
    ${last && !needsReset ? '<button data-trial="new">新しい検証セッション</button>' : ''}`;
}
