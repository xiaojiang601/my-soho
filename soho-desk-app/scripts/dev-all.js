import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// 一条命令同时拉起：主工作台（dev.js：后端 5273 + 前端 5173）与独立站服务（site-platform/desk.sh：Postgres + API 14008）
// 任一进程退出则关闭其余进程
const root = fileURLToPath(new URL('..', import.meta.url));

const procs = [
  { name: 'workbench', cmd: process.execPath, args: ['scripts/dev.js'], cwd: root },
  { name: 'site', cmd: 'bash', args: ['site-platform/desk.sh'], cwd: root },
];

let shuttingDown = false;
const children = procs.map(({ name, cmd, args, cwd }) => {
  const child = spawn(cmd, args, {
    cwd,
    stdio: 'inherit',
    env: process.env,
    shell: process.platform === 'win32',
  });
  child.on('exit', (code, signal) => {
    if (shuttingDown) return;
    console.log(`\n[dev:all] ${name} 已退出（code ${code ?? signal}），停止其余进程`);
    shutdown(code ?? 0);
  });
  return child;
});

function shutdown(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  children.forEach((c) => { try { c.kill('SIGTERM'); } catch { /* ignore */ } });
  process.exit(code);
}
process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

console.log('\n  [dev:all] 主工作台 http://127.0.0.1:5173 · 独立站服务 http://127.0.0.1:14008\n');
