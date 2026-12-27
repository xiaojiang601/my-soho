# HUANYU GLOBAL｜M0.3 权限矩阵 v1.0

> 本矩阵是可实施的权限基线。所有未明确授予的权限均为拒绝。角色分配不等于自动获得全部字段；数据范围和字段策略仍需同时通过。

## 1. 角色缩写

- SA：超级管理员（紧急治理角色）
- SY：系统管理员
- PM：产品经理
- MK：外贸运营
- SL：销售
- PU：采购
- TR：技术审核
- AP：审批人

## 2. 资源动作矩阵

| 资源/动作 | SA | SY | PM | MK | SL | PU | TR | AP |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| product-type / attribute read | ✓ | 配置范围 | ✓ | 只读 | 只读 | 只读 | 只读 | 只读 |
| product-type / attribute write | ✓ | 配置范围 | ✓ | — | — | — | 受限 | — |
| product-series / model read | ✓ | — | ✓ | SEO投影 | 公开投影 | 供货关联投影 | 技术投影 | 审批投影 |
| product-model edit | ✓ | — | ✓ | SEO字段 | — | — | 技术字段 | — |
| product-model technical verify | ✓（审计） | — | — | — | — | — | ✓ | — |
| product-model publish/rollback | ✓（MFA+审计） | — | 提交/指定授权 | — | — | — | 技术通过 | 指定发布审批 |
| category/content/translation | ✓ | 配置 | 只读 | ✓ | 只读 | — | 技术审核 | 内容审批 |
| supplier profile read/write | ✓（审计） | — | 公开供货摘要 | — | 受限摘要 | ✓ | 质量资料 | 审批摘要 |
| supplier contact read/write | ✓（审计） | — | — | — | — | ✓ | 按任务授权 | 按审批授权 |
| supplier-product mapping | ✓（审计） | — | 只读 | — | — | ✓ | 技术确认 | 审批摘要 |
| supplier-cost read | 指定授权 | — | — | — | — | 授权范围 | — | 指定审批范围 |
| supplier-cost create/update draft | ✓（审计） | — | — | — | — | ✓ | — | — |
| supplier-cost approve/reject | 指定授权且不得自批 | — | — | — | — | — | — | ✓（不得自批） |
| customer/contact read | ✓（审计） | — | 必要字段 | 来源脱敏 | SELF/TEAM | — | 技术必要字段 | 审批必要字段 |
| customer/contact write | ✓（审计） | — | — | — | SELF/TEAM | — | — | — |
| inquiry read/update | ✓（审计） | — | 技术关联任务 | 来源脱敏 | SELF/TEAM | — | 指派技术任务 | 审批必要字段 |
| inquiry assign | ✓ | — | — | — | 授权销售主管 | — | — | — |
| quote customer view/create/edit | ✓（审计） | — | 只读 | 只读 | SELF/TEAM | — | 技术行项目 | 审批投影 |
| quote internal cost/margin read | 指定授权 | — | — | — | 默认拒绝 | 成本范围 | — | 审批范围 |
| quote approve/send | 指定授权 | — | — | — | 依审批后发送 | — | 技术确认 | ✓（不得自批） |
| user/role/permission manage | ✓（MFA+双人控制） | 经授权的用户管理 | — | — | — | — | — | — |
| audit log read | 全部（审计） | 安全范围 | 自身操作摘要 | 自身操作摘要 | 自身操作摘要 | 成本操作范围 | 技术操作范围 | 审批范围 |
| export public/product/content | ✓ | — | 产品数据 | 内容数据 | SELF/TEAM客户数据 | 供应商范围 | 技术资料 | 审批范围 |
| export restricted cost/customer PII | 双人审批 | — | — | — | — | 指定范围+审批 | — | 指定审批范围 |
| AI provider secret write | ✓（MFA+审计） | 经授权 | — | — | — | — | — | — |
| AI provider secret read plaintext | 禁止 | 禁止 | 禁止 | 禁止 | 禁止 | 禁止 | 禁止 | 禁止 |

符号：✓ 允许；— 默认拒绝；“受限/指定授权”表示必须附加独立权限、数据范围和审计。

## 3. 字段策略矩阵

