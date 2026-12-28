/**
 * 独立站演示数据（可重复执行，幂等）：
 *   cd site-platform && node --env-file=.env scripts/seed-demo.mjs
 * 造：4 个产品分类、6 个已发布产品、2 篇文章、1 个解决方案、2 条询盘、5 条站内搜索统计，
 * 并写入 languages / productTemplates 设置；每条数据配少量 zh-cn 翻译。
 */
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'admin@example.com').toLowerCase();
const AUTHOR = 'Hydraulic Global';
const PUBLISHED = (d) => new Date(`2026-12-${d}T08:00:00Z`);

const content = (c) => ({
  title: c.title,
  summary: c.summary,
  body: c.body,
  seoTitle: c.seoTitle ?? c.title,
  seoDescription: c.seoDescription ?? c.summary,
  alt: c.alt ?? c.title,
  slug: c.slug,
  source: c.source ?? AUTHOR,
  author: c.author ?? AUTHOR,
  index: c.index ?? true,
  locked: c.locked ?? [],
});

const categoryFacts = (parent = '', categoryName = '') => ({ category: parent, categoryName, productType: '', series: '', brand: '', specs: [], related: [], assets: [] });
const productFacts = (category, categoryName, productType, series, specs, related = []) => ({
  category, categoryName, productType, series, brand: AUTHOR, specs, related, assets: [],
});
const spec = (name, value, unit) => ({ name, value: String(value), unit });

