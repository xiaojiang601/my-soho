# Hydraulic Global · 多语言工业品询价平台

[任务基线](docs/FEATURES.md) · [验收与待办](docs/ACCEPTANCE.md)

本版面向本地验收。官网 Nuxt SSR，运营端 Vue + Element Plus，接口 NestJS，任务 BullMQ。使用 Node.js 24、npm workspaces 及 package-lock.json。首次安装请在**空数据库**执行。旧项目如已自行建表或有真实数据，请另建库迁移并比对，禁止在原库重置。

## 启动

解压后进入 hydraulic-global-platform。以下命令均从项目根目录运行。先安装 Node.js 24 和 Docker Compose v2。

```bash
node init.mjs
docker compose build api admin
docker compose up -d
docker compose ps
```

初始化程序生成本地 .env，已有配置时拒绝覆盖。首次空库启动时 API 用 ADMIN_EMAIL 和 ADMIN_PASSWORD 创建超级管理员。后台 http://localhost:5173 ，官网 http://localhost:3000 ，健康检查 http://localhost:4000/api/v1/health 。不用默认演示账户，也不会发布样例产品。开发环境镜像构建和服务编排需在装有 Docker 的机器验收。

如已有可用 PostgreSQL 与 Redis，可以跳过 Docker，执行一次 node init.mjs 后修改 .env 中 DATABASE_URL 和 REDIS_URL。若只用 Docker 提供数据库，先执行 docker compose up -d --wait postgres redis。再运行以下命令。

```bash
npm ci --ignore-scripts
npx prisma generate --schema apps/api/prisma/schema.prisma
npx prisma migrate deploy --schema apps/api/prisma/schema.prisma
npm run build
npm run typecheck --workspaces
npm run dev
```

dev 启动编译后的 API、Worker、Nuxt 和后台预览。修改源码后需重新构建。数据库访问失败时检查 .env 里的主机与端口。Redis 单实例运行，邮件通知只运行一个 Worker。不要提交 .env 或把服务端变量注入浏览器。

## 首次录入

1. 用超级管理员登录，进入「内容管理 → 分类」。齿轮泵建议用 HYDRAULIC-GEAR-PUMPS 作为分类代码，其余三类使用 HYDRAULIC-VANE-PUMPS、HYDRAULIC-PISTON-PUMPS、HYDRAULIC-POWER-UNITS，与首页筛选一致。
2. 先填英文标题、摘要和正文，保存草稿，提交审核，由审核员或管理员批准发布。产品标题必须包含完整大写型号，自定义网址别名必须包含型号。系统将型号转为大写保存，代码创建后锁定。
3. 创建产品并关联分类代码。选择参数模板时需填写全部保留行，按规格书核对数值和单位，删除不适用的行。产品成本和供应商只供内部使用。产品附件是公开资料，上传后即有公开地址，勿上传客户文件。
4. 英文发布后切换 vi 等语言，编辑并单独发布。译文显示源文已变时，核对英文后重新保存、提交。编辑草稿不会覆盖在线快照。历史恢复先载入编辑器，再保存并送审。删除采用归档，已归档代码及历史 URL 不复用。
5. 在官网产品页点击询价，检查型号和数量，提交并记录回执。后台「询盘跟进」核对编号、来源、清单与备注。销售可访问全部询盘，负责人是分工标签，不构成数据隔离。附件上限 5 MiB，支持 PNG、JPEG、PDF。
6. 批量导入采用后台导出的 JSON 数组。先修改 code、英文标题和别名，检查预览，再导入主体与英文草稿。文件 ID 仅在同一库内有效。逐行写入，错误行可能已创建主体，请在后台补录。导出含内部字段，勿直接对客发送。

## AI、邮件及获客配置

- 「AI 中心」新增模型别名，选择 OpenAI、Gemini 或 DeepSeek，输入模型 ID、API Key 和每百万 Token 的综合估价。保存后测试会真实调用模型，可能计费。留空密钥保留原值。不要更换 KEY_HEX，丢失后旧凭据无法解密。
- 为 translate、description、outline、faq、seo 填主备别名和要求。选择一个目标语言并勾选多个条目提交，刷新任务查看结果。仅发送英文文案、型号、公开规格和术语表，发送前确认有权向相应服务商提供内容。草稿不会自动上线。文章大纲和 FAQ 任务写入正文草稿，建议先复制条目。预算为最近 24 小时估算，非硬性账单上限。
- 设置 SMTP_URL、MAIL_FROM、MAIL_TO 后重启 Worker。每 30 秒检查待发记录，失败保留重试，未配置时询盘正常入库。上线前核查测试库积压邮件，避免发到真实销售邮箱。
- 设置 NUXT_PUBLIC_WHATSAPP 为带国家码的号码，NUXT_PUBLIC_VERIFICATION 为 Search Console 验证值。表单成功及 WhatsApp 点击分别推送 rfq_saved、whatsapp_click 至 dataLayer。需要另行接入经同意的统计代码和广告账户。站点地图入口为 /sitemap.xml。
- 只在服务端配置 S3_BUCKET、S3_ENDPOINT、AWS_REGION 及访问凭据。桶须私有。使用 catalog/ 和 rfq/ 两个前缀，API 处理下载权限。未配置时文件保存在数据库，配置后只影响新文件。已上传到外部桶的文件依赖原桶，数据库备份不包含这些对象。

## 部署与回滚

将 SITE_URL、ADMIN_URL、NUXT_PUBLIC_SITE、NUXT_PUBLIC_API、VITE_API 改为正式 HTTPS 域名。API 地址带 /api/v1，所有地址末尾不带斜杠。VITE_API 为构建变量，修改后重新构建后台。ops/nginx.conf 为宿主机模板，替换证书和域名，仅在 API 只能通过受信任的单层反向代理访问时设置 TRUST_PROXY=1。只对外开放 HTTPS 和 HTTP 跳转。后台与 API 禁止 CDN 公共缓存。SSR 访问 API 时需评估入口限流和缓存。

执行 sh ops/backup.sh 生成数据库备份，再用 sh ops/restore-test.sh backups/文件名.dump 在临时库演练。另行加密备份 .env、桶对象和部署版本。回滚优先恢复上个兼容镜像，遇到不兼容迁移先停写，在新库恢复备份并比对产品及询盘数量后切换连接。不要直接删除数据卷。

## 测试隔离

仅在专用临时数据库及 Redis 执行测试。测试会新增用户、产品、询盘并写入模拟 AI 配置。不要在生产环境设置 HGP_TEST。参照 .github/workflows/check.yml，测试期间单独启动 API、官网及后台，勿启动常驻 Worker。浏览器测试需 Playwright 和 Chromium。队列测试使用自己的本地 SMTP 接收器。
