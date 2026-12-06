import { chromium } from 'playwright';
import { spawn } from 'node:child_process';

const port = 4173;
const server = spawn('npm', ['run', 'preview', '--', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
  stdio: ['ignore', 'pipe', 'pipe'],
  shell: process.platform === 'win32'
});
let serverOutput = '';
server.stdout.on('data', chunk => serverOutput += chunk.toString());
server.stderr.on('data', chunk => serverOutput += chunk.toString());

let browser;
try {
  const base = `http://127.0.0.1:${port}`;
  let listening = false;
  for (let i = 0; i < 80; i++) {
    try {
      const response = await fetch(base);
      if (response.ok) { listening = true; break; }
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  if (!listening) throw new Error('Vite preview did not start.\\n' + serverOutput);

  browser = await chromium.launch({
    headless: true,
    args: ['--enable-webgl', '--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader', '--disable-dev-shm-usage']
  });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const pageErrors = [];
  const consoleErrors = [];
  page.on('pageerror', error => pageErrors.push(error.stack || error.message));
  page.on('console', message => { if (message.type() === 'error') consoleErrors.push(message.text()); });

  await page.goto(base, { waitUntil: 'networkidle', timeout: 30000 });
  await page.locator('#driverName').fill('SmokeTester');
  await page.locator('#driverAge').fill('25');
  await page.locator('#profileForm button[type="submit"]').click();

  try {
    await page.waitForFunction(() => window.__tnrGameReady === true, { timeout: 45000 });
  } catch {
    const overlay = await page.locator('#gameError').innerText().catch(() => '');
    throw new Error('3D renderer never produced its first frame. Overlay: ' + overlay + '\\nPage errors: ' + pageErrors.join('\\n') + '\\nConsole errors: ' + consoleErrors.join('\\n'));
  }

  await page.waitForTimeout(1500);
  const diagnostics = await page.evaluate(() => window.__tnrDiagnostics?.() || null);
  if (!diagnostics) throw new Error('3D diagnostics hook missing.');
  if (!diagnostics.webgl || diagnostics.canvasWidth < 640 || diagnostics.canvasHeight < 360) {
    throw new Error('WebGL canvas is not initialized at a usable size: ' + JSON.stringify(diagnostics));
  }
  if (diagnostics.frameCount < 10 || diagnostics.sceneObjects < 50 || diagnostics.buildings < 50 || diagnostics.traffic < 1) {
    throw new Error('3D world is incomplete or not animating: ' + JSON.stringify(diagnostics));
  }
  if (pageErrors.length) throw new Error('Browser uncaught exceptions: ' + pageErrors.join('\\n'));
  console.log('TOKYO NIGHT RUN SMOKE TEST PASSED');
  console.log(JSON.stringify(diagnostics));
} finally {
  if (browser) await browser.close();
  server.kill('SIGTERM');
}
