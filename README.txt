GOLF LAB v0.4.1

右打ち・ドライバー向けの球筋診断です。球筋を選択すると診断が更新されます。「診断結果を見る」で結果へ移動できます。打点の入力は不要です。物理仮説と経験的な動作・設定の候補を分けて表示します。傾向分析の60%閾値は暫定値で、原因の確率ではありません。

iPhoneでの利用
1. Safariで https://koba1c17tomorrow-spec.github.io/golf-lab/ を開きます。
2. 共有メニューから「ホーム画面に追加」を選びます。「Webアプリとして開く」が表示された場合はオンにします。
3. ホーム画面のアイコンからオンラインで起動し、「オフライン準備完了」を確認します。
4. 機内モードでWi-Fiもオフにし、ホーム画面から起動して診断、記録、再起動後の記録を確認します。

履歴は端末のローカルストレージに保存されます。ホーム画面から使う場合は、ホーム画面のアプリで記録と確認を行ってください。更新時は同じ保存キーを使います。サイトデータを削除する前にCSVを出力してください。参考文献を開くにはインターネット接続が必要です。

GitHub Pages
Settings → Pages → Build and deployment → Source で GitHub Actions を選択します。Actions の「Test and deploy GOLF LAB」を main で実行すると、Chromium / WebKit テストの成功後に静的ファイルが公開されます。main へのpushでも実行されます。アプリの実行・配信にNode.jsやビルドは不要です。

開発と更新
Node.js 24で npm ci、npx playwright install --with-deps chromium webkit、npm test を実行します。v0.4からの更新テストはZIP取り込み時のコミットを参照するため、履歴を含むクローンが必要です。
配信するファイルを変更したら sw.js の VERSION も更新します。新規の実行時ファイルは sw.js のプリキャッシュ一覧と Pages ワークフローの配信対象の両方に追加します。
