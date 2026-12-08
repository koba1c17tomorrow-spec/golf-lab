const offlineStatus = document.getElementById('offline-status');

function checkOffline() {
  const controller = navigator.serviceWorker.controller;
  offlineStatus.textContent = 'オフライン準備中…';
  if (!controller) return;

  const channel = new MessageChannel();
  const finish = ready => {
    clearTimeout(timeout);
    channel.port1.close();
    if (navigator.serviceWorker.controller === controller) {
      offlineStatus.textContent = ready ? 'オフライン準備完了' : 'オフライン準備を確認できません。オンラインで開き直してください。';
    }
  };
  const timeout = setTimeout(() => finish(false), 5000);
  channel.port1.onmessage = event => finish(event.data === true);
  controller.postMessage('CHECK_OFFLINE', [channel.port2]);
}

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('controllerchange', checkOffline);
  navigator.serviceWorker.register('./sw.js', { scope: './', updateViaCache: 'none' }).then(registration => {
    checkOffline();
    function watch(worker) {
      if (!worker) return;
      worker.addEventListener('statechange', () => {
        if (worker.state === 'redundant' && !navigator.serviceWorker.controller) {
          offlineStatus.textContent = 'オフライン準備に失敗しました。オンラインで開き直してください。';
        }
      });
    }
    watch(registration.installing);
    registration.addEventListener('updatefound', () => watch(registration.installing));
    if (!navigator.serviceWorker.controller && registration.active) {
      offlineStatus.textContent = 'オフライン準備中… 再読み込みしてください。';
    }
  }).catch(() => {
    offlineStatus.textContent = 'オフライン準備に失敗しました。HTTPS接続を確認してください。';
  });
} else {
  offlineStatus.textContent = 'この環境ではオフライン利用に対応していません。';
}
