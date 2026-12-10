/** 待办中心：聚合流、手动待办、静音、通知轮询 */

import { http } from './http.js';

export const fetchTodos = () => http.get('/todos');
export const fetchTodoBadge = () => http.get('/todos/badge');
export const fetchNotify = () => http.get('/todos/notify');

export const createTodo = (payload) => http.post('/todos', payload);
export const doneTodo = (id) => http.post(`/todos/${id}/done`);
export const deleteTodo = (id) => http.del(`/todos/${id}`);

/** 静音一条规则待办：hours 默认 24，可传 1 / 72 / 168 */
export const muteTodo = (key, hours = 24) => http.post('/todos/mute', { key, hours });
export const unmuteAll = () => http.post('/todos/unmute');
