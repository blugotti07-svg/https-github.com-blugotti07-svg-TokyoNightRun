import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

async function findFile(root, filename) {
  for (const entry of await readdir(root, { withFileTypes: true })) {
    const path = join(root, entry.name);
    if (entry.isDirectory()) {
      const found = await findFile(path, filename).catch(() => null);
      if (found) return found;
    } else if (entry.name === filename) return path;
  }
  return null;
}

async function findFiles(root, filename, found = []) {
  for (const entry of await readdir(root, { withFileTypes: true })) {
    const path = join(root, entry.name);
    if (entry.isDirectory()) await findFiles(path, filename, found);
    else if (entry.name === filename) found.push(path);
  }
  return found;
}

async function integrateAndroid() {
  const javaRoot = resolve('android/app/src/main/java');
  const activity = await findFile(javaRoot, 'MainActivity.java') || await findFile(javaRoot, 'MainActivity.kt');
  if (!activity) throw new Error('Capacitor Android MainActivity.java/.kt was not found');

  const isKotlin = activity.endsWith('.kt');
  let source = await readFile(activity, 'utf8');
  const packageMatch = source.match(/^package\s+([\w.]+)/m);
  if (!packageMatch) throw new Error('MainActivity is missing its package declaration');

  const pluginPackage = packageMatch[1] + '.performance';
  const pluginDir = join(javaRoot, ...pluginPackage.split('.'));
  await mkdir(pluginDir, { recursive: true });
  const pluginSource = await readFile(resolve('native/android/TNRDevicePerformancePlugin.java'), 'utf8');
  if (!/^package\s+[\w.]+\s*;/m.test(pluginSource)) throw new Error('Android performance plugin is missing its package declaration');
  const configuredPluginSource = pluginSource.replace(/^package\s+[\w.]+\s*;/m, 'package ' + pluginPackage + ';');
  await writeFile(join(pluginDir, 'TNRDevicePerformancePlugin.java'), configuredPluginSource);

  const imports = isKotlin
    ? ['import android.os.Bundle', 'import ' + pluginPackage + '.TNRDevicePerformancePlugin']
    : ['import android.os.Bundle;', 'import ' + pluginPackage + '.TNRDevicePerformancePlugin;'];
  for (const statement of imports) {
    if (source.includes(statement)) continue;
    const packageLine = source.match(/^package\s+[\w.]+\s*;?/m);
    const at = packageLine.index + packageLine[0].length;
    source = source.slice(0, at) + '\n\n' + statement + source.slice(at);
  }

  if (source.includes('registerPlugin(TNRDevicePerformancePlugin')) {
    await writeFile(activity, source);
    console.log('Android native performance plugin already registered');
    return;
  }

  const classPattern = isKotlin
    ? /class\s+MainActivity\s*:\s*BridgeActivity\s*\(\s*\)\s*\{/
    : /class\s+MainActivity\s+extends\s+BridgeActivity\s*\{/;
  const classMatch = source.match(classPattern);
  if (!classMatch) throw new Error('Unsupported ' + (isKotlin ? 'Kotlin' : 'Java') + ' MainActivity template');

  const registration = isKotlin
    ? '        registerPlugin(TNRDevicePerformancePlugin::class.java)'
    : '        registerPlugin(TNRDevicePerformancePlugin.class);';
  const superCall = isKotlin ? 'super.onCreate(savedInstanceState)' : 'super.onCreate(savedInstanceState);';

  if (source.includes(superCall)) {
    source = source.replace(superCall, registration + '\n' + superCall);
  } else {
    const at = classMatch.index + classMatch[0].length;
    const method = isKotlin
      ? '\n    override fun onCreate(savedInstanceState: Bundle?) {\n' + registration + '\n        ' + superCall + '\n    }\n'
      : '\n    @Override\n    public void onCreate(Bundle savedInstanceState) {\n' + registration + '\n        ' + superCall + '\n    }\n';
    source = source.slice(0, at) + method + source.slice(at);
  }

  await writeFile(activity, source);
  console.log('Registered TNRDevicePerformancePlugin in ' + activity);
}

function stableProjectId(value) {
  return createHash('sha1').update('TokyoNightRun:' + value).digest('hex').slice(0, 24).toUpperCase();
}

function addIosSourceToProject(project, filename) {
  const fileRefId = stableProjectId('file:' + filename);
  const buildFileId = stableProjectId('build:' + filename);
  if (project.includes('path = ' + filename + ';') && project.includes(fileRefId) && project.includes(buildFileId)) return project;

  const fileRefEntry = `\t\t${fileRefId} /* ${filename} */ = {isa = PBXFileReference; lastKnownFileType = sourcecode.swift; path = ${filename}; sourceTree = "<group>"; };\n`;
  const buildEntry = `\t\t${buildFileId} /* ${filename} in Sources */ = {isa = PBXBuildFile; fileRef = ${fileRefId} /* ${filename} */; };\n`;
  if (!project.includes('/* Begin PBXFileReference section */') || !project.includes('/* End PBXFileReference section */') ||
      !project.includes('/* Begin PBXBuildFile section */') || !project.includes('/* End PBXBuildFile section */')) {
    throw new Error('Unexpected Xcode project structure: PBX file/build sections are missing');
  }
  if (!project.includes(fileRefId)) project = project.replace('/* End PBXFileReference section */', fileRefEntry + '\t\t/* End PBXFileReference section */');
  if (!project.includes(buildFileId)) project = project.replace('/* End PBXBuildFile section */', buildEntry + '\t\t/* End PBXBuildFile section */');

  const groupBlocks = [...project.matchAll(/([A-F0-9]{24}) = \{\s*isa = PBXGroup;[\s\S]*?\n\s*\};/g)];
  const appGroup = groupBlocks.find(match => /(?:path|name) = App;/.test(match[0]));
  if (!appGroup) throw new Error('Could not locate the generated iOS App group in project.pbxproj');
  const group = appGroup[0], groupStart = appGroup.index;
  const childrenStart = group.indexOf('children = (');
  const childrenEnd = group.indexOf(');', childrenStart);
  if (childrenStart < 0 || childrenEnd < 0) throw new Error('Generated iOS App group has no children list');
  if (!group.includes(fileRefId)) {
    const updatedGroup = group.slice(0, childrenEnd) + `\n\t\t\t\t${fileRefId} /* ${filename} */,` + group.slice(childrenEnd);
    project = project.slice(0, groupStart) + updatedGroup + project.slice(groupStart + group.length);
  }

  const sourceBlocks = [...project.matchAll(/([A-F0-9]{24}) = \{\s*isa = PBXSourcesBuildPhase;[\s\S]*?\n\s*\};/g)];
  const appSources = sourceBlocks.find(match => /(?:AppDelegate|CAPAppDelegate)\.swift in Sources/.test(match[0])) || sourceBlocks[0];
  if (!appSources) throw new Error('Could not locate the generated iOS App Sources build phase');
  const sourcePhase = appSources[0], phaseStart = appSources.index;
  const filesStart = sourcePhase.indexOf('files = (');
  const filesEnd = sourcePhase.indexOf(');', filesStart);
  if (filesStart < 0 || filesEnd < 0) throw new Error('Generated iOS App Sources phase has no files list');
  if (!sourcePhase.includes(buildFileId)) {
    const updatedPhase = sourcePhase.slice(0, filesEnd) + `\n\t\t\t\t${buildFileId} /* ${filename} in Sources */,` + sourcePhase.slice(filesEnd);
    project = project.slice(0, phaseStart) + updatedPhase + project.slice(phaseStart + sourcePhase.length);
  }
  return project;
}

async function integrateIos() {
  const appRoot = resolve('ios/App');
  const appSource = join(appRoot, 'App');
  const projectFile = join(appRoot, 'App.xcodeproj', 'project.pbxproj');
  const storyboardFiles = await findFiles(appSource, 'Main.storyboard');
  if (!storyboardFiles.length) throw new Error('Generated iOS Main.storyboard was not found');
  await mkdir(appSource, { recursive: true });

  const pluginPath = join(appSource, 'TNRDevicePerformancePlugin.swift');
  const controllerPath = join(appSource, 'BridgeViewController.swift');
  await copyFile(resolve('native/ios/TNRDevicePerformancePlugin.swift'), pluginPath);
  await writeFile(controllerPath, `import Capacitor
import UIKit

class BridgeViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(TNRDevicePerformancePlugin())
    }
}
`);

  let storyboardUpdated = false;
  for (const storyboard of storyboardFiles) {
    let source = await readFile(storyboard, 'utf8');
    if (source.includes('customClass="BridgeViewController"')) { storyboardUpdated = true; continue; }
    if (!source.includes('CAPBridgeViewController')) continue;
    source = source.replace(/customClass="CAPBridgeViewController"/g, 'customClass="BridgeViewController" customModule="App" customModuleProvider="target"');
    await writeFile(storyboard, source);
    storyboardUpdated = true;
  }
  if (!storyboardUpdated) throw new Error('Main.storyboard does not reference CAPBridgeViewController; refusing to leave the native plugin unregistered');

  let project = await readFile(projectFile, 'utf8');
  project = addIosSourceToProject(project, 'TNRDevicePerformancePlugin.swift');
  project = addIosSourceToProject(project, 'BridgeViewController.swift');
  await writeFile(projectFile, project);
  console.log('Registered TNRDevicePerformancePlugin and BridgeViewController in ' + projectFile);
}

const platform = process.argv[2];
if (platform === 'android') await integrateAndroid();
else if (platform === 'ios') await integrateIos();
else throw new Error('Usage: node scripts/integrate-native-performance.mjs <android|ios>');
