import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { createServer } from 'node:net';
import { chromium } from 'playwright';

const executable = process.argv[2];
assert.ok(executable, 'Pass the packaged Windows executable path.');
const server = createServer();
await new Promise((resolve, reject) => {
  server.once('error', reject);
  server.listen(0, '127.0.0.1', resolve);
});
const port = server.address().port;
await new Promise(resolve => server.close(resolve));

const child = spawn(executable, [
  '--remote-debugging-address=127.0.0.1',
  '--remote-debugging-port=' + port
], { stdio: 'ignore', windowsHide: true });

let browser;
let spawnError = null;
let passed = false;
const deadline = Date.now() + 120000;
try {
  child.once('error', error => { spawnError = error; });
  const endpoint = 'http://127.0.0.1:' + port;
  let available = false;
  while (Date.now() < deadline) {
    if (spawnError) throw spawnError;
    if (child.exitCode !== null) throw new Error('Packaged desktop app exited before opening its debugging endpoint (exit ' + child.exitCode + ').');
    try {
      const response = await fetch(endpoint + '/json/version');
      if (response.ok) { available = true; break; }
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 300));
  }
  assert.ok(available, 'Packaged app did not expose its local Chromium debugging endpoint.');

  browser = await chromium.connectOverCDP(endpoint);
  const context = browser.contexts()[0];
  assert.ok(context, 'Packaged app did not create a browser context.');
  const pageDeadline = Date.now() + 15000;
  while (!context.pages().length && Date.now() < pageDeadline) {
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  const page = context.pages()[0];
  assert.ok(page, 'Packaged app did not open its game window.');

  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.stack || error.message));
  await page.waitForFunction(() => window.__tnrGameReady === true, undefined, { timeout: Math.max(1000, deadline - Date.now()) });
  const runtime = await page.evaluate(() => ({
    ready: window.__tnrGameReady === true,
    frameCount: window.__tnrFrameCount || window.__tnrDiagnostics?.().frameCount || 0,
    diagnosticsAvailable: typeof window.__tnrDiagnostics === 'function',
    canvas: [...document.querySelectorAll('canvas')].map(canvas => ({
      width: canvas.width,
      height: canvas.height,
      visible: getComputedStyle(canvas).display !== 'none'
    })),
    gameError: document.querySelector('#gameError')?.textContent || ''
  }));
  assert.equal(runtime.ready, true, 'Packaged game did not reach its playable-ready state.');
  assert.ok(runtime.canvas.some(canvas => canvas.width > 0 && canvas.height > 0 && canvas.visible),
    'Packaged game did not create a visible WebGL canvas.');
  assert.equal(runtime.gameError.trim(), '', 'Packaged game displayed a startup error: ' + runtime.gameError);
  assert.deepEqual(pageErrors, [], 'Packaged game raised uncaught page errors: ' + pageErrors.join('\n'));
  console.log('Packaged Windows app reached playable-ready state:', JSON.stringify(runtime));
  passed = true;
} finally {
  if (browser) await browser.close().catch(() => {});
  if (process.platform === 'win32' && child.pid) {
    try { execFileSync('taskkill', ['/pid', String(child.pid), '/t', '/f'], { stdio: 'ignore' }); } catch {}
  } else if (child.pid) {
    child.kill('SIGTERM');
  }
}
if (!passed) process.exitCode = 1;
