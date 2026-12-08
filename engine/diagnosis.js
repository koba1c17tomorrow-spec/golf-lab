import { physicalEdges, relation } from '../data/physics.js';
import { motionCauses, physicalCauses } from '../data/causes.js';

export const names = ['プルフック','フック','プッシュフック','プル','ストレート','プッシュ','プルスライス','スライス','プッシュスライス'];
export const options = {
  height: ['通常','低い','高い','吹け上がる','失速・落下','テンプラ','トップ・チョロ','不明'],
  dist: ['不明','通常','短い','長い'],
  repeat: ['単発・不明','同じミス頻発','左右にばらつく','高さもばらつく'],
  wind: ['弱風・不明','強風あり'],
};
const heightIds = ['normal','low','high','balloon','drop','sky','top','heightUnknown'];
const labels = {
  startLeft: '左出球', startRight: '右出球', bendLeft: '左曲がり', bendRight: '右曲がり',
  low: '低弾道', high: '高弾道', balloon: '吹け上がり', drop: '失速・落下',
  sky: 'テンプラ', top: 'トップ・チョロ', short: '距離不足', long: '距離増加',
  mixed: '左右にばらつく', heightMixed: '高さがばらつく', strongWind: '強風',
};
const compound = {
  leftFade: ['startLeft', 'bendRight'], rightDraw: ['startRight', 'bendLeft'],
  straightLeft: ['startLeft'], straightRight: ['startRight'],
};
const secondary = new Set(['S03', 'S04']);
const motionByTarget = new Map(physicalCauses.map(cause => [
  cause.id,
  motionCauses.flatMap(motion => motion.edges.filter(edge => edge.to === cause.id)
    .map(edge => ({ motion, edge }))),
]));

function observe(input) {
  const shot = Number.isInteger(input.shot) && input.shot >= 0 && input.shot < 9 ? input.shot : null;
  const start = shot === null ? null : shot % 3 - 1;
  const bend = shot === null ? null : Math.floor(shot / 3) - 1;
  const height = heightIds[options.height.indexOf(input.height)] || 'heightUnknown';
  const contact = height === 'sky' || height === 'top';
  const strongWind = input.wind === '強風あり';
  const mixed = input.repeat === '左右にばらつく';
  const heightMixed = input.repeat === '高さもばらつく';
  const symptoms = new Set();
  const signals = new Set();
  if (!contact) {
    if (start) symptoms.add(start < 0 ? 'startLeft' : 'startRight');
    if (bend) symptoms.add(bend < 0 ? 'bendLeft' : 'bendRight');
    if (shot === 6) signals.add('leftFade');
    if (shot === 2) signals.add('rightDraw');
    if (shot === 3) signals.add('straightLeft');
    if (shot === 5) signals.add('straightRight');
  }
  if (Object.hasOwn(labels, height)) symptoms.add(height);
  if (input.dist === '短い') symptoms.add('short');
  if (input.dist === '長い') symptoms.add('long');
  if (strongWind) symptoms.add('strongWind');
  if (mixed) symptoms.add('mixed');
  if (heightMixed) symptoms.add('heightMixed');
  return {
    shot, start, bend, height, contact, strongWind, mixed, heightMixed, symptoms,
    signals: new Set([...signals, ...symptoms]),
    normal: shot === 4 && height === 'normal' && (input.dist === '通常' || input.dist === '不明') &&
      !strongWind && !mixed && !heightMixed,
  };
}

function evaluate(cause, observation) {
  const { signals, symptoms, strongWind, contact, shot, height } = observation;
  const matched = new Set(cause.supportingObservations.filter(id => signals.has(id))
    .flatMap(id => compound[id] || [id]).filter(id => !cause.unaccountedObservations.includes(id)));
  const conflicts = cause.conflictingObservations.filter(id => signals.has(id));
  const contactLimited = contact && !['B', 'I', 'E'].includes(cause.category);
  if (contactLimited) matched.clear();
  const supported = [...matched];
  const unexplained = [...symptoms].filter(id => !matched.has(id));
  const weakened = cause.applicabilityConditions.some(condition => condition.includes('計測')) ||
    (strongWind && ![ 'I05', 'I06' ].includes(cause.id)) ||
    (shot === null && ['F','P','S','I'].includes(cause.category) && !contact) ||
    (height === 'heightUnknown' && ['I','L','S','V'].includes(cause.category)) ||
    (cause.category === 'E') ||
    (cause.applicabilityConditions.length > 0 && supported.length === 1);
  let rating = '情報不足';
  if (conflicts.length && !strongWind) rating = '観測と矛盾';
  else if (supported.length && weakened) rating = '条件付きで整合';
  else if (supported.length > 1) rating = '複数症状に整合';
  else if (supported.length) rating = '部分的に整合';

  const weight = id => id === 'sky' || id === 'top' ? 4 : id === 'short' || id === 'long' ? 0.5 : 1;
  const score = supported.reduce((sum, id) => sum + weight(id), 0) -
    Number(weakened) * 0.25 - Number(secondary.has(cause.id)) * 0.5;
  return {
    ...cause, rating, supported, unexplained, conflicts, score,
    paths: physicalEdges.filter(edge => edge.from === cause.id || edge.to === cause.id),
    movementCandidates: motionByTarget.get(cause.id),
  };
}

