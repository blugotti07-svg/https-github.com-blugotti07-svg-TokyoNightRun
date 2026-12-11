import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const desktop = await readFile(new URL('../desktop/main.cjs', import.meta.url), 'utf8');
const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
const workflow = await readFile(new URL('../.github/workflows/windows-desktop.yml', import.meta.url), 'utf8');

assert.equal(pkg.main, 'desktop/main.cjs', 'Electron must use the dedicated desktop entry point');
assert.equal(pkg.devDependencies.electron, '45.7.0', 'desktop runtime must use the current stable Electron release pinned for reproducibility');
assert.ok(pkg.scripts['package:windows'].includes('electron-builder --win portable --x64'), 'Windows package command must produce a portable x64 executable');
assert.ok(pkg.build.files.includes('dist/**/*') && pkg.build.files.includes('desktop/main.cjs'), 'portable package must contain the built game and desktop shell');
assert.ok(desktop.includes("app.commandLine.appendSwitch('enable-webgl')"), 'desktop shell must explicitly enable WebGL');
assert.ok(desktop.includes("app.commandLine.appendSwitch('enable-gpu-rasterization')"), 'desktop shell must enable GPU rasterization');
assert.ok(desktop.includes("app.commandLine.appendSwitch('force_high_performance_gpu')"), 'desktop shell must prefer the high-performance GPU');
assert.ok(desktop.includes('contextIsolation: true') && desktop.includes('nodeIntegration: false') && desktop.includes('sandbox: true'), 'desktop renderer must remain isolated from Node APIs');
assert.ok(desktop.includes("mainWindow.loadFile(entry)"), 'desktop shell must load the bundled local production game');
assert.ok(desktop.includes("return { action: 'deny' }"), 'unexpected window creation must be blocked');
assert.ok(workflow.includes('runs-on: windows-2025') && workflow.includes('electron-builder --win portable --x64'), 'Windows CI must build on a Windows runner');
assert.ok(workflow.includes('tokyo-night-run-windows-x64-portable') && workflow.includes('release/*.exe'), 'Windows CI must upload the portable executable');
assert.ok(workflow.includes('Launch packaged desktop app') && workflow.includes('Start-Process -FilePath $package.FullName'), 'Windows CI must launch the packaged desktop app after packaging');
assert.ok(workflow.includes('Get-Process | Where-Object') && workflow.includes('Stop-Process -Force'), 'Windows CI must verify a running app process and clean it up');
assert.ok(workflow.includes('Set-Content -Path "$($package.FullName).sha256"'), 'Windows CI must emit a SHA-256 checksum beside the executable');
console.log('Windows desktop shell contract passed');
