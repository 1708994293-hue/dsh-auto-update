import { EventEmitter } from 'node:events';
import { writeFileSync } from 'node:fs';
export function spawn(exe, args, opts) {
  writeFileSync(opts.env.FIXTURE_RESULT, JSON.stringify({ exe, args, cwd: opts.cwd, node: opts.env.DSH_DESKTOP_NODE_EXECUTABLE, electron: opts.env.ELECTRON_RUN_AS_NODE, home: opts.env.DSH_HOME, path: opts.env.PATH }));
  const child = new EventEmitter();
  child.stdout = new EventEmitter();
  child.stderr = new EventEmitter();
  child.kill = () => {};
  setTimeout(() => {
    child.stdout.emit('data', Buffer.from(JSON.stringify({ code: opts.env.FIXTURE_EXIT_CODE || 0 })));
    child.emit('close', opts.env.FIXTURE_EXIT_CODE || 0);
  }, 0);
  return child;
}
