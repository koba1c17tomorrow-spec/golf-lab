const { test, expect } = require('@playwright/test');
const { createServer } = require('node:http');
const { readFileSync } = require('node:fs');
const { execFileSync } = require('node:child_process');
const { resolve } = require('node:path');

const root = resolve(__dirname, '..');
const original = '10fd6724375ec824b8f5a36f970c18d0fac3c007';
const phaseOne = 'd3e60a9f0e46ff91b68e76a74528118124baef9c';
const phaseTwo = 'ad2378584855a0c6b00056211b3c5b78787eacc1';
const types = {
  'data/physics.js': 'text/javascript; charset=utf-8',
  'data/interventions.js': 'text/javascript; charset=utf-8',
  'engine/intervention-session.js': 'text/javascript; charset=utf-8',
  'engine/intervention-view.js': 'text/javascript; charset=utf-8',
  'index.html': 'text/html; charset=utf-8',
  'app.js': 'text/javascript; charset=utf-8',
  'pwa.js': 'text/javascript; charset=utf-8',
  'sw.js': 'text/javascript; charset=utf-8',
  'data/causes.js': 'text/javascript; charset=utf-8',
  'data/drills.js': 'text/javascript; charset=utf-8',
  'data/glossary.js': 'text/javascript; charset=utf-8',
  'data/sources.js': 'text/javascript; charset=utf-8',
  'engine/diagnosis.js': 'text/javascript; charset=utf-8',
  'engine/recommendation.js': 'text/javascript; charset=utf-8',
  'engine/result-view.js': 'text/javascript; charset=utf-8',
  'styles.css': 'text/css',
  'manifest.webmanifest': 'application/manifest+json',
  'icon-192.png': 'image/png',
  'icon-512.png': 'image/png',
};

const appTest = test.extend({
  site: async ({}, use) => {
    let revision = null;
    let online = true;
    let missingIcon = false;
    const server = createServer((req, res) => {
      const path = new URL(req.url, 'http://localhost').pathname;
      const file = path === '/golf-lab/' ? 'index.html' : path.slice('/golf-lab/'.length);
      if (!online || (missingIcon && file === 'icon-512.png')) {
        res.writeHead(503).end();
        return;
      }
      if (!path.startsWith('/golf-lab/') || !Object.hasOwn(types, file)) {
        res.writeHead(404).end();
        return;
      }
      const body = revision
        ? execFileSync('git', ['show', `${revision}:${file}`], { cwd: root })
        : readFileSync(resolve(root, file));
      res.writeHead(200, { 'Content-Type': types[file], 'Cache-Control': 'no-store' }).end(body);
    });

    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    try {
      await use({
        url: `http://127.0.0.1:${server.address().port}/golf-lab/`,
        useOriginal: value => { revision = value ? original : null; },
        usePhaseOne: value => { revision = value ? phaseOne : null; },
        usePhaseTwo: value => { revision = value ? phaseTwo : null; },
        disconnect: () => { online = false; },
        failIcon: () => { missingIcon = true; },
      });
    } finally {
      server.closeAllConnections();
      await new Promise(resolve => server.close(resolve));
    }
  },
});

const names = ['プルフック', 'フック', 'プッシュフック', 'プル', 'ストレート', 'プッシュ', 'プルスライス', 'スライス', 'プッシュスライス'];
const choose = (page, index) => page.locator(`[data-shot="${index}"]`).tap();
const ready = page => expect(page.locator('#offline-status')).toHaveText('オフライン準備完了');

