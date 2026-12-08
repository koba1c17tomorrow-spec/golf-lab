import { interventionById, interventions } from '../data/interventions.js';
import { adverseOutcome, maxTrials, reviewAttempts } from './intervention-session.js';

const management = '危険なホールでは、普段のキャリーで安全な着地点を狙えるクラブ（FW・UTなど）を選ぶこともできます。';
const stageBReviewOnly = new Set(['IB05','IB06','IB07','IB08','IB09']);

function recommendation(item) {
  return {
    ...item,
    reason: item.explanation,
    supports: '関連する設定や物理仮説を次の比較候補にできます。' + item.alternativeExplanations,
    reset: item.resetMethod,
    drillId: item.practiceDrillIds[0],
    management,
    canTry: true,
  };
}

export function targetCauseIds(diagnosis) {
  return new Set(diagnosis.top.flatMap(hypothesis => hypothesis.components || [hypothesis.id]));
}

export function recommend(input, diagnosis, { records = [], sessionId, resetAttemptId } = {}) {
  const latest = sessionId && records.findLast(record => record.intervention?.sessionId === sessionId);
  const trial = latest?.intervention;
  const previous = interventionById.get(trial?.id);
  if (previous && adverseOutcome(trial.outcome) && trial.attemptId !== resetAttemptId) {
    return {
      id: 'reset', action: previous.resetMethod, reason: '前回の変更後に球筋が悪化したか、反対側へ外れました。',
      supports: '元の状態に戻した後、球筋を観察します。この結果だけで原因は決まりません。',
      reset: previous.resetMethod, management,
    };
  }
  if (previous && trial.outcome === '改善' &&
      reviewAttempts(records, sessionId, trial.id, trial.comparisonId).reproducible &&
      !previous.contraindications.some(id => diagnosis.observation.symptoms.has(id)) &&
      !diagnosis.observation.strongWind && !diagnosis.observation.contact &&
      !diagnosis.observation.mixed && (diagnosis.observation.normal ||
        (input.shot === latest.shot && input.height === latest.height && input.dist === latest.dist &&
          input.repeat === latest.repeat && input.wind === latest.wind))) {
    return {
      id: 'maintain-intervention', action: '「' + previous.name + '」を続け、ほかの項目はそのままにしてください。',
      reason: '同じ基準と比べて複数球で改善しました。', supports: '改善と原因の関係は引き続き観察します。',
      reset: previous.resetMethod, management,
    };
  }
  const { normal, contact, strongWind, mixed, start, symptoms, height } = diagnosis.observation;
  if (normal || !symptoms.size) {
    return normal ? {
      id: 'maintain', action: '通常のセットアップを維持する。', reason: '観測した弾道に明確な修正のきっかけがありません。',
      supports: '条件をそろえた複数球で通常の弾道が再現するか確認。', reset: '変更は不要です。', management,
    } : {
      id: 'observe', action: '次の球で出球、曲がり、高さ、距離のうち見えた項目を記録する。',
      reason: '観測から比較できる症状が不足しています。', supports: '観測が増えたら候補を評価します。',
      reset: '構えと振り方を維持してください。', management,
    };
  }

  const eligible = interventions.filter(item => item.interventionLevel !== 'C' &&
    !stageBReviewOnly.has(item.id) && item.applicableSymptoms.some(id => symptoms.has(id)) &&
    !item.contraindications.some(id => symptoms.has(id)));
  if (!eligible.length) {
    return { id: 'observe', action: '目標を一つ選び、同じ構えで次の球を観察する。',
      reason: '条件に合う小さな変更を選べるだけの観測がありません。', supports: '同じ条件で再現する症状を記録します。',
      reset: '構えと振り方を維持してください。', management };
  }
  const preferred = strongWind ? 'IA01' : contact ? (height === 'sky' ? 'IA06' : 'IA07') :
    mixed ? 'IA03' : start ? 'IA02' : ['low','high','balloon','drop'].includes(height) ? 'IA05' : null;
  const targets = targetCauseIds(diagnosis);
  const reviews = new Map(eligible.map(item => [item.id, reviewAttempts(records, sessionId, item.id)]));
  const completedA = eligible.filter(item => item.interventionLevel === 'A' &&
    (reviews.get(item.id).noChange >= 2 || reviews.get(item.id).adverse)).length;

  const scored = eligible.map((item, order) => {
    const review = reviews.get(item.id);
    const diagnosticMatch = item.targetCauseIds.some(id => targets.has(id));
    let score = (item.interventionLevel === 'A' && completedA < 2 ? 4 : 0) +
      Number(item.id === preferred) * (strongWind || contact ? 8 : 3) + Number(diagnosticMatch) -
      review.noChange * 2 - review.trials.length * 0.25 - order / 100;
    if (input.repeat === '同じミス頻発' && item.interventionLevel === 'A' && !review.failed) score += 1;
    return { item, score, eligible: !review.adverse && review.noChange < 2 && review.trials.length < maxTrials };
  });
  scored.sort((a,b) => b.score - a.score);
  const next = scored.find(candidate => candidate.eligible);
  if (next) return recommendation(next.item);
  return {
    id: 'observe', action: '変更を戻し、同じ条件で次の球の出方を観察する。',
    reason: 'このセッションで試せるコース向けの変更からは、まだ改善が再現していません。',
    supports: '練習場で別の仮説を比較するか、条件をそろえて新しいセッションで試せます。',
    reset: '最後に変更した一項目を比較前の状態に戻してください。', management,
  };
}

export function practiceRecommendations(diagnosis) {
  const matching = interventions.filter(item => item.interventionLevel === 'C' &&
    item.applicableSymptoms.some(id => diagnosis.observation.symptoms.has(id)));
  return [...new Set([...matching, ...interventions.filter(item => item.interventionLevel === 'C')])];
}

export function reviewOnlyRecommendations(diagnosis) {
  return interventions.filter(item => stageBReviewOnly.has(item.id) &&
    item.applicableSymptoms.some(id => diagnosis.observation.symptoms.has(id)) &&
    !item.contraindications.some(id => diagnosis.observation.symptoms.has(id)));
}