| 字段/数据 | SA | SY | PM | MK | SL | PU | TR | AP |
|---|---|---|---|---|---|---|---|---|
| 公开产品参数 | ✓ | — | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| 产品草稿/未发布内容 | ✓ | — | ✓ | 按内容权限 | — | — | 技术相关 | 审批相关 |
| 供应商法定名称/地址 | ✓ | — | 供货摘要 | — | 受限摘要 | ✓ | 质量任务 | 审批必要 |
| 供应商联系人邮箱/电话/WhatsApp | 指定授权 | — | — | — | — | ✓ | 按任务授权 | 按审批授权 |
| 采购单价/成本构成 | 指定授权 | — | — | — | — | ✓（范围） | — | ✓（审批范围） |
| 毛利额/毛利率 | 指定授权 | — | — | — | 默认拒绝 | 按授权 | — | ✓（审批范围） |
| 客户联系人私密信息 | 审计访问 | — | 必要字段 | 脱敏 | SELF/TEAM | — | 技术必要字段 | 审批必要字段 |
| API Key/Refresh Token/密码 | 永不明文读取 | 永不明文读取 | 永不明文读取 | 永不明文读取 | 永不明文读取 | 永不明文读取 | 永不明文读取 | 永不明文读取 |

## 4. 数据范围策略

| 资源 | 默认范围 | 扩大范围条件 |
|---|---|---|
| Customer / Contact | 销售 SELF；销售主管 TEAM | 明确 `customer:read:team/all` 并审计 |
| Inquiry | assignedToId = 当前用户 | 销售主管 TEAM；管理员按事件审计访问 |
| Supplier / SupplierContact | 采购授权供应商集合 | 指定 `supplier-scope` 授权 |
| SupplierCost | 采购授权供应商集合 | 成本审批人仅访问待审批范围；超级管理员需显式授权 |
| Quote | 创建人/负责人 SELF；销售主管 TEAM | 审批人只访问待审批对象 |
| AuditLog | 操作者自身摘要 | 安全审计角色按资源范围访问脱敏记录 |
| ExportJob | 创建人自身任务 | 审批人访问待审批任务；管理员访问审计元数据 |

## 5. 关键权限编码清单

```text
product-type:read, product-type:create, product-type:update
attribute:read, attribute:create, attribute:update, attribute:archive
product-series:read, product-series:create, product-series:update
product-series-default:update
product-model:read, product-model:create, product-model:update
product-model:validate, product-model:publish, product-model:rollback, product-model:archive
category:read, category:create, category:update, category:publish
content:read, content:create, content:update, content:publish
translation:read, translation:update, translation:review, translation:approve, translation:publish
supplier:read, supplier:create, supplier:update
supplier-contact:read, supplier-contact:create, supplier-contact:update
supplier-product:read, supplier-product:create, supplier-product:update
supplier-cost:read, supplier-cost:create, supplier-cost:update, supplier-cost:submit, supplier-cost:approve
customer:read, customer:create, customer:update, customer:assign
contact:read, contact:create, contact:update
inquiry:read, inquiry:update, inquiry:assign, inquiry:note:create, inquiry:event:read
quote:read, quote:create, quote:update, quote:calculate, quote:submit, quote:approve, quote:send
quote-cost:read, quote-cost:export
user:read, user:create, user:update, user:disable
role:read, role:create, role:update, permission:read, permission:assign
audit-log:read, data-export:create, data-export:approve, data-export:read
ai-provider:read, ai-provider:create, ai-provider:update, ai-route:read, ai-route:update, ai-usage:read
```

权限 code 建议由迁移 seed 固化并做唯一约束。

## 6. 职责分离矩阵

| 发起动作 | 不得执行批准的主体 | 例外 |
|---|---|---|
| SupplierCost 创建/提交 | 创建人、最后实质修改人 | 无；紧急流程需另一名授权审批人 |
| Quote 创建/提交 | 创建人、最后实质修改人 | 无；紧急流程需另一名授权审批人 |
| User/Role 权限提升 | 申请人 | 至少另一名超级管理员批准 |
| Supplier 收款/银行信息变更 | 发起人 | 双人复核并通知 |
| 产品技术关键参数核验 | 参数最后编辑人 | 不允许自审 |
| 翻译机器草稿审核 | 机器任务主体 | 必须人工审核 |

