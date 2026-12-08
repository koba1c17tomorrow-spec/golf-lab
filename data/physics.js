export const observationNodes = [{ id: 'O01', name: '観測された弾道・キャリー' }];

export const exclusiveGroups = [
  ['F01','F02'], ['F03','F04'], ['P01','P02'], ['I01','I02'], ['I03','I04'],
  ['I05','I06'], ['A01','A02'], ['B01','B02'], ['B03','B04'], ['L01','L02'],
  ['L03','L04'], ['S01','S02'], ['S03','S04'], ['E02','E03'],
];

export const physicalEdges = [
  ['F03','S03','芯打ちで横風の影響が小さい場合。','ftp'],
  ['F04','S04','芯打ちで横風の影響が小さい場合。','ftp'],
  ['I01','S03','左右のギア効果がフェイストゥパスの作用を上回る場合。','club'],
  ['I02','S04','左右のギア効果がフェイストゥパスの作用を上回る場合。','club'],
  ['I03','S01','通常のフェース接触で垂直ギア効果が回転を増す場合。','spin'],
  ['I04','S02','通常のフェース接触で垂直ギア効果が回転を減らす場合。','spin'],
  ['A01','B01','軌道がインパクト付近で単一の最下点を持ち、ヘッドが下降中の場合。最下点の高さはこの関係から求められません。','trackman-low'],
  ['A02','B02','軌道がインパクト付近で単一の最下点を持ち、ヘッドが上昇中の場合。最下点の高さはこの関係から求められません。','trackman-low'],
  ['A01','L03','同じ動的ロフトで入射がより下降寄りになり、標準的なドライバーの衝突範囲内の場合。','loft'],
  ['A02','L04','同じ動的ロフトで入射がより上昇寄りになり、標準的なドライバーの衝突範囲内の場合。','loft'],
  ['L02','L03','入射角が同程度で、縦方向の差を使える場合。','loft'],
  ['L01','L04','入射角が同程度で、縦方向の差を使える場合。','loft'],
  ['L03','S01','打点・摩擦・速度が同程度で、通常のロフト域の場合。','spin'],
  ['L04','S02','打点・摩擦・速度が同程度で、通常のロフト域の場合。','spin'],
  ['S01','O01','初速・打ち出し・風が同程度で、過剰な回転が高度や抗力に影響する場合。','spin'],
  ['S02','O01','初速・打ち出し・風が同程度で、揚力を維持しづらい場合。','optimizer'],
  ['S03','O01','横風が小さく、傾いた軸による横方向の力が現れる場合。','ftp'],
  ['S04','O01','横風が小さく、傾いた軸による横方向の力が現れる場合。','ftp'],
  ['V02','V01','衝突効率が同程度の場合。','optimizer'],
  ['V03','V01','ヘッドスピードが同程度の場合。','optimizer'],
  ['V01','O01','打ち出し・回転・風が同程度の場合。','optimizer'],
].map(([from,to,condition,sourceId]) => ({ from, to, condition, sourceIds: [sourceId] }));

const conditionalPairs = [
  [['F04','S03'], '負のフェイストゥパスでも、ヒール打点などの右方向の作用が上回れば軸は右に傾き得ます。'],
  [['F03','S04'], '正のフェイストゥパスでも、トゥ打点などの左方向の作用が上回れば軸は左に傾き得ます。'],
  [['F03','I01'], '同じ向きに曲げ得ますが、芯打ちモデルの近似が使える程度の打点ずれかを計測で確認します。'],
  [['F04','I02'], '同じ向きに曲げ得ますが、芯打ちモデルの近似が使える程度の打点ずれかを計測で確認します。'],
  [['F03','I02'], '左右の作用が競合するため、両者の大きさを打点と計測値で比較します。'],
  [['F04','I01'], '左右の作用が競合するため、両者の大きさを打点と計測値で比較します。'],
  [['I01','I03'], 'ヒール下側への同一接触なら両立します。'],
  [['I01','I04'], 'ヒール上側への同一接触なら両立します。'],
  [['I02','I03'], 'トゥ下側への同一接触なら両立します。'],
  [['I02','I04'], 'トゥ上側への同一接触なら両立します。'],
  ...['F01','F02','P01','P02'].flatMap(id => ['I01','I02'].map(strike =>
    [[id,strike], '芯打ちの近似が使えるか、打点と実際のフェース・パスの値を確認します。'])),
];

function reaches(from, to) {
  return physicalEdges.some(edge => edge.from === from && (edge.to === to || reaches(edge.to, to)));
}

export function relation(first, second) {
  if (first === second || reaches(first, second) || reaches(second, first)) {
    return { type: '同一因果経路' };
  }
  const both = group => group.includes(first) && group.includes(second);
  const contact = ['I05','I06'];
  const face = ['I01','I02','I03','I04','F06'];
  if (exclusiveGroups.some(both) ||
      (contact.includes(first) && face.includes(second)) ||
      (contact.includes(second) && face.includes(first))) {
    return { type: '排他' };
  }
  const conditional = conditionalPairs.find(([pair]) => both(pair));
  return conditional ? { type: '条件付き両立', condition: conditional[1] } : { type: '補完' };
}
