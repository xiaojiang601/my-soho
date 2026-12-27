# M0.1 交付说明

本目录包含：

- `M0.1-数据库ERD与数据模型设计.md`：数据库分区、ERD、实体职责、继承规则、约束、索引、事务边界、未决事项和验收清单。
- `schema.prisma`：PostgreSQL Prisma 数据模型初稿，产品公开域与内部业务域分置 `public` / `internal` schema。
- `001-postgres-hardening.sql`：数据库角色与权限隔离模板、关键 CHECK 约束模板。

## 使用前提

1. 这是 M0.1 设计交付，不是对 `/Users/yixin/Desktop/soho` 本机项目的直接修改。
2. 不要直接对生产数据库运行 `prisma db push`。
3. 先固定项目当前 Prisma 版本，执行 `prisma format`、`prisma validate`、`prisma generate`。
4. 对现有数据库运行 schema diff，生成迁移草案，在 staging 数据库演练并核对数据保留后才可部署。
5. `001-postgres-hardening.sql` 必须在 Prisma 迁移建表之后执行，并由 DBA 根据实际部署账号/表映射审查。

## 本轮验证状态

- 文件结构和实体关系已进行静态人工检查。
- 当前执行环境未能完成 Prisma CLI 验证（`npx --no-install prisma validate` 超时）；因此不能宣称 Schema 已通过 Prisma 编译。
- 生产迁移、数据迁移和真实权限测试均未执行。
