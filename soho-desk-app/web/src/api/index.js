/** API 层统一出口：按领域分命名空间，避免不同模块的同名函数互相覆盖 */

export * as authApi from './auth.js';
export * as stateApi from './state.js';
export * as dashboardApi from './dashboard.js';
export * as customerApi from './customers.js';
export * as piApi from './pis.js';
export * as quoteApi from './quotes.js';
export * as inboxApi from './inbox.js';
export * as settingsApi from './settings.js';
export * as aiApi from './ai.js';
export * as brandApi from './brand.js';
export * as todoApi from './todos.js';
export * as searchApi from './search.js';
export * as tradeApi from './trade.js';
export { http, request, configureHttp } from './http.js';
