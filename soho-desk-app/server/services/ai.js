/**
 * 邮件 / 话术生成：优先 LLM，未配置时退化为结构化模板（可编辑、可直接发送）
 */

import { chat, hasLlm } from './llm.js';

const SCENES = {
  inquiry: { label: '回复新询盘', intent: 'thank the buyer for the inquiry, confirm the product and spec, give tiered pricing with MOQ, lead time and packing details, and end with 1-2 qualifying questions.' },
  quote: { label: '报价与议价', intent: 'present or defend the price. Emphasise quality, materials, certification (CE/RoHS/FDA/UL) and after-sales. If any discount is offered, tie it to a condition (higher quantity, packaging change, or payment terms).' },
  sample: { label: '样品跟进', intent: 'confirm the sample was delivered, share the tracking number and ETA, ask for test feedback, and offer to improve if needed.' },
  payment: { label: '催款', intent: 'remind about the outstanding balance in a polite but firm tone. State the exact amount, the deadline, and the consequence (production slot / booking / release of B/L).' },
  delay: { label: '交期延误说明', intent: 'inform about the delay honestly before the buyer finds out, explain the objective cause briefly, give a new confirmed shipping date, and propose a remedy.' },
  reorder: { label: '老客户复购', intent: 'reconnect around the buyer season, share raw material price trend, and recommend seasonal best sellers or a repeat order quantity.' },
};

const SUBJECTS = {
  inquiry: (d) => `Re: Your inquiry on ${d.product || 'our products'} — quotation & lead time`,
  quote: (d) => `${d.product || 'Quotation'} — price and terms for ${d.qty || 'your'} units`,
  sample: (d) => `Sample tracking for ${d.product || 'your sample'} + feedback request`,
  payment: (d) => `${d.piNo || 'Invoice'} — balance ${d.amount || ''} due before shipment`,
  delay: (d) => `Updated shipping schedule for ${d.piNo || 'your order'}`,
  reorder: (d) => `${d.product || 'New season'} stock plan for ${d.companyName || 'your team'}`,
};

function fill(str, d) {
  return String(str).replace(/\{\{(\w+)\}\}/g, (_, k) => (d[k] != null && d[k] !== '' ? String(d[k]) : ''));
}

