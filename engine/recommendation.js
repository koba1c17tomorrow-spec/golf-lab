const checks = [
  ['external', '風向と目標線を確認する。', '風で出球以降の軌道が変わり、構えの基準もずれることがあります。', '外乱や狙いのずれの関与。', '風の読みが外れたら普段の目標の決め方に戻す。', 0, 0, 'D20'],
  ['face', '構えたフェースを普段の目標線に合わせる。', '同じ方向へ出るときは、構えたフェースが再現しやすい確認点です。', '構えたフェース方向の関与。', '出球が逆へずれたら直前の構えに戻す。', 1, 1, 'D01'],
  ['alignment', 'ボールの後ろから目標線を見直して構える。', '左右に散る場合は、一方向への修正を加える前に基準をそろえます。', '目標・アライメントのばらつきの関与。', '向きが合わせづらければ普段の構えに戻す。', 1, 0, 'D03'],
  ['ball', 'ボール位置を普段の位置に戻す。', '位置がずれると入射や接触が変わる場合があります。', 'ボール位置と接触の関与。', '打ちづらければ比較前の位置に戻す。', 1, 1, 'D09'],
  ['tee', 'ティー高さを普段の高さに戻す。', '上下の接触ミスでは、安定して再現しやすい設定から確認します。', 'ティー高さと上下打点の関与。', '薄い当たりやテンプラが増えれば元の高さに戻す。', 0, 1, 'D08'],
  ['spacing', 'ボールとの距離を普段の間隔に戻す。', '曲がりに左右の打点が関係している場合、構える距離を確認できます。', '立ち位置と左右打点の関与。', '逆側のミスが増えたら直前の間隔に戻す。', 1, 1, 'D10'],
  ['effort', '振り幅は変えず、力感だけ少し落とす。', 'キャリー不足が芯外しで起きる場合は、再現できる力感で接触が改善することがあります。', '力感と打点・衝突効率の関与。', 'キャリーや接触が悪化したら元の力感に戻す。', 0, 2, 'D18'],
];
const management = '危険なホールでは、普段のキャリーで安全な着地点を狙えるクラブ（FW・UTなど）を選ぶこともできます。';

export function recommend(input, diagnosis) {
  const { normal, contact, strongWind, mixed, start, bend, height, symptoms } = diagnosis.observation;
  if (normal) {
    return {
      id: 'maintain', action: '通常のセットアップを維持する。', reason: '観測した弾道に明確な修正のきっかけがありません。',
      supports: '条件をそろえた複数球で通常の弾道が再現するか確認。', reset: '変更は不要です。', management,
    };
  }

  const strengths = {
    external: strongWind ? 12 : 2,
    face: !mixed && start && !contact ? 7 : 0,
    alignment: mixed ? 12 : start && !contact ? 5 : 2,
    ball: !contact && (height === 'low' || height === 'high') ? 6 : 0,
    tee: contact ? 15 : ['low','high','balloon','drop'].includes(height) ? 8 : 0,
    spacing: bend && !contact ? 5 : 0,
    effort: symptoms.has('short') && !contact ? 7 : 0,
  };
  if (input.repeat === '同じミス頻発' && strengths.face) strengths.face += 2;
  if (input.repeat === '高さもばらつく') strengths.tee += 2;
  const score = ([id, , , , , effort, sideEffect]) => strengths[id] - effort - sideEffect;
  const [id, action, reason, supports, reset, , , drillId] = [...checks].sort((a, b) => score(b) - score(a))[0];
  return { id, action, reason, supports, reset, drillId, management };
}
