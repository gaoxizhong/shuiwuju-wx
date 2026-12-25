# 管理端 / Web：禁止「无票号或非 V」写成 `invoice_status=2`

> 适用：`swj-admin` 中 **Web** `wmd_up_print_invoice_status`、**小程序已下线** 的 `fb_up_print_invoice_status`。  
> 前端参考实现：`utils/agtInvoiceStatusGuard.js`（与本文规则一致）。

## 规则

当请求要把 `user_pay_log.invoice_status` 设为 **2（已开具）** 时，**必须同时满足**：

1. **有 AGT 官方票号**（任一有值即可，且 trim 后非空）：  
   `invoice_code` → 优先；或 `bill_invoice_code` / `agt_document_no`。  
   **不得**用 `invoice_number`（本地 `FT WM…` 这类）代替。

2. **AGT 校验为通过（V）**，满足其一即可：  
   - 关联 `agt_submission` / 最近一次 obter：`invoice_ok = 1` 或 `validation_status = 'V'`；  
   - 或缴费记录上已落库：`invoice_ok = 1`、`agt_validation_status = 'V'`、`validation_status = 'V'`；  
   - 或业务态 `agt_business_status = 2` 且已有上述票号（与现有开票成功回写一致时）。

不满足时 **HTTP 400**，**不要**部分更新（避免再次出现 `invoice_code 空 + invoice_status 2`）。

其他状态（1 未开、3 补开/取消、4 开票中、5 失败、6 冲红）不受本条限制；但 **禁止** 在无票号时写 **2**。

## PHP 示例（控制器内复用）

```php
<?php
// 放在 App\Services\AgtInvoiceStatusGuard 或 UserPayLogService

class AgtInvoiceStatusGuard
{
    public const STATUS_ISSUED = 2;

    public static function resolveAgtInvoiceCode(array $row): string
    {
        foreach (['invoice_code', 'bill_invoice_code', 'agt_document_no'] as $key) {
            $v = trim((string) ($row[$key] ?? ''));
            if ($v !== '' && $v !== 'null') {
                return $v;
            }
        }
        return '';
    }

    public static function isAgtValidated(array $row): bool
    {
        if (!empty($row['invoice_ok'])) {
            return true;
        }
        foreach (['agt_validation_status', 'validation_status'] as $key) {
            $v = strtoupper(trim((string) ($row[$key] ?? '')));
            if ($v === 'V') {
                return true;
            }
            if ($v === 'I') {
                return false;
            }
        }
        $biz = (int) ($row['agt_business_status'] ?? $row['agt_invoice_status'] ?? 0);
        if ($biz === 2 && self::resolveAgtInvoiceCode($row) !== '') {
            return true;
        }
        return false;
    }

  /**
   * @return array{ok:bool, message?:string}
   */
    public static function canSetInvoiceStatus(array $row, int $nextStatus): array
    {
        if ($nextStatus !== self::STATUS_ISSUED) {
            return ['ok' => true];
        }
        if (self::resolveAgtInvoiceCode($row) === '') {
            return [
                'ok' => false,
                'message' => '无 AGT 发票号，不可标记为已开具(invoice_status=2)',
            ];
        }
        if (!self::isAgtValidated($row)) {
            return [
                'ok' => false,
                'message' => 'AGT 校验未通过(非 V)，不可标记为已开具(invoice_status=2)',
            ];
        }
        return ['ok' => true];
    }
}
```

## 接口接入点

在 **更新前** 读取当前行（或 `UPDATE` 后将要呈现的状态），调用门禁：

```php
// wmd_up_print_invoice_status / fb_up_print_invoice_status 伪代码
$payLog = UserPayLog::lockForUpdate()->findOrFail($id);
$next = (int) $request->input('invoice_status');

$check = AgtInvoiceStatusGuard::canSetInvoiceStatus($payLog->toArray(), $next);
if (!$check['ok']) {
    return $this->error($check['message'], 400);
}

// 若请求试图在写 2 时清空 invoice_code，一并拒绝
if ($next === AgtInvoiceStatusGuard::STATUS_ISSUED) {
    $incomingCode = trim((string) $request->input('invoice_code', $payLog->invoice_code));
    if ($incomingCode === '') {
        return $this->error('已开具状态必须保留 AGT 发票号', 400);
    }
}

$payLog->invoice_status = $next;
// …仅在后端 AGT 开票成功(tr_issue) 流程中写入 invoice_code + status=2 为推荐路径
$payLog->save();
```

## 推荐：状态 2 只由 AGT 开票链路写入

- **唯一推荐写 `invoice_status=2` + `invoice_code`**：`tr_issue_agt_invoice` / obter 判定 **V** 后的服务层事务。  
- **`wmd_up_print_invoice_status`**：建议仅允许 **3 / 5 / 6** 等运营操作，或整接口标记废弃；若保留，必须走上述门禁。  
- **「已打印」**：不要再调用打印状态接口改 `invoice_status`；打印与税务开具分离。

## 数据修复（历史脏数据）

```sql
-- 示例：status=2 但无 AGT 票号 → 改回未开或开具失败（按业务择一）
UPDATE user_pay_log
SET invoice_status = 5
WHERE invoice_status = 2
  AND (invoice_code IS NULL OR TRIM(invoice_code) = '')
  AND (bill_invoice_code IS NULL OR TRIM(bill_invoice_code) = '')
  AND (agt_document_no IS NULL OR TRIM(agt_document_no) = '');
```

执行前请在测试库核对条数，并与财务确认 5 与 1 的取舍。