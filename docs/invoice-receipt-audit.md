# 安哥拉水务小程序 — 催缴单 / 发票 / 收据 / 二合一 / 冲红 / AGT / 形式发票 逻辑梳理与检测报告

> 项目：`shuiwuju-wx`（微信小程序，AGT 电子发票 + 蓝牙小票双体系）
> 检测日期：2026-12-03
> 代码基线：`master` 分支 `af50ea5`（工作区「旧打印机」分支）
> 检测方式：全量通读 `pages/`、`apis/`、`utils/`、`lang/`，逐条对照实现；所有结论均标注 `文件:行号`
> 关联文档：`docs/invoice-logic.md`（2026-09-18，**已部分过期**，差异见第十三章）
>
> **修订记录**：
> - 2026-12-03 批量开票页 `quick-factura` 已按要求删除（页面目录 + `app.json` 路由 + `lang/zh.js`/`lang/en.js` 的 `quickFactura` 语言包 + `apis/admin.js` 注释）。
> - 2026-12-03 按"只删死代码、不补入口"的决策，清理 3 处不可达实现：`user-water-info.handleInvoiceAction` / `issueAgtInvoiceThenPrint`、`print-info.issueAgtInvoiceThenPrint`（含 `buildAgtInvoiceParams` / `isAgtIssueSuccess` / `invoiceInfo` 打印分支）、死页面 `business-hall/historical`（及其专属接口封装 `fb_user_pay_log` / `fb_del_user_pay_log`）。
> - 删除后"先开票后收款 FT"仅剩 `user-pay-info` 一条路径且带 P1-3 缺陷。
> - 2026-12-03 **`customer_tax_id` 改为取水表 NIF**：新增 `utils/util.js` → `resolveAgtCustomerTaxId()` 与 `utils/agtCustomerTaxId.js` → `fetchAgtCustomerTaxId()`，覆盖 5 处开票点（FT/FR/RG/FA）；优先级为 显式入参 > `user_card`/`nif` > `999999999`。P0-3 关闭。
> - 2026-12-03 **形式发票票号标签改为 `Pro-forma N°`**（新增语言键 `otherInvoices.proformaNoLabel`），并确认形式发票为 **PF 编号、不走 AGT**。P1-8 关闭。
> - 2026-12-04 **开票提示统一去掉「AGT」前缀**（3 个语言键，中葡同步）：`agtLoading`「AGT开票中...」→「**开票中...**」；`agtSuccessTitle`「AGT开票成功」→「**开票成功**」；`agtFailTitle`「AGT开票失败」→「**开票失败**」。葡语分别为「Emissão...」/「Emitido com sucesso」/「Falha na emissão」。这三个键被 6 个开票/打印提交入口共用（`user-water-info` / `user-total-info` / `user-parenType-info` / `user-pay-info` ×2 / `adiantamento-water`），一处改动全部生效。
> - 2026-12-04 **小票取消「Ref. Recibo」行，改为在原位置打印订单号 `N° Ordem`**（7 个打印位 / 3 页）。取号调用保留；各类小票仍保有单据号（收据 `Recibo N°`、发票 `Factura N°`、借项通知单 `NOTA DE DÉBITO Nº`）。新增 `utils/util.js` `resolvePrintOrderNo()` 统一解析订单号。同时核查确认**订单号字段 `order_no` 现成可用**（催缴单 + 缴费记录都有）。详见 §10.9。
> - 2026-12-03 **修复「删除缴费记录」门禁查询 400**：`tr_obter_agt_estado` 后端只认 `request_id` / `submission_id` / `user_pay_log_id + document_type=NC` 三种查法，原前端按缴费记录查时发的是 `user_pay_log_id + document_type=FT` → 后端 400「request_id 不能为空」，门禁失败又把删除整条堵死。查法改由 `utils/util.js` `normalizeObterAgtEstadoParams` 统一裁决，门禁查询失败改为降级按本地记录状态判定。详见 §8.5。
> - 2026-12-03 **催缴单葡语文案统一改为「Nota de cobrança」**：原「Aviso de cobrança」全部替换，涉及 `lang/en.js` 16 处 + 6 个页面/小票打印行 7 处（`pay/print-info`、`user-water-info`、`business-hall/index`、`userInfoDetails`、`today-summary`、`fecho`、`adiantamento-water` 回落标题）。中文「催缴单」不变。
> - 2026-12-03 **更正原报告误判**：`adiantamento-water`（预交费）**实际已接 AGT FA**，并非"FA 未接 AGT"。

---

## 目录

