import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { causes, motionCauses, physicalCauses } from '../data/causes.js';
import { drills } from '../data/drills.js';
import { glossary } from '../data/glossary.js';
import { sources } from '../data/sources.js';
import { diagnose, names, observationLabel, options } from '../engine/diagnosis.js';
import { recommend } from '../engine/recommendation.js';

const base = { shot: 8, height: '通常', dist: '通常', repeat: '単発・不明', wind: '弱風・不明' };
const model = fields => diagnose({ ...base, ...fields });
const advice = fields => recommend({ ...base, ...fields }, model(fields));
const ids = result => result.candidates.map(cause => cause.id);

test('球筋・方向不明、高さ、距離、再現性、風の全組み合わせが安全に評価できる', () => {
  let total = 0;
  for (const shot of [...names.keys(), null]) {
    for (const height of options.height) {
      for (const dist of options.dist) {
        for (const repeat of options.repeat) {
          for (const wind of options.wind) {
            const input = { shot, height, dist, repeat, wind };
            const result = diagnose(input);
            assert.ok(result.top.length <= 3);
            assert.ok(result.combinations.length <= 3);
            assert.ok(recommend(input, result).action);
            for (const item of [...result.evaluations, ...result.combinations]) {
              assert.equal(new Set([...item.supported, ...item.unexplained]).size, result.observation.symptoms.size);
              assert.ok([...item.supported, ...item.unexplained].every(observationLabel));
            }
            total++;
          }
        }
      }
    }
  }
  assert.equal(total, 2560);
});

test('芯打ちの曲がりと相対・絶対パス、打点の競合仮説', () => {
  const pullSlice = model({ shot: 6 });
  assert.ok(ids(pullSlice).includes('P01'));
  assert.ok(ids(pullSlice).includes('I01'));
  assert.equal(pullSlice.evaluations.find(item => item.id === 'F04').rating, '観測と矛盾');
  for (const [shot, expected] of [[8, 'I01'], [0, 'I02']]) {
    const result = model({ shot });
    assert.ok(ids(result).includes(expected));
    assert.ok(!ids(result).some(id => id === 'P01' || id === 'P02'));
    assert.ok(result.notes.some(note => note.includes('絶対方向は確定できません')));
  }
  assert.ok(model({ shot: 4 }).notes.some(note => note.includes('相殺')));
});

test('低弾道・距離不足・吹け上がりを区別し、症状を補う仮説だけ結合する', () => {
  const lowPush = model({ shot: 8, height: '低い', dist: '短い' });
  for (const id of ['I01','I03','L01','V01']) assert.ok(ids(lowPush).includes(id));
  assert.ok(lowPush.combinations.some(item => item.supported.length > 1));
  assert.ok(lowPush.evaluations.find(item => item.id === 'I01').unexplained.includes('low'));
  const lowHook = model({ shot: 0, height: '低い' });
  for (const id of ['F04','I02','I03']) assert.ok(ids(lowHook).includes(id));
  const balloon = model({ shot: 7, height: '吹け上がる' });
  for (const id of ['F03','I01','S01']) assert.ok(ids(balloon).includes(id));
  assert.equal(new Set(balloon.combinations.map(item => item.supported.slice().sort().join('/'))).size, balloon.combinations.length);
});

test('テンプラとトップでは方向由来の候補を抑え、上下接触を優先', () => {
  for (const [height, expected] of [['テンプラ','I05'],['トップ・チョロ','I06']]) {
    const result = model({ height, dist: '短い' });
    assert.equal(result.top[0].id, expected);
    assert.ok(!ids(result).includes('F03'));
    assert.equal(advice({ height }).id, height === 'テンプラ' ? 'IA06' : 'IA07');
  }
  assert.notEqual(physicalCauses.find(item => item.id === 'A01').description,
    physicalCauses.find(item => item.id === 'B03').description);
});

test('左右両方のミス、強風、情報不足、通常弾道の応急助言', () => {
  assert.equal(advice({ repeat: '左右にばらつく' }).id, 'IA03');
  const windy = model({ shot: 8, wind: '強風あり' });
  assert.ok(windy.candidates.every(item => item.rating === '条件付きで整合'));
  assert.equal(advice({ wind: '強風あり' }).id, 'IA01');
  const unknown = model({ shot: null, height: '不明', dist: '不明' });
  assert.equal(unknown.top.length, 0);
  assert.ok(unknown.notes.some(note => note.includes('高さ不明')));
  assert.equal(advice({ shot: 4 }).id, 'maintain');
});

