# 液压外贸独立站运行与维护手册

适用版本：hydraulic-platform-v2-dev  
更新日期：2026-12-25

本文针对本项目的 Nuxt 官网、Vue 管理后台、NestJS API、AI Worker、PostgreSQL 和 Redis。所有命令均在包含 `docker-compose.yml` 的 **项目根目录** 执行。默认使用本地全容器方式，文末也提供直接运行 Node.js 和混合运行方式。

> 验证说明：命令依据本项目的 Dockerfile、docker-compose.yml、初始化和备份脚本编写。此前已通过 Node.js 构建、数据库及浏览器业务测试，完整 Docker Compose 启动尚未在真实 Docker 环境中验证。

## 1. 一键重启与常用命令

假设项目解压至 Mac 的 Downloads 目录；实际路径不同时请替换。

```bash
cd ~/Downloads/hydraulic-global-platform
```

### 日常重启应用（推荐）

如果已用 Docker 启动过项目，且没有修改代码或配置，执行这一行即可重启官网、管理后台、API 和 Worker。PostgreSQL 和 Redis 继续运行。

```bash
docker compose restart website admin api worker
```

若只有一个服务异常，可在下方速查表中选择单项重启。重启 Worker 前先检查正在执行的翻译和邮件任务。

### 重启全部六个服务

需要同时重启数据库和 Redis 时使用。操作期间官网和后台可能短暂无法访问。

```bash
docker compose restart
```

### 更新代码或配置后启动

修改源码、依赖或后台构建变量 `VITE_API` 后，用下面一行重新构建并应用更新。构建失败时，后面的启动命令不会执行。

```bash
docker compose build api admin && docker compose up -d --wait
```

只修改运行时环境变量（例如 SMTP 邮件配置）或 Compose 服务配置时，执行以下命令重新加载配置。单独执行 `restart` 不会加载新的环境变量。

```bash
docker compose config --quiet && docker compose up -d --wait
```

### 确认重启成功

```bash
docker compose ps -a
curl -fsS http://localhost:4000/api/v1/health
```

确认六个服务均在运行，postgres 和 api 显示 healthy，健康接口返回 `{"ok":true}`。若刚重启，先等数据库和 API 就绪。如果仍有异常，按第 6 节查看日志。

> 首次运行请按第 3 节初始化。执行过 `docker compose down` 后，容器已移除，请用 `docker compose up -d --wait` 重新创建。直接用 Node.js 运行的应用请按第 9 节重启。

### 命令速查

| 使用场景 | 命令 |
| --- | --- |
| 首次生成配置（仅一次） | `node init.mjs` |
| 首次构建或更新源码 | `docker compose build api admin` |
| 启动项目 | `docker compose up -d --wait` |
| 查看所有服务状态 | `docker compose ps -a` |
| 暂停运行（保留容器） | `docker compose stop` |
| 启动已有停止的容器 | `docker compose start` |
| 只重启四个应用，保留数据库与 Redis 运行 | `docker compose restart website admin api worker` |
| 更新源码后构建并启动 | `docker compose build api admin && docker compose up -d --wait` |
| 重启全部服务 | `docker compose restart` |
| 重启后端 | `docker compose restart api` |
| 重启官网 | `docker compose restart website` |
| 重启后台 | `docker compose restart admin` |
| 重启 AI 及邮件任务 | `docker compose restart worker` |
| 查看最近日志 | `docker compose logs --tail=100` |
| 持续查看后端日志 | `docker compose logs -f --tail=100 api` |
| 停止并移除容器、保留数据卷 | `docker compose down` |
| 备份数据库 | `sh ops/backup.sh` |

关闭实时日志使用 Control+C，不会关闭此前通过 `up -d` 启动的容器。

## 2. 项目服务和访问地址

| 服务名 | 职责 | 本机访问地址 | 容器内部地址 |
| --- | --- | --- | --- |
| website | Nuxt 官网 | http://localhost:3000 | website:3000 |
| admin | Vue 管理后台 | http://localhost:5173 | admin:80 |
| api | NestJS 后端 | http://localhost:4000/api/v1 | api:4000 |
| worker | AI 翻译及邮件任务 | 无独立网页或端口 | 内部任务进程 |
| postgres | 业务数据库 | 127.0.0.1:5432 | postgres:5432 |
| redis | 任务队列 | 127.0.0.1:6379 | redis:6379 |

