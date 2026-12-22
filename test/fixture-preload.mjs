// 仅供隔离测试：替换版本查询与官方安装器边界，不代表真实安装成功。
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';
const fixture = pathToFileURL(new URL('./fixture-child.mjs', import.meta.url).pathname).href;
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'node:child_process' && context.parentURL && context.parentURL.endsWith('.mjs')) return { url: fixture, shortCircuit: true };
    return nextResolve(specifier, context);
  },
});
globalThis.fetch = async (url, options) => {
  if (options?.headers?.accept === 'application/vnd.npm.install-v1+json') return { ok: true, status: 200, async json() { return { 'dist-tags': { latest: '1.1.0' } }; } };
  throw new Error('unexpected network: ' + String(url));
};