test('原因・エッジ・ドリル・用語・出典が一意で、参照先が存在する', () => {
  assert.ok(physicalCauses.length >= 30);
  assert.ok(motionCauses.length >= 40);
  assert.ok(drills.length >= 20);
  assert.ok(Object.keys(glossary).length >= 50);
  const uniqueIds = items => {
    const index = new Set(items.map(item => item.id));
    assert.equal(index.size, items.length);
    return index;
  };
  uniqueIds(causes);
  const impactIds = uniqueIds(physicalCauses);
  const drillIds = uniqueIds(drills);
  const sourceIds = uniqueIds(sources.filter(item => item.status !== '未確認'));
  for (const item of [...causes, ...drills]) {
    assert.ok(item.sourceIds.length && item.sourceIds.every(id => sourceIds.has(id)));
    assert.ok(item.glossaryIds.length && item.glossaryIds.every(id => Object.hasOwn(glossary, id)));
    if (item.practiceDrillIds) assert.ok(item.practiceDrillIds.length && item.practiceDrillIds.every(id => drillIds.has(id)));
  }
  for (const item of motionCauses) {
    assert.ok(item.edges.length);
    assert.equal(new Set(item.edges.map(edge => edge.to)).size, item.edges.length);
    for (const edge of item.edges) {
      assert.ok(impactIds.has(edge.to), '全辺が動作層から物理層へ向かうので循環しない');
      assert.ok(edge.condition && edge.sourceIds.every(id => sourceIds.has(id)));
    }
  }
});

test('公開する実行時モジュールがService Workerのプリキャッシュに含まれる', () => {
  const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  for (const file of ['data/causes.js', 'data/drills.js', 'data/glossary.js', 'data/sources.js',
    'engine/diagnosis.js', 'engine/recommendation.js', 'engine/result-view.js',
    'data/physics.js', 'data/interventions.js', 'engine/intervention-session.js', 'engine/intervention-view.js']) {
    assert.ok(sw.includes("'" + file + "'"), file);
  }
});

test('物理的な排他・補完・条件付き両立を判定し、同一経路の重複を防ぐ', async () => {
  const { physicalEdges, relation, observationNodes } = await import('../data/physics.js');
  for (const [a,b] of [['I01','I02'],['A01','A02'],['I03','I05'],['S01','S02']]) {
    assert.equal(relation(a,b).type, '排他');
  }
  for (const [a,b] of [['A01','S01'],['L02','O01'],['I03','S01'],['F03','S03'],['V02','O01']]) {
    assert.equal(relation(a,b).type, '同一因果経路');
  }
  assert.equal(relation('F03','S04').type, '条件付き両立');
  assert.match(relation('I01','I03').condition, /ヒール下側/);
  assert.equal(relation('F01','V01').type, '補完');
  const all = new Set([...physicalCauses, ...observationNodes].map(item => item.id));
  const checked = new Set();
  function visit(id, path) {
    assert.ok(!path.has(id), '物理経路は循環しない');
    if (checked.has(id)) return;
    for (const edge of physicalEdges.filter(item => item.from === id)) {
      assert.ok(all.has(edge.to) && edge.condition && edge.sourceIds.every(id => sources.some(source => source.id === id)));
      visit(edge.to, new Set([...path, id]));
    }
    checked.add(id);
  }
  for (const edge of physicalEdges) {
    assert.ok(all.has(edge.from));
    visit(edge.from, new Set());
  }
  const result = model({ shot: 8, height: '吹け上がる', dist: '短い' });
  for (const item of result.combinations) {
    assert.ok(['補完','条件付き両立'].includes(relation(...item.components).type));
  }
  assert.deepEqual(result.alternatives.map(item => item.id), ['F03','I01']);
});

test('方向・高さ・距離が不明なら検証行動を強制せず、成功しなかった対策はその回だけ順位を下げる', () => {
  const unknown = { ...base, shot: null, height: '不明', dist: '不明' };
  const diagnosis = diagnose(unknown);
  assert.equal(diagnosis.top.length, 0);
  assert.equal(recommend(unknown, diagnosis).id, 'observe');
  assert.equal(recommend(base, diagnose(base)).id, 'IA02');
  const records = [{ intervention: { id: 'IA02', sessionId: 'a', outcome: '変化なし' } }];
  assert.equal(recommend(base, diagnose(base), { records, sessionId: 'a' }).id, 'IA02');
  assert.notEqual(recommend(base, diagnose(base), { records: [...records, ...records], sessionId: 'a' }).id, 'IA02');
  assert.equal(recommend(base, diagnose(base), { records, sessionId: 'b' }).id, 'IA02');
  const top = { ...base, height: 'トップ・チョロ' };
  const repeated = ['IA07','IA07','IA10','IA10'].map(id => ({ intervention: { id, sessionId: 'a', outcome: '変化なし' } }));
  assert.equal(recommend(top, diagnose(top), { records: repeated, sessionId: 'a' }).id, 'observe');
  assert.equal(recommend(top, diagnose(top), { records: repeated, sessionId: 'b' }).id, 'IA07');
});

