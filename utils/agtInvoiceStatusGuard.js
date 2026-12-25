/**
 * 缴费记录 invoice_status=2（已开具）门禁
 * 与 swj-admin 侧 wmd_up_print_invoice_status / fb_up_print_invoice_status 应对齐
 * （独立文件，避免与 util.js 循环依赖）
 */

const INVOICE_STATUS_ISSUED = 2

function readAgtPayload(res) {
  const root = res || {}
  const data = root.data || root
  return data.data || data
}

function getValidationFlags(res) {
  const data = readAgtPayload(res)
  let validationStatus = ''
  let docStatus = ''
  const tryParse = (v) => {
    if (!v || typeof v !== 'object') return null
    return v
  }
  const ar = tryParse(data.agt_response)
    || tryParse(data.agtResponse)
    || tryParse(data.estado)
  if (ar) {
    validationStatus = String(ar.validationStatus || ar.validation_status || '').toUpperCase()
    docStatus = String(ar.documentStatus || ar.document_status || '').toUpperCase()
  }
  if (!validationStatus) {
    validationStatus = String(data.validation_status || data.validationStatus || '').toUpperCase()
  }
  if (!docStatus) {
    docStatus = String(data.document_status || data.documentStatus || '').toUpperCase()
  }
  return { validationStatus, docStatus }
}

function isObterValidationPassed(res) {
  const data = readAgtPayload(res)
  const root = (res && res.data) || res || {}
  if (data.invoice_ok === true) return true
  if (root.success === false || data.success === false) return false
  if (data.error || root.error) return false
  const { validationStatus, docStatus } = getValidationFlags(res)
  if (validationStatus === 'I' || docStatus === 'I') return false
  return validationStatus === 'V' || docStatus === 'V'
}

function trimCode(v) {
  if (v === null || v === undefined) return ''
  const t = String(v).trim()
  return t && t !== 'undefined' && t !== 'null' ? t : ''
}

/** 官方 AGT 票号（不含 invoice_number 等本地号） */
function resolvePayLogAgtInvoiceCode(item) {
  if (!item) return ''
  return trimCode(item.invoice_code)
    || trimCode(item.bill_invoice_code)
    || trimCode(item.agt_document_no)
}

/** 记录上是否已持久化 AGT 校验通过 */
function isPayLogAgtValidationStoredV(item) {
  if (!item) return false
  if (item.invoice_ok === true || item.agt_invoice_valid === true) return true
  const { validationStatus, docStatus } = getValidationFlags({ data: item })
  if (validationStatus === 'V' || docStatus === 'V') return true
  const vs = trimCode(item.agt_validation_status || item.validation_status).toUpperCase()
  if (vs === 'V') return true
  if (vs === 'I') return false
  const biz = Number(item.agt_business_status ?? item.agt_invoice_status ?? item.business_status)
  // 后端约定：2=AGT 已开票有效（与 audit 文档一致时使用）
  if (biz === 2 && resolvePayLogAgtInvoiceCode(item)) return true
  return false
}

/**
 * 是否允许将 invoice_status 设为 2
 * @param {Object} item 缴费记录（库行或详情）
 * @param {number|string} nextStatus 目标状态
 * @param {Object} [agtEstadoRes] 可选：现场 obter 结果，优先于库内字段
 * @returns {{ ok: boolean, code?: string, message?: string }}
 */
function canSetPayLogInvoiceStatus(item, nextStatus, agtEstadoRes) {
  const n = Number(nextStatus)
  if (!Number.isFinite(n) || n !== INVOICE_STATUS_ISSUED) {
    return { ok: true }
  }
  const code = resolvePayLogAgtInvoiceCode(item)
  if (!code) {
    return {
      ok: false,
      code: 'NO_INVOICE_CODE',
      message: '无 AGT 发票号（invoice_code），不可标记为已开具',
    }
  }
  if (agtEstadoRes) {
    if (!isObterValidationPassed(agtEstadoRes)) {
      return {
        ok: false,
        code: 'AGT_NOT_VALIDATED',
        message: 'AGT 校验未通过（非 V），不可标记为已开具',
      }
    }
    return { ok: true }
  }
  if (!isPayLogAgtValidationStoredV(item)) {
    return {
      ok: false,
      code: 'AGT_NOT_VALIDATED',
      message: 'AGT 校验未通过（非 V），不可标记为已开具',
    }
  }
  return { ok: true }
}

/** 展示/门禁：invoice_status=2 且确有 AGT 票号（避免「空票号+已开」脏数据） */
function isPayLogInvoiceMarkedIssued(item) {
  if (!item || item.cancel_invoice_number) return false
  if (Number(item.invoice_status) !== INVOICE_STATUS_ISSUED) return false
  return !!resolvePayLogAgtInvoiceCode(item)
}

module.exports = {
  INVOICE_STATUS_ISSUED,
  resolvePayLogAgtInvoiceCode,
  isPayLogAgtValidationStoredV,
  canSetPayLogInvoiceStatus,
  isPayLogInvoiceMarkedIssued,
}