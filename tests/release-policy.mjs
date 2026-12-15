import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const root=new URL('../',import.meta.url);
const policy=JSON.parse(await readFile(new URL('../quality-gates/wasdwasdwasd.json',import.meta.url),'utf8'));
assert.equal(policy.name,'wasdwasdwasd');
assert.equal(policy.targetBranch,'main');
assert.ok(policy.requiredChecks.includes('unreal-5.7-source-contract'));
assert.ok(policy.requiredChecks.includes('native-platform-readiness'));
assert.ok(policy.requiredChecks.includes('native-geometry-contract'));
assert.ok(policy.requiredChecks.includes('repository-backup-verification'));
assert.ok(!policy.requiredChecks.includes('chromium-playability'));
assert.ok(!policy.requiredChecks.includes('github-pages-deploy'));
assert.ok(!policy.requiredChecks.includes('windows-portable-package'),'Electron portable package must not be a native release gate');
assert.ok(!policy.requiredChecks.includes('windows-playable-launch'),'browser-wrapped desktop launch must not be a native release gate');
for(const path of ['index.html','vite.config.js','capacitor.config.json','.github/workflows/pages.yml','.github/workflows/windows-desktop.yml','desktop/main.cjs','tests/smoke.mjs','tests/desktop-shell-contract.mjs'])
  await assert.rejects(readFile(new URL('../'+path,import.meta.url),'utf8'),{code:'ENOENT'},'retired web runtime file still exists: '+path);
const pkg=JSON.parse(await readFile(new URL('../package.json',import.meta.url),'utf8'));
for(const forbidden of ['vite','electron','@capacitor/core','@capacitor/android','@capacitor/ios'])
  assert.ok(!JSON.stringify(pkg).includes(forbidden),'retired web-wrapper dependency remains: '+forbidden);
for(const script of ['build','build:ios','build:android','package:windows','start:desktop'])
  assert.ok(!pkg.scripts[script],'retired web/wrapper release script remains: '+script);
const platform=await readFile(new URL('../.github/workflows/platform-validation.yml',import.meta.url),'utf8');
assert.ok(platform.includes('node tests/unreal-source.mjs'));
assert.ok(platform.includes('node tests/unreal-geometry.mjs'));
assert.ok(platform.includes('npm test'));
assert.ok(platform.includes('tokyo-night-run-unreal-57-source-scaffold'));
assert.ok(!platform.includes('vite')&&!platform.includes('playwright')&&!platform.includes('electron'));
console.log('NATIVE-ONLY RELEASE POLICY PASSED (no HTML/browser/WebView/Electron/Capacitor runtime or release workflow)');
