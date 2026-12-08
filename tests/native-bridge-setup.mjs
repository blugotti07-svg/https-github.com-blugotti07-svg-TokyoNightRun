import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { setupAndroid, setupIOS } from '../scripts/setup-native-bridges.mjs';

const root = await fs.mkdtemp(path.join(os.tmpdir(), 'tnr-native-bridge-'));
try {
  const androidMain = path.join(root,'android/app/src/main/java/com/tokyonightrun/game/MainActivity.kt');
  await fs.mkdir(path.dirname(androidMain),{recursive:true});
  await fs.writeFile(androidMain,'package com.tokyonightrun.game\n\nimport com.getcapacitor.BridgeActivity\n\nclass MainActivity : BridgeActivity() {}\n');
  await fs.mkdir(path.join(root,'native/android'),{recursive:true});
  await fs.writeFile(path.join(root,'native/android/TNRDevicePerformancePlugin.java'),'package com.tokyonightrun.game.performance;\npublic class TNRDevicePerformancePlugin {}\n');
  const androidResult=await setupAndroid(root);
  const androidSource=await fs.readFile(androidMain,'utf8');
  assert.ok(androidSource.includes('registerPlugin(TNRDevicePerformancePlugin::class.java)'));
  assert.ok(androidSource.includes('super.onCreate(savedInstanceState)'));
  assert.ok(await fs.readFile(path.join(root,'android/app/src/main/java/com/tokyonightrun/game/performance/TNRDevicePerformancePlugin.java'),'utf8'));
  await setupAndroid(root);
  assert.equal((await fs.readFile(androidMain,'utf8')).match(/registerPlugin\(/g).length,1,'Android plugin registration must be idempotent');

  const iosApp=path.join(root,'ios/App/App');
  const storyboard=path.join(iosApp,'Base.lproj/Main.storyboard');
  await fs.mkdir(path.dirname(storyboard),{recursive:true});
  await fs.writeFile(storyboard,'<viewController customClass="CAPBridgeViewController" customModule="Capacitor"></viewController>');
  const project=path.join(root,'ios/App/App.xcodeproj/project.pbxproj');
  await fs.mkdir(path.dirname(project),{recursive:true});
  await fs.writeFile(project,[
    '/* Begin PBXBuildFile section */\n/* End PBXBuildFile section */',
    '/* Begin PBXFileReference section */\n/* End PBXFileReference section */',
    '/* Begin PBXGroup section */\nAAAAAAAAAAAAAAAAAAAAAAAA /* App */ = {isa = PBXGroup; children = (BBBBBBBBBBBBBBBBBBBBBBBB /* AppDelegate.swift */,); path = App; };\n/* End PBXGroup section */',
    '/* Begin PBXSourcesBuildPhase section */\nCCCCCCCCCCCCCCCCCCCCCCCC /* Sources */ = {isa = PBXSourcesBuildPhase; files = (DDDDDDDDDDDDDDDDDDDDDDDD /* AppDelegate.swift in Sources */,); };\n/* End PBXSourcesBuildPhase section */'
  ].join('\n'));
  await fs.mkdir(path.join(root,'native/ios'),{recursive:true});
  await fs.writeFile(path.join(root,'native/ios/TNRDevicePerformancePlugin.swift'),'import Capacitor\nclass TNRDevicePerformancePlugin {}');
  const iosResult=await setupIOS(root);
  const iosSource=await fs.readFile(path.join(iosApp,'TNRDevicePerformancePlugin.swift'),'utf8');
  const storyboardSource=await fs.readFile(storyboard,'utf8');
  const projectSource=await fs.readFile(project,'utf8');
  assert.ok(iosSource.includes('registerPluginInstance(TNRDevicePerformancePlugin())'));
  assert.ok(storyboardSource.includes('customClass="TNRBridgeViewController"'));
  assert.ok(projectSource.includes('TNRDevicePerformancePlugin.swift in Sources'));
  await setupIOS(root);
  assert.equal((await fs.readFile(project,'utf8')).match(/TNRDevicePerformancePlugin\.swift in Sources/g).length,2,'iOS project source registration must be idempotent');
  console.log('NATIVE BRIDGE SETUP TESTS PASSED');
} finally {
  await fs.rm(root,{recursive:true,force:true});
}