appTest('9種類の球筋、高さと距離、原因ツリーと用語', async ({ page, site }) => {
  await page.goto(site.url);
  await expect(page.locator('#shots button')).toHaveCount(9);
  for (const [index, name] of names.entries()) {
    await choose(page, index);
    await expect(page.locator('#shots button[aria-pressed=true]')).toHaveText(new RegExp(name));
    await expect(page.locator('#result b').first()).toHaveText(`${name} × 通常`);
  }

  await page.locator('#height').getByRole('button', { name: '低い', exact: true }).tap();
  await page.locator('#dist').getByRole('button', { name: '短い', exact: true }).tap();
  await page.locator('#show-result').tap();
  await expect(page.locator('#result')).toBeFocused();
  await expect(page.locator('#result')).toContainText('プッシュスライス × 低い');
  await expect(page.locator('#result')).toContainText('距離：短い');
  await expect(page.locator('#result')).toContainText('距離不足は芯外しと整合');
  await page.locator('#analysis-tree > summary').tap();
  const details = page.locator('#analysis-tree [data-cause="L01"]');
  await details.locator(':scope > summary').tap();
  await expect(details).toHaveAttribute('open', '');
  await expect(details).toContainText('動作・設定の仮説');
  await page.locator('#result').getByRole('button', { name: 'フェイストゥパス', exact: true }).first().tap();
  await expect(page.getByRole('dialog')).toContainText('フェース角−クラブパス');
  await page.getByRole('button', { name: '閉じる' }).tap();
  await expect(page.getByRole('dialog')).toBeHidden();
});

appTest('記録の永続化、傾向分析、取り消し、CSV出力', async ({ page, site }, testInfo) => {
  await page.goto(site.url);
  await choose(page, 8);
  for (let index = 0; index < 3; index++) await page.locator('#save').tap();
  await expect(page.locator('#log > li')).toHaveCount(3);
  await page.reload();
  await expect(page.locator('#log > li')).toHaveCount(3);
  await expect(page.locator('#trend')).toContainText('右曲がりが多い');
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#export').tap();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('golf-lab-shots.csv');
  const path = testInfo.outputPath('shots.csv');
  await download.saveAs(path);
  const csv = readFileSync(path, 'utf8');
  expect(csv).toMatch(/^\uFEFF日時,球筋,高さ,距離,再現性,風\r\n/);
  expect(csv.match(/プッシュスライス/g)).toHaveLength(3);
  await page.locator('#undo').tap();
  await page.reload();
  await expect(page.locator('#log > li')).toHaveCount(2);
});

appTest('サブディレクトリでオフライン再読込・診断・記録', async ({ page, context, site }) => {
  const foreign = [];
  page.on('request', request => {
    if (request.url().startsWith('http') && !request.url().startsWith(site.url)) foreign.push(request.url());
  });
  await page.goto(site.url);
  await ready(page);
  expect(await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.ready;
    return { scope: registration.scope, script: navigator.serviceWorker.controller.scriptURL };
  })).toEqual({ scope: site.url, script: site.url + 'sw.js' });
  const manifest = await (await page.request.get(site.url + 'manifest.webmanifest')).json();
  expect(new URL(manifest.scope, site.url).href).toBe(site.url);
  expect(new URL(manifest.start_url, site.url).href).toBe(site.url);

  site.disconnect();
  await context.setOffline(true);
  await page.reload();
  await ready(page);
  await choose(page, 0);
  await expect(page.locator('#result')).toContainText('プルフック × 通常');
  await page.locator('#save').tap();
  await page.reload();
  await expect(page.locator('#log')).toContainText('プルフック');
  await page.locator('#practice-drills > summary').tap();
  await page.locator('#all-drills > summary').tap();
  await page.locator('#drill-D14 > summary').tap();
  await expect(page.locator('#drill-D14')).toContainText('成功判定');
  await page.locator('#drill-D14').getByRole('button', { name: '背屈', exact: true }).first().tap();
  await expect(page.getByRole('dialog')).toContainText('手の甲側');
  await page.getByRole('button', { name: '閉じる' }).tap();
  await page.locator('#drill-D14 [data-source-link]').first().tap();
  await expect(page.locator('#diagnosis-sources')).toHaveAttribute('open', '');
  await expect(page.locator('#source-strike')).toContainText('本文確認');
  expect(foreign).toEqual([]);
});