const entries = [
  // ---------- 分类 ----------
  {
    kind: 'categories', code: 'HYDRAULIC-GEAR-PUMPS', facts: categoryFacts('', '液压齿轮泵'), internal: { supplier: '', cost: '' },
    pages: [
      { lang: 'en', published: PUBLISHED('01'), content: { title: 'Hydraulic Gear Pumps', slug: 'hydraulic-gear-pumps', summary: 'External gear pumps for mobile and industrial hydraulic systems.', body: 'Hydraulic gear pumps are positive displacement pumps widely used in mobile machinery and industrial hydraulic power packs. We supply CBN series gear pumps with displacements from 4 to 40 mL/r and working pressures up to 25 MPa.' } },
      { lang: 'zh-cn', published: PUBLISHED('01'), content: { title: '液压齿轮泵', slug: 'hydraulic-gear-pumps', summary: '用于移动设备和工业液压系统的外啮合齿轮泵。', body: '液压齿轮泵是移动机械与工业液压动力单元中广泛使用的容积式泵。我们供应 CBN 系列齿轮泵，排量 4–40 mL/r，工作压力最高 25 MPa。' } },
    ],
  },
  {
    kind: 'categories', code: 'HYDRAULIC-VANE-PUMPS', facts: categoryFacts('', '液压叶片泵'), internal: { supplier: '', cost: '' },
    pages: [{ lang: 'en', published: PUBLISHED('02'), content: { title: 'Hydraulic Vane Pumps', slug: 'hydraulic-vane-pumps', summary: 'Low-noise balanced vane pumps for machine tools and presses.', body: 'Balanced vane pumps deliver smooth flow with low noise, making them ideal for machine tools, injection moulding machines and hydraulic presses.' } }],
  },
  {
    kind: 'categories', code: 'HYDRAULIC-PISTON-PUMPS', facts: categoryFacts('', '液压柱塞泵'), internal: { supplier: '', cost: '' },
    pages: [{ lang: 'en', published: PUBLISHED('03'), content: { title: 'Hydraulic Piston Pumps', slug: 'hydraulic-piston-pumps', summary: 'Axial piston pumps for high-pressure and variable displacement applications.', body: 'Axial piston pumps provide high pressure and high efficiency. Our A10VSO series covers displacements from 28 to 140 mL/r for open-circuit industrial applications.' } }],
  },
  {
    kind: 'categories', code: 'HYDRAULIC-POWER-UNITS', facts: categoryFacts('', '液压动力单元'), internal: { supplier: '', cost: '' },
    pages: [{ lang: 'en', published: PUBLISHED('04'), content: { title: 'Hydraulic Power Units', slug: 'hydraulic-power-units', summary: 'Compact hydraulic power packs for industrial and mobile equipment.', body: 'Hydraulic power units combine a pump, motor, reservoir, valves and filters in a compact package. We build custom HPU packages to your pressure, flow and tank requirements.' } }],
  },

  // ---------- 产品（标题必须包含大写型号 code）----------
  {
    kind: 'products', code: 'CBN-E314',
    facts: productFacts('HYDRAULIC-GEAR-PUMPS', 'Hydraulic Gear Pumps', 'Gear Pump', 'CBN', [
      spec('Displacement', '14', 'mL/r'), spec('Rated Pressure', '20', 'MPa'), spec('Rated Speed', '2500', 'rpm'), spec('Weight', '2.8', 'kg'),
    ], ['CBN-E320']),
    internal: { supplier: 'Ningbo Gear Pump Works', cost: 'USD 38.00' },
    pages: [
      { lang: 'en', published: PUBLISHED('05'), content: { title: 'CBN-E314 Hydraulic Gear Pump', slug: 'cbn-e314-hydraulic-gear-pump', summary: 'CBN-E314 external gear pump, 14 mL/r displacement, rated pressure 20 MPa.', body: 'The CBN-E314 is an external gear pump with 14 mL/r displacement designed for mobile hydraulic systems such as loaders, tractors and forklifts. Cast iron body, hardened gears, chrome-plated drive shaft.\n\nApplications: hydraulic steering, lifting systems, dump trucks and agricultural machinery.' } },
      { lang: 'zh-cn', published: PUBLISHED('05'), content: { title: 'CBN-E314 液压齿轮泵', slug: 'cbn-e314-hydraulic-gear-pump', summary: 'CBN-E314 外啮合齿轮泵，排量 14 mL/r，额定压力 20 MPa。', body: 'CBN-E314 外啮合齿轮泵排量 14 mL/r，适用于装载机、拖拉机、叉车等移动液压系统。铸铁壳体、渗碳齿轮、镀铬输出轴。\n\n典型用途：液压转向、举升系统、自卸车与农业机械。' } },
    ],
  },
  {
    kind: 'products', code: 'CBN-E320',
    facts: productFacts('HYDRAULIC-GEAR-PUMPS', 'Hydraulic Gear Pumps', 'Gear Pump', 'CBN', [
      spec('Displacement', '20', 'mL/r'), spec('Rated Pressure', '20', 'MPa'), spec('Rated Speed', '2500', 'rpm'), spec('Weight', '3.1', 'kg'),
    ], ['CBN-E314']),
    internal: { supplier: 'Ningbo Gear Pump Works', cost: 'USD 44.00' },
    pages: [{ lang: 'en', published: PUBLISHED('06'), content: { title: 'CBN-E320 Hydraulic Gear Pump', slug: 'cbn-e320-hydraulic-gear-pump', summary: 'CBN-E320 external gear pump, 20 mL/r displacement, rated pressure 20 MPa.', body: 'The CBN-E320 offers 20 mL/r displacement in the same compact CBN housing. It is commonly selected for higher flow lorry cranes and hydraulic presses.' } }],
  },
  {
    kind: 'products', code: 'YB1-25',
    facts: productFacts('HYDRAULIC-VANE-PUMPS', 'Hydraulic Vane Pumps', 'Vane Pump', 'YB1', [
      spec('Displacement', '25', 'mL/r'), spec('Rated Pressure', '6.3', 'MPa'), spec('Rated Speed', '1000', 'rpm'), spec('Weight', '5.6', 'kg'),
    ], ['CBN-E314']),
    internal: { supplier: 'Changzhou Hydraulics', cost: 'USD 52.00' },
    pages: [{ lang: 'en', published: PUBLISHED('07'), content: { title: 'YB1-25 Hydraulic Vane Pump', slug: 'yb1-25-hydraulic-vane-pump', summary: 'YB1-25 balanced vane pump, 25 mL/r, low noise, for machine tools.', body: 'The YB1-25 is a single-stage balanced vane pump delivering 50 L/min at 1450 rpm. Ideal for lathes, milling machines and injection moulding equipment where noise and pressure ripple must be low.' } }],
  },
  {
    kind: 'products', code: 'A10VSO28',
    facts: productFacts('HYDRAULIC-PISTON-PUMPS', 'Hydraulic Piston Pumps', 'Piston Pump', 'A10VSO', [
      spec('Displacement', '28', 'mL/r'), spec('Rated Pressure', '28', 'MPa'), spec('Rated Speed', '1500', 'rpm'), spec('Weight', '11', 'kg'),
    ], ['A10VSO45']),
    internal: { supplier: 'Hangzhou Precision', cost: 'USD 315.00' },
    pages: [{ lang: 'en', published: PUBLISHED('08'), content: { title: 'A10VSO28 Axial Piston Pump', slug: 'a10vso28-axial-piston-pump', summary: 'A10VSO28 open-circuit axial piston pump, 28 mL/r, rated pressure 28 MPa.', body: 'The A10VSO28 is a swash-plate axial piston pump for open circuits in industrial machinery. Supports through-drive for tandem pump combinations and optional pressure/flow controls.' } }],
  },
  {
    kind: 'products', code: 'A10VSO45',
    facts: productFacts('HYDRAULIC-PISTON-PUMPS', 'Hydraulic Piston Pumps', 'Piston Pump', 'A10VSO', [
      spec('Displacement', '45', 'mL/r'), spec('Rated Pressure', '28', 'MPa'), spec('Rated Speed', '1500', 'rpm'), spec('Weight', '14.5', 'kg'),
    ], ['A10VSO28']),
    internal: { supplier: 'Hangzhou Precision', cost: 'USD 408.00' },
    pages: [{ lang: 'en', published: PUBLISHED('09'), content: { title: 'A10VSO45 Axial Piston Pump', slug: 'a10vso45-axial-piston-pump', summary: 'A10VSO45 open-circuit axial piston pump, 45 mL/r, rated pressure 28 MPa.', body: 'The A10VSO45 provides 45 mL/r displacement for medium-pressure industrial hydraulic systems, with low-speed capability and high volumetric efficiency.' } }],
  },
  {
    kind: 'products', code: 'HPU-2.2KW',
    facts: productFacts('HYDRAULIC-POWER-UNITS', 'Hydraulic Power Units', 'Power Unit', 'HPU', [
      spec('Rated Pressure', '16', 'MPa'), spec('Rated Speed', '1450', 'rpm'), spec('Weight', '65', 'kg'),
    ], ['CBN-E314']),
    internal: { supplier: 'Weifang Fluid Systems', cost: 'USD 620.00' },
    pages: [{ lang: 'en', published: PUBLISHED('10'), content: { title: 'HPU-2.2KW Hydraulic Power Unit', slug: 'hpu-2-2kw-hydraulic-power-unit', summary: 'Compact 2.2 kW hydraulic power unit with 40 L tank and 16 MPa rated pressure.', body: 'Plug-and-play hydraulic power unit for presses, lifts and machine tools. Includes 2.2 kW three-phase motor, gear pump, pressure relief valve, filter, air breather and 40 L steel tank.' } }],
  },

  // ---------- 文章与解决方案 ----------
  {
    kind: 'articles', code: 'GEAR-PUMP-SELECTION',
    facts: { category: '', categoryName: '', productType: '', series: '', brand: AUTHOR, specs: [], related: ['CBN-E314', 'CBN-E320'], assets: [] },
    internal: { supplier: '', cost: '' },
    pages: [{ lang: 'en', published: PUBLISHED('11'), content: { title: 'How to Choose the Right Hydraulic Gear Pump', slug: 'how-to-choose-hydraulic-gear-pump', summary: 'Displacement, pressure, speed and mounting: four things to check before ordering a gear pump.', body: 'Selecting a hydraulic gear pump starts with the required flow at your operating engine or motor speed. Flow (L/min) = displacement (mL/r) × speed (rpm) / 1000.\n\nNext check continuous working pressure, shaft type and flange standard. For mobile equipment, confirm port sizes and consider a priority valve if steering is fed from the same pump.' } }],
  },
  {
    kind: 'articles', code: 'PUMP-MAINTENANCE',
    facts: { category: '', categoryName: '', productType: '', series: '', brand: AUTHOR, specs: [], related: ['CBN-E314'], assets: [] },
    internal: { supplier: '', cost: '' },
    pages: [{ lang: 'en', published: PUBLISHED('12'), content: { title: 'Hydraulic Pump Maintenance Checklist', slug: 'hydraulic-pump-maintenance-checklist', summary: 'A simple monthly checklist to keep hydraulic pumps and oil clean and reliable.', body: '1. Check oil level and colour.\n2. Replace suction filter at the recommended interval.\n3. Inspect hoses and fittings for leaks or chafing.\n4. Verify relief valve setting after any adjustment.\n5. Record operating temperature and noise changes for early warning signs.' } }],
  },
  {
    kind: 'solutions', code: 'OEM-HYDRAULIC-SOURCING',
    facts: { category: '', categoryName: '', productType: '', series: '', brand: AUTHOR, specs: [], related: [], assets: [] },
    internal: { supplier: '', cost: '' },
    pages: [{ lang: 'en', published: PUBLISHED('13'), content: { title: 'OEM Hydraulic Component Sourcing', slug: 'oem-hydraulic-sourcing', summary: 'Private-label pumps, valves and power units built to your drawings and packing requirements.', body: 'We coordinate manufacturing partners in China for private-label hydraulic components. Send model, drawing, quantity and packaging requirements and we will return a sourcing plan and sample schedule.' } }],
  },

  // ---------- 三级类目（液压阀）：一级 HYDRAULIC-VALVES → 二级 → 三级 ----------
  {
    kind: 'categories', code: 'HYDRAULIC-VALVES', facts: categoryFacts('', '液压阀'), internal: { supplier: '', cost: '' },
    pages: [
      { lang: 'en', published: PUBLISHED('14'), content: { title: 'Hydraulic Valves', slug: 'hydraulic-valves', summary: 'Directional, pressure control and check valves for hydraulic circuits.', body: 'Our hydraulic valve range covers directional control valves, pressure control valves and check valves for mobile and industrial hydraulic systems.' } },
      { lang: 'zh-cn', published: PUBLISHED('14'), content: { title: '液压阀', slug: 'hydraulic-valves', summary: '用于液压回路的方向阀、压力控制阀与单向阀。', body: '液压阀产品涵盖方向控制阀、压力控制阀与单向阀，适用于移动机械和工业液压系统。' } },
    ],
  },
  {
    kind: 'categories', code: 'DIRECTIONAL-VALVES', facts: categoryFacts('HYDRAULIC-VALVES', '方向控制阀'), internal: { supplier: '', cost: '' },
    pages: [
      { lang: 'en', published: PUBLISHED('15'), content: { title: 'Directional Control Valves', slug: 'directional-valves', summary: 'Solenoid and manual directional valves for flow direction control.', body: 'Directional control valves switch the flow path in hydraulic circuits. Choose solenoid operated valves for automatic control or manual valves for mobile equipment.' } },
      { lang: 'zh-cn', published: PUBLISHED('15'), content: { title: '方向控制阀', slug: 'directional-valves', summary: '用于控制流向的电磁换向阀与手动换向阀。', body: '方向控制阀用于切换液压回路的流向。自动控制可选电磁换向阀，移动设备常用手动换向阀。' } },
    ],
  },
  {
    kind: 'categories', code: 'PRESSURE-CONTROL-VALVES', facts: categoryFacts('HYDRAULIC-VALVES', '压力控制阀'), internal: { supplier: '', cost: '' },
    pages: [
      { lang: 'en', published: PUBLISHED('16'), content: { title: 'Pressure Control Valves', slug: 'pressure-control-valves', summary: 'Relief valves and check valves for pressure regulation and protection.', body: 'Pressure control valves protect hydraulic components and maintain stable system pressure. Our range includes relief valves and check valves.' } },
      { lang: 'zh-cn', published: PUBLISHED('16'), content: { title: '压力控制阀', slug: 'pressure-control-valves', summary: '用于压力调节与保护的溢流阀和单向阀。', body: '压力控制阀用于保护液压元件并维持系统压力稳定，包含溢流阀和单向阀。' } },
    ],
  },
  {
    kind: 'categories', code: 'SOLENOID-DIRECTIONAL-VALVES', facts: categoryFacts('DIRECTIONAL-VALVES', '电磁换向阀'), internal: { supplier: '', cost: '' },
    pages: [
      { lang: 'en', published: PUBLISHED('17'), content: { title: 'Solenoid Directional Valves', slug: 'solenoid-directional-valves', summary: '4WE6 and 4WE10 series solenoid operated directional valves.', body: 'Solenoid directional valves offer fast, reliable switching for automated hydraulic systems. Available with 24 V DC coils and ISO 4401 mounting.' } },
      { lang: 'zh-cn', published: PUBLISHED('17'), content: { title: '电磁换向阀', slug: 'solenoid-directional-valves', summary: '4WE6、4WE10 系列电磁换向阀。', body: '电磁换向阀适用于自动化液压系统，动作快速可靠。提供 24V 直流线圈与 ISO 4401 安装标准。' } },
    ],
  },
  {
    kind: 'categories', code: 'MANUAL-DIRECTIONAL-VALVES', facts: categoryFacts('DIRECTIONAL-VALVES', '手动换向阀'), internal: { supplier: '', cost: '' },
    pages: [
      { lang: 'en', published: PUBLISHED('18'), content: { title: 'Manual Directional Valves', slug: 'manual-directional-valves', summary: 'Lever operated directional valves for mobile and agricultural machinery.', body: 'Manual directional valves are operated by hand lever, ideal for mobile equipment, tipping systems and agricultural machinery without electric controls.' } },
      { lang: 'zh-cn', published: PUBLISHED('18'), content: { title: '手动换向阀', slug: 'manual-directional-valves', summary: '适用于移动设备与农业机械的手动换向阀。', body: '手动换向阀由操作手柄控制，适用于自卸、举升及农业机械等无电控场合。' } },
    ],
  },
  {
    kind: 'categories', code: 'RELIEF-VALVES', facts: categoryFacts('PRESSURE-CONTROL-VALVES', '溢流阀'), internal: { supplier: '', cost: '' },
    pages: [
      { lang: 'en', published: PUBLISHED('19'), content: { title: 'Pressure Relief Valves', slug: 'relief-valves', summary: 'Direct-acting and pilot-operated relief valves for system pressure protection.', body: 'Relief valves limit maximum system pressure to protect pumps, hoses and actuators. Available with adjustable spring settings from 5 to 31.5 MPa.' } },
      { lang: 'zh-cn', published: PUBLISHED('19'), content: { title: '溢流阀', slug: 'relief-valves', summary: '直动式与先导式溢流阀，用于限制系统最高压力。', body: '溢流阀用于限制系统最高压力，保护泵、软管和执行元件。压力调节范围 5–31.5 MPa。' } },
    ],
  },
  {
    kind: 'categories', code: 'CHECK-VALVES', facts: categoryFacts('PRESSURE-CONTROL-VALVES', '单向阀'), internal: { supplier: '', cost: '' },
    pages: [
      { lang: 'en', published: PUBLISHED('20'), content: { title: 'Check Valves', slug: 'check-valves', summary: 'Inline and pilot-operated check valves to prevent reverse flow.', body: 'Check valves allow flow in one direction and block reverse flow, protecting pumps and holding loads in position.' } },
      { lang: 'zh-cn', published: PUBLISHED('20'), content: { title: '单向阀', slug: 'check-valves', summary: '用于防止油液倒流的单向阀。', body: '单向阀允许单向流动并阻止反向流动，保护液压泵并保持负载位置。' } },
    ],
  },

  // ---------- 三级类目下的产品 ----------
  {
    kind: 'products', code: '4WE6E',
    facts: productFacts('SOLENOID-DIRECTIONAL-VALVES', '电磁换向阀', 'Solenoid Directional Valve', '4WE6', [
      spec('Rated Pressure', '31.5', 'MPa'), spec('Max Flow', '60', 'L/min'), spec('Voltage', '24', 'V'), spec('Weight', '1.8', 'kg'),
    ], ['4WE10E']),
    internal: { supplier: 'Wenzhou Valve Works', cost: 'USD 28.00' },
    pages: [
      { lang: 'en', published: PUBLISHED('21'), content: { title: '4WE6E Solenoid Directional Valve', slug: '4we6e-solenoid-directional-valve', summary: '4WE6E 6-size solenoid directional valve, max flow 60 L/min, 24 V DC coil.', body: 'The 4WE6E is a 6-size (NG6) direct-operated solenoid directional valve for up to 60 L/min. Wet pin armature, 24 V DC coil, ISO 4401 mounting, with manual override as standard.\n\nUsed in machine tools, hydraulic presses and mobile equipment control manifolds.' } },
      { lang: 'zh-cn', published: PUBLISHED('21'), content: { title: '4WE6E 电磁换向阀', slug: '4we6e-solenoid-directional-valve', summary: '4WE6E 6 通径电磁换向阀，最大流量 60 L/min，24V 直流线圈。', body: '4WE6E 为直动式 6 通径电磁换向阀，最大流量 60 L/min。湿式电磁铁、24V 直流线圈、ISO 4401 安装面，标配手动应急操作。\n\n适用于机床、液压机与移动设备控制阀块。' } },
    ],
  },
  {
    kind: 'products', code: '4WE10E',
    facts: productFacts('SOLENOID-DIRECTIONAL-VALVES', '电磁换向阀', 'Solenoid Directional Valve', '4WE10', [
      spec('Rated Pressure', '31.5', 'MPa'), spec('Max Flow', '100', 'L/min'), spec('Voltage', '24', 'V'), spec('Weight', '3.2', 'kg'),
    ], ['4WE6E']),
    internal: { supplier: 'Wenzhou Valve Works', cost: 'USD 46.00' },
    pages: [{ lang: 'en', published: PUBLISHED('22'), content: { title: '4WE10E Solenoid Directional Valve', slug: '4we10e-solenoid-directional-valve', summary: '4WE10E 10-size solenoid directional valve, max flow 100 L/min, 24 V DC coil.', body: 'The 4WE10E is a 10-size (NG10) solenoid directional valve for flows up to 100 L/min. High shock resistance and long coil life for demanding industrial duty.' } }],
  },
  {
    kind: 'products', code: 'DMG-04',
    facts: productFacts('MANUAL-DIRECTIONAL-VALVES', '手动换向阀', 'Manual Directional Valve', 'DMG', [
      spec('Rated Pressure', '25', 'MPa'), spec('Max Flow', '80', 'L/min'), spec('Weight', '2.6', 'kg'),
    ], ['4WE6E']),
    internal: { supplier: 'Wenzhou Valve Works', cost: 'USD 22.00' },
    pages: [{ lang: 'en', published: PUBLISHED('23'), content: { title: 'DMG-04 Manual Directional Valve', slug: 'dmg-04-manual-directional-valve', summary: 'DMG-04 lever operated directional valve, max flow 80 L/min, 25 MPa.', body: 'The DMG-04 is a lever operated directional valve with 3-position spring return, suitable for tipping trailers, tail lifts and agricultural implements.' } }],
  },
  {
    kind: 'products', code: 'DB10',
    facts: productFacts('RELIEF-VALVES', '溢流阀', 'Relief Valve', 'DB', [
      spec('Rated Pressure', '31.5', 'MPa'), spec('Max Flow', '100', 'L/min'), spec('Weight', '2.4', 'kg'),
    ], ['S15']),
    internal: { supplier: 'Wenzhou Valve Works', cost: 'USD 31.00' },
    pages: [{ lang: 'en', published: PUBLISHED('24'), content: { title: 'DB10 Pressure Relief Valve', slug: 'db10-pressure-relief-valve', summary: 'DB10 direct-acting pressure relief valve, up to 31.5 MPa, max flow 100 L/min.', body: 'The DB10 is a direct-acting pressure relief valve used as a safety valve or as a pressure limiting valve in hydraulic systems. Adjustable pressure setting with locknut.' } }],
  },
  {
    kind: 'products', code: 'S15',
    facts: productFacts('CHECK-VALVES', '单向阀', 'Check Valve', 'S', [
      spec('Rated Pressure', '31.5', 'MPa'), spec('Max Flow', '60', 'L/min'), spec('Weight', '1.2', 'kg'),
    ], ['DB10']),
    internal: { supplier: 'Wenzhou Valve Works', cost: 'USD 14.00' },
    pages: [{ lang: 'en', published: PUBLISHED('25'), content: { title: 'S15 Check Valve', slug: 's15-check-valve', summary: 'S15 inline check valve, max flow 60 L/min, rated pressure 31.5 MPa.', body: 'The S15 is an inline poppet type check valve preventing reverse flow in hydraulic lines. Low pressure drop and maintenance-free design.' } }],
  },
];

