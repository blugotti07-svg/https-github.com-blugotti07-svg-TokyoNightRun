import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
const root=process.cwd();
const policy=JSON.parse(await readFile(join(root,'quality-gates/wasdwasdwasd.json'),'utf8'));
assert.equal(policy.name,'wasdwasdwasd','release policy name must match the requested ruleset name');
assert.equal(policy.targetBranch,'main');
assert.ok(policy.requiredChecks.includes('windows-portable-package'));
assert.ok(policy.requiredChecks.includes('windows-playable-launch'));
assert.ok(!policy.requiredChecks.includes('chromium-playability'));
assert.ok(!policy.requiredChecks.includes('github-pages-deploy'));
assert.ok(policy.requiredChecks.includes('android-debug-build'));
assert.ok(policy.requiredChecks.includes('ios-simulator-build'));
// Browser-hosted distribution is retired; desktop packaging is the release path.
await assert.rejects(readFile(join(root,'.github/workflows/pages.yml'),'utf8'),{code:'ENOENT'});
const platform=await readFile(join(root,'.github/workflows/platform-validation.yml'),'utf8');
for(const required of ['android-debug-build:','ios-simulator-build:','unreal-57-source-contract:'])assert.ok(platform.includes(required),'missing release gate '+required);
assert.ok(!platform.includes('cache: npm'),'npm cache must not require an absent lockfile');
console.log('WASDWASDWASD RELEASE POLICY VALIDATION PASSED');
