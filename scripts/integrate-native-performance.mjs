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

async function integrateAndroid() {
  const javaRoot = resolve('android/app/src/main/java');
  const activity = await findFile(javaRoot, 'MainActivity.java') || await findFile(javaRoot, 'MainActivity.kt');
  if (!activity) throw new Error('Capacitor Android MainActivity.java/.kt was not found');

  const isKotlin = activity.endsWith('.kt');
  let source = await readFile(activity, 'utf8');
  const packageMatch = source.match(/^package\\s+([\\w.]+)/m);
  if (!packageMatch) throw new Error('MainActivity is missing its package declaration');

  const pluginPackage = packageMatch[1] + '.performance';
  const pluginDir = join(javaRoot, ...pluginPackage.split('.'));
  await mkdir(pluginDir, { recursive: true });
  await copyFile(resolve('native/android/TNRDevicePerformancePlugin.java'), join(pluginDir, 'TNRDevicePerformancePlugin.java'));

  const imports = isKotlin
    ? ['import android.os.Bundle', 'import ' + pluginPackage + '.TNRDevicePerformancePlugin']
    : ['import android.os.Bundle;', 'import ' + pluginPackage + '.TNRDevicePerformancePlugin;'];
  for (const statement of imports) {
    if (source.includes(statement)) continue;
    const packageLine = source.match(/^package\\s+[\\w.]+\\s*;?/m);
    const at = packageLine.index + packageLine[0].length;
    source = source.slice(0, at) + '\\n\\n' + statement + source.slice(at);
  }

  if (source.includes('registerPlugin(TNRDevicePerformancePlugin')) {
    console.log('Android native performance plugin already registered');
    return;
  }

  const classPattern = isKotlin
    ? /class\\s+MainActivity\\s*:\\s*BridgeActivity\\s*\\(\\s*\\)\\s*\\{/
    : /class\\s+MainActivity\\s+extends\\s+BridgeActivity\\s*\\{/;
  const classMatch = source.match(classPattern);
  if (!classMatch) throw new Error('Unsupported ' + (isKotlin ? 'Kotlin' : 'Java') + ' MainActivity template');

  const registration = isKotlin
    ? '        registerPlugin(TNRDevicePerformancePlugin::class.java)'
    : '        registerPlugin(TNRDevicePerformancePlugin.class);';
  const superCall = isKotlin ? 'super.onCreate(savedInstanceState)' : 'super.onCreate(savedInstanceState);';

  if (source.includes(superCall)) {
    source = source.replace(superCall, registration + '\\n' + superCall);
  } else {
    const at = classMatch.index + classMatch[0].length;
    const method = isKotlin
      ? `
    override fun onCreate(savedInstanceState: Bundle?) {
        ${registration}
        ${superCall}
    }
`
      : `
    @Override
    public void onCreate(Bundle savedInstanceState) {
        ${registration}
        ${superCall}
    }
`;
    source = source.slice(0, at) + method + source.slice(at);
  }

  await writeFile(activity, source);
  console.log('Registered TNRDevicePerformancePlugin in ' + activity);
}

const platform = process.argv[2];
if (platform === 'android') await integrateAndroid();
else throw new Error('Usage: node scripts/integrate-native-performance.mjs android');