// 站内搜索统计（id 固定以便幂等）
const searches = [
  { id: '11111111-1111-4111-8111-111111111101', term: 'gear pump', lang: 'en', scope: '/products/', matches: 4, created: PUBLISHED('15') },
  { id: '11111111-1111-4111-8111-111111111102', term: 'cbn-e314', lang: 'en', scope: '/products/', matches: 2, created: PUBLISHED('16') },
  { id: '11111111-1111-4111-8111-111111111103', term: 'hydraulic power unit', lang: 'en', scope: '/', matches: 2, created: PUBLISHED('17') },
  { id: '11111111-1111-4111-8111-111111111104', term: 'vane pump', lang: 'en', scope: '/products/', matches: 0, created: PUBLISHED('18') },
  { id: '11111111-1111-4111-8111-111111111105', term: '液压齿轮泵', lang: 'zh-cn', scope: '/products/', matches: 1, created: PUBLISHED('18') },
];

// 询盘（payload 结构与 POST /api/v1/public/inquiries 的 form 一致）
const inquiries = [
  {
    key: '22222222-2222-4222-8222-222222222201',
    status: 'NEW',
    payload: {
      searchId: searches[0].id,
      name: 'John Carter',
      email: 'john.carter@example.com',
      company: 'Carter Hydraulics Ltd',
      country: 'United States',
      lang: 'en',
      message: 'We need 200 pcs of CBN-E314 for our loader series. Please quote FOB Ningbo and lead time.',
      lines: [{ model: 'CBN-E314', qty: 200 }],
      source: '/products/cbn-e314-hydraulic-gear-pump/',
      referrer: 'https://www.google.com/',
      utm: { source: 'google', medium: 'cpc', campaign: 'gear-pumps-en' },
    },
    notes: [{ actor: ADMIN_EMAIL, body: 'First inquiry from Google Ads. Need FOB Ningbo quote by Friday.' }],
    created: PUBLISHED('19'),
  },
  {
    key: '22222222-2222-4222-8222-222222222202',
    status: 'QUOTED',
    owner: ADMIN_EMAIL,
    payload: {
      searchId: searches[4].id,
      name: 'Nguyen Van Minh',
      email: 'minh.nguyen@example.com',
      company: 'Minh Phat Hydraulic JSC',
      country: 'Vietnam',
      lang: 'en',
      message: 'Please send price for YB1-25 vane pumps, 50 units, CIF Ho Chi Minh.',
      lines: [{ model: 'YB1-25', qty: 50 }],
      source: '/products/yb1-25-hydraulic-vane-pump/',
      referrer: 'https://www.bing.com/',
      utm: { source: 'bing', medium: 'organic', campaign: '' },
    },
    notes: [
      { actor: ADMIN_EMAIL, body: 'Quotation Q-2026-0418 sent, USD 52/pc FOB Shanghai.' },
      { actor: ADMIN_EMAIL, body: 'Buyer comparing with local stock, follow up next week.' },
    ],
    created: PUBLISHED('20'),
  },
];

