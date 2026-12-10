/** 主键与时间戳 */

import crypto from 'node:crypto';

export function uid(prefix = '') {
  return (prefix ? prefix + '_' : '') + crypto.randomBytes(5).toString('hex');
}

export function nowISO() {
  return new Date().toISOString();
}