export function templateDraft({ scene = 'inquiry', data = {}, lang = 'en' }) {
  const d = {
    customerName: data.customerName || 'there',
    companyName: data.companyName || '',
    product: data.product || 'the product you inquired about',
    qty: data.qty || '',
    price: data.price || '',
    cur: data.cur || 'USD',
    incoterm: data.incoterm || 'FOB Shanghai',
    leadTime: data.leadTime || '25 days after deposit',
    piNo: data.piNo || '',
    shipDate: data.shipDate || '',
    amount: data.amount || '',
    note: data.note || '',
  };

  const bodies = {
    inquiry: `Dear ${d.customerName},

Thank you for your inquiry about ${d.product}. Please see our offer below.

- Model / spec: ${d.product}
- Quantity: ${d.qty || 'MOQ 200 units'}
- Unit price: ${d.cur} ${d.price || '186.00'} / pc ${d.incoterm}
- Lead time: ${d.leadTime}
- Packing: 1 unit per carton, 62×48×39 cm, gross weight 41 kg
- Certification: CE available, test report can be shared on request

To prepare an exact offer, could you confirm:
1) Your target quantity for the first order and the annual volume?
2) Which port do you prefer for delivery, and do you need neutral packing?

Looking forward to hearing from you.

Best regards,`,

    quote: `Dear ${d.customerName},

Thank you for your feedback on the price for ${d.product}.

Our quotation of ${d.cur} ${d.price || '186.00'} / pc ${d.incoterm} is based on CE-certified units with a 12-month warranty and a full set of export documents. Compared with suppliers at a lower price, the pump body is machined from a single casting, which is why our failure rate stays under 0.4%.

For ${d.qty || 'larger volumes'} we can review the price again, on one of these conditions:
- quantity increased to 500 units or more, or
- packaging changed to bulk master carton, or
- payment terms changed to 50% deposit / 50% before shipment.

Please let me know which option works for you and I will send a revised quotation the same day.

Best regards,`,

    sample: `Dear ${d.customerName},

The sample of ${d.product} was dispatched (tracking number to follow in a separate message). Estimated delivery is within 5 working days.

Once it arrives, could you run it against your own test standard and let me know:
- flow and pressure readings against your spec
- any noise or vibration issue
- whether the mounting holes match your bracket

If anything falls short, we will adjust before mass production. Your feedback by the end of next week would let us keep the ${d.leadTime} schedule.

Best regards,`,

    payment: `Dear ${d.customerName},

I am writing about ${d.piNo || 'your order'} — the outstanding balance of ${d.amount || 'the remaining 70%'} is still open on our side.

Our production slot for your order is confirmed, and the vessel closes on ${d.shipDate || 'the date agreed in the PI'}. To keep that schedule, the balance needs to reach us before that date; otherwise we have to move the order to the next available slot.

Could you confirm the payment date? I can send the bank slip copy or a revised invoice if your finance team needs it.

Best regards,`,

    delay: `Dear ${d.customerName},

I need to inform you about a delay on ${d.piNo || 'your order'}, before it affects your planning.

The machining batch was rejected by our own QC on the shaft tolerance (0.02 mm over spec). We chose to rework the batch rather than ship it. The new confirmed shipping date is ${d.shipDate || 'to be confirmed within 2 days'}.

To limit the impact on your side:
- we will upgrade the shipment to a direct vessel instead of transshipment, and
- we will absorb the express cost for the documents.

I will send you photos of the finished batch before it leaves the factory. I am sorry for the inconvenience and will keep you updated every 3 days.

Best regards,`,

    reorder: `Dear ${d.customerName},

I hope the season is going well for ${d.companyName || 'your team'}.

Two things worth your attention:
- Raw material (cast iron) has moved up about 6% since our last order, so the price for the next batch is likely to be adjusted in Q1.
- Based on last year's pattern, ${d.product || 'HP-200'} tends to run out for you around week 6; a repeat order placed now would land before that.

If you confirm a quantity of ${d.qty || '400 units'} this month, I can hold the current price and the same ${d.leadTime} lead time.

Best regards,`,
  };

  const zh = {
    inquiry: `尊敬的 ${d.customerName}：\n\n感谢您对 ${d.product} 的询价，报价如下。\n\n- 型号规格：${d.product}\n- 数量：${d.qty || 'MOQ 200 台'}\n- 单价：${d.cur} ${d.price || '186.00'} / 台 ${d.incoterm}\n- 交期：${d.leadTime}\n- 包装：1 台/箱，62×48×39 cm，毛重 41 kg\n- 认证：可提供 CE 证书与测试报告\n\n为了给出准确报价，请确认：\n1）首单目标数量与全年用量？\n2）希望发运的港口，是否需要中性包装？\n\n期待您的回复。\n\n顺祝商祺，`,
    quote: `尊敬的 ${d.customerName}：\n\n感谢您对 ${d.product} 价格的反馈。\n\n${d.cur} ${d.price || '186.00'} / 台 ${d.incoterm} 的报价基于 CE 认证机型、12 个月质保与全套出口单证。泵体为整体铸件加工，故障率稳定在 0.4% 以下，这是与低价供应商的主要差别。\n\n若 ${d.qty || '采购量'} 可以调整，以下任一条件我们可重新核价：\n- 数量提升至 500 台以上；\n- 包装改为大箱散装；\n- 付款方式调整为 50% 定金 / 50% 发货前。\n\n请告知哪一项可行，我当天发出修订报价。\n\n顺祝商祺，`,
    sample: `尊敬的 ${d.customerName}：\n\n${d.product} 样品已寄出，预计 5 个工作日内送达。\n\n签收后请按贵司标准测试并反馈：\n- 流量与压力实测值是否符合规格；\n- 是否有噪音或振动异常；\n- 安装孔位是否与贵司支架匹配。\n\n如有不符，量产前我们可调整。若能在下周内收到反馈，${d.leadTime} 的交期可以保住。\n\n顺祝商祺，`,
    payment: `尊敬的 ${d.customerName}：\n\n关于 ${d.piNo || '您的订单'}，尾款 ${d.amount || '剩余款项'} 目前尚未到账。\n\n该订单的生产排期已确认，船期截关日为 ${d.shipDate || 'PI 约定日期'}。若要保住该船期，尾款需在此前到账，否则只能顺延至下一水船。\n\n请确认付款时间；如财务需要，我可以补发水单复印件或修订发票。\n\n顺祝商祺，`,
    delay: `尊敬的 ${d.customerName}：\n\n在影响您计划之前，先向您说明 ${d.piNo || '您的订单'} 的延期情况。\n\n本批机加工件被我司 QC 判定轴公差超标（超 0.02 mm）而整批返工，我们没有选择直接出货。最新确认的出货日为 ${d.shipDate || '2 天内确认'}。\n\n为降低影响：\n- 船期由中转改为直航；\n- 单证快递费用由我方承担。\n\n出货前我会先发成品照片给您。给您带来不便很抱歉，后续每 3 天向您同步一次进度。\n\n顺祝商祺，`,
    reorder: `尊敬的 ${d.customerName}：\n\n希望这个旺季 ${d.companyName || '贵司'} 销售顺利。\n\n有两点值得您留意：\n- 铸铁原料自上次订单以来上涨约 6%，下批价格在 Q1 大概率上调；\n- 按去年的节奏，${d.product || 'HP-200'} 大约在第 6 周断货，现在下单可在断货前到仓。\n\n若本月确认 ${d.qty || '400 台'}，我可为您锁定现价与 ${d.leadTime} 的交期。\n\n顺祝商祺，`,
  };

  const isZh = lang === 'zh';
  const body = (isZh ? zh : bodies)[scene] || (isZh ? zh.inquiry : bodies.inquiry);
  const subject = isZh
    ? { inquiry: `回复：${d.product} 报价与交期`, quote: `${d.product} 价格与条款确认`, sample: `${d.product} 样品单号与反馈请求`, payment: `${d.piNo} 尾款待结清提醒`, delay: `${d.piNo} 出货计划更新`, reorder: `${d.product} 新季备货建议` }[scene]
    : (SUBJECTS[scene] || SUBJECTS.inquiry)(d);

  return { subject: fill(subject, d), body: fill(body, d), provider: 'template' };
}

