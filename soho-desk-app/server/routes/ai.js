/** AI 能力：模型连通性测试、翻译测试、邮件草稿 */

import { db } from '../db/index.js';
import { ok, wrap } from '../lib/http.js';
import { piTotal, piPaid } from '../lib/money.js';
import { translateText } from '../services/translate.js';
import { draftEmail, SCENES } from '../services/ai.js';
import { testProvider, chat as llmChat } from '../services/llm.js';

export function registerAiRoutes(app) {
  app.post('/api/llm/test', wrap(async (req, res) => {
    const id = String(req.body?.id || '');
    const r = await testProvider({ settings: db().settings, id });
    ok(res, r);
  }));

  app.post('/api/llm/preview', wrap(async (req, res) => {
    const r = await llmChat({
      settings: db().settings,
      prefer: req.body?.prefer || undefined,
      temperature: 0.2,
      maxTokens: 120,
      feature: 'llm:preview',
      messages: [{ role: 'user', content: String(req.body?.text || 'Say OK').slice(0, 500) }],
    });
    ok(res, r);
  }));

  app.post('/api/translate/test', wrap(async (req, res) => {
    const r = await translateText({
      text: req.body?.text || 'Please confirm the delivery date.',
      target: req.body?.target || db().settings.translate.target,
      settings: db().settings,
      feature: 'translate:test',
    });
    ok(res, r);
  }));

  app.get('/api/ai/scenes', wrap((req, res) => {
    ok(res, Object.entries(SCENES).map(([k, v]) => ({ key: k, label: v.label })));
  }));

  app.post('/api/ai/draft', wrap(async (req, res) => {
    const { scene, customerId, lang, tone, extra } = req.body || {};
    const c = db().customers.find((x) => x.id === customerId);
    const lastPi = db().pis
      .filter((p) => p.custId === customerId)
      .sort((a, b) => String(b.date).localeCompare(String(a.date)))[0];

    const data = {
      customerName: c ? c.name : 'there',
      companyName: c ? c.company : '',
      product: extra?.product || lastPi?.items?.[0]?.d || 'Hydraulic pump HP-200',
      qty: extra?.qty || (lastPi ? lastPi.items?.[0]?.q : ''),
      price: extra?.price || (lastPi ? lastPi.items?.[0]?.u : ''),
      cur: extra?.cur || lastPi?.cur || 'USD',
      incoterm: extra?.incoterm || lastPi?.incoterm || 'FOB Shanghai',
      leadTime: extra?.leadTime || '25 days after deposit',
      piNo: extra?.piNo || lastPi?.no || '',
      shipDate: extra?.shipDate || lastPi?.ship || '',
      amount: extra?.amount || (lastPi ? `${lastPi.cur} ${(piTotal(lastPi) - piPaid(lastPi)).toFixed(2)}` : ''),
      note: extra?.note || c?.notes || '',
    };
    const out = await draftEmail({
      scene, data, lang: lang || 'en', tone: tone || 'professional', settings: db().settings,
    });
    ok(res, out);
  }));
}
