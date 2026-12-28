# Huanyu Global · Nuxt 独立站

官网与 soho-desk-app 同级，使用 Nuxt 3、Vue 3、TypeScript、Nitro。项目不需要读取 SOHO 数据库、后台账号或管理密钥。

## 本机运行

1. 启动 Docker Desktop。npm run dev 会复用本地 14008 服务，未启动时自动运行相邻项目的 site-platform/desk.sh。退出开发时只关闭本次启动的服务。生产预览仍需提前在 soho-desk-app 运行 npm run site。
2. 官网使用 Node 22.19+ 或 Node 24。首次安装 npm ci，开发运行 npm run dev。生产预览运行 npm run build 和 npm start。
3. 本地地址 http://127.0.0.1:13008/ ，中文路径 /zh-cn/ 。npm run typecheck 用于类型检查。

## 功能位置

- components/BrandHome、SiteHeader、SiteFooter 负责品牌和导航。utils/library.ts 管理中英文产品线和应用指南，family 函数按分类、类型、标题和型号匹配产品线。正式目录确定后建议改为稳定分类代码映射。
- pages/[...path].vue 匹配静态栏目及后台公开地址。ModelLibrary 实现搜索、分类筛选及四型号对比。PublishedDetail 显示公开快照、技术参数、来源与关联资料。Quote 支持附件、多行询价及提交回执。
- composables/usePageMeta.ts 生成 canonical、语言链接、社交分享与结构化数据。server/routes 输出 robots.txt 与分组站点地图。公开 API 经 gateway/public 白名单转发，管理接口不可访问。
- 网站首页、应用指南等固定栏目由本项目维护。产品和文章需在后台分别审核发布各语言版本，详细页保留 API 地址。

## 上线准备

复制 .env.example 为 .env，配置不带末尾斜杠的 HTTPS 正式域名和内网 API，切勿拷贝后台 .env。按需设置 WhatsApp 国际号码和搜索验证值。使用反向代理限制请求大小、频率并启用 HTTPS。部署前审核文案、产品资料、图片授权、隐私告知、联系渠道及语言版本。站点地图只包含可索引的公开记录和固定栏目。请在正式域名生效后提交 sitemap.xml；本地测试不代表外部收录。