当前 Compose 使用两个持久化数据卷 `data`（数据库）与 `queue`（Redis）。官网、API、Worker 共用 `hydraulic-local` 镜像，后台由同一 Dockerfile 中的 admin 阶段生成。更新源码时应统一构建 API 和后台，确保官网及 Worker 也使用对应的新镜像。

## 3. 第一次启动（完整 Docker 模式）

### 3.1 检查前置环境

本机需要 Node.js 24 与 Docker Compose v2。Mac 先打开 Docker Desktop，并等待引擎运行。

```bash
node -v
docker version
docker compose version
```

### 3.2 进入项目目录

```bash
cd ~/Downloads/hydraulic-global-platform
ls -a
```

确认存在 Dockerfile、docker-compose.yml、package.json、package-lock.json、init.mjs、.env.example、apps、docs、ops。

如项目目录在其他位置，输入 `cd ` 后将文件夹拖入终端即可。

### 3.3 初始化秘钥与管理员账号

```bash
node init.mjs
```

此命令生成 .env，随机设置数据库密码、JWT 密钥、AI 加密密钥及管理员密码。已有 .env 时初始化会拒绝覆盖，后续直接使用原配置。不要重新生成生产环境密钥。

首次连接空数据库时 API 使用 ADMIN_EMAIL 和 ADMIN_PASSWORD 创建超级管理员；已有用户时不会重新初始化账户。修改 .env 里的 ADMIN_PASSWORD 不会改变已存在的账号密码。

检查配置语法（避免打印包含密码的完整配置）：

```bash
docker compose config --quiet
```

### 3.4 构建与启动

```bash
docker compose build api admin
docker compose up -d --wait
docker compose ps -a
```

第一次构建会下载基础镜像和依赖，Dockerfile 中会安装 npm 依赖、生成 Prisma 客户端并编译四个应用。首次启动 API 时自动执行数据库迁移，再启动 Node.js 服务。不需要在宿主机重复 npm install。

如果启动等待超时，请先查看服务状态及日志。数据库健康后 API 才启动，API 健康后官网和 Worker 才启动。

### 3.5 检查与登录

```bash
curl -fsS http://localhost:4000/api/v1/health
```

正常返回包含 `"ok":true`。登录后台 http://localhost:5173，默认账号为 admin@example.com。查看初始化账号和密码：

```bash
grep '^ADMIN_' .env
```

仅在自己的终端查看，不要把 .env 或输出的密码上传、截图分享。官网地址为 http://localhost:3000。首次数据库为空，产品需要在后台录入、审核、发布后才展示。

建议首次验收：

1. 后台创建分类和真实产品型号，填写英文标题、摘要、正文与核实过的技术参数。
2. 保存草稿、提交审核、批准发布。
3. 打开官网产品页，提交一笔测试询盘。
4. 后台查看询盘编号、型号和数量，再执行一次项目重启并复查数据是否保留。

## 4. 以后每天怎么使用

### 启动已安装的项目

打开 Docker Desktop，进入项目根目录：

```bash
docker compose up -d --wait
docker compose ps -a
```

不需要重新初始化或构建。

### 停止所有服务

```bash
docker compose stop
```

停止后网页暂时无法访问，数据和容器保留。

### 重启全部六个服务

```bash
docker compose restart
docker compose ps -a
curl -fsS http://localhost:4000/api/v1/health
```

重启数据库可能短暂影响 API，执行后等待健康检查恢复。若只需要处理应用异常，建议只重启相关服务：

```bash
docker compose restart api
docker compose restart website
docker compose restart admin
docker compose restart worker
```

上面四条命令可按需单独执行。Worker 重启可能中断正在执行的 AI 或邮件任务，操作前先核对任务状态及费用。

### 停止并移除容器

```bash
docker compose down
```

