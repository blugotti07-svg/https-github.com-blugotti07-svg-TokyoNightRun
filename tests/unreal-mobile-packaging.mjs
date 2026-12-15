import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
const root=join(process.cwd(),'Unreal/TokyoNightRunUE');
const android=await readFile(join(root,'Build-Android.bat'),'utf8');
const ios=await readFile(join(root,'Build-iOS.command'),'utf8');
for(const token of ['UE_5.7','RunUAT.bat','-platform=Android','-cookflavor=ASTC','-clientconfig=%CONFIG%','TNR_Tokyo_WP.umap','Builds\\Android\\Development','Builds\\Android\\Shipping'])
 assert.ok(android.includes(token),'Android packaging missing '+token);
for(const token of ['UE_5.7','RunUAT.sh','-platform=IOS','-clientconfig=','TNR_Tokyo_WP.umap','xcodebuild','xcrun --sdk iphoneos','security find-identity','Apple (Development|Distribution)','Provisioning Profiles','mobileprovision','Builds/iOS/'])
 assert.ok(ios.includes(token),'iOS packaging missing '+token);
assert.ok(ios.includes('uname -s')&&ios.includes('Darwin'),'iOS packaging must refuse to run outside macOS');
assert.ok(ios.includes('Development')&&ios.includes('Shipping'),'iOS package script must support Development and Shipping');
console.log('NATIVE ANDROID/iOS PACKAGING CONTRACT PASSED (toolchain/map gates and separate output paths)');