// 参数模板（与后台「独立站 → 产品类型 / 属性字典」结构一致）
const templates = {
  revision: 2,
  attributes: [
    { name: 'Displacement', unit: 'mL/r', filter: true, compare: true },
    { name: 'Rated Pressure', unit: 'MPa', filter: true, compare: true },
    { name: 'Rated Speed', unit: 'rpm', filter: false, compare: true },
    { name: 'Weight', unit: 'kg', filter: false, compare: false },
    { name: 'Max Flow', unit: 'L/min', filter: true, compare: true },
    { name: 'Voltage', unit: 'V', filter: false, compare: true },
  ],
  types: [
    { name: 'Gear Pump', category: 'HYDRAULIC-GEAR-PUMPS', fields: ['Displacement', 'Rated Pressure', 'Rated Speed', 'Weight'] },
    { name: 'Vane Pump', category: 'HYDRAULIC-VANE-PUMPS', fields: ['Displacement', 'Rated Pressure', 'Rated Speed', 'Weight'] },
    { name: 'Piston Pump', category: 'HYDRAULIC-PISTON-PUMPS', fields: ['Displacement', 'Rated Pressure', 'Rated Speed', 'Weight'] },
    { name: 'Power Unit', category: 'HYDRAULIC-POWER-UNITS', fields: ['Rated Pressure', 'Rated Speed', 'Weight'] },
    { name: 'Solenoid Directional Valve', category: 'SOLENOID-DIRECTIONAL-VALVES', fields: ['Rated Pressure', 'Max Flow', 'Voltage', 'Weight'] },
    { name: 'Manual Directional Valve', category: 'MANUAL-DIRECTIONAL-VALVES', fields: ['Rated Pressure', 'Max Flow', 'Weight'] },
    { name: 'Relief Valve', category: 'RELIEF-VALVES', fields: ['Rated Pressure', 'Max Flow', 'Weight'] },
    { name: 'Check Valve', category: 'CHECK-VALVES', fields: ['Rated Pressure', 'Max Flow', 'Weight'] },
  ],
  series: [
    { name: 'CBN', type: 'Gear Pump', defaults: { Displacement: '14', 'Rated Pressure': '20', 'Rated Speed': '2500' } },
    { name: 'YB1', type: 'Vane Pump', defaults: { Displacement: '25', 'Rated Pressure': '6.3', 'Rated Speed': '1000' } },
    { name: 'A10VSO', type: 'Piston Pump', defaults: { Displacement: '28', 'Rated Pressure': '28', 'Rated Speed': '1500' } },
    { name: 'HPU', type: 'Power Unit', defaults: { 'Rated Pressure': '16', 'Rated Speed': '1450' } },
    { name: '4WE6', type: 'Solenoid Directional Valve', defaults: { 'Rated Pressure': '31.5', 'Max Flow': '60', Voltage: '24' } },
    { name: '4WE10', type: 'Solenoid Directional Valve', defaults: { 'Rated Pressure': '31.5', 'Max Flow': '100', Voltage: '24' } },
    { name: 'DMG', type: 'Manual Directional Valve', defaults: { 'Rated Pressure': '25', 'Max Flow': '80' } },
    { name: 'DB', type: 'Relief Valve', defaults: { 'Rated Pressure': '31.5', 'Max Flow': '100' } },
    { name: 'S', type: 'Check Valve', defaults: { 'Rated Pressure': '31.5', 'Max Flow': '60' } },
  ],
};