正常情况下会移除本项目容器和网络，保留命名数据卷。再次使用 `docker compose up -d --wait` 创建容器。请保持项目目录名或 Compose 项目名称一致，避免启动后连接到另一套空数据库。

## 5. 修改项目时如何更新

### 5.1 只修改后台数据

新增产品、翻译、发布文章及处理询盘，直接在网页后台操作，无需重启服务或重新构建镜像。

### 5.2 修改源码、样式或依赖

先备份数据库、保留旧源码和部署配置，再执行：

```bash
sh ops/backup.sh
docker compose build api admin
docker compose up -d --wait
docker compose ps -a
```

源码目录没有通过实时挂载的方式同步到容器，因此源码修改需要重建镜像，不具有自动热更新能力。

如果确认镜像已改变但应用仍显示旧版本，按顺序重新创建应用容器：

```bash
docker compose up -d --wait --no-deps --force-recreate api
docker compose up -d --wait --no-deps --force-recreate website worker admin
```

此方式假定 PostgreSQL 和 Redis 已正常运行，不主动重建这两个数据服务。

### 5.3 修改 .env 或 docker-compose.yml

使用编辑器修改项目根目录的 .env。常用配置如下。

| 配置名 | 用途 |
| --- | --- |
| ADMIN_URL、SITE_URL | API 跨域允许的后台、官网来源 |
| NUXT_PUBLIC_API | 官网浏览器使用的 API 地址 |
| NUXT_PUBLIC_SITE | 官网正式地址，影响 Canonical 和 Sitemap |
| VITE_API | 后台构建时使用的 API 地址 |
| SMTP_URL、MAIL_FROM、MAIL_TO | 询盘邮件通知 |
| S3_BUCKET、S3_ENDPOINT、AWS_REGION | 可选对象存储 |
| NUXT_PUBLIC_WHATSAPP | 官网 WhatsApp 联系号码 |
| NUXT_PUBLIC_VERIFICATION | Search Console 验证标签 |
| JWT_SECRET、KEY_HEX | 登录签名和 AI 密钥加密 |

对于运行时配置，保存后执行：

```bash
docker compose config --quiet
docker compose up -d --wait
```

如果修改 VITE_API 或任何构建参数，先执行 `docker compose build api admin` 再启动。单纯 restart 不会重新注入已修改的环境变量。

Docker 模式下 API 与 Worker 的 DATABASE_URL 和 REDIS_URL 由 Compose 覆盖为容器内地址。修改本机 .env 的 DATABASE_URL 不会改变这两个容器的数据库连接。数据库密码已经初始化后，直接修改 POSTGRES_PASSWORD 也不会自动修改数据库账户密码。

AI 模型及 API Key 在管理后台的 AI 中心填写，不需要为每个模型重新构建容器。真实模型连接测试会产生服务商费用。

### 5.4 数据库结构变更

新版本如包含 Prisma 迁移文件，先备份并在隔离环境验证，再按照 5.2 更新应用。API 启动时会自动执行：

```bash
node_modules/.bin/prisma migrate deploy --schema apps/api/prisma/schema.prisma
```

查看迁移状态：

```bash
docker compose exec api node_modules/.bin/prisma migrate status --schema apps/api/prisma/schema.prisma
```

遇到迁移失败，先保存日志及备份，勿对有真实数据的数据库执行 reset 或强制同步操作。

## 6. 查看日志、状态及资源

```bash
docker compose ps -a
docker compose logs --tail=100 api
docker compose logs --tail=100 website
docker compose logs --tail=100 admin
docker compose logs --tail=100 worker
docker compose logs --tail=100 postgres
docker compose logs --tail=100 redis
```

实时跟踪一次询盘或 AI 任务：

```bash
docker compose logs -f --tail=100 api worker
```

检查数据库和 Redis 是否可用：

```bash
docker compose exec postgres pg_isready -U hgp -d hgp
docker compose exec redis redis-cli ping
```

Redis 正常时返回 PONG。检查资源使用和磁盘占用：

```bash
docker compose top
docker stats --no-stream
docker system df
docker compose images
docker volume ls
```