1. [检测范围与结论摘要](#一检测范围与结论摘要)
2. [票种全景（代码实测）](#二票种全景代码实测)
3. [数据模型与状态字段](#三数据模型与状态字段)
4. [催缴单链路](#四催缴单链路)
5. [发票 FT 链路](#五发票-ft-链路)
6. [收据 RG 链路](#六收据-rg-链路)
7. [发票/收据二合一 FR 链路](#七发票收据二合一-fr-链路)
8. [冲红 NC 链路](#八冲红-nc-链路)
9. [形式发票 PF（Proforma）链路](#九形式发票-pfproforma-链路)
10. [AGT 集成层详解](#十agt-集成层详解)
11. [入口与页面—接口对照表](#十一入口与页面接口对照表)
12. [问题清单（P0/P1/P2）](#十二问题清单p0p1p2)
13. [与 docs/invoice-logic.md 的差异](#十三与-docsinvoice-logicmd-的差异)
14. [建议处理顺序](#十四建议处理顺序)

---

## 一、检测范围与结论摘要

### 1.1 检测范围

| 主题 | 覆盖文件 |
|------|----------|
| AGT 接口层 | `apis/admin.js`、`apis/agt.js`、`apis/water.js`、`apis/business-hall.js`、`apis/financial-manager.js` |
| AGT 判定工具层 | `utils/util.js`（AGT 相关 15 个函数） |
| 打印层 | `utils/print.js`、`utils/printBluetoothGate.js`、`utils/escposQr.js`、`utils/bluetoolth.js` |
| 催缴单 | `pages/query-water/pay/{collect-info,confirm-info,print-info}`、`pages/user-water-info`、`pages/financial-manager/bill-payment` |
| 发票/收据/二合一 | `pages/user-water-info`、`pages/user-parenType-info`、`pages/user-total-info`、`pages/business-hall/user-pay-info`（`quick-factura` 已删除） |
| 冲红 | `pages/financial-manager/bill-payment`、`utils/util.js`（删除门禁） |
| 形式发票 PF | `pages/query-water/other-invoices`、`pages/user-parenType-info` |
| 入口与文案 | `pages/index/index.js`、`lang/zh.js`、`lang/en.js` |

### 1.2 结论摘要

**功能面**：催缴单、FT、RG、FR、FA、NC、形式发票(PF) 主链路**均已在前端落地**，AGT 开票统一收敛到 `apis/admin.js` 的 `issueAgtInvoice` / `issueAgtInvoiceThenQueryEstado`，前端不再直接调用 AGT 原始接口（但 `apis/agt.js` 仍打包在包内，见 P0-2）。

**三态判定已建立**：AGT 结果不是布尔，而是 **V（校验通过）/ I（无效）/ pending（未出结果）** 三态，工具层 `isAgtValidationPassed` / `isAgtValidationPending` 处理得当，pending 且已有发票号时提示"仍打印"，这是本项目做得最扎实的一块。

**买方 NIF 已接实**：`customer_tax_id` 自 2026-12-03 起统一取**水表用户信息里的 NIF（`user_card`）**，缺失或为空才回落 `999999999`；5 处开票点（FT/FR/RG/FA）全覆盖。

**票号兜底已补齐**：小票票号分 AGT 号与本地号两套体系（详见 §10.9）。`user-parenType-info` 原先只认 AGT `document_no`，未接 AGT 时小票**无号且打不出来**；2026-12-03 起改为 **AGT 号 → 收款响应单号 → 收费单单号 → 收费单 ID** 三级兜底，AGT 失败弹窗也提供「仍打印（本地单号）」出口。其余页面（`user-water-info` / `user-total-info` / `user-pay-info` / `adiantamento-water`）原本就有本地号兜底。

**主要风险集中在 4 个点**：

1. **批量开票页 `quick-factura` 已删除**（2026-12-03）—— 批量 FT 能力随之消失。删除后核查发现 3 处不可达实现（`user-water-info`【发票】按钮、`print-info` 开 FT、`business-hall/historical` 死页面），已按"只删死代码、不补入口"决策全部清理。**"先开票后收款 FT"仅剩 `user-pay-info` 一条路径，且该路径自身有 P1-3 缺陷**。
2. **AGT 凭证未清理** —— `apis/agt.js` 仍明文含 AGT 账号密码，且保留可直接调用的原始接口导出（P0-1、P0-2）。
3. **`source_id` 语义两套写法** —— `up_id` / `id` / 支付记录 id 混用，开票可能挂错单（P0-4）。
4. **冲红只覆盖缴费记录，其他收费单与形式发票没有冲红/作废路径** —— `demand_note` 若已开 FT，删除不会触发 NC；形式发票因强制 `pay_status=1` 而永久不可删。

---

## 二、票种全景（代码实测）

### 2.1 三层概念（勿混用）

| 层级 | 名称 | 载体 | 上报 AGT |
|------|------|------|----------|
| 业务单据 | 催缴单 / Nota de cobrança | `fb_user_payment`（`up_id`） | 否 |
| AGT 电子票 | FT / FR / RG / NC / FA | AGT documentType | **是** |
| 本地凭证 | Factura Simplificada / Recibo / Factura-proforma | 蓝牙小票 | 否 |

### 2.2 AGT documentType 全清单

来源：`apis/agt.js:44`（后端转发 AGT 的原始字段注释）——这是项目内唯一的权威票种表：

| 代码 | 含义 | 本项目是否使用 |
|------|------|----------------|
| FA | 预付款发票 | ✅ `adiantamento-water` 预交费已接（原稿误判为"未接"） |
| FT | 发票 | ✅ 抄表/其他收费先开票后收款 |
| FR | 发票/收据 | ✅ 其他收费收款后开票；抄表也可选 FR |
| FG | 汇总发票 | ❌ |
| AC | 收款通知 | ❌ |
| AR | 收款通知/收据 | ❌ |
| TV | 销售凭证 | ❌ |
| RC | 开具收据（**必须填 `paymentReceipt`**） | ⚠️ 被映射到 RG，见 P1-1 |
| RG | 收据 | ✅ |
| RE | 冲销/冲销收据 | ❌ |
| ND | 借项通知单 | ❌ |
| NC | 贷项通知单（冲红） | ✅ 删除缴费记录时 |
| AF | 自开票发票/收据 | ❌ |
| RP / RA / CS / LD | 保险类 | ❌ |

> **清单中没有 "PF"**（形式发票不报 AGT，见第九章）。项目内「形式发票」全程使用葡语 `Factura-proforma` 与字段 `proforma_number`，**编号前缀为 PF，不走 AGT**，因此不存在对应的 AGT documentType。

### 2.3 前端票种映射表

`utils/util.js:337-342` `resolveAgtIssueDocumentType()`：

| UI `payDocType` | → AGT document_type | 备注 |
|-----------------|---------------------|------|
| `FT` | `FT` | |
| `RC` / `RG` | `RG` | **RC 被吞掉**，见 P1-1 |
| 其他（含空） | `FR` | 默认兜底为 FR |

---

## 三、数据模型与状态字段

### 3.1 抄表催缴单（`fb_user_payment`，前端称 `user_pay_log`）

| 字段 | 值 | 含义 | 出现位置 |
|------|-----|------|----------|
| `up_id` | — | 催缴单主键 | `form.up_id` |
| `id` | — | 缴费记录主键（`jc_user_pay_log` 视角） | `item.id` |
| `status` | 1 / ≠1 | 待支付 / 已支付 | `user-water-info:170,182` |
| `receipt_status` | 1 / ≠1 | 收据未开 / 已处理 | `user-water-info:173,184` |
| `invoice_status` | 1 / 2 / 3 / 4 / 5 / 6 | 未开 / 已开 / 已取消 / **开票中** / **开具失败** / **已冲红** | `user-pay-info:149`、`util.js:302` |
| `bill_invoice_code` / `agt_document_no` / `invoice_code` | 有值 | 视为已开票 | `util.js:322` |
| `agt_document_type` | FT/FR/RG/NC | AGT 票种 | `util.js:345` |
| `agt_request_id` | — | AGT 请求 ID，用于 `obterEstado` 重查 | `user-water-info:410` |
| `cancel_invoice_number` / `cancel_receipt_number` | 有值 | 已冲红/作废标记（**前端只读，后端写入**） | `util.js:321`、`user-pay-info:146` |
| `agt_business_status` | 2/4/6 | AGT 业务态：已开票/开票中/已冲红 | `util.js:290-298` |

### 3.2 其他收费单（`demand_note`）

| 字段 | 值 | 含义 |
|------|-----|------|
| `pay_status` | 0 / 1 | 待付款 / 已付 |
| `type` | 1 / 2 | 正常缴费单 / **形式发票（PF）** |
| `proforma_number` | — | 形式发票号（PF 编号，仅 type=2） |

### 3.3 状态回写接口

| 接口 | 用途 |
|------|------|
| `fb_up_print_receipt_status` | 回写 `receipt_status` |
| `fb_up_print_invoice_status` | 回写 `invoice_status`（含 2 已开 / 4 开票中 / 5 失败） |
| `fb_add_user_pay_log_number` | 生成缴费记录编码 |

---

## 四、催缴单链路

### 4.1 抄表生成（查表员主线）

```
collect-info（抄表+拍照）
  → confirm-info → readingPic(fb_wm_reading)
      响应 res.data.data.up_id  ← 催缴单 ID
  → reLaunch print-info?up_id=...
      ├─ 打印催缴单 print_type='printInfo'  → "Nota de cobrança N° {order_no}"
      └─ 打印发票   print_type='invoiceInfo' → "Factura N° {agt_document_no}"
                                        └─ 先调 AGT 开 FT，成功才打印
```

**关键点**：
- `print-info/index.js:570-572` 打印文案区分两态：普通催缴单打 `Nota de cobrança N° {order_no}`，已开 AGT 发票打 `Factura N° {agt_document_no}`（`index.js:568-572`）。
- `print-info/index.js:282-296` `buildAgtInvoiceParams()` 开 FT，`source_id = form.up_id`，**不传 `customer_tax_id`**（`if (form.wm_no) { /* 空注释 */ }` 是死代码块，见 P1-6）。
- 打印内容走 `utils/print.js:174` `maybeAppendAgtInvoiceQr()` —— 仅 `print_type==='invoiceInfo'` 时追加 AGT 校验二维码（`print-info/index.js:489-491`）。

### 4.2 营业厅/查表员列表与详情

| 页面 | 接口 | 列表来源 |
|------|------|----------|
| `business-hall/index`（营业厅） | `tr_bill_list` | `getBusinessHallList` |
| `financial-manager/bill-payment`（催缴记录） | `jc_user_pay_log` | `getAllUserPayLog` |
| `query-water/today-summary`（查表员今日汇总） | — | 抄表员当天记录 |
| `financial-manager/search-account` | — | 财务审核入口 |

> **注意**：同一"催缴单"存在 **两套列表接口**（`tr_bill_list` vs `jc_user_pay_log`），字段口径不同（前者含 `up_id`+`id`，后者 `id` 即 `user_pay_log_id`）。删除操作分别走 `jc_del_user_pay_log`（带 AGT 门禁）与 `fb_del_user_payment`（**无 AGT 门禁**）。

### 4.3 催缴单状态机（`user-water-info/index.js:164-195`）

| source | 状态序列 | 含义 |
|--------|----------|------|
| `search-person` | `pay` → `print` → `over` | 待付 → 已付待开收据 → 收据已处理，打印缴费单 |
| `business-hall` | `bank_pay` → `print` → `print_two` | 待付 → 已付待开收据 → 补开收据 |
| `financial-manager` | `no` → `yes` | 待审核（同意/不同意）→ 已审核 |

`ftFrDisabled` 计算（`index.js:206-208`）：营业厅/查表员且状态已过待付 → FT/FR 置灰，但保留"开票重试"入口（`agt_invoice_retryable`）。

---

## 五、发票 FT 链路

### 5.1 两个入口（死代码清理后）

**A. 批量开票页** — `pages/query-water/quick-factura/` ✅ **已于 2026-12-03 删除**

原实现（留档）：

```
搜索水表 → Tab1 缴费单(tr_bill_list) / Tab2 其他收费(tr_get_demand_note_list)
  → 多选（canSelect = 未开 FT 且未开 FR）
  → 串行 issueAgtInvoiceThenQueryEstado(document_type='FT')
      Tab1: source_type='user_pay_log',      source_id=item.id
      Tab2: source_type='user_pay_demand_note', source_id=item.id
  → 成功计数 / 失败计数 → 统一弹窗 → 刷新列表（不自动打印）
```

> 该页原本也**没有任何入口**（`app.json` 注册但 `quickActionList`/`func.list` 均未引用），属于不可达的死页面。删除不损失任何线上可用功能。

**B. 营业厅详情【发票】按钮** — `pages/user-water-info/index.js` ✅ **已于 2026-12-03 删除**

原实现（留档）：

```
handleInvoiceAction()          ← ❌ 该方法从未在 index.wxml 绑定，实际不可达
  ├─ invoiceIssued 已开 → 直接重打（blueToothPrint）
  └─ 未开 → issueAgtInvoiceThenPrint()
        runAgtInvoiceFlow({documentType:'FT', paymentId: form.up_id || form.id})
          ├─ shouldResumeAgtByQuery? → 先 pollObterForAgtIssue（3 次 × 30s）
          └─ 否则 startNewIssue()
        handleAgtOutcome()
          ├─ V  → persistAgtIssueMeta(validated:true) + 打印
          ├─ pending + 有票号 → 弹「仍打印」→ doPrint
          └─ 其他 → 失败 Toast，置 agt_invoice_retryable
```

> 按"只删死代码"决策整段移除。`runAgtInvoiceFlow` / `buildAgtInvoiceParams` / `isAgtIssueSuccess` / `blueToothPrint` 因"收款后开票"路径仍在用，**已保留**。

**C. 缴费后开票（催缴单 FT/FR 按钮）** — `user-water-info/index.js` ✅ **WXML 已绑定**（`index.wxml:54/58`）

```
openFtFrPay(data-type=FT|FR)
  → 金额取本催缴单 form.price（parseMoneyNumber 去千分位）
  → submitFtFrPay → runAfterBluetoothGate → doSubmitFtFrPay
      ├─ invoiceRetryOnly（已收款但未开票）→ 只重跑 AGT，不重复收款
      └─ 否则 new_payWater(fb_user_payment) → 拿 res.data.data.id 作 pay_log_id
            → issueAgtInvoiceAfterPay(pay_log_id)
                 runAgtInvoiceFlow({documentType: payDocType, paymentId: pay_log_id})
```

> **注意收款后 source_id 变成了「支付记录 id」**（`user-water-info/index.js:869`），与未收款时的 `up_id` 不同源。工具层 `resolveAgtObterDocumentType` 能兼容，但**后端必须两种 id 都认**。

**D. 缴费记录详情重提 FT** — `pages/business-hall/user-pay-info/index.js:193-298` ✅ **WXML 已绑定**（`index.wxml:83`）

```
submitAgtFt()
  门禁 canIssueAgtFtByItem：invoice_status ∈ (1,5) 且无 cancel_invoice_number（❌ 未排除已开 FR，P1-3）
  → 本地先置 invoice_status=4（开票中）→ setInvoiceStatus(4)
  → issueAgtInvoiceThenQueryEstado(document_type='FT', source_type='user_pay_log', source_id=item.id)
      ├─ V → invoice_status=2 + 写回票号
      ├─ pending + 有票号 → invoice_status=4（保持开票中，可再查）
      └─ 失败 → invoice_status=5（开具失败，可再提）
```

> 该页是删除 quick-factura 后**唯一残留的"先开票后收款 FT"路径**（未收款/未开票的催缴单也能开 FT）。入口：`financial-manager/bill-payment`（催缴记录）→ 详情。

### 5.2 FT 可开判断

原 `quick-factura/index.js:118-131` 的 `isFtInvoiceIssued` / `canIssueFtForBill`（含 `isFrCombinedIssued` 排除）随页面一并删除。

现存两处 FT 门禁**标准不一致**：

| 位置 | 判定 | 是否排除已开 FR |
|------|------|------------------|
| `user-pay-info/index.js:144-151` `canIssueAgtFtByItem` | `invoice_status ∈ (1,5)` 且无 `cancel_invoice_number` | ❌ 否（P1-3） |
| `user-water-info/index.js:373` | 取 `form.up_id \|\| form.id` 作 source_id，非门禁 | — |

`utils/util.js:350-360` 的 `isFrCombinedIssued` 仍在 `user-parenType-info` 正常使用（FR/RG 互斥），未变成死代码。

---

## 六、收据 RG 链路

### 6.1 两条 RG 语义并存

| 路径 | 实现 | AGT |
|------|------|-----|
| **本地 Recibo（营业厅/查表员）** | `user-total-info.printWaterInfo()` → `blueToothPrint()`，页脚 `Este documento nao serve de fatura`（不能作发票） | ❌ 不调 AGT，仅回写 `receipt_status` |
| **AGT RG** | `user-parenType-info.openDocPay(data-type='RG')` → `issueAgtInvoiceThenPrint()` → `document_type='RG'` | ✅ |

### 6.2 AGT RG 流程（`user-parenType-info/index.js:441-521`）

```
payDemandNote()
  ├─ pay_success（已付）
  │   ├─ payDocType='RG'
  │   │   ├─ isFrCombinedIssued(itemInfo) → toast「已开具 FR，不可再开 RG」→ return
  │   │   ├─ isRgAgtIssued(itemInfo, agt_document_no) → 仅本地重打（local_print_only）
  │   │   └─ 否则 → issueAgtInvoiceThenPrint()（开 AGT RG）
  │   └─ 其他类型 → 直接本地打印
  └─ 未付 → payDemandNote(tr_pay_demand_note)
        → itemInfo.type==1 ?
            payDocType ∈ {RG,FT,FR} → runAfterBluetoothGate('demand_agt_issue') → issueAgtInvoiceThenPrint()
            否则 → 本地打印
          : 本地打印
```

> RG 与 FT / FR 共用 `issueAgtInvoiceThenPrint()` 这一个函数，票种只是 `document_type` 参数（`resolveAgtIssueDocumentType`：`RC`/`RG` → `'RG'`，其余 → `'FR'`）。因此 §7.3 的三态处理与"拿到票号就不拦死打印"改造**对 RG 同样生效**。

### 6.3 FR / RG 互斥

- 判定：`utils/util.js:350-360` `isFrCombinedIssued()`（6 条判定路径）
- 拦截：`user-parenType-info/index.js:588-591`（`openDocPay` 入口）+ `index.js:450-454`、`:500-503`（收款分支）
- UI：`rcDisabled`（`index.js:152` onLoad 计算，开出 FR 后 `index.js:351` 置 `rcDisabled=true`），wxml `index.wxml:51` 用 `!rcDisabled` 控制按钮可点性

> ⚠️ 该互斥**纯前端**。`user-pay-info/index.js:144-151` 的 `canIssueAgtFtByItem()` **没有排除已开 FR 的记录**（见 P1-3）。

---

## 七、发票/收据二合一 FR 链路

### 7.1 触发点汇总

| 入口 | 页面 | source_type | source_id |
|------|------|-------------|-----------|
| 其他收费收款后 | `user-parenType-info` `openDocPay(FR)` → `payDemandNote` → `issueAgtInvoiceThenPrint` | `user_pay_demand_note` | `itemInfo.id`（demand_note_id） |
| 抄表催缴单收款后 | `user-water-info` `openFtFrPay(FR)` → `issueAgtInvoiceAfterPay` | `user_pay_log` | 支付记录 id |
| 抄表"其他金额" | `user-total-info` `onFtFrSubmit(type=FR)` → `new_onConfirmPay` | `user_pay_log` | `pay_log_id` / `user_PayFees_info.id` |
| 抄表 FR 入口 | `print-info.blueToothInvoice()` → 跳 `user-total-info?from=meter-fr` | `user_pay_log` | 支付记录 id |

> 四个入口全部走 `issueAgtInvoiceThenPrint()` / `issueAgtInvoiceAfterPay()` / `runAgtInvoiceFlow()`，§7.3 的三态处理与"拿到票号就不拦死打印"改造**对 FR 同样生效**。

### 7.2 FR 开票后的副作用（`user-parenType-info/index.js:346-359`）

```js
const itemPatch = { ...itemInfo, agt_document_no: documentNo, agt_document_type: issuedType }
if (issuedType === 'FR') itemPatch.rcDisabled = true
setData({ rcDisabled: isFrCombinedIssued(itemPatch) })
```

### 7.3 成功判定与三态处理

`user-parenType-info/index.js:376-421`、`user-water-info/index.js:513-559`、`user-total-info/index.js:516-580` 逻辑一致：

| 判定 | 行为 |
|------|------|
| `isAgtValidationPassed` → V | 成功 → 打印 |
| `isAgtValidationPending` + 有票号 | 弹窗「是否使用已登记发票号先打印」→ 用户选「仍打印」则打印 |
| `isAgtValidationPending` 无票号 | 失败提示，提示稍后重试 |
| 明确无效（I） | 失败提示，附 AGT 错误明细 |

**2026-12-03 修正：已取得 AGT 票号时不再强制拦死打印。** 原实现有三处会导致"明明拿到票号却直接提示开票失败"：

1. **`finalRes` 覆盖 `issueRes` 造成漏判** —— 页面用 `const res = finalRes || issueRes` 判定，而 `isAgtValidationPending` 的门槛是 `if (!hasDocNo && !submitOk && !hasRequestId) return false`。`tr_obter_agt_estado` 若返回"状态为空且不含票号/请求号"，就会把 pending 误判为失败，而票号其实在开票返回里。
   → `isAgtValidationPending(res, hints)` 增加可选 `hints`（`documentNo` / `requestId`），三个页面统一传入 `mergeAgtDocumentNo(issueRes, finalRes)` 的结果。

2. **查询接口失败导致整条链 reject** —— `apis/admin.js` `issueAgtInvoiceThenQueryEstado` 中 `obterAgtEstado` 抛错时 promise 直接 reject，开票返回里已拿到的票号**全部丢失**，页面只能提示"开票失败"。
   → 查询失败时改为返回 `finalRes: issueRes`（带 `query_failed: true`），不再让票号丢失。

3. **失败分支没有打印出口** —— `user-total-info` / `user-water-info` 原先只弹 Toast，`user-parenType-info` 只有本地号兜底。
   → 三个页面统一：只要 `documentNo` 存在，失败弹窗（`showCancel: true`，取消按钮 = `printAnywayBtn`「仍打印」）都提供"用已登记发票号打印"的出口。语言键新增 `otherInvoices.agtFailPrintAnyway`。

> 实测（以 `tr_issue_agt_invoice` 返回 `validation_status: null` + `document_no: "FT FT7826510017N/27"` 为例）：`tr_obter_agt_estado` 无论返回 V / I / 状态为空 / 请求失败，修复后**都能打印小票** —— V 直接打印，其余走「仍打印」弹窗确认。

---

## 八、冲红 NC 链路

### 8.1 唯一实现位置：`pages/financial-manager/bill-payment/index.js`

```
clickDelete(item)
  ├─ item.cancel_receipt_number → 简化确认弹窗
  └─ 否则 → 弹出取消原因选择（Erro de lançamento / Duplicação / Devolução do pagamento / Outro motivo justificado）
        → onConfirmType1Select → runDeletePayLogWithAgtGate(item, index, {comment})
```

### 8.2 门禁决策（`utils/util.js:312-332` `resolveAgtPayLogDeleteGate`）

```
obterAgtEstado(user_pay_log_id, item, defaultType='FT')   ← 查法由 utils/util.js 裁决（见 §8.5）
  → resolveAgtPayLogDeleteGate(item, estadoRes)
      ├─ 'delete_ok'      已冲红完成（business_status==6 / credit_note_ok / nc_ok）→ 直接删
      ├─ 'forbid_issuing' business_status==4（开票中）或 pending → 拒绝，提示先查 AGT 状态
      └─ 'need_nc'        business_status==2 / 本地 invoice_status==2 / 有票号 / agtValid
            → issueAgtCreditNote({user_pay_log_id, reason, poll:1, poll_times:5, poll_interval:3})
              → extractNcDocumentNo(ncRes)      ← 取出 NC 单号（原先整个响应被丢弃）
              → pollObterUntilRedInk(5 次 × 3s, ncQuery=true → user_pay_log_id + document_type='NC')
                  → isAgtPayLogRedInkDone → {done:true} → 继续删除
                  → 轮询 5 次仍未确认 / 查询接口失败 → {done:false, ncDocNo}
                      → 弹窗「冲红已提交，AGT 状态未确认。是否仍继续删除该记录？」
                        → 确认 → 继续删除；取消 → 记录保留，可稍后重试
              → 冲红提交失败（如 AGT「校验无效」）→ {done:false, ncFailed:true, error}
                  → 弹窗「AGT 校验无效，冲红未能完成。是否仍删除本地记录？」
                    → 确认（按钮「仍删除」）→ 继续走本地删除；取消 → 记录保留
  → delAllUserPayLog({user_pay_log_id, del_data_time})
```

> **2026-12-04 调整**：门禁查询（第一次 `obterAgtEstado`）失败时**不再直接堵死删除**，改为**降级为「仅按本地缴费记录状态判定」**（`estadoRes` 传 `null`，`resolveAgtPayLogDeleteGate` 退回读 `item.agt_business_status` / `invoice_status` / `bill_invoice_code` / `agt_document_no`）：
> - 本地已开票 → 仍走冲红（`need_nc`）→ 冲红本身失败/未确认有弹窗出口；
> - 本地 `agt_business_status==4`（开票中）→ **仍然拒绝删除**（`forbid_issuing`）；
> - 本地无票 → 直接删，结束时提示「已删除，但未能查询 AGT 状态（按本地记录状态处理）」。
>
> 原因：原「门禁查询失败 = 拒绝删除」与 §8.5 的查法缺陷叠加后，缴费记录**必然删不掉**；且本地记录本身就是服务端数据（开票成功后后端会回写 `bill_invoice_code` / `agt_document_no` / `invoice_status`），作为降级依据可靠。
> 语言键：`agtDeleteNcQueryFail` → 改为 **`agtDeleteNcQueryDegraded`**（语义由「失败阻断」变为「降级提示」）。

### 8.3 冲红状态判定（`utils/util.js:300-306`）

```js
business_status === 6
|| data.credit_note_ok === true
|| data.nc_ok === true
|| item.agt_business_status === 6 || item.agt_invoice_status === 6
```

> ⚠️ 全部依赖后端返回 `agt_business_status` / `credit_note_ok` / `nc_ok`。若后端不返回，前端恒判"未冲红"。
> **2026-12-03 已缓解**：原先此处直接 `reject「冲红未完成，无法删除」` → 记录**永远删不掉**（P1-5）。现在改为返回 `{done:false, ncDocNo}`，由上层弹窗让用户决定是否继续删除，**不再永久阻塞**。

### 8.3.1 冲红链路的"拿到单号就不拦死"改造（2026-12-03）

与开票链路（§7.3）同一套思路，冲红场景对应的"票号"是 **NC 单号**：

| 改动 | 位置 | 作用 |
|------|------|------|
| 接住 `issueAgtCreditNote` 的响应 | `bill-payment/index.js` `issueNcForPayLog()` | 原先 `.then(() => ...)` 把响应整个丢弃，NC 单号无从取得 |
| `extractNcDocumentNo(ncRes)` | 同上（新增方法） | 从 `document_no` / `submission.document_no` / `business.document_no` / `cancel_invoice_number` 提取 NC 单号 |
| 轮询不再硬性 reject | `pollObterUntilRedInk()` | 返回 `{done, estadoRes, ncDocNo, queryFailed}`；查询接口失败也走同一出口 |
| **冲红提交失败不再卡死** | `issueNcForPayLog()` 的 `.catch` | AGT 返回「**校验无效**」等错误时不再整链 reject，改为 `{done:false, ncFailed:true, error}` |
| 状态未确认 / 提交失败时询问用户 | `confirmNcUnconfirmed()`（新增） | 两种情形分别弹窗（见下表），确认即继续走本地删除接口 |
| 门禁查询失败单独提示 | `runDeletePayLogWithAgtGate()` | 区分「查询失败」与「冲红失败」，提示更准确（**2026-12-04 改为降级判定，见 §8.5**） |

冲红未完成时的两种弹窗：

| 情形 | 标题 | 内容 | 确认按钮 |
|------|------|------|----------|
| 冲红已提交、状态未确认 | 冲红状态未确认 | 冲红已提交，AGT 状态未确认。是否仍继续删除该记录？（带 NC 单号） | 确认 |
| 冲红提交失败（校验无效） | **AGT 校验无效** | AGT 校验无效，冲红未能完成。是否仍删除本地记录？（带后端 desc） | **仍删除** |

语言键新增：`agtDeleteNcUnconfirmedTitle` / `agtDeleteNcUnconfirmed` / `agtDeleteNcUnconfirmedKeep` / `agtDeleteNcInvalidTitle` / `agtDeleteNcInvalid` / `agtDeleteNcStillDelete` / `agtDeleteNcQueryDegraded`（原 `agtDeleteNcQueryFail`，2026-12-04 语义改为「降级提示」）。

> 仍保留的拦截：`resolveAgtPayLogDeleteGate` 返回 `forbid_issuing`（AGT `business_status==4` 开票中）时**依然拒绝删除** —— 票还没开完，删掉会留下未冲红的票。
> 门禁查询失败的处理**已于 2026-12-04 调整**为「降级按本地记录状态判定」，不再无出口地堵死删除 —— 详见 §8.5。

### 8.4 覆盖缺口

| 单据类型 | 冲红入口 | 说明 |
|----------|----------|------|
| 抄表缴费记录（`user_pay_log`） | ✅ `bill-payment` 完整链路 | |
| 其他收费单（`demand_note`） | ❌ 无 | `apis/admin.js:201` 注释写了 `source_type=user_pay_demand_note` 用法，但前端无任何调用 |
| 形式发票（type=2） | ❌ 无 | 无 `invoice_status`/`cancel_*` 字段 |
| 催缴单删除（`fb_del_user_payment`） | ❌ 无门禁 | `business-hall/index:291-297` 直接删，不查 AGT、不发 NC |

### 8.5 `tr_obter_agt_estado` 查法契约与「删除 400」根因（2026-12-04）

#### 8.5.1 现象

在 `pages/financial-manager/bill-payment/index` 点删除图标，抓包看到：

```
POST /api/wx/tr/tr_obter_agt_estado
{ "poll": 0, "poll_times": 0, "poll_interval": 0,
  "user_pay_log_id": 186046, "document_type": "FT" }

← 400 { "code": 400, "data": { "submission_id": null, "document_no": null, "document_type": null },
       "desc": "request_id 不能为空（也可传 submission_id, 或 user_pay_log_id + document_type=NC）" }
```

**这个请求不是冲红接口**（冲红是 `POST /api/wx/tr/tr_issue_agt_credit_note`，只传 `user_pay_log_id` + `reason`），而是**冲红之前的删除门禁查询** `bill-payment/index.js:346`。

#### 8.5.2 根因链

| 环节 | 位置 | 问题 |
|------|------|------|
| ① 门禁查询按缴费记录查 | `bill-payment/index.js:346-349` | `obterAgtEstado({ user_pay_log_id: item.id, item, defaultType: 'FT' })` |
| ② 票种被推断成 `FT` | `utils/util.js` `resolveAgtObterDocumentType` | 优先取 `item.agt_document_type \|\| item.document_type`（`item` 为空时落到 `defaultType:'FT'`） |
| ③ 组合非法 | — | 后端只接受 `request_id` / `submission_id` / **`user_pay_log_id + document_type=NC`**，**不接受 `user_pay_log_id + FT`** → 400 |
| ④ 400 被当成查询失败 | `bill-payment/index.js:350-354`（旧） | `.catch` 直接 `throw { desc: agtDeleteNcQueryFail }` → 整链 reject → **删除被完全堵死，且冲红接口根本没被调用** |

> 即：用户看到的「参数传 FT」是**删除门禁**的票种推断问题，不是冲红请求本身的问题；冲红提交与冲红状态轮询（`document_type:'NC'`）一直是对的。

#### 8.5.3 修复：查法统一由 `utils/util.js` 裁决

`normalizeObterAgtEstadoParams()`（`utils/util.js:441-506`）改为**只输出后端认可的组合**，优先级 `request_id` → `submission_id` → `user_pay_log_id + document_type='NC'`：

| 查法 | 触发条件 | 请求体 |
|------|----------|--------|
| `request_id` | 调用方显式传了 `request_id`，或缴费记录带 `agt_request_id` / `request_id` / `agt_requestId` | `{ request_id, document_type: <原票种> }` |
| `submission_id` | 调用方传了 `submission_id`，或缴费记录带 `submission_id` / `agt_submission_id` | `{ submission_id, document_type: <原票种> }` |
| `pay_log_nc` | 只剩 `user_pay_log_id` | `{ user_pay_log_id, document_type: 'NC' }` |

新增 `data.ncQuery: true` 开关：**强制**走 NC 查法（冲红状态轮询用），避免以后误用缴费记录的票号。
新增导出 `resolveAgtObterLookupForm(data)` → `'request_id' \| 'submission_id' \| 'pay_log_nc' \| 'none'`，供页面判断「这次查到的到底是不是本票种的状态」。

各调用点修复后的实际请求体：

| 调用点 | 位置 | 修复后查法 |
|--------|------|-----------|
| 删除门禁查询 | `bill-payment/index.js:346` | 有 `agt_request_id` → `request_id`；否则 `user_pay_log_id + NC` |
| 冲红状态轮询 | `bill-payment/index.js:234-238` | `ncQuery:true` → `user_pay_log_id + NC`（行为不变） |
| 开票后轮询 | `apis/admin.js:284-287` | `request_id`（行为不变） |
| 营业厅查 AGT 状态 | `business-hall/user-pay-info/index.js:399` | 有 `request_id` → `request_id`；否则 `user_pay_log_id + NC` |
| 恢复开票（先查后开） | `user-water-info/index.js:588-597` | 有 `request_id` → `request_id`；否则 `user_pay_log_id + NC` |

> **新增护栏**：`user-pay-info` 用 `resolveAgtObterLookupForm` 判断 —— 若本次是 `pay_log_nc` 口径（拿到的是冲红/该缴费记录当前单据状态，未必是 FT/RG 发票本身），**不再断言「AGT 已通过 / 未通过」**，改显示 `agtStatusUnavailable`「AGT状态不可查」，避免把 NC 口径的结果误报成发票校验结论。

#### 8.5.4 自测结果

用 `vm.SourceTextModule` 加载 `utils/util.js` 后对 8 个调用场景做参数拼装断言（全部通过）：

| 用例 | 期望请求体 | 结果 |
|------|-----------|------|
| 门禁（记录无 request_id） | `{user_pay_log_id, document_type:'NC'}` | ✅ |
| 门禁（记录带 request_id） | `{request_id, document_type:'FT'}` | ✅ |
| 冲红状态轮询 | `{user_pay_log_id, document_type:'NC'}` | ✅ |
| 开票后按 request_id 轮询 | `{request_id, document_type:'FT'}` | ✅ |
| 营业厅查状态（RG，无 request_id） | `{user_pay_log_id, document_type:'NC'}` | ✅ |
| 恢复开票（只有缴费记录 ID） | `{user_pay_log_id, document_type:'NC'}` | ✅ |
| 恢复开票（有 request_id） | `{request_id, document_type:'FT'}` | ✅ |
| 营业厅查状态（带 request_id） | `{request_id, document_type:'FT'}` | ✅ |

契约断言：对 `FT/FR/RG/FA` 四种票种逐一构造「只有 `user_pay_log_id`」的入参，**均未再出现 `user_pay_log_id + 非 NC`**。

#### 8.5.5 残留风险（需与后端确认）

| 项 | 说明 |
|----|------|
| `pay_log_nc` 口径的语义 | 后端未说明 `user_pay_log_id + NC` 返回的是「该缴费记录的当前 AGT 单据状态」还是「纯 NC 状态」。前端已做**保守处理**（不据此断言票种校验结论），但删除门禁仍以该结果 + 本地字段共同判定 |
| 缴费记录是否带 `agt_request_id` | 若 `jc_user_pay_log` 不返回 AGT 请求号，则所有按缴费记录的查询都会落到 `pay_log_nc` 口径。**建议后端在缴费记录里回写 `agt_request_id` / `agt_document_no` / `agt_business_status`**，前端才能做精确查询 |
| `document_type=FT` 查询发票状态 | 后端当前不支持按缴费记录 + 票种查发票，若业务需要「查这张缴费记录的 FT 状态」，需后端放开该组合 |

---

## 九、形式发票 PF（Proforma）链路

> **票种定位（2026-12-03 业务确认）**：形式发票编号为 **PF**，**不走 AGT**，是纯本地单据。代码中用 `proforma_number` + `Factura-proforma` 承载，不占任何 AGT documentType。

### 9.1 创建

**入口 A：首页快捷入口** → `lang/zh.js:213-219`（auth=`L` 查表员）
```
/pages/query-water/other-invoices/index?title_active=3
```

**入口 B：其他收费 Tab「报价」** → `other-invoices/index.js:528-530`
```js
if (title_active == 3 && !is_zhuanhuan) p.type = 2   // 形式发票
createPayDemandNote({wm_id, price_list_id, total_money, date_time, type: 2})
  → 响应 res.data.data.proforma_number   // PF 编号
```

### 9.2 打印

`other-invoices.getPrint()` → 本地蓝牙小票，标题 `Factura-proforma`（`index.js:607-610`），票号行：

```js
${proforma_number ? `${otherInvoices.proformaNoLabel}: ${proforma_number}` : ''}
// → "Pro-forma N°: {PF编号}"   ← 2026-12-03 已由"收据号/Recibo N°"改正
```

`user-parenType-info.getPrint()`（补打形式发票）同上，票号行已同步改用 `otherInvoices.proformaNoLabel`。

> 语言包新增 `otherInvoices.proformaNoLabel`（zh/en 均为 `Pro-forma N°`）。两处均改为**仅在有编号时输出该行**，避免空标签行。

### 9.3 一键转正式缴费单

`other-invoices.clickconversion()`（`index.js:799-846`）：
```
trUpPayDemandMote({type: 1, demand_note_id: item.id})
  → 成功后 demandNoteList[index].type = 1
  → getPrint() 本地打印（标题走 title_active==1 分支，非 proForm_title）
  → ❌ 不调 AGT
```

### 9.4 形式发票的两个结构性问题

1. **强制已付**：`user-parenType-info/index.js:135-137`
   ```js
   if (itemInfo.type == 2) { itemInfo.pay_status = 1 }
   ```
   形式发票在业务上未收款，却被标记为已付 → `pay_status` 语义失真。

2. **无法删除**：`other-invoices.clickDeleteDemandNote()`（`index.js:756-760`）
   ```js
   if (item.pay_status !== 0) return    // 形式发票 pay_status 被置 1 → 永远进不来
   ```
   → 形式发票创建后**永久不可删**，且无冲红/作废路径。

> 形式发票不占 AGT documentType，无 `invoice_status`/`receipt_status`/`cancel_*`，因此**不参与 AGT 冲红与对账** —— 这与其"不走 AGT"的定位一致。

### 9.5 关于 "PF" 这个代码

全项目检索：**没有任何地方使用 `PF` 作为票种代码**。PF 是**后端返回的编号前缀**（`proforma_number` 的值形如 `PF...`），前端只负责透传与打印。

**结论**：形式发票 = PF 编号的**纯本地单据**，不调 `tr_issue_agt_invoice`，因此在 `apis/agt.js:44` 的 AGT 票种清单中找不到对应项 —— 这是**预期行为**，不是缺陷。

---

## 十、AGT 集成层详解

> ⚠️ **临时测试开关（2026-12-03）**：`utils/util.js` 新增 `AGT_FT_SKIP` 与 `isAgtFtSkipped(payDocType)`。置 `true` 时 **FT 流程完全不走 AGT 接口**（不调 `tr_issue_agt_invoice` / `tr_obter_agt_estado`），收款照常，开票后直接本地打印；FR / RG / FA / NC 不受影响。影响三个入口：`user-parenType-info`、`user-water-info`、`user-total-info`。**当前状态：`AGT_FT_SKIP = false`（已恢复正常 AGT 流程）** —— 再次测试时把它改回 `true` 即可，单点切换。各入口的本地票号来源见 §10.9。

### 10.1 接口清单

| 接口 | 路径 | 用途 |
|------|------|------|
| 开票 | `tr_issue_agt_invoice` | `document_type` + `source_type` + `source_id` |
| 查状态 | `tr_obter_agt_estado` | 只认 `request_id` / `submission_id` / `user_pay_log_id + document_type='NC'`（**不支持 `user_pay_log_id + FT`**，见 §8.5） |
| 冲红 | `tr_issue_agt_credit_note` | `user_pay_log_id` + `reason` |
| 原始 | `sifphml.minfin.gov.ao/sigt/fe/v1/*` | `apis/agt.js` —— **应从前端移除**，见 P0-2 |

### 10.2 统一封装（`apis/admin.js`）

```js
issueAgtInvoice(data)                       // 强制 schema_version/schemaVersion = '2.0'，timeout 60s
issueAgtInvoiceThenQueryEstado(data, opts)   // 开票 poll:0 → 前端轮询 obter
obterAgtEstado(data)                        // poll:0，交由页面轮询
issueAgtCreditNote(data)                    // 冲红
```

`issueAgtInvoiceThenQueryEstado` 默认参数（`apis/admin.js:231-233`）：间隔 **30s**、最多 **3 次**。

> ⚠️ `obterAgtEstado(data)` **不要在页面里自行拼 `document_type`** —— 请求体统一由 `utils/util.js` 的 `normalizeObterAgtEstadoParams()` 裁决（`request_id` → `submission_id` → `user_pay_log_id + NC`），避免发出后端不接受的 `user_pay_log_id + FT` 组合（§8.5）。

### 10.3 三态判定（`utils/util.js`）

| 函数 | 行号 | 语义 |
|------|------|------|
| `isAgtValidationPassed` | 246 | `invoice_ok===true` 或 `validation_status/documentStatus==='V'`；显式 `I` / `success:false` / `error` / `rate_limited` 均判失败 |
| `isAgtValidationPending` | 219 | 已提交但校验未返回（429 限流、无校验状态、`next_step` 提示重查） |
| `getAgtDocStatuses` | 189 | 解析 `validation_status` + `status_result.documentStatusList[0].documentStatus` |
| `getAgtValidationErrors` | 146 | 收集 `errorList` / `requestErrorList` / `error_list`，兼容 `agt_response_status` 字符串 JSON |
| `isAgtRegistarUnauthorized` | 135 | 识别 AGT 401 Unauthorized（环境/账号/JWS 不匹配） |

### 10.4 document_type 推断（`utils/util.js:379-433`）

优先级：
1. `payDocType` ∈ {RC, RG} → `RG`
2. 显式 `document_type`（须匹配 `/^(FT|FR|FA|RG|NC)$/i`）
3. `agt_document_type` / `payDocType`
4. `item.agt_document_type` / `item.document_type`
5. 从票号前缀推断（`FR `/`FR/`/`FR-` → FR，`FT ` → FT，`RG ` → RG）
6. 双状态已完成且无独立票号 → `FR`
7. 兜底 `FT`

> 上述推断只用于「有 `request_id` / `submission_id` 时的附带票种」；按缴费记录查（只剩 `user_pay_log_id`）时票种强制为 `NC`（§8.5）。

### 10.5 幂等与重试

| 场景 | 机制 |
|------|------|
| 开票失败但已有 `request_id`/票号 | `persistAgtIssueMeta` 持久化 → `agt_invoice_retryable=true` → 下次先 `obterEstado` 再决定是否重开 |
| 已开票重复点击 | `invoiceIssued` → 直接重打，不重复开票 |
| 已收款但未开票 | `invoiceRetryOnly` 分支 → 只跑 AGT，不重复收款（`user-water-info:798-816`） |
| 批量开票 | 串行执行，逐条统计（无重试、无并发上限） |

### 10.6 schema_version

`apis/admin.js:146-150` 强制 `schema_version` 与 `schemaVersion` 双写 `'2.0'`。AGT 2026 起要求 2.x，1.x 会返回 `E99 — A versão 1.2 do schema já não é suportada`（`apis/agt.js:26` 注释亦记录）。

### 10.7 buyer NIF（customer_tax_id）取值

**统一实现（2026-12-03）**：

| 层 | 文件 | 职责 |
|----|------|------|
| 纯函数 | `utils/util.js` → `resolveAgtCustomerTaxId(meter, explicitTaxId)` | 解析：显式入参 → `meter.nif` / `meter.user_card` / `meter.tax_id` → `AGT_DEFAULT_CUSTOMER_TAX_ID`（`'999999999'`） |
| 异步封装 | `utils/agtCustomerTaxId.js` → `fetchAgtCustomerTaxId({wm_no, meter, explicitTaxId})` | 本地 meter 取不到时，按 `wm_no` 调 `fb_user_info` 取 `water_meter.user_card`；失败则回落 `999999999` |

**优先级**：显式入参 > 水表 NIF > `999999999` 占位。

> 项目内水表的 NIF 字段统一为 **`user_card`**（各页小票 "NIF:" 行取的就是它），不存在独立的 `nif` 字段。

**各开票点的 meter 来源**：

| 开票点 | 票种 | meter 来源 | 是否需额外请求 |
|--------|------|-----------|--------------|
| `user-water-info` | FT / FR | `form.meter` / `form.water_meter` / `form`（`userInfoDetails` 构造的表单平铺了 `user_card`） | 否 |
| `user-parenType-info` | FR / RG / FT | `itemInfo.water_meter`（demand_note 关联水表） | 否 |
| `user-total-info` | FT / FR | 本地无 meter → 按 `wm_no` 拉 `fb_user_info` | 是 |
| `business-hall/user-pay-info` | FT | `item.water_meter` / `item.meter`，否则按 `wm_no` 拉取 | 视数据而定 |
| `adiantamento-water` | FA | `data.userBluetoolthInfoData.water_meter`（onLoad 已拉取并缓存） | 否 |

### 10.8 打印与 AGT 的耦合

`utils/print.js:174` `maybeAppendAgtInvoiceQr(infoBytes, ctx)`：从 `agt_document_no` / `bill_invoice_code` / `invoice_code` 中取票号，追加 AGT 校验二维码（`utils/escposQr.js`）。**仅在 `print_type==='invoiceInfo'` 或有 AGT 票号时追加**。

**小票粗体约定（2026-12-03 修正）**：粗体由 ESC/POS 指令控制 —— `utils/bluetoolth.js` `printCommand.ct = [27,33,31]`（粗体 + 倍宽倍高）、`ct_zc = [27,33,0]`（恢复正常）。**除公司名标题外，小票正文一律正常字号**：

| 单据 | 保留加粗 | 已改为正常字号 |
|------|----------|----------------|
| 催缴单（`print-info` / `business-hall/index` / `userInfoDetails` / `user-water-info`） | `EPASKS-E.P.`（公司名）、`ANULADO`（作废标记） | `Comsumidor:`、`TOTAL A PAGAR`、`Saldo`、`limite de pagamento`、`Water manager`、`Processado por programaválido …`、日期 |
| 收据（`user-parenType-info` / `user-total-info` / `user-pay-info` / `userInfoDetails`） | `EPASKS-E.P.`、`TOTAL: … KZ`（收款金额行） | 页脚 `Water manager` / `Processado por …` / `Este documento nao serve de fatura` / `IVA Regime Simplificado` / `Utilizador` / `*Obrigado e volte sempre!*` |
| 形式发票（`other-invoices` / `user-parenType-info`） | `EPASKS-E.P.`、`Factura-proforma` | 票号行、页脚 |

> 催缴单页脚原先被包在 `ct` 块里，打出来又粗又大。改法：`printInfo_valores` 只留 `Saldo`，新增 `printInfo_footer` 在 `ct_zc` 之后打印（`print-info` 两个打印分支同步）；`userInfoDetails` / `user-water-info` 则把 `Water manager` 并入正常字号的 `printInfo_time`。

### 10.9 打印票号来源与本地兜底

小票票号有两套体系：

- **AGT 票号**：`agt_document_no` / `bill_invoice_code`，**只**来自 `tr_issue_agt_invoice` 返回的 `document_no`；
- **本地单号**：来自业务表（`fb_user_payment` 的 `invoice_code`、`fb_add_user_pay_log_number` 的 `invoice_number`/`receipt_number`、`fb_wm_reading` 的 `order_no`、`tr_create_pay_demand_note` 的 `proforma_number`），**与 AGT 无关**。

各页打印时的取号顺序：

| 页面 | 取号顺序 | 票号标签 |
|------|----------|----------|
| `user-water-info` | AGT `document_no` → `form.agt_document_no`/`bill_invoice_code` → 水表 `user_payment[0].order_no` | 有 AGT 号才用 `Factura`/`Factura/Recibo`，否则回落 `Nota de cobrança` |
| `user-total-info` | `agt_document_no` → `invoice_code`（`fb_user_info` 返回） | `Factura` / `Factura/Recibo` |
| `business-hall/user-pay-info` | `item.invoice_number`/`receipt_number` → `fb_add_user_pay_log_number`（type 1 收据 / 2 发票） | 发票：`Factura/Recibo N° {invoice_code}`；收据：`Recibo N° {invoice_code}` |
| `adiantamento-water` | AGT `document_no` → `ctx.order_no` | `Factura Automatica` |
| `user-parenType-info` | AGT `document_no` → 收款响应单号 → 收费单单号 → 收费单 `id` | AGT 号：`RG` 用 `Recibo N°`、其余用 `Factura N°`；本地号：`RG` 用 `Recibo N°`、FT/FR 用 `本地单号`/`N° local` |
| `user-total-info`（FT 跳过 AGT 时） | 本地 `fb_add_user_pay_log_number`（type 2）的 `invoice_number` | 发票：`Factura N°`（`invoiceInfo_invoice_code`）；收据：`Recibo N° {invoice_code}` |
| `userInfoDetails` | `selectPrintInfo.invoice_code`（缴费记录） | 催缴单：`Nota de cobrança N° {order_no}`；收据：`Recibo N° {invoice_code}` |

**2026-12-04 取消「Ref. Recibo」行，改为在原位置打印订单号**：原 10 处「`Ref. Recibo: {号码}`」独立成行（`userInfoDetails` ×2、`user-total-info` ×2、`business-hall/user-pay-info` ×6，含借项通知单 NOTA DE DÉBITO ×2）已全部移除；**同一行位置改为打印订单号 `N° Ordem: {order_no}`**（7 个打印位，覆盖原全部 10 条分支）。**取号调用 `fb_add_user_pay_log_number` 保留** —— 它同时负责把记录标记为「收据/发票已开具」，跳过会导致状态永远停留在未开具、可无限重复打印。

新增 `utils/util.js` → `resolvePrintOrderNo(...sources)`：按传入顺序从对象 / 数组里取第一个非空 `order_no`（兼容 `orderNo` / `order_number`，过滤 `null` / `undefined` / 空白）。

各打印位的订单号来源：

| 打印位 | 位置 | 订单号来源（按优先级） |
|--------|------|------------------------|
| 收据小票 | `userInfoDetails/index.js:576` | `that.data.infoData`（缴费单列表）→ `selectPrintInfo`（缴费记录） |
| 发票小票 | `user-total-info/index.js:911` | `that.data.print_order_no`（在 `getUserBluetoolthInfoData` 里由 `user_payment_info` → `user_payment` 解析后写入页面数据） |
| 收据小票 | `user-total-info/index.js:937` | 同上 |
| 收据小票 | `user-pay-info/index.js:675` | `that.data.infoData`（缴费单列表）→ `that.data.item`（缴费记录） |
| 发票小票 | `user-pay-info/index.js:722` | 同上 |
| 借项通知单（NOTA DE DÉBITO） | `user-pay-info/index.js:1113,1151` | `that.data.infoData` → `datainfo`（= `this.data.item`） |

> 取不到订单号时该行留空（小票其余内容与单据号不受影响），不会出现 `N° Ordem:` 空值。

移除后各类小票仍然保有单据号（不存在「无号小票」）：

| 小票 | 保留的单据号 | 位置 |
|------|--------------|------|
| 收据小票（`userInfoDetails`） | `Recibo N°: {invoice_code}` + `N° Ordem: {order_no}` | `userInfoDetails/index.js:464,576` |
| 收据小票（`user-total-info`） | `Recibo N°: {invoice_code}` + `N° Ordem: {order_no}` | `user-total-info/index.js:1104,937` |
| 收据小票（`user-pay-info`） | `Recibo N° {invoice_code}` + `N° Ordem: {order_no}` | `user-pay-info/index.js:875,675` |
| 发票小票（`user-total-info`） | `${facturaTitle} N°: {printInvoiceNo}` + `N° Ordem: {order_no}` | `user-total-info/index.js:1065-1067,911` |
| 发票小票（`user-pay-info`） | `Factura/Recibo N° {invoice_code}` + `N° Ordem: {order_no}` | `user-pay-info/index.js:924-926,722` |
| 借项通知单（NOTA DE DÉBITO） | `NOTA DE DÉBITO Nº: {invoice_code}` + `N° Ordem: {order_no}` | `user-pay-info/index.js` `cancelFatura_N` / `cancelReceipt_N` |

#### 订单号（`order_no`）字段核查结论

**有**，且是现成字段，无需后端新增：

| 记录 | 来源接口 | 字段路径 | 代码证据 |
|------|----------|----------|----------|
| **催缴单** `user_payment` | `fb_user_info` | `user_payment[i].order_no` | 4 处小票打印**实际读取并打印**：`userInfoDetails/index.js:367`（`Nota de cobrança N°: {order_no}`）、`query-water/pay/print-info/index.js:457`、`business-hall/index/index.js:474`、`user-water-info/index.js:985` |
| **缴费记录** `user_pay_log` | `jc_user_pay_log` / `jc_del_user_pay_log` / `fb_user_pay_item` | `order_no` | 列表主键用法：`financial-manager/bill-payment/index.wxml:21,54`、`financial-manager/search-account/index.wxml:22,56,90`、`business-hall/index/index.wxml:24`（均 `wx:key="order_no"`）；详情页 `business-hall/user-pay-info/index.wxml:8-11` 原有「订单号：{{infoData.order_no}}」（该行已被注释） |
| 抄表/收款确认响应 | `fb_wm_reading`、收款接口 | `res.data.data.order_no` | `query-water/pay/confirm-info/index.js:157`、`query-water/adiantamento-water/index.js:154` |

> 「其他收费单」`pay_demand_note`（`other-invoices` 页）**没有** `order_no`，其单号是 `proforma_number`（见 §10.9 本地单号一行）。

**2026-12-03 修复（P1-15）**：`user-parenType-info` 原先只取 `that.data.agt_document_no`，未接 AGT 时 `docLine` 恒为空串 → **小票完全没有票号行**；且该页 type=1 的所有打印路径都经 `issueAgtInvoiceThenPrint()`，AGT 不可用时**一张小票都打不出来**。本次补齐：

- `utils/util.js` → `resolveLocalDocNo(source, explicit, fields)`：按 `invoice_number` → `receipt_number` → `local_invoice_code` → `invoice_code` → `order_no` → `doc_number` → `bill_code` 取第一个非空值；
- `pages/user-parenType-info/index.js` → `resolveLocalDocNoValue()`（收款响应号 > 收费单自带号 > 收费单 `id`）、`resolvePrintDocLine()`（标签决策 + AGT 系列号前缀识别）、`buildLocalPrintHint()`；
- 收款成功后（`tr_pay_demand_note` 响应）捕获本地单号写入 `local_doc_no`；
- AGT 开票失败弹窗改为 `showCancel: true`，取消按钮（`printAnywayBtn` = `仍打印`/`Sim`）可**用本地单号继续打印小票**，提示文案带出本地单号；
- 语言包新增 `otherInvoices.localDocNoLabel`（zh `本地单号` / pt `N° local`）、`otherInvoices.agtFailPrintLocal`。

> 注：本地兜底号**不会**被当成 AGT 号去拼标签（`resolvePrintDocLine` 只在 `agt_document_no` 存在或号码形如 `FT/FR/RG/FA …` 时才用 `Factura N°`）。二维码侧（`utils/print.js:152-171`）只认 `agt_document_no`/`bill_invoice_code`/`invoice_code` —— 若收费单的 `invoice_code` 存的本来就是 AGT 票号，仍会附带校验二维码（与 `user-water-info` 行为一致）；若它只是本地号，则二维码指向的 AGT 查询链接查不到，属可接受降级。

---

## 十一、入口与页面—接口对照表

### 11.1 首页入口

#### 快捷操作（`lang/zh.js:191-220` → `index.quickActionList`）

| 按钮 | auth | 路由 | 实际落地 | 评价 |
|------|------|------|----------|------|
| 发票 | R | `/pages/business-hall/index` | 营业厅缴费记录列表 | ⚠️ 不是批量开票页 |
| 发票/收据 | R | `/pages/business-hall/index` | **与「发票」完全相同** | ❌ 见 P1-2 |
| 收据 | R | `/pages/financial-manager/bill-payment` | 催缴记录 + 删除记录 | ⚠️ 语义不符（P1-10）；与 func「缴费记录」同页不同名 |
| 形式发票 | L | `/pages/query-water/other-invoices?title_active=3` | 形式发票创建页 | ✅ |

#### 功能列表（`lang/zh.js:647-733` → `index.func.list`）

| 按钮 | auth | 路由 |
|------|------|------|
| 查表缴费 | L | `/pages/query-water/pay/collect-info` |
| 缴费和收据 | R | `/pages/business-hall/index` |
| 其他收费 | R | `/pages/query-water/other-invoices` |
| 设备维护 | LC | `/pages/maintenance/equipment` |
| 收费记录 | L | `/pages/query-water/today-summary` |
| 对账 | CF | `/pages/financial-manager/search-account` |
| 缴费记录 | GC | `/pages/financial-manager/bill-payment` |
| 用户状态 | L | `/pages/query-water/account-status` |
| 新增用户 | L | `/pages/query-water/add-account` |

> 旧的 `docType=FR` / `docType=FA` 参数已不存在；`other-invoices.onLoad` 只读 `title_active`，**不读 `docType`**。
> `quick-factura` 已删除；首页「发票」「发票/收据」均指向 `business-hall/index`。

### 11.2 页面—接口—AGT 对照

| 页面 | 主要接口 | AGT 票种 | 打印 |
|------|----------|----------|------|
| `user-water-info` | `tr_issue_agt_invoice` / `fb_user_payment` / `tr_obter_agt_estado` | FT / FR | 开票后打印 + QR |
| `user-parenType-info` | `tr_pay_demand_note` / `tr_issue_agt_invoice` | FR / RG / FT | 收款后打印 |
| `user-total-info` | `fb_user_payment` / `tr_issue_agt_invoice` | FT / FR | 本地收据 or AGT 票 |
| `business-hall/user-pay-info` | `tr_issue_agt_invoice` / `tr_obter_agt_estado` | FT（重提） | 补打发票/收据 |
| `financial-manager/bill-payment` | `tr_obter_agt_estado` / `tr_issue_agt_credit_note` / `jc_del_user_pay_log` | NC（冲红） | — |
| `query-water/other-invoices` | `tr_create_pay_demand_note` / `tr_up_pay_demand_note` | ❌ | 本地 Factura-proforma |
| `query-water/pay/print-info` | `fb_bill_receipt` | ❌（开 FT 已删除） | 催缴单（Nota de cobrança） |
| `query-water/adiantamento-water` | `fb_bill_receipt` / `tr_issue_agt_invoice` | **FA**（预付款发票） | Factura Automatica + QR |

### 11.3 后端接口速查

| 接口 | 前端封装 |
|------|----------|
| `tr_issue_agt_invoice` | `apis/admin.js` → `issueAgtInvoice` |
| `tr_obter_agt_estado` | `apis/admin.js` → `obterAgtEstado` |
| `tr_issue_agt_credit_note` | `apis/admin.js` → `issueAgtCreditNote` |
| `tr_create_pay_demand_note` | `apis/admin.js` → `createPayDemandNote` |
| `tr_up_pay_demand_note` | `apis/admin.js` → `trUpPayDemandMote` |
| `tr_get_demand_note_list` | `apis/admin.js` → `getDemandNoteList` |
| `tr_bill_list` | `apis/business-hall.js` → `getBusinessHallList` |
| `tr_bill_receipt` | `apis/business-hall.js` → `handleBusinessHallBillReceipt` |
| `tr_pay_bill` | `apis/business-hall.js` → `handleBusinessHallPayBill` |
| `fb_user_payment` | `apis/water.js` → `new_payWater` |
| `fb_pay_bill` | `apis/water.js` → `payWater` |
| `fb_bill_receipt` | `apis/water.js` → `printWater` |
| `fb_up_print_invoice_status` | `apis/water.js` → `setInvoiceStatus` |
| `fb_up_print_receipt_status` | `apis/water.js` → `setReceiptStatus` |
| `jc_user_pay_log` | `apis/financial-manager.js` → `getAllUserPayLog` |
| `jc_del_user_pay_log` | `apis/financial-manager.js` → `delAllUserPayLog` |

---

## 十二、问题清单（P0/P1/P2）

### P0 —— 必须立即处理

| # | 问题 | 位置 | 影响 |
|---|------|------|------|
| **P0-1** | **AGT 账号密码明文硬编码在小程序包内** | `apis/agt.js:2-3`<br>`uesr = "ws.hml.Watmanagement"`<br>`password = "mfn79302026"` | 小程序包可被反编译，凭证直接泄露。当前变量虽未被引用，但明文凭证必须从产物中移除 |
| **P0-2** | **前端仍可直接调 AGT 税务局端点** | `apis/agt.js:22-99` `getRegistarFactura()` POST `https://sifphml.minfin.gov.ao/sigt/fe/v1/registarFactura`，请求体含 `taxRegistrationNumber`、`jwsSoftwareSignature`<br>（原 `print-info/index.js:31` 死 import 已随 P1-13 清理） | ① 绕过后端签名与风控；② `jwsSoftwareSignature` 本应后端签发；③ 违反"AGT 开票统一走 `issueAgtInvoice`"的既定约定（`docs/invoice-logic.md:435`）；④ 导出本身应删除 |
| **P0-3** | ~~`customer_tax_id` 硬编码 `999999999`，且入参被完全忽略~~ → ✅ **已于 2026-12-03 改为取水表 NIF** | 原 4 处硬编码：`user-water-info` / `user-total-info` 的本地 `resolveAgtCustomerTaxId`（直接 `return '999999999'`，形参未用）、`user-pay-info`、`user-parenType-info`<br>现统一走 `utils/util.js` → `resolveAgtCustomerTaxId(meter, explicitTaxId)` + `utils/agtCustomerTaxId.js` → `fetchAgtCustomerTaxId({wm_no, meter, explicitTaxId})` | 优先级：**显式入参 > 水表 NIF（`meter.nif` / `meter.user_card`）> `999999999` 占位**。本地拿不到 meter 时按 `wm_no` 调 `fb_user_info` 取 `water_meter.user_card`。全项目已无硬编码 `'999999999'` |
| **P0-4** | **`source_id` 三套口径，开票可能挂错单** | `user-pay-info/index.js` → `item.id \|\| from.id`<br>`user-water-info/index.js` → `form.up_id \|\| form.id`（未收款）/ 支付记录 id（收款后）<br>（原 `print-info/index.js:290` → `form.up_id` 随 P1-13 清理） | 若 `tr_bill_list` 的 `id` ≠ `up_id`，票会开到错误的缴费记录上；且同一笔单在"未收款开票"与"收款后开票"时 source_id 不同源。`docs/invoice-logic.md:422` 已记录该疑点但未收敛。剩余风险面收敛为 2 处 |
| **P0-5** | ~~批量开票页 `quick-factura` 无任何入口，生产环境不可达~~ → ✅ **已于 2026-12-03 删除** | 已删除：`pages/query-water/quick-factura/`（4 个文件）、`app.json` 路由、`lang/zh.js`/`lang/en.js` 的 `quickFactura` 语言包、`apis/admin.js:106,136` 注释 | 删除无损（原页本就无入口）。**但批量 FT 能力随之消失**，需与业务确认是否接受；「先开票后收款 FT」现仅剩 `user-pay-info` 的重提一条路径，且该路径自身有 P1-3 缺陷 |
| **P0-6** | ~~「删除缴费记录」门禁查询发 `user_pay_log_id + document_type=FT`，后端 400 → 删除被完全堵死、冲红接口从未被调用~~ → ✅ **已于 2026-12-04 修复** | `bill-payment/index.js:346`（门禁查询）→ `utils/util.js` `normalizeObterAgtEstadoParams()` / `resolveAgtObterDocumentType()` 推断出 `FT`<br>后端 400 原文：`request_id 不能为空（也可传 submission_id, 或 user_pay_log_id + document_type=NC）` | 后端只认 `request_id` / `submission_id` / `user_pay_log_id + document_type=NC`；原前端发出 `user_pay_log_id + FT` → 400 → 旧 `.catch` 直接 `throw` → **缴费记录 100% 删不掉**，且已开票的记录无法走冲红（留下未冲红的票）。现查法统一由 `normalizeObterAgtEstadoParams` 裁决（§8.5），门禁查询失败改为降级按本地记录状态判定 |

### P1 —— 建议本迭代内处理

| # | 问题 | 位置 | 影响 |
|---|------|------|------|
| **P1-1** | **RC 与 RG 两个 AGT 票种被合并** | `utils/util.js:340` `if (t === 'RC' \|\| t === 'RG') return 'RG'`<br>`apis/agt.js:44` 明确 RC(开具收据，需 `paymentReceipt`) 与 RG(收据) 是两个类型 | RC 的 `paymentReceipt`（核销来源发票）必填规则未实现；`paymentReceipt` 整段在 `apis/agt.js:81-91` 仍是注释状态。需确认业务实际应开哪一个 |
| **P1-2** | **首页「发票」与「发票/收据」两个入口指向同一路由** | `lang/zh.js:195-205`，两者 url 均为 `/pages/business-hall/index/index` | 「发票/收据」无法直达 FR/二合一入口 |
| **P1-3** | **已开 FR 的记录仍可被当成"可重提 FT"** | `pages/business-hall/user-pay-info/index.js:144-151` `canIssueAgtFtByItem()` 只判 `invoice_status∈(1,5)` 且无 `cancel_invoice_number`，**未排除已开 FR** | 原 `quick-factura` 的 `canIssueFtForBill()` 含 `isFrCombinedIssued` 排除，两者判定不一致；**删除 quick-factura 后该缺陷成为唯一 FT 门禁**，风险上升 |
| **P1-4** | **形式发票不可删除** | `other-invoices/index.js:759-761` `if (item.pay_status !== 0) return`<br>+ `user-parenType-info/index.js:130-132` 强制 `type==2 → pay_status=1` | 形式发票创建后永久不可删，且无冲红/作废路径 |
| **P1-5** | ~~冲红完成判定强依赖后端返回特定字段~~ → ✅ **已于 2026-12-03 缓解**（判定本身仍依赖后端） | `utils/util.js:300-306`（`agt_business_status` / `credit_note_ok` / `nc_ok` / `item.agt_status`） | 原后端若不返回 → `isAgtPayLogRedInkDone` 恒 false → 轮询 5 次后 reject「冲红未完成，无法删除」→ **用户永远删不掉记录**（阻塞性）。现改为三种未完成情形（**冲红提交失败「校验无效」** / 已提交但状态未确认 / 查询接口失败）都返回 `{done:false}` → 弹窗询问用户「是否仍删除本地记录？」→ 确认即走本地删除，**不再永久阻塞**。详见 §8.3.1 |
| **P1-6** | **`demand_note` 删除无 AGT 门禁，可能留下未冲红的正式发票** | `other-invoices/index.js:756-797` `deletePayDemandNote` 只按 `pay_status===0` 判断 | 该 demand_note 若已开过 FT（`user-parenType-info` FT 按钮），删除不会触发 NC |
| **P1-7** | **`other-invoices` Tab1「发票」建单后不接 AGT** | `other-invoices/index.js:525-547`，`title_active==1` → `createPayDemandNote({type:1})` → 本地打印，`agt_document_no` 被置空 | 与 `user-parenType-info` FT 按钮（走 AGT）不是同一套票据体系，同一份 demand_note 可能走两条不同票据路径 |
| **P1-8** | ~~形式发票票号标签写成"收据号"~~ → ✅ **已改正** | 原 `other-invoices/index.js:598`（`reciboNoLabel`）与 `user-parenType-info/index.js:916`（硬编码 `Recibo N°:`）<br>2026-12-03 改为语言键 `otherInvoices.proformaNoLabel` = `Pro-forma N°`；两处均改为仅在有编号时输出该行 | 形式发票小票不再被标成"收据号" |
| **P1-9** | **`print-info` 的 FT 开票不传 `customer_tax_id`，且留有死代码块** | `print-info/index.js:292-294` `if (form.wm_no) { /* 注释 */ }` | 该页开出的 FT 客户税号完全依赖后端补全；空 if 块误导维护者以为已有处理 |
| **P1-10** | **首页「收据」入口指向催缴记录页** | `lang/zh.js:206-212` → `/pages/financial-manager/bill-payment/index` | 语义不符（该页是"催缴记录+删除记录"），用户找不到收据开票入口 |
| **P1-11** | **`cancel_invoice_number` / `cancel_receipt_number` 前端只读不写** | 读取：`util.js:321`、`user-pay-info:146`、`bill-payment:324`<br>写入：**全项目无** | 冲红后前端能否识别完全依赖后端返回；本地无回写路径 |
| **P1-12** | ~~`user-water-info` 的【发票】按钮未绑定，`handleInvoiceAction` 为死代码~~ → ✅ **已按"只删死代码"决策清理** | 已删除：`handleInvoiceAction()`、`issueAgtInvoiceThenPrint()`、`resumePendingPrintFlow` 的 `agt_ft_invoice` 分支，及随之失效的 `is_Invoicereturn` / `invoiceIssued` / `invoiceStatusText` / `getInvoiceStatus()` | 「未收款先开 AGT FT + 已开重打」的营业厅详情入口**已确定不做**。注意：`runAgtInvoiceFlow` / `buildAgtInvoiceParams` / `isAgtIssueSuccess` / `blueToothPrint` 因"收款后开票"路径仍在使用，**已保留** |
| **P1-13** | ~~`print-info` 的开 FT 方法未绑定；`business-hall/historical` 页无入口~~ → ✅ **已清理** | 已删除：`print-info` 的 `buildAgtInvoiceParams()` / `isAgtIssueSuccess()` / `issueAgtInvoiceThenPrint()`、`print_type==='invoiceInfo'` 全部打印分支、`agt_document_no`/`agt_request_id` 数据字段、7 个随之失效的 import；死页面 `pages/business-hall/historical/` 及其专属接口 `fb_user_pay_log`/`fb_del_user_pay_log` | 抄表后"直接开 FT"入口**已确定不做**；查表员抄表后走 `blueToothInvoice` → `user-total-info` 收款页开 FR |

| **P1-14** | **`water-info-edit` 页 5 个表单 handler 在 JS 中不存在**（本次清理时经全页 WXML↔JS 绑定交叉校验发现） | `water-info-edit/index.wxml:7` `handleChangeName`<br>`:35` `handleReading` / `handleInputReading`<br>`:51` `handleChangeuser_card`<br>`:54` `handleChangewm_phone`<br>→ `water-info-edit/index.js` 中均无定义 | 该页可从 `index/account-search`、`query-water/account-status` 进入。用户名、最后读数、税号、手机号四个输入框的 `model:value` 不会同步回 `data`，**保存时提交的是旧值**（读数/税号/手机号属可被静默改错的字段）。属既有缺陷，非本次清理引入 |
| **P1-15** | ~~`user-parenType-info` 小票票号只取 AGT `document_no`，未接 AGT 时无票号、也打不出票~~ → ✅ **已于 2026-12-03 补齐本地兜底** | 原 `getUserBluetoolthInfoData()` 内 `docLine` 仅由 `that.data.agt_document_no` 决定，无号时为空串 → 小票无票号行；且 type=1 的全部打印路径均经 `issueAgtInvoiceThenPrint()`，AGT 不可用时无任何打印出口<br>现：`utils/util.js` `resolveLocalDocNo()` + 页面 `resolveLocalDocNoValue()`/`resolvePrintDocLine()`/`buildLocalPrintHint()`，收款响应号 → 收费单单号 → 收费单 `id` 三级兜底；AGT 失败弹窗增加「仍打印（本地单号）」 | 不接 AGT 时也能打出带号小票（本地号标签与 AGT 号标签区分，不会误标为正式发票号）。详见 §10.9 |

### P2 —— 技术债

| # | 问题 | 位置 |
|---|------|------|
| **P2-1** | 小票公司名拼写错误：`do Cuanza Su7Sul Sul EP` | `user-parenType-info/index.js:836`（其余页面均为 `do Kwanza Sul EP`） |
| **P2-2** | 同名函数重复定义（后者覆盖前者）：`onCloseTypePopup` 出现两次 | `other-invoices/index.js:251-256` 与 `283-287` |
| **P2-3** | ~~`isFrCombinedIssued` / `isAgtDocumentFr` 在 quick-factura 本地重复实现~~ → ✅ 随页面删除已消除 | 原 `quick-factura/index.js:102-115`；`utils/util.js` 版本仍由 `user-parenType-info` 使用 |
| **P2-4** | `throttle` 实现失效：`nowTime` 硬编码 2、`starTime` 初值 1 → `nowTime - starTime > wait` 恒不成立 | `utils/util.js:33-44`（当前无调用方，属死代码） |
| **P2-5** | ~~批量开票无并发上限、无失败重试~~ → ✅ 随页面删除已消除 | 原 `quick-factura/index.js:462-507` |
| **P2-6** | ~~`print-info` 的 `import { getRegistarFactura }` 为死 import~~ → ✅ 已随 P1-13 清理 | 原 `print-info/index.js:31`；`apis/agt.js` 中的原始接口导出本身仍是 P0-2 |
| **P2-7** | 权限与功能面不齐：形式发票入口 auth=`L`，而 `other-invoices` 的"一键转换"在 R 权限下亦可用 | `lang/zh.js:191-220` |
| **P2-8** | ~~`print-info` 的 AGT 失败路径只复位 `is_Invoicereturn`~~ → ✅ 已随 P1-13 清理 | 原 `print-info/index.js:321-332` |
| **P2-9** | `lang/en.js` 为葡萄牙语，但 `bill-payment` 的取消原因为硬编码葡语字面量（未国际化） | `bill-payment/index.js:340-345` |
| **P2-10** | ~~`business-hall/historical` 页在 `app.json` 注册但无任何入口（死页面）~~ → ✅ 已删除 | 原 `app.json:16`；连同专属接口 `fb_user_pay_log` / `fb_del_user_pay_log` 一并移除 |
| **P2-11** | **`user-pay-info` 页 2 个 handler 在 JS 中不存在**（全页 WXML↔JS 绑定交叉校验发现） | `business-hall/user-pay-info/index.wxml:30` `handleReading` / `handleInputMoney`<br>→ `user-pay-info/index.js` 中均无定义 | 该字段为 `readonly`，实际影响很小；但会持续在控制台报 handler 缺失告警。既有缺陷，非本次清理引入 |
| **P2-12** | **后端 `tr_obter_agt_estado` 查法契约未成文**（前端只能靠 400 报错反推） | 后端侧；前端已按 §8.5 固化裁决<br>待确认：① `user_pay_log_id + document_type=NC` 返回的是「该缴费记录当前 AGT 单据状态」还是「纯 NC 状态」；② `jc_user_pay_log` 是否回写 `agt_request_id` / `agt_document_no` / `agt_business_status` | ① 若只返回 NC 状态，则所有按缴费记录的查询都拿不到 FT/FR/RG 发票状态，门禁只能靠本地字段兜底；② 若不回写 `agt_request_id`，前端无法走 `request_id` 精确查法，所有查询都会落到 NC 口径。建议后端补齐这两项 |

---

## 十三、与 docs/invoice-logic.md 的差异

原文档（2026-09-18）**多处已被代码超越或已失准**，需按本报告更新：

| 原文档条目 | 代码现状 |
|------------|----------|
| 「AGT 后端职责 `solicitarSerie → registrarFactura → obterEstado`」，`poll=1` 由后端轮询 | **已改为前端轮询**：所有调用点均传 `poll:0`，由 `issueAgtInvoiceThenQueryEstado` 前端查 `tr_obter_agt_estado`（30s × 3 次） |
| 「首页『发票/收据』→ `other-invoices?title_active=1&docType=FR`」 | **已失效**：该入口现在指向 `business-hall/index`；`other-invoices` 不读 `docType` |
| 「首页『发票』→ `quick-factura`（FT 批量开票）」 | **原文档的记载与代码不符**：`quickActionList` 的「发票」实际指向 `business-hall/index`；`quick-factura` 本身无任何入口 → **已于 2026-12-03 整页删除**，批量 FT 能力不再存在 |
| 「首页『收据』→ `financial-manager/bill-payment`」 | 路由未变，但**语义已被质疑**（P1-10） |
| 「首页『预交费 Adiantamento』→ `other-invoices?title_active=4&docType=FA`」 | **已移除**：`quickActionList` 无此条。但 **`adiantamento-water` 页实际已接 AGT FA**（`buildAgtFaParams` / `issueAgtFaThenPrint`，`document_type='FA'`）—— 原报告此处判断有误，现已更正 |
| 「`other-invoices` Tab 发票 → 只本地打印，未调 AGT」 | 仍成立（P1-7） |
| 「`source_id` 当前 `up_id \|\| id`，需与后端确认」 | **仍未收敛**，且已扩散成 4 处不同写法（P0-4） |
| 「AGT 票种仅 FT/FR/FA/RG」 | 已扩到 **FT/FR/RG/NC**；`apis/agt.js:44` 有完整 18 票种清单 |
| 未提及 | **冲红 NC 全链路**（`bill-payment` + `resolveAgtPayLogDeleteGate`）——原文档完全缺失 |
| 未提及 | **RG 票种与 FR 互斥**（`isFrCombinedIssued` / `rcDisabled`）——原文档缺失 |
| 未提及 | **三态判定（V/I/pending）与"仍打印"机制**——原文档只说成功/失败二分 |
| 未提及 | **`invoice_status` 4/5/6 三个新值**（开票中/开具失败/已冲红）——原文档只有 1/2/3 |
| 未提及 | **形式发票强制 `pay_status=1` 与不可删除** |
| 未提及 | **AGT 凭证硬编码 / 死 import / `customer_tax_id` 占位** |

---

## 十四、建议处理顺序

**第 1 批（安全与开票能力确认，半天）**
1. ⚠️ **先与业务确认：批量 FT 已删除且无替代**。"先开票后收款"的 FT 目前只剩 `user-pay-info`（催缴记录 → 详情）的重提一条路径，而该路径自身有 P1-3 缺陷（未排除已开 FR）。若业务仍需"先开票"，应恢复入口。
2. 删除 `apis/agt.js` 中的 `uesr` / `password` 与 `getRegistarFactura` 导出（死 import 已随 P1-13 清理）。
3. ~~将 `customer_tax_id` 实现收敛到 `utils/util.js` 一处~~ → ✅ **已完成**（`utils/util.js` + `utils/agtCustomerTaxId.js`，5 处开票点全覆盖，取水表 NIF，缺失回落 `999999999`）。
4. ~~为 `user-parenType-info` 补本地发票编号兜底（不接 AGT 也能打印票号）~~ → ✅ **已完成**（P1-15，`utils/util.js` `resolveLocalDocNo()` + 页面三级兜底 + AGT 失败「仍打印（本地单号）」出口，见 §10.9）。

**第 2 批（正确性，1–2 天）**
4. 与后端确认 `tr_bill_list` 的 `id` / `up_id` / 支付记录 id 三者语义，输出统一约定表，然后把 2 处 `source_id` 写法统一（建议统一走一个 `resolveAgtSourceId(item, mode)` 工具函数）。
5. `user-pay-info.canIssueAgtFtByItem()` 增加 `isFrCombinedIssued()` 排除 —— 删除 quick-factura 后这是唯一 FT 门禁，必须修。
6. `demand_note` 删除接入 AGT 门禁（复用 `resolveAgtPayLogDeleteGate` 的思路，新增 `source_type='user_pay_demand_note'` 分支），并确认后端在 `tr_issue_agt_credit_note` 是否已支持 `demand_note_id`。
7. 与后端确认冲红状态字段的稳定契约（`agt_business_status` / `credit_note_ok` / `nc_ok` 至少一个必返），并补充"后端未返回字段"的降级策略，避免删除被永久阻塞。
8. **与后端敲定 `tr_obter_agt_estado` 查法契约并成文**（P2-12）：① `user_pay_log_id + document_type=NC` 的返回语义；② `jc_user_pay_log` 回写 `agt_request_id` / `agt_document_no` / `agt_business_status`；③ 是否放开 `user_pay_log_id + FT`。前端已按 §8.5 固化裁决并加降级保护，但精确查法依赖后端配合。

**第 3 批（业务补齐，1–2 天）**
8. ~~明确"形式发票 PE"的定位~~ → ✅ **已确认：PF 编号、不走 AGT**（P1-8 票号标签已改正）。剩余待办：为形式发票补可删除/作废路径（当前因强制 `pay_status=1` 而永久不可删）。
9. 修复首页「收据」入口语义（改为直达收据开票页），并与 func「缴费记录」区分命名。
10. `other-invoices` Tab1 建单后按业务决定是否补 FT/FR（与 `user-parenType-info` FT 按钮对齐）。
11. ~~决定 `user-water-info`【发票】按钮、`print-info` 开 FT、`business-hall/historical` 三个不可达实现是"补入口"还是"删死代码"~~ → ✅ **已决策：只删死代码，不补入口**（P1-12、P1-13、P2-10 已完成）。**遗留影响**：`user-pay-info` 的 FT 重提成为唯一"先开票后收款"路径，而它仍有 P1-3 缺陷 —— 若后续业务仍要求先开票，需重新评估。

**第 4 批（文档与技术债，半天）**
12. 按本报告更新 `docs/invoice-logic.md`，并把"AGT 开票统一走 `issueAgtInvoice`"、"新页面必须挂入口"写入代码规范。
13. 清理 P2-1 ~ P2-11；修复 P1-14（水表编辑页 4 个输入框 handler 缺失，**会静默提交旧值**）。

---

*本报告基于代码静态通读产出；§8.5 的查法裁决已用参数拼装自测（8 用例 + 契约断言）验证，但**未做线上联调**（生产接口需登录态，`tr_obter_agt_estado` 直连返回 401）。涉及后端契约的结论（P0-4、P0-6、P1-5、P1-6、P2-12）需与后端对齐后最终确认。*
