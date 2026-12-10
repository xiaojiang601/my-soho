import { spawn } from 'node:child_process';

// 同时启动后端子进程与 Vite 开发服务；任一退出则关掉另一个
const procs = [
  { name: 'server', cmd: 'node', args: ['server/index.js'], env: { ...process.env, PORT: process.env.PORT || '5273' } },
  { name: 'web', cmd: 'npx', args: ['vite', '--config', 'web/vite.config.js'], env: process.env },
];

const children = procs.map(({ name, cmd, args, env }) => {
  const child = spawn(cmd, args, { stdio: 'inherit', env, shell: process.platform === 'win32' });
  child.on('exit', (code) => {
    if (shuttingDown) return;
    console.log(`\n[dev] ${name} 已退出（code ${code}），停止其余进程`);
    shutdown();
  });
  return child;
});

let shuttingDown = false;
function shutdown() {
  shuttingDown = true;
  children.forEach((c) => { try { c.kill('SIGTERM'); } catch { /* ignore */ } });
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

console.log('\n  [dev] 后端 http://127.0.0.1:5273 · 前端 http://127.0.0.1:5173\n');