进入后端容器查看文件与 Node.js 版本：

```bash
docker compose exec api sh
node -v
pwd
exit
```

应用代码修改应在项目源码中进行，容器中的临时修改可能在重建后消失。

## 7. 数据备份与恢复

### 7.1 正常备份

确保数据库服务运行后，使用项目自带脚本：

```bash
sh ops/backup.sh
ls -lh backups/
```

脚本生成 PostgreSQL 自定义格式备份，默认保存在 backups/hgp-时间.dump。备份包含数据库内保存的产品、翻译、用户、询盘、AI 加密配置及数据库存储的附件。

另行安全备份 .env（特别是 KEY_HEX）、部署配置和外部 S3 桶文件。备份中含个人信息与业务资料，不要上传到公共仓库或公开链接。

### 7.2 恢复演练（不覆盖原数据库）

```bash
sh ops/restore-test.sh backups/实际备份文件名.dump
```

请将文件名替换成实际文件。脚本会创建临时数据库，导入备份、检查产品及询盘记录数量，并在结束后清理临时数据库。此操作验证备份可恢复，不会将生产数据库替换成旧版本。

真正回滚或迁移时，先停止写入，另建目标数据库恢复备份，核对数量、资料和账号，再调整 API 和 Worker 的数据库连接。当前 Compose 将库名固定为 hgp，切换到恢复库需要同步修改 Compose 中的 DATABASE_URL。不要在现有数据库直接执行覆盖式恢复。

### 7.3 命令风险区分

| 操作 | 数据影响 |
| --- | --- |
| stop、start、restart | 保留数据卷 |
| down（无删除卷参数） | 删除容器，保留命名卷 |
| build、up --force-recreate | 正常保留卷，但应用迁移可能改变数据结构 |
| down -v | **删除项目数据卷，可能丢失产品、询盘和队列** |
| docker volume prune、docker system prune --volumes | **可能影响其他项目，不能作为日常维护命令** |

禁止为解决普通启动问题随意删除数据库卷。重建镜像和重建数据库是不同操作。

## 8. 项目常见故障排查

| 现象 | 排查及处理 |
| --- | --- |
| Docker daemon 无法连接 | 打开 Docker Desktop 并等待 Docker Engine 就绪，执行 docker info |
| 找不到 Compose 文件 | 用 pwd、ls 检查当前目录，进入项目根目录 |
| 提示 POSTGRES_PASSWORD 缺失 | 首次安装运行 node init.mjs；已有配置检查 .env |
| init.mjs 提示文件已存在 | 已初始化，继续执行构建与启动，不删除原 .env |
| worker 或 website 提示找不到 hydraulic-local | 先执行 docker compose build api admin |
| 构建时下载依赖失败 | 检查 Docker 网络、npm 镜像连接及磁盘空间，然后重试构建 |
| 端口被占用 | 检查本机是否已启动另一套 Node.js、PostgreSQL 或 Redis 服务，停止确认不需要的重复实例 |
| API 不健康 | 查看 postgres 与 api 日志，确认迁移和数据库密码 |
| 官网打开但产品为空 | 检查是否已录入并批准发布英文产品 |
| 后台能打开但无法登录 | 查看 api 健康检查、浏览器 Network、VITE_API 和 ADMIN_URL；如改了 VITE_API，需重建后台 |
| 翻译任务一直等待 | 检查 worker、redis 日志以及 AI 任务路由和模型配置 |
| 询盘有记录但未收到邮件 | 检查 worker 日志和 SMTP_URL、MAIL_FROM、MAIL_TO |
| 修改代码后界面没变化 | 重新 build api admin，再 up -d；必要时清浏览器缓存 |
| 重启后发现数据为空 | 核对 Compose 项目名称、数据卷及数据库连接，谨慎排查，不进行初始化清库 |

Mac 上检查端口：

```bash
lsof -nP -iTCP:3000 -sTCP:LISTEN
lsof -nP -iTCP:5173 -sTCP:LISTEN
lsof -nP -iTCP:4000 -sTCP:LISTEN
lsof -nP -iTCP:5432 -sTCP:LISTEN
lsof -nP -iTCP:6379 -sTCP:LISTEN
```

