export const siteEnabled = import.meta.env.VITE_SITE_MANAGEMENT_ENABLED !== 'false';

export const sitePages = [
  ['site-workbench','运营工作台','产品审核、询盘响应和页面质量'],
  ['site','产品中心','型号、参数与审核发布'],
  ['site-categories','产品分类','分类名称、上级分类与页面资料'],
  ['site-types','产品类型','维护参数模板'],
  ['site-series','产品系列','继承类型模板并设置默认参数'],
  ['site-attributes','属性字典','技术属性、单位与引用范围'],
  ['site-content','内容管理','文章、应用方案与资料页面'],
  ['site-inquiries', '网站询盘', '跟进买家需求、关联客户与报价'],
  ['site-search','搜索词统计','站内搜索与 Google 搜索表现'],
  ['site-seo','SEO / GEO','页面发布与索引质量检查'],
  ['site-ai', 'AI 中心', '模型配置与内容生成任务'],
  ['site-languages', '语言配置', '管理网站启用的语言'],
  ['site-account', '账号权限', '工作台账号与站点管理权限'],
  ['site-logs', '操作日志', '查看站点操作及变更记录'],
].map(([name,label,subtitle]) => ({name,label,subtitle:'独立站 · '+subtitle}));