function combinations(candidates, observation) {
  const byCoverage = new Map();
  const best = candidates.slice(0, 14);
  for (const [index, first] of best.entries()) {
    for (const second of best.slice(index + 1)) {
      const pairing = relation(first.id, second.id);
      if (pairing.type === '排他' || pairing.type === '同一因果経路') continue;
      if (first.category === 'E' || second.category === 'E' ||
        secondary.has(first.id) || secondary.has(second.id)) continue;
      if (!first.supported.some(id => !second.supported.includes(id)) ||
          !second.supported.some(id => !first.supported.includes(id))) continue;
      const ids = new Set([...first.supported, ...second.supported]);
      const betterSingle = candidates.some(candidate => [...ids].every(id => candidate.supported.includes(id)));
      if (betterSingle) continue;
      const signature = [...ids].sort().join('/');
      const weakened = pairing.type === '条件付き両立' || observation.strongWind || observation.shot === null ||
        (observation.height === 'heightUnknown' && [first, second].some(item => ['I','L','S','V'].includes(item.category))) ||
        [first, second].some(item => item.applicabilityConditions.some(condition => condition.includes('計測')));
      const hypothesis = {
        id: first.id + '+' + second.id, name: first.name + ' ＋ ' + second.name,
        description: '別々の症状を補う組み合わせ。両方が同時に成立するかを確認する。',
        rating: weakened ? '条件付きで整合' : '複数症状に整合',
        supported: [...ids], unexplained: [...observation.symptoms].filter(id => !ids.has(id)), conflicts: [],
        applicabilityConditions: [...new Set([...first.applicabilityConditions, ...second.applicabilityConditions, pairing.condition].filter(Boolean))],
        pairing: pairing.type,
        score: first.score + second.score - (weakened ? 0.75 : 0.35),
        verificationMethods: [...first.verificationMethods, ...second.verificationMethods],
        refutationConditions: [...first.refutationConditions, ...second.refutationConditions],
        sourceIds: [...new Set([...first.sourceIds, ...second.sourceIds])], components: [first.id, second.id],
        evidenceType: '独自推論',
      };
      if ((byCoverage.get(signature)?.score ?? -Infinity) < hypothesis.score) {
        byCoverage.set(signature, hypothesis);
      }
    }
  }
  return [...byCoverage.values()].sort((a, b) => b.score - a.score || a.id.localeCompare(b.id)).slice(0, 3);
}

export function diagnose(input) {
  const observation = observe(input);
  const evaluations = physicalCauses.map(cause => evaluate(cause, observation));
  const candidates = evaluations.filter(item => item.supported.length && item.rating !== '観測と矛盾')
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
  const notes = [];
  if (observation.contact) notes.push('テンプラ・トップでは通常の方向診断より接触異常を優先。');
  if (!observation.contact && observation.shot !== null) {
    notes.push('芯打ちでは出球方向はフェース角、曲がりは主にフェイストゥパスの影響を受けます。');
    if (observation.shot === 8 || observation.shot === 0) {
      notes.push('この球筋からクラブパスの絶対方向は確定できません。');
    }
    if (observation.bend === 0) notes.push('曲がりが小さくても、ギア効果とフェイストゥパスが相殺している可能性があります。');
  }
  if (observation.strongWind) notes.push('強風で曲がり・高さ・距離の推定を弱めています。');
  if (observation.shot === null) notes.push('方向不明のため、横方向の候補は断定できません。');
  if (observation.height === 'heightUnknown') notes.push('高さ不明のため、上下打点・ロフト・スピンの推定を弱めています。');
  if (observation.symptoms.has('short')) notes.push('距離不足は芯外しと整合する場合があり、初速や風も確認します。');

  const gear = candidates.find(item => item.id === (observation.bend > 0 ? 'I01' : 'I02'));
  const combined = combinations(candidates, observation);
  const individual = candidates[0];
  const complementary = combined.find(item => item.score > (individual?.score ?? 0));
  const curvature = candidates.find(item => item.id === (observation.bend > 0 ? 'F03' : 'F04'));
  const alternatives = curvature && gear ? [curvature, gear] : [];
  const distinct = candidates.filter(item => !individual || item === individual ||
    relation(item.id, individual.id).type !== '同一因果経路');
  const top = [...new Set([individual, ...alternatives, complementary, ...distinct])]
    .filter(Boolean).slice(0, 3);
  if (alternatives.length) notes.push('フェイストゥパスと左右打点は、球筋だけでは切り分けられない競合仮説です。');
  const observed = [...observation.symptoms].map(observationLabel);
  return { observation, top, candidates, combinations: combined, evaluations, notes, observed, alternatives };
}

export const observationLabel = id => labels[id];
