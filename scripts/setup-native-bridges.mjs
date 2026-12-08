import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

async function walk(directory) {
  const results = [];
  let entries = [];
  try { entries = await fs.readdir(directory, { withFileTypes: true }); }
  catch { return results; }
  for (const entry of entries) {
    if (entry.name === '.gradle' || entry.name === 'build' || entry.name === 'Pods') continue;
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) results.push(...await walk(full));
    else results.push(full);
  }
  return results;
}

async function addPbxSource(projectFile, filename) {
  let project = await fs.readFile(projectFile, 'utf8');
  if (project.includes(filename)) return;
  if (/\/\* App \*\/ = \{\s*isa = PBXFileSystemSynchronizedRootGroup;/.test(project)) return;

  const buildId = 'C0FFEE000000000000000001';
  const fileId = 'C0FFEE000000000000000002';
  if (project.includes(buildId) || project.includes(fileId)) throw new Error('Native bridge Xcode project IDs are already in use.');

  const buildSection = '/* Begin PBXBuildFile section */';
  const fileSection = '/* Begin PBXFileReference section */';
  if (!project.includes(buildSection) || !project.includes(fileSection)) {
    throw new Error('Unsupported Xcode project structure: PBX source sections were not found.');
  }
  project = project.replace(buildSection, buildSection + '\n\t\t' + buildId + ' /* ' + filename + ' in Sources */ = {isa = PBXBuildFile; fileRef = ' + fileId + ' /* ' + filename + ' */; };');
  project = project.replace(fileSection, fileSection + '\n\t\t' + fileId + ' /* ' + filename + ' */ = {isa = PBXFileReference; lastKnownFileType = sourcecode.swift; path = ' + filename + '; sourceTree = "<group>"; };');

  const appGroup = /(\/\* App \*\/ = \{\s*isa = PBXGroup;[\s\S]*?children = \()(\s*[\s\S]*?)(\s*\);)/;
  if (!appGroup.test(project)) throw new Error('Unsupported Xcode project structure: App source group was not found.');
  project = project.replace(appGroup, (match, before, children, after) => before + children + '\n\t\t\t\t' + fileId + ' /* ' + filename + ' */,' + after);

  const phases = [...project.matchAll(/\/\* Sources \*\/ = \{isa = PBXSourcesBuildPhase;[\s\S]*?files = \(([\s\S]*?)\);/g)];
  if (!phases.length) throw new Error('Unsupported Xcode project structure: app Sources build phase was not found.');
  const phase = phases.find(match => /AppDelegate\.swift in Sources|ViewController\.swift in Sources/.test(match[1])) || phases[0];
  const oldPhase = phase[0];
  const newPhase = oldPhase.replace(/files = \(/, 'files = (\n\t\t\t\t' + buildId + ' /* ' + filename + ' in Sources */,');
  project = project.replace(oldPhase, newPhase);
  await fs.writeFile(projectFile, project);
}

export async function setupAndroid(root = process.cwd()) {
  const androidRoot = path.join(root, 'android');
  const javaRoot = path.join(androidRoot, 'app', 'src', 'main', 'java');
  const mainActivity = (await walk(javaRoot)).find(file => /MainActivity\.(kt|java)$/.test(file));
  if (!mainActivity) throw new Error('Android MainActivity.kt or MainActivity.java was not found. Run npx cap add android first.');

  const pluginSource = path.join(root, 'native', 'android', 'TNRDevicePerformancePlugin.java');
  const pluginDir = path.join(javaRoot, 'com', 'tokyonightrun', 'game', 'performance');
  await fs.mkdir(pluginDir, { recursive: true });
  await fs.copyFile(pluginSource, path.join(pluginDir, 'TNRDevicePerformancePlugin.java'));

  let source = await fs.readFile(mainActivity, 'utf8');
  const kotlin = mainActivity.endsWith('.kt');
  const imports = [
    'import android.os.Bundle',
    'import com.tokyonightrun.game.performance.TNRDevicePerformancePlugin'
  ];
  const packageLine = source.match(/^package .*$/m)?.[0];
  const missingImports = imports.filter(item => !source.includes(item));
  if (packageLine && missingImports.length) {
    source = source.replace(packageLine, packageLine + '\n' + missingImports.join('\n'));
  } else if (!packageLine && missingImports.length) {
    source = missingImports.join('\n') + '\n' + source;
  }

  if (!source.includes('registerPlugin(TNRDevicePerformancePlugin')) {
    if (kotlin) {
      const existingOnCreate = /override fun onCreate\s*\(\s*savedInstanceState:\s*Bundle\?\s*\)\s*\{/.exec(source);
      if (existingOnCreate) {
        const methodEnd = source.indexOf('\n    }', existingOnCreate.index);
        const method = source.slice(existingOnCreate.index, methodEnd < 0 ? source.length : methodEnd);
        if (!method.includes('registerPlugin(TNRDevicePerformancePlugin')) {
          const tail = source.slice(existingOnCreate.index);
          const superCall = 'super.onCreate(savedInstanceState)';
          source = source.slice(0, existingOnCreate.index) + (tail.includes(superCall)
            ? tail.replace(superCall, 'registerPlugin(TNRDevicePerformancePlugin::class.java)\n        ' + superCall)
            : tail.replace(existingOnCreate[0], existingOnCreate[0] + '\n        registerPlugin(TNRDevicePerformancePlugin::class.java)'));
        }
      } else {
        const declaration = /class MainActivity\s*:\s*BridgeActivity\s*(\{)?/.exec(source);
        if (!declaration) throw new Error('Unsupported Kotlin MainActivity declaration.');
        const method = '\n    override fun onCreate(savedInstanceState: Bundle?) {\n        registerPlugin(TNRDevicePerformancePlugin::class.java)\n        super.onCreate(savedInstanceState)\n    }\n';
        if (declaration[1]) source = source.replace(declaration[0], declaration[0] + method);
        else source = source.replace(declaration[0], declaration[0] + ' {' + method + '}');
      }
    } else {
      const existingOnCreate = /public void onCreate\s*\(\s*Bundle\s+savedInstanceState\s*\)\s*\{/.exec(source);
      if (existingOnCreate) {
        const methodEnd = source.indexOf('\n    }', existingOnCreate.index);
        const method = source.slice(existingOnCreate.index, methodEnd < 0 ? source.length : methodEnd);
        if (!method.includes('registerPlugin(TNRDevicePerformancePlugin')) {
          const tail = source.slice(existingOnCreate.index);
          const superCall = 'super.onCreate(savedInstanceState)';
          source = source.slice(0, existingOnCreate.index) + (tail.includes(superCall)
            ? tail.replace(superCall, 'registerPlugin(TNRDevicePerformancePlugin.class);\n        ' + superCall)
            : tail.replace(existingOnCreate[0], existingOnCreate[0] + '\n        registerPlugin(TNRDevicePerformancePlugin.class);'));
        }
      } else {
        const declaration = /class MainActivity\s+extends\s+BridgeActivity\s*\{/.exec(source);
        if (!declaration) throw new Error('Unsupported Java MainActivity declaration.');
        source = source.replace(declaration[0], declaration[0] + '\n    @Override\n    public void onCreate(Bundle savedInstanceState) {\n        registerPlugin(TNRDevicePerformancePlugin.class);\n        super.onCreate(savedInstanceState);\n    }');
      }
    }
    await fs.writeFile(mainActivity, source);
  }
  return { mainActivity: path.relative(root, mainActivity), plugin: path.relative(root, path.join(pluginDir, 'TNRDevicePerformancePlugin.java')) };
}

export async function setupIOS(root = process.cwd()) {
  const appDir = path.join(root, 'ios', 'App', 'App');
  const pluginSource = path.join(root, 'native', 'ios', 'TNRDevicePerformancePlugin.swift');
  const pluginName = 'TNRDevicePerformancePlugin.swift';
  await fs.mkdir(appDir, { recursive: true });
  const bridgeSource = (await fs.readFile(pluginSource, 'utf8')) + '\n\n@objc(TNRBridgeViewController)\nclass TNRBridgeViewController: CAPBridgeViewController {\n    override func capacitorDidLoad() {\n        bridge?.registerPluginInstance(TNRDevicePerformancePlugin())\n    }\n}\n';
  await fs.writeFile(path.join(appDir, pluginName), bridgeSource);

  const storyboards = (await walk(path.join(root, 'ios', 'App'))).filter(file => file.endsWith('.storyboard'));
  let storyboardUpdated = false;
  for (const storyboard of storyboards) {
    let source = await fs.readFile(storyboard, 'utf8');
    if (/customClass="(?:CAPBridgeViewController|BridgeViewController|TNRBridgeViewController)"/.test(source)) {
      source = source.replace(/customClass="(?:CAPBridgeViewController|BridgeViewController|TNRBridgeViewController)"/g, 'customClass="TNRBridgeViewController"');
      source = source.replace(/customModule="Capacitor"/g, 'customModule="App"');
      await fs.writeFile(storyboard, source);
      storyboardUpdated = true;
    }
  }
  if (!storyboardUpdated) throw new Error('No Capacitor bridge view controller was found in the iOS storyboard.');

  const projects = (await walk(path.join(root, 'ios', 'App'))).filter(file => file.endsWith('.pbxproj'));
  if (!projects.length) throw new Error('iOS Xcode project file was not found. Run npx cap add ios first.');
  await addPbxSource(projects[0], pluginName);
  return { storyboard: 'TNRBridgeViewController', plugin: path.relative(root, path.join(appDir, pluginName)) };
}

async function main() {
  const target = process.argv[2];
  if (target === 'android') console.log('Android native bridge configured:', await setupAndroid());
  else if (target === 'ios') console.log('iOS native bridge configured:', await setupIOS());
  else throw new Error('Usage: node scripts/setup-native-bridges.mjs android|ios');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => { console.error(error); process.exitCode = 1; });
}
