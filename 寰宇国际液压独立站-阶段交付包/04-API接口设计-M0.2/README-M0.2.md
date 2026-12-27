# M0.2 交付说明

本包将 M0.1 数据模型转换为 API 契约，包含：

1. `openapi.yaml`：OpenAPI 3.1 API 定义，可导入 Swagger Editor/Swagger UI。
2. `M0.2-API接口设计规范.md`：接口规则、路由清单、DTO、状态机、安全和业务边界。
3. `permissions-matrix.md`：角色权限矩阵初稿。
4. `M0.2-API验收与测试方案.md`：契约、安全、业务、幂等和性能测试方案。

## 重要边界

- 本包是设计交付，不是 NestJS 接口实现。
- 未连接你的本机项目目录，也未修改现有代码或数据库。
- M0.1 Prisma Schema 尚需在项目锁定版本中执行 `prisma format/validate/generate` 并与现有数据库 schema diff；M0.2 不把未验证的 Prisma 草案视为已冻结数据库事实。
- 路由命名与 DTO 以 M0.1 逻辑实体为基准；正式合并前应与实际项目命名、现有认证方式、API 前缀和版本策略核对。
- 审批阈值、角色数据范围、MFA、数据保留、文件扫描与外部通知服务仍是待确认项。

## 推荐使用顺序

1. 评审 API 设计规范与未决参数。
2. 评审权限矩阵，尤其销售数据范围和成本可见范围。
3. 导入 OpenAPI，确认路由和 DTO。
4. 完成 M0.3 权限与安全设计。
5. 再开始 M1 NestJS Controller/Service/DTO/Guard/测试实现。
