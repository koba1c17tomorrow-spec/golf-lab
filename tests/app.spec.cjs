const { test, expect } = require('@playwright/test');
const { createServer } = require('node:http');
const { readFileSync } = require('node:fs');
const { execFileSync } = require('node:child_process');
const { resolve } = require('node:path');

const root = resolve(__dirname, '..');
const original = '10fd6724375ec824b8f5a36f970c18d0fac3c007';
const types = {
  'index.html': 'text/html; charset=utf-8',
  'app.js': 'text/javascript; charset=utf-8',
  'pwa.js': 'text/javascript; charset=utf-8',
  'sw.js': 'text/javascript; charset=utf-8',
  'styles.css': 'text/css',
  'manifest.webmanifest': 'application/manifest+json',
  'icon-192.png': 'image/png',
  'icon-512.png': 'image/png',
};

const appTest = test.extend({
  site: async ({}, use) => {
    let old = false;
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
      const body = old
        ? execFileSync('git', ['show', `${original}:${file}`], { cwd: root })
        : readFileSync(resolve(root, file));
      res.writeHead(200, { 'Content-Type': types[file], 'Cache-Control': 'no-store' }).end(body);
    });

    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    try {
      await use({
        url: `http://127.0.0.1:${server.address().port}/golf-lab/`,
        useOriginal: value => { old = value; },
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
  const details = page.locator('#result details').filter({ hasText: '実効ロフト不足' });
  await details.locator('summary').tap();
  await expect(details).toHaveAttribute('open', '');
  await expect(details).toContainText('動作・設定の仮説');
  await page.locator('#result').getByRole('button', { name: 'フェイストゥパス', exact: true }).tap();
  await expect(page.getByRole('dialog')).toContainText('フェース角−クラブパス');
  await page.getByRole('button', { name: '閉じる' }).tap();
  await expect(page.getByRole('dialog')).toBeHidden();
});

appTest('記録の永続化、傾向分析、取り消し、CSV出力', async ({ page, site }, testInfo) => {
  await page.goto(site.url);
  await choose(page, 8);
  for (let index = 0; index < 3; index++) await page.locator('#save').tap();
  await expect(page.locator('#log li')).toHaveCount(3);
  await page.reload();
  await expect(page.locator('#log li')).toHaveCount(3);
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
  await expect(page.locator('#log li')).toHaveCount(2);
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
  await expect.poll(() => page.evaluate(() => caches.keys())).toEqual([expect.stringMatching(/^driver-lab:.*:041$/)]);
  await page.reload();
  await ready(page);
  await expect(page.getByText('GOLF LAB / v0.4.1')).toBeVisible();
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
