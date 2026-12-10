/** 客户：建档、编辑、删除、跟进记录、全量轨迹 */

import { http } from './http.js';

export const listCustomers = () => http.get('/customers');

export const createCustomer = (payload) => http.post('/customers', payload);

export const updateCustomer = (id, payload) => http.put(`/customers/${id}`, payload);

export const deleteCustomer = (id) => http.del(`/customers/${id}`);

/** 新增一条跟进记录（可同时更新下次跟进日与阶段） */
export const addFollowLog = (customerId, { text, date, next, stage }) =>
  http.post(`/customers/${customerId}/logs`, { text, date, next, stage });

export const updateFollowLog = (customerId, logId, { text, date }) =>
  http.put(`/customers/${customerId}/logs/${logId}`, { text, date });

export const deleteFollowLog = (customerId, logId) =>
  http.del(`/customers/${customerId}/logs/${logId}`);

/** 客户全量轨迹：跟进 + 消息 + 报价 + PI/收汇 + 阶段变更 */
export const fetchCustomerTimeline = (customerId) => http.get(`/customers/${customerId}/timeline`);
