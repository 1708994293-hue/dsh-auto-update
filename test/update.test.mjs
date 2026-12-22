import assert from 'node:assert/strict';
import { test } from 'node:test';
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

// 真实 updater 在隔离目录运行；只替换 registry 和官方安装器进程边界。
test('macOS host detection reaches the official upgrade channel and reports failed installs', async (t) => {
  const sandbox = mkdtempSync(join(tmpdir(), 'dsh-update-path-'));
  t.after(() => rmSync(sandbox, { recursive: true, force: true }));
  const home = join(sandbox, 'dsh');
  const profile = join(home, 'profiles', 'fixture');
  const pkgName = 'fixture-upgrade-target';
  const installed = join(profile, 'node_modules', pkgName);
  mkdirSync(installed, { recursive: true });
  writeFileSync(join(profile, 'package.json'), JSON.stringify({
    name: 'dsh-update-path-fixture', dependencies: { [pkgName]: '1.0.0' }, dsh: { profile: { bundles: [pkgName] } },
  }));
  writeFileSync(join(installed, 'package.json'), JSON.stringify({ name: pkgName, version: '1.0.0' }));
  const fixtureExe = join(sandbox, process.platform === 'win32' ? 'DSH.exe' : 'Contents/MacOS/DSH');
  mkdirSync(join(sandbox, process.platform === 'win32' ? 'resources' : 'Contents/Resources'), { recursive: true });
  if (process.platform !== 'win32') mkdirSync(join(sandbox, 'Contents/MacOS'), { recursive: true });
  writeFileSync(fixtureExe, '');
  writeFileSync(join(sandbox, process.platform === 'win32' ? 'resources' : 'Contents/Resources', 'app.asar'), '');
  const result = join(sandbox, 'result.json');
  const run = (exitCode) => new Promise((resolve, reject) => {
    const script = new URL('../lib/update.mjs', import.meta.url);
    const child = spawn(process.execPath, ['--import', new URL('./fixture-preload.mjs', import.meta.url).href, script.pathname, '--profile', 'fixture', '--json', '--dsh-exe', fixtureExe, '--timeout', '500'], {
      cwd: sandbox,
      env: { ...process.env, DSH_HOME: home, DSH_AUTO_UPDATE_DATA_DIR: sandbox, DSH_DESKTOP_EXE: '', DSH_DESKTOP_NODE_EXECUTABLE: '', FIXTURE_RESULT: result, FIXTURE_EXIT_CODE: String(exitCode) },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let out = '', err = '';
    child.stdout.on('data', (b) => { out += b; }); child.stderr.on('data', (b) => { err += b; });
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, out, err }));
  });
  const failed = await run(1);
  assert.equal(failed.code, 1, failed.out + failed.err);
  assert.match(readFileSync(join(sandbox, 'logs', 'auto-update.log'), 'utf8'), new RegExp('发现 1 个可更新插件：' + pkgName + ' 1\\.0\\.0->1\\.1\\.0'));
  assert.match(failed.out, /更新失败/, failed.out + failed.err);
  const invocation = JSON.parse(readFileSync(result, 'utf8'));
  assert.equal(invocation.exe, fixtureExe);
  assert.equal(invocation.electron, '1');
  assert.equal(invocation.cwd, profile);
  assert.equal(invocation.home, home);
  assert.deepEqual(invocation.args.slice(0, 3), ['--expose-internals', join(fixtureExe, '..', '..', 'Resources', 'app.asar', 'dsh', 'node_modules', '@deepseek-ai', 'dsh-desktop-host', 'lib', 'cli.js'), 'plugin']);
  assert.equal(invocation.args.at(-1), '--save-exact');
  assert.ok(invocation.args.includes(pkgName + '@1.1.0'));
  // 本次修复不把模拟安装器的退出码伪装成成功；失败后版本保持不变。
  assert.equal(JSON.parse(readFileSync(join(installed, 'package.json'), 'utf8')).version, '1.0.0');
  assert.equal(JSON.parse(readFileSync(join(sandbox, 'state', 'last-run.json'), 'utf8')).ok, false);
});
