import { interventions } from '../data/interventions.js';
import { reviewAttempts } from './intervention-session.js';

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

export function recommend(input, diagnosis, { records = [], sessionId } = {}) {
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
  const completedA = new Set(records.filter(record => record.intervention?.sessionId === sessionId &&
    record.intervention.id.startsWith('IA') && ['変化なし','悪化','逆方向のミス'].includes(record.intervention.outcome))
    .map(record => record.intervention.id));

  const scored = eligible.map((item, order) => {
    const review = reviewAttempts(records, sessionId, item.id);
    const diagnosticMatch = item.targetCauseIds.some(id => diagnosis.top.some(hypothesis => hypothesis.id === id));
    let score = (item.interventionLevel === 'A' && completedA.size < 2 ? 4 : 0) +
      Number(item.id === preferred) * (strongWind || contact ? 8 : 3) + Number(diagnosticMatch) -
      review.failed * 9 - Number(review.adverse) * 3 - Number(review.reproducible) * 2 - order / 100;
    if (input.repeat === '同じミス頻発' && item.interventionLevel === 'A' && !review.failed) score += 1;
    return { item, score, failed: review.failed };
  });
  scored.sort((a,b) => b.score - a.score);
  const next = scored.find(candidate => candidate.failed === 0);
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