appTest('プリキャッシュに失敗した場合は準備完了を表示しない', async ({ page, site }) => {
  site.failIcon();
  await page.goto(site.url);
  await expect(page.locator('#offline-status')).toContainText('失敗');
  expect(await page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(false);
});

appTest('ZIPのv0.4から更新しても履歴が残り旧キャッシュが消える', async ({ page, site }) => {
  site.useOriginal(true);
  await page.goto(site.url);
  await ready(page);
  await page.locator('#save').tap();
  expect(await page.evaluate(() => caches.keys())).toContain('driver-lab-v040');
  site.useOriginal(false);
  await page.evaluate(async () => (await navigator.serviceWorker.ready).update());
  await expect.poll(() => page.evaluate(() => caches.keys())).toEqual([expect.stringMatching(/^driver-lab:.*:060$/)]);
  await page.reload();
  await ready(page);
  await expect(page.getByText('GOLF LAB / v0.6.0')).toBeVisible();
  await expect(page.locator('#log')).toContainText('プッシュスライス');
});

appTest('iPhone相当の縦画面で横スクロールなし、主要タップ領域44px以上', async ({ page, site }) => {
  await page.goto(site.url);
  for (const width of [320, 375, 390, 428]) {
    await page.setViewportSize({ width, height: 844 });
    const dimensions = await page.evaluate(() => ({
      width: document.documentElement.clientWidth,
      content: document.documentElement.scrollWidth,
      shortest: Math.min(...Array.from(document.querySelectorAll('#shots button, #height button, #show-result, #save, .term'), button => button.getBoundingClientRect().height)),
    }));
    expect(dimensions.width).toBe(width);
    expect(dimensions.content).toBe(width);
    expect(dimensions.shortest).toBeGreaterThanOrEqual(44);
  }
});

appTest('公開済みv0.4.1から更新しても履歴とオフライン診断が使える', async ({ page, context, site }) => {
  site.usePhaseOne(true);
  await page.goto(site.url);
  await ready(page);
  await page.locator('#save').tap();
  expect(await page.evaluate(() => caches.keys())).toEqual([expect.stringMatching(/:041$/)]);
  site.usePhaseOne(false);
  await page.evaluate(async () => (await navigator.serviceWorker.ready).update());
  await expect.poll(() => page.evaluate(() => caches.keys())).toEqual([expect.stringMatching(/:060$/)]);
  site.disconnect();
  await context.setOffline(true);
  await page.reload();
  await ready(page);
  await expect(page.locator('#log')).toContainText('プッシュスライス');
  await expect(page.locator('#result')).toContainText('原因仮説の上位候補');
});

appTest('対策をオフラインで記録・再診断し、打点なしで改善を再確認', async ({ page, context, site }) => {
  await page.goto(site.url);
  await ready(page);
  site.disconnect();
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('#practice-inputs')).toBeHidden();
  const start = page.getByRole('button', { name: 'この対策を試す' });
  await start.tap();
  await expect(page.locator('#trial-panel')).toContainText('次のショットを入力');
  await page.reload();
  await expect(page.locator('#trial-panel')).toContainText('次のショットを入力');
  for (let index = 0; index < 2; index++) {
    if (index) await page.getByRole('button', { name: '同じ対策でもう一球' }).tap();
    await choose(page, 4);
    await page.getByRole('button', { name: '対策後の球を記録' }).tap();
    await expect(page.locator('#trial-summary')).toContainText('改善');
    await expect(page.locator('#trial-summary')).toContainText('原因仮説の再評価');
  }
  await expect(page.locator('#trial-summary')).toContainText('改善が複数球に再現');
  await page.reload();
  await expect(page.locator('#trial-summary')).toContainText('改善が複数球に再現');
  await expect(page.locator('#log > li')).toHaveCount(2);
  const history = await page.evaluate(() => JSON.parse(localStorage.getItem('driverlab03')));
  expect(history.map(record => [record.shot, record.intervention.id, record.intervention.outcome]))
    .toEqual([[4,'IA02','改善'],[4,'IA02','改善']]);
  await page.locator('#undo').tap();
  await expect(page.locator('#trial-summary')).toContainText('改善 1球');
});

