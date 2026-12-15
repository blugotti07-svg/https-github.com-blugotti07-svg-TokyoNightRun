import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const workflow = await readFile(new URL('../.github/workflows/native-windows-shipping.yml', import.meta.url), 'utf8');
const guide = await readFile(new URL('../Unreal/TokyoNightRunUE/WINDOWS_NATIVE_BUILD.md', import.meta.url), 'utf8');
const build = await readFile(new URL('../Unreal/TokyoNightRunUE/Build-TokyoNightRunUE.bat', import.meta.url), 'utf8');

for (const token of ['workflow_dispatch', 'self-hosted', 'windows', 'x64', 'ue-5.7',
  'Build-TokyoNightRunUE.bat shipping', 'TNR_Tokyo_WP.umap',
  'UnrealEditor-Cmd.exe', 'tokyo-night-run-win64-shipping', '-nullrhi',
  'actions/upload-artifact@v5']) {
  assert.ok(workflow.includes(token), 'native Windows workflow missing ' + token);
}
assert.ok(!/pull_request:|push:/.test(workflow), 'owner-managed Windows runner must not execute untrusted PR/push code');
assert.ok(build.includes('PACKAGE_CONFIG=Shipping') && build.includes('OUTPUT_DIR=Builds\\Win64\\Shipping'));
assert.ok(guide.includes('does not use HTML, WebGL') && guide.includes('self-hosted runner'));
assert.ok(guide.includes('does not yet contain that World Partition map'));
assert.ok(guide.includes('null-RHI startup check is only a packaged-process smoke test'));
console.log('NATIVE WINDOWS SHIPPING WORKFLOW CONTRACT PASSED (workflow/source checks only; no UE build implied)');
