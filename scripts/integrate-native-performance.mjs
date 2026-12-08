import { copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';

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

async function integrateAndroid() {
  const javaRoot = resolve('android/app/src/main/java');
  const activity = await findFile(javaRoot, 'MainActivity.java') || await findFile(javaRoot, 'MainActivity.kt');
  if (!activity) throw new Error('Capacitor Android MainActivity.java/.kt was not found');
  const isKotlin = activity.endsWith('.kt');
  let source = await readFile(activity, 'utf8');
  const packageMatch = source.match(/^package\s+([\w.]+)/m);
  if (!packageMatch) throw new Error('MainActivity is missing its package declaration');
  const appPackage = packageMatch[1];
  const pluginPackage = appPackage + '.performance';
  const pluginDir = join(javaRoot, ...pluginPackage.split('.'));
  await mkdir(pluginDir, { recursive: true });
  await copyFile(resolve('native/android/TNRDevicePerformancePlugin.java'), join(pluginDir, 'TNRDevicePerformancePlugin.java'));

  const imports = isKotlin
    ? ['import android.os.Bundle', 'import ' + pluginPackage + '.TNRDevicePerformancePlugin']
    : ['import android.os.Bundle;', 'import ' + pluginPackage + '.TNRDevicePerformancePlugin;'];
  for (const statement of imports) if (!source.includes(statement)) {
    const packageLine = source.match(/^package\s+[\w.]+\s*;?/m);
    const at = packageLine.index + packageLine[0].length;
    source = source.slice(0, at) + '\n\n' + statement + source.slice(at);
  }
  if (source.includes('registerPlugin(TNRDevicePerformancePlugin')) {
    console.log('Android native performance plugin already registered');
    return;
  }
  if (isKotlin) {
    const classMatch = source.match(/class\s+MainActivity\s*:\s*BridgeActivity\s*\{/);
    if (!classMatch) throw new Error('Unsupported Kotlin MainActivity template');
    const at = classMatch.index + classMatch[0].length;
    source = source.slice(0, at) + `
    override fun onCreate(savedInstanceState: Bundle?) {
        registerPlugin(TNRDevicePerformancePlugin::class.java)
        super.onCreate(savedInstanceState)
    }
` + source.slice(at);
  } else {
    const classMatch = source.match(/class\s+MainActivity\s+extends\s+BridgeActivity\s*\{/);
    if (!classMatch) throw new Error('Unsupported Java MainActivity template');
    const at = classMatch.index + classMatch[0].length;
    source = source.slice(0, at) + `
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(TNRDevicePerformancePlugin.class);
        super.onCreate(savedInstanceState);
    }
` + source.slice(at);
  }
  await writeFile(activity, source);
  console.log('Registered TNRDevicePerformancePlugin in ' + activity);
}

const platform = process.argv[2];
if (platform === 'android') await integrateAndroid();
else throw new Error('Usage: node scripts/integrate-native-performance.mjs android');