test('客観比較で逆ミス・交絡・混合・複数球での改善を区別する', async () => {
  const { evaluateAttempt, reviewAttempts } = await import('../engine/intervention-session.js');
  const after = fields => ({ ...base, ...fields });
  assert.equal(evaluateAttempt([base], after({ shot: 0 })), '逆方向のミス');
  assert.equal(evaluateAttempt([base], after({ shot: 4 })), '改善');
  assert.equal(evaluateAttempt([base], after({ shot: 4 }), { fatigue: true }), '判断不能');
  assert.equal(evaluateAttempt([base], after({ shot: 4, dist: '短い' })), '判断不能');
  assert.equal(evaluateAttempt([base], base), '変化なし');
  assert.equal(evaluateAttempt([after({ shot: 4 })], base), '悪化');
  const records = ['改善','改善','悪化'].map(outcome => ({ intervention: { id: 'IA02', sessionId: 'a', outcome } }));
  assert.equal(reviewAttempts(records.slice(0, 1), 'a', 'IA02').reproducible, false);
  assert.equal(reviewAttempts(records.slice(0, 2), 'a', 'IA02').reproducible, true);
  assert.equal(reviewAttempts(records, 'a', 'IA02').reproducible, false);
  const separate = records.slice(0, 2).map((record, index) => ({
    intervention: { ...record.intervention, comparisonId: String(index) },
  }));
  assert.equal(reviewAttempts(separate, 'a', 'IA02', '0').reproducible, false);
});

test('対策データの原因・ドリル・用語・確認済み出典の参照が正しい', async () => {
  const { interventions, interventionById } = await import('../data/interventions.js');
  assert.ok(interventions.length >= 30);
  assert.equal(interventionById.size, interventions.length);
  for (const item of interventions) {
    assert.ok(['A','B','C'].includes(item.interventionLevel));
    assert.ok(item.targetCauseIds.every(id => causes.some(cause => cause.id === id)), item.id);
    assert.ok(item.practiceDrillIds.every(id => drills.some(drill => drill.id === id)));
    assert.ok(item.glossaryIds.every(id => Object.hasOwn(glossary, id)));
    assert.ok(item.sourceIds.every(id => sources.some(source => source.id === id && source.status !== '未確認')));
    for (const key of ['action','conditions','expectedChanges','worseningSigns','resetMethod']) assert.ok(item[key]);
  }
});

test('限定した再試行、悪化からの復帰、再現後の維持、複合仮説の照合', async () => {
  const { targetCauseIds } = await import('../engine/recommendation.js');
  const { canRetry, reviewAttempts } = await import('../engine/intervention-session.js');
  const ids = targetCauseIds({ top: [{ id: 'S01' }, { id: 'F01+I01', components: ['F01','I01'] }] });
  assert.deepEqual([...ids], ['S01','F01','I01']);
  const make = (outcome, index, comparisonId = 'one') => ({
    ...base, intervention: { id: 'IA02', sessionId: 'a', attemptId: String(index), comparisonId, outcome },
  });
  const bad = [make('逆方向のミス', 1)];
  assert.equal(recommend(base, diagnose(base), { records: bad, sessionId: 'a' }).id, 'reset');
  assert.notEqual(recommend(base, diagnose(base), { records: bad, sessionId: 'a', resetAttemptId: '1' }).id, 'reset');
  const good = [make('改善', 1), make('改善', 2)];
  assert.equal(recommend(base, diagnose(base), { records: good, sessionId: 'a' }).id, 'maintain-intervention');
  const wind = { ...base, wind: '強風あり' };
  assert.equal(recommend(wind, diagnose(wind), { records: good, sessionId: 'a' }).id, 'IA01');
  assert.ok(!canRetry(reviewAttempts(good, 'a', 'IA02')));
  const unknown = [make('判断不能', 1), make('判断不能', 2), make('判断不能', 3)];
  assert.ok(!canRetry(reviewAttempts(unknown, 'a', 'IA02')));
  assert.notEqual(recommend(base, diagnose(base), { records: unknown, sessionId: 'a' }).id, 'IA02');
  const separate = [make('改善', 1), make('改善', 2, 'two')];
  assert.equal(reviewAttempts(separate, 'a', 'IA02').reproducible, false);
});
