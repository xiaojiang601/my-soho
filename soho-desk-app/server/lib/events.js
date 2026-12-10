/** Server-Sent Events：向前端广播「数据变了」，前端据此刷新 */

import { nowISO } from './id.js';

const clients = new Set();

export function broadcast(type, payload = {}) {
  const data = `event: ${type}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of clients) {
    try { res.write(data); } catch { clients.delete(res); }
  }
}

/** GET /api/events 的处理函数（挂在鉴权之后，token 走 ?token=） */
export function sseHandler(req, res) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.write(`event: hello\ndata: {"ts":"${nowISO()}"}\n\n`);
  clients.add(res);

  const ping = setInterval(() => { try { res.write(': ping\n\n'); } catch { /* ignore */ } }, 25000);
  req.on('close', () => { clearInterval(ping); clients.delete(res); });
}