appTest('練習モードで任意計測と複数基準球を登録し、風の変化を記録する', async ({ page, site }) => {
  await page.goto(site.url);
  await page.getByRole('button', { name: '練習モード' }).tap();
  await page.locator('#practice-inputs > summary').tap();
  await page.locator('#practice-strike').selectOption('ヒール');
  await page.locator('#practice-face').fill('4');
  await page.locator('#practice-face').press('Tab');
  await page.locator('#practice-path').fill('1');
  await page.locator('#practice-path').press('Tab');
  await page.locator('#measured-support > summary').tap();
  await expect(page.locator('#measured-support')).toContainText('支持 正のフェイストゥパス');
  await page.getByRole('button', { name: 'この対策を試す' }).tap();
  await choose(page, 8);
  await page.getByRole('button', { name: '入力を基準球に追加' }).tap();
  await expect(page.locator('#trial-panel')).toContainText('基準 2 球');
  await page.getByRole('button', { name: '対策を試して次の球を入力' }).tap();
  await choose(page, 4);
  await page.getByLabel('風が変化した').check();
  await page.getByRole('button', { name: '対策後の球を記録' }).tap();
  await expect(page.locator('#trial-summary')).toContainText('判断不能');
  const [record] = await page.evaluate(() => JSON.parse(localStorage.getItem('driverlab03')));
  expect(record.intervention.baseline).toHaveLength(2);
  expect(record.intervention.baseline[0].practice).toEqual({ strike: 'ヒール', face: 4, path: 1 });
});

appTest('v0.5の履歴からv0.6へオフラインで更新する', async ({ page, context, site }) => {
  site.usePhaseTwo(true);
  await page.goto(site.url);
  await ready(page);
  await page.locator('#save').tap();
  expect(await page.evaluate(() => caches.keys())).toEqual([expect.stringMatching(/:050$/)]);
  site.usePhaseTwo(false);
  await page.evaluate(async () => (await navigator.serviceWorker.ready).update());
  await expect.poll(() => page.evaluate(() => caches.keys())).toEqual([expect.stringMatching(/:060$/)]);
  site.disconnect();
  await context.setOffline(true);
  await page.reload();
  await ready(page);
  await expect(page.locator('#log')).toContainText('プッシュスライス');
  await expect(page.getByRole('button', { name: 'この対策を試す' })).toBeVisible();
  const [record] = await page.evaluate(() => JSON.parse(localStorage.getItem('driverlab03')));
  expect(record.intervention).toBeUndefined();
});

appTest('変化なしでは別の対策を提示し、逆方向のミスでは戻し方を示す', async ({ page, site }) => {
  await page.goto(site.url);
  const start = page.getByRole('button', { name: 'この対策を試す' });
  await expect(start).toHaveAttribute('data-intervention', 'IA02');
  await start.tap();
  await choose(page, 8);
  await page.getByRole('button', { name: '対策後の球を記録' }).tap();
  await expect(page.locator('#trial-summary')).toContainText('変化なし');
  await expect(start).not.toHaveAttribute('data-intervention', 'IA02');
  await page.getByRole('button', { name: '同じ対策でもう一球' }).tap();
  await choose(page, 0);
  await page.getByRole('button', { name: '対策後の球を記録' }).tap();
  await expect(page.locator('#trial-summary')).toContainText('逆方向のミス');
  await expect(page.locator('#trial-summary')).toContainText('変更を戻す方法');
  await expect(page.getByRole('button', { name: '同じ対策でもう一球' })).toHaveCount(0);
  await page.getByRole('button', { name: '新しい検証セッション' }).tap();
  await expect(page.locator('#log')).toContainText('対策：フェースを先に合わせる（逆方向のミス）');
});
