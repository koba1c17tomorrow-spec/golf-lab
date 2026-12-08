function source(id, name, url, status, summary) {
  return { id, name, url, status, summary };
}

export const sources = [
  source('club', 'Trackman · Club Data Definitions', 'https://www.trackman.com/blog/club-data-definitions', '本文確認', 'ヘッド上の測定位置と、フェース面やヘッドの移動方向の定義を整理。'),
  source('ftp', 'Trackman · フェイストゥパス', 'https://www.trackman.com/ja/blog/what-is-face-to-path', '本文確認', 'フェース角とパスの差が、芯打ち時の曲がりの方向に関係する。'),
  source('optimizer', 'Trackman · Shot Optimizer', 'https://www.trackman.com/blog/trackman-shot-optimizer', '本文確認', '初速や打ち出し、回転を併せて距離の損失を切り分ける。'),
  source('strike', 'Titleist · The Physics of Ball Striking', 'https://www.titleist.com/learning-lab/performance/physics-of-ball-striking-in-golf', '本文確認', 'インパクトのフェースと軌道を分けて測る。出球と曲がりを使う練習例も掲載。'),
  source('flight', 'Titleist · Ball Flight Laws', 'https://www.titleist.com/learning-lab/performance/ball-flight-laws', 'ページ用語説明のみ', '公開ページの出球とフェース角の定義を確認。埋め込みメディアは未確認。'),
  source('honda', 'Honda GOLF · ドライバー', 'https://www.honda.co.jp/golf/lesson/driver/', '未確認', 'Phase 3再調査でもHTTP 403。'),
  source('honda21', 'Honda GOLF · スイング解説', 'https://www.honda.co.jp/golf/theory/swing20210916/', '未確認', 'Phase 3再調査でもHTTP 403。'),
  source('brain', 'Honda GOLF · 脳のレッスン', 'https://www.honda.co.jp/golf/lesson/brain-revolution/', '未確認', 'Phase 3再調査でもHTTP 403。'),
  source('slice', 'Titleist · Fix Your Driver Slice', 'https://www.titleist.com/videos/instruction/fix-your-driver-slice', '未確認', 'ページタイトル取得。対象動画の内容・字幕は未確認。'),
  source('ott', 'Titleist · Over-the-Top Fix', 'https://www.titleist.com/videos/instruction/titleist-tips-over-the-top-fix-to-cure-your-slice', '公開解説文確認', '腕とクラブの通り道を柔らかいフォーム材で比較する練習例。動画・字幕は未確認。'),
  source('align', 'Titleist · Aim and Alignment', 'https://www.titleist.com/learning-lab/performance/full-swing-aim-and-alignment-in-golf', '本文確認', '狙い、フェース、身体の整列を打つ前に別々に確認する。'),
  source('video', '指定の参考動画', 'https://youtu.be/pC65zvg9bbY', '未確認', 'Phase 3の視聴URL再調査でも接続HTTP 403。映像・字幕とも未取得。'),
  source('spin', 'Trackman · Improve Your Spin Rate', 'https://www.trackman.com/blog/3-steps-to-improve-your-spin-rate-in-golf', '本文確認', '打点、ロフトと入射角、風を回転と飛距離の切り分けに使う。'),
  source('loft', 'Trackman · スピンロフト', 'https://www.trackman.com/ja/blog/what-is-spin-loft', '本文確認', 'ヘッドの移動方向とフェースの法線方向の三次元の差を定義。'),
  source('tpi-extension', 'TPI · Early Extension', 'https://www.mytpi.com/improve-my-game/swing-characteristics/early-extension', '本文確認', 'ダウンスイング中に下半身が球側へ動く特徴を定義し、動画での確認と段階的な練習を紹介。掲載動画は未確認。'),
  source('trackman-low', 'Trackman · Low Point', 'https://www.trackman.com/blog/golf/low-point', '本文確認', 'インパクト前後の最下点と入射角の関係を解説。軌道の絶対高さは別に扱う。掲載動画は未確認。'),
  source('comparison', 'GOLF LAB · 比較検証の設計', null, '独自作成', '1条件ずつ変え、基準と比較して元に戻す。個別の因果や改善効果は計測で検証する。'),
];