进一步求助时提供 `docker compose ps -a` 和出错服务最近 100 行日志，先遮盖密钥、密码及客户数据。

## 9. 混合模式与不使用 Docker 的运行方式

适合日常开发，应用运行在本机 Node.js 中，数据库与 Redis 可在容器或本机中运行。

### 9.1 仅用 Docker 启动数据库、Redis

先确认 .env 已初始化，完整 Docker 应用不再占用官网、后台和 API 端口。

```bash
docker compose stop website admin api worker
docker compose up -d --wait postgres redis
```

确认 .env 中 DATABASE_URL 指向 127.0.0.1:5432，REDIS_URL 指向 127.0.0.1:6379，连接密码与 POSTGRES_PASSWORD 一致。

如果完全不使用 Docker，则在本机启动兼容的 PostgreSQL 16 和 Redis 7，创建 hgp 数据库及其有权限的账户，并调整上述两个连接变量。其余步骤相同。

### 9.2 构建和启动本机应用

项目使用 Node.js 24 与 npm 工作区。首次执行：

```bash
npm ci --ignore-scripts
npx prisma generate --schema apps/api/prisma/schema.prisma
npx prisma migrate deploy --schema apps/api/prisma/schema.prisma
npm run build
npm run dev
```

本机运行脚本 dev.mjs 同时启动四个应用（官网 3000、后台 5173、API 4000 和内部 Worker）。当前 npm run dev 使用构建产物，无统一源码热更新。保持终端运行。

### 9.3 本机 Node.js 模式重启

当前根目录没有配置 `npm run restart`。在运行应用的终端按 Control+C 停止四个进程。代码未改动时，重新执行 `npm run dev` 即可。混合模式下的 PostgreSQL 和 Redis 仍由 Docker 管理。

修改源码后，在停止进程的终端执行下面一行。

```bash
npm run build && npm run dev
```

修改依赖后重新 npm ci；数据库结构修改后重新生成 Prisma 客户端和执行迁移。改 VITE_API 时需要在构建进程环境中显式提供新的值。

切回全 Docker 模式前先停止本机的四个应用，避免端口冲突。混合模式使用原 Docker 数据卷，通常无需迁移数据库。

## 10. 正式服务器部署时的项目专用提示

本项目已提供 ops/nginx.conf 模板，适合宿主机 Nginx 将 www、admin、api 三个独立域名分别转发至 3000、5173、4000。默认端口只监听 127.0.0.1，无需将数据库和 Redis 暴露到互联网。

更换正式域名时修改 SITE_URL、ADMIN_URL、NUXT_PUBLIC_API、NUXT_PUBLIC_SITE 和 VITE_API，API 地址包含 /api/v1，末尾不加斜杠。将 Nginx 模板域名及证书路径换成真实配置。单层受信任反向代理满足条件时方可设置 TRUST_PROXY=1。重新构建启动后验证三个域名、HTTPS、询盘、Sitemap 和后台登录。后台及 API 禁止公共 CDN 缓存。

当前 Compose 未配置自动重启策略，服务器重启后需要手动执行 up -d。正式部署如需开机恢复，建议在六个服务的 Compose 配置中分别增设 `restart: unless-stopped`，服务器启用 Docker 服务后再进行重启演练。

完整 Docker 启动、生产安全、备份恢复、真实 AI 与邮件尚需在正式环境验收，勿将本开发版直接接入真实广告流量。

## 命令参考

本项目配置：docker-compose.yml、Dockerfile、.env.example、init.mjs、dev.mjs、ops/backup.sh、ops/restore-test.sh、ops/nginx.conf、README.md。Docker 通用指令行为可参照官方文档：

- https://docs.docker.com/reference/cli/docker/compose/up/
- https://docs.docker.com/reference/cli/docker/compose/restart/
- https://docs.docker.com/reference/cli/docker/compose/down/
- https://docs.docker.com/reference/cli/docker/compose/ps/