async function seedEntries() {
  let entriesCount = 0, pagesCount = 0, routesCount = 0;
  for (const e of entries) {
    const entry = await prisma.entry.upsert({
      where: { kind_code: { kind: e.kind, code: e.code } },
      update: { facts: e.facts, internal: e.internal, archived: false },
      create: { kind: e.kind, code: e.code, facts: e.facts, internal: e.internal },
    });
    entriesCount++;
    let enRev = 2;
    for (const p of e.pages) {
      const draft = content(p.content);
      const path = `${p.lang === 'en' ? '' : '/' + p.lang}/${e.kind}/${draft.slug}/`;
      const live = { ...draft, facts: e.facts };
      const page = await prisma.page.upsert({
        where: { entryId_lang: { entryId: entry.id, lang: p.lang } },
        update: { draft, live, state: 'LIVE', path, published: p.published, reviewer: ADMIN_EMAIL, ...(p.lang === 'en' ? {} : { sourceRev: enRev }) },
        create: {
          entryId: entry.id, lang: p.lang, draft, live, state: 'LIVE', rev: 2,
          sourceRev: p.lang === 'en' ? 0 : enRev, path, published: p.published, reviewer: ADMIN_EMAIL,
        },
      });
      await prisma.route.upsert({ where: { path }, update: { pageId: page.id }, create: { path, pageId: page.id } });
      if (p.lang === 'en') enRev = page.rev;
      pagesCount++; routesCount++;
    }
  }
  console.log(`entries=${entriesCount} pages=${pagesCount} routes=${routesCount}`);
}