export async function draftEmail({ scene = 'inquiry', data = {}, lang = 'en', tone = 'professional', settings }) {
  if (!hasLlm(settings)) {
    const tpl = templateDraft({ scene, data, lang });
    return { ...tpl, note: '未配置 LLM Key，已用本地模板生成；可在「设置 → 翻译与 AI 模型」填入 Key 后生成定制版本。' };
  }

  const meta = SCENES[scene] || SCENES.inquiry;
  const prompt = [
    `Write a business email for an export salesperson. Scene: ${meta.label}.`,
    `Goal: ${meta.intent}`,
    `Tone: ${tone}. Language: ${lang === 'zh' ? 'Simplified Chinese' : 'English'}.`,
    `Context (use only these facts, never invent prices, dates or certifications):`,
    JSON.stringify(data, null, 2),
    `Rules: no "Please kindly find the attachment", no "We are a factory specialized in", no filler.`,
    `Return strict JSON: {"subject": "...", "body": "..."} — body uses \\n for line breaks, starts with a greeting and ends with "Best regards," / "顺祝商祺，".`,
  ].join('\n');

  try {
    const r = await chat({
      settings,
      temperature: 0.5,
      maxTokens: 1600,
      feature: `ai:draft:${scene}`,
      messages: [{ role: 'user', content: prompt }],
    });
    if (!r.ok) throw new Error(r.reason || 'LLM 调用失败');
    const raw = r.text.replace(/^```json\s*/i, '').replace(/```$/, '').trim();
    const parsed = JSON.parse(raw);
    if (!parsed?.subject || !parsed?.body) throw new Error('模型未按 JSON 结构返回');
    const fb = r.attempts.filter((a) => !a.ok).map((a) => a.label);
    return {
      subject: parsed.subject,
      body: parsed.body,
      provider: 'llm:' + r.label,
      note: fb.length ? `已自动从 ${fb.join('、')} 降级到 ${r.label}` : '',
    };
  } catch (err) {
    const tpl = templateDraft({ scene, data, lang });
    return { ...tpl, note: 'LLM 调用失败（' + err.message + '），已退回本地模板。' };
  }
}

export { SCENES };
