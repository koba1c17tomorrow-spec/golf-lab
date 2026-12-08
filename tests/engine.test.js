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
    assert.equal(advice({ height }).id, 'tee');
  }
  assert.notEqual(physicalCauses.find(item => item.id === 'A01').description,
    physicalCauses.find(item => item.id === 'B03').description);
});

test('左右両方のミス、強風、情報不足、通常弾道の応急助言', () => {
  assert.equal(advice({ repeat: '左右にばらつく' }).id, 'alignment');
  const windy = model({ shot: 8, wind: '強風あり' });
  assert.ok(windy.candidates.every(item => item.rating === '条件付きで整合'));
  assert.equal(advice({ wind: '強風あり' }).id, 'external');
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
    'engine/diagnosis.js', 'engine/recommendation.js', 'engine/result-view.js']) {
    assert.ok(sw.includes("'" + file + "'"), file);
  }
});