async function seedSearches() {
  for (const s of searches) {
    await prisma.siteSearch.upsert({
      where: { id: s.id },
      update: { term: s.term, lang: s.lang, scope: s.scope, matches: s.matches },
      create: s,
    });
  }
  console.log(`searches=${searches.length}`);
}

async function seedInquiries() {
  for (const q of inquiries) {
    const exists = await prisma.inquiry.findUnique({ where: { key: q.key }, select: { id: true } });
    if (exists) {
      await prisma.inquiry.update({
        where: { key: q.key },
        data: { payload: q.payload, status: q.status, owner: q.owner ?? null },
      });
    } else {
      await prisma.inquiry.create({
        data: {
          key: q.key, payload: q.payload, status: q.status, owner: q.owner ?? null, mail: 'PENDING',
          created: q.created, notes: { create: q.notes },
        },
      });
    }
  }
  console.log(`inquiries=${inquiries.length}`);
}

async function seedSettings() {
  await prisma.setting.upsert({
    where: { key: 'languages' },
    update: { value: ['en', 'zh-cn'] },
    create: { key: 'languages', value: ['en', 'zh-cn'] },
  });
  await prisma.setting.upsert({
    where: { key: 'productTemplates' },
    update: { value: templates },
    create: { key: 'productTemplates', value: templates },
  });
  console.log(`settings=languages,productTemplates`);
}

try {
  await seedEntries();
  await seedSearches();
  await seedInquiries();
  await seedSettings();
  console.log('done');
} finally {
  await prisma.$disconnect();
}
