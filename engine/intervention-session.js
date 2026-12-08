const severe = ['テンプラ','トップ・チョロ'];
export const adverseOutcome = value => value === '悪化' || value === '逆方向のミス';
export const maxTrials = 3;

export const outcomes = ['改善','変化なし','悪化','逆方向のミス','判断不能'];

export function snapshot(input) {
  const { shot, height, dist, repeat, wind, practice } = input;
  return { shot, height, dist, repeat, wind, ...(practice ? { practice } : {}) };
}

function directions(shot) {
  return Number.isInteger(shot) && shot >= 0 && shot < 9
    ? [shot % 3 - 1, Math.floor(shot / 3) - 1] : null;
}

function compare(before, after, factors) {
  if (factors.wind || factors.fatigue || before.wind === '強風あり' || after.wind === '強風あり') return '判断不能';
  if (before.height !== '不明' && after.height !== '不明') {
    const oldContact = severe.includes(before.height);
    const newContact = severe.includes(after.height);
    if (oldContact && newContact && before.height !== after.height) return '逆方向のミス';
    if (oldContact !== newContact) return newContact ? '悪化' : '改善';
  }

  const oldDirection = directions(before.shot);
  const newDirection = directions(after.shot);
  const changes = [];
  if (oldDirection && newDirection && !severe.includes(before.height) && !severe.includes(after.height)) {
    if (oldDirection.some((value, index) => value * newDirection[index] < 0)) return '逆方向のミス';
    for (const [index, value] of oldDirection.entries()) changes.push(Math.abs(value) - Math.abs(newDirection[index]));
  }
  if (before.height !== '不明' && after.height !== '不明') {
    changes.push(Number(before.height !== '通常') - Number(after.height !== '通常'));
  }
  if (before.dist !== '不明' && after.dist !== '不明') {
    changes.push(Number(before.dist === '短い') - Number(after.dist === '短い'));
  }
  if (!changes.length || (changes.some(value => value > 0) && changes.some(value => value < 0))) return '判断不能';
  if (changes.some(value => value > 0)) return '改善';
  if (changes.some(value => value < 0)) return '悪化';
  return '変化なし';
}

export function evaluateAttempt(baseline, after, factors = {}) {
  const comparisons = baseline.map(before => compare(before, after, factors));
  const judgment = comparisons[0];
  return comparisons.every(result => result === judgment) ? judgment || '判断不能' : '判断不能';
}

export function reviewAttempts(records, sessionId, interventionId, comparisonId) {
  const trials = records.filter(record =>
    record.intervention?.sessionId === sessionId && record.intervention.id === interventionId &&
    (comparisonId === undefined || record.intervention.comparisonId === comparisonId));
  const results = trials.map(record => record.intervention.outcome);
  const improved = results.filter(value => value === '改善').length;
  const noChange = results.filter(value => value === '変化なし').length;
  const failed = results.filter(value => ['変化なし','悪化','逆方向のミス'].includes(value)).length;
  const adverse = results.some(adverseOutcome);
  const cohorts = new Map();
  for (const record of trials) {
    const { comparisonId: key, outcome } = record.intervention;
    if (!cohorts.has(key)) cohorts.set(key, []);
    cohorts.get(key).push(outcome);
  }
  const reproducible = [...cohorts.values()].some(group =>
    group.filter(value => value === '改善').length >= 2 &&
    group.every(value => value === '改善' || value === '判断不能'));
  return { trials, improved, noChange, failed, adverse, reproducible };
}

export function canRetry(review) {
  return !review.adverse && !review.reproducible && review.noChange < 2 && review.trials.length < maxTrials;
}

export function measurementEvidence(practice) {
  const observations = [];
  const face = practice?.face;
  const path = practice?.path;
  if (Number.isFinite(face) && Number.isFinite(path)) {
    const delta = face - path;
    if (Math.abs(delta) > 1) {
      const support = delta > 0 ? 'F03' : 'F04';
      const conflict = delta > 0 ? 'F04' : 'F03';
      observations.push({ support, conflict, description: '測定したフェース角とパスの差。曲がりへの作用は打点と合わせて評価します。' });
    }
  }
  const strike = {
    ヒール: { support: 'I01', conflict: 'I02' },
    トゥ: { support: 'I02', conflict: 'I01' },
    上: { support: 'I04', conflict: 'I03' },
    下: { support: 'I03', conflict: 'I04' },
    中央: { conflicts: ['I01','I02','I03','I04'] },
  }[practice?.strike];
  if (strike) observations.push({ ...strike, description: '任意入力の打点。接触位置の観測を、曲がりの原因判定と分けて扱います。' });
  return observations;
}
