// wx函数promise化
function wxAsyncApi(name, options) {
  if (!name) {
    return;
  }
  return new Promise((reslove, reject) => {
    wx[name]({
      ...(options || {}),
      success: function (res) {
        reslove(res)
      },
      fail: function (res) {
        reject(res)
      }
    })
  })
}
// 防抖
function debounce(fn, wait) {
  let timer = null
  return function () {
    const context = this
    const args = arguments
    timer && clearTimeout(timer)
    timer = setTimeout(() => {
      timer = null
      fn.apply(context, args)
    }, wait)
  }
}

// 节流
function throttle(fn, wait, init) {
  let starTime = init ? 0 : 1
  return function () {
    const context = this
    const args = arguments
    const nowTime = 2
    if(nowTime - starTime > wait) {
      fn.apply(context, args)
    }
    starTime = nowTime
  }
}
function fmoney(s, n){
	/*
	* 参数说明：
	* s：要格式化的数字
	* n：保留几位小数
	* */
	n = n > 0 && n <= 20 ? n : 2;
	let num = parseFloat((s + "").replace(/[^\d\.-]/g, ""));
	if (!Number.isFinite(num)) num = 0;
	const negative = num < 0;
	s = Math.abs(num).toFixed(n) + "";
	var l = s.split(".")[0].split("").reverse(),
	r = s.split(".")[1],
	t = "";
	for ( let i = 0; i < l.length; i++) {

	t += l[i] + ((i + 1) % 3 == 0 && (i + 1) != l.length ? "," : "");

	}
	const body = t.split("").reverse().join("") + "." + r;
	return negative ? "-" + body : body;
}
/**
 * 支付金额转纯数字（去掉千分位逗号等），供 fb_user_payment 的 total_money 使用
 * 例："1,628.00" → 1628
 */
function parseMoneyNumber(val) {
	if (val === '' || val === null || val === undefined) return NaN
	if (typeof val === 'number') {
		return Number.isFinite(val) ? Number(val) : NaN
	}
	const n = parseFloat(String(val).replace(/,/g, '').replace(/[^\d.-]/g, ''))
	return Number.isFinite(n) ? n : NaN
}
  //获取当前时间
function handleTimeValue(date) {
    const _date = date ? new Date(date) : new Date();
    const submissionTimeStamp = _date.toISOString();
    console.log( '获取当前时间:',submissionTimeStamp )
    const year = _date.getFullYear();
    const month = _date.getMonth() + 1;
    const day = _date.getDate();
    const hh = _date.getHours();
    const mm = _date.getMinutes();
    const ss = _date.getSeconds();
    const dayTime = `${year}-${month >= 10 ? month : '0' + month}-${day >= 10 ? day : '0' + day}`
    const time = `${year}-${month >= 10 ? month : '0' + month}-${day >= 10 ? day : '0' + day} ${hh >= 10 ? hh : '0' + hh}:${mm >= 10 ? mm : '0' + mm}:${ss >= 10 ? ss : '0' + ss}`
    const timestamp = new Date(year, month - 1, day, hh, mm, ss).getTime() / 1000
    return {
      year,
      month,
      day,
      time,
      dayTime,
      timestamp,
      submissionTimeStamp
    }
  }
// 判断当前时间是否在时间段内
function judgmentData(s,e){
  const now = new Date(); // 当前时间
  const start = new Date(s); // 定义的开始时间
  const end = new Date(e); // 定义的结束时间
  if (now >= start && now <= end) {
    console.log('当前时间在时间段内');
    return true
  } else {
    console.log('当前时间不在时间段内');
    return false
  }
}

/**
 * 解析 tr_issue_agt_invoice 业务 data
 */
function getAgtInvoiceData(res) {
  const root = res || {}
  const payload = root.data || root
  return payload.data || payload
}

/** 接口返回 desc/msg（含后端转发 AGT HTTP 错误） */
function getAgtErrorDescription(res) {
  const root = res || {}
  return String(root.desc || root.msg || root.message || '').trim()
}

/**
 * 后端调用 AGT registarFactura 返回 401 Unauthorized（环境/账号/JWS 不匹配，非小程序登录问题）
 */
function isAgtRegistarUnauthorized(res) {
  const text = getAgtErrorDescription(res)
  if (!text) return false
  return /401\s*Unauthorized/i.test(text)
    || (/registarFactura/i.test(text) && /\b401\b/.test(text))
    || (/sifp\.minfin\.gov\.ao/i.test(text) && /\b401\b/.test(text))
}

/**
 * 收集 AGT obterEstado 校验/请求错误（E11/E40/E70、429 限流等）
 */
function getAgtValidationErrors(res) {
  const data = getAgtInvoiceData(res)
  const errors = []
  const pushErr = (item) => {
    if (!item) return
    if (typeof item === 'string') {
      const t = item.trim()
      if (t) errors.push(t)
      return
    }
    const id = item.idError || item.id || ''
    const desc = item.descriptionError || item.description || item.message || ''
    const text = [id, desc].filter(Boolean).join(': ').trim()
    if (text) errors.push(text)
  }
  const statusData = (data.status_result && data.status_result.data) || {}
  const docList = statusData.documentStatusList || []
  docList.forEach((doc) => {
    if (!doc || typeof doc === 'string') return
    ;(doc.errorList || []).forEach(pushErr)
  })
  ;(statusData.requestErrorList || []).forEach(pushErr)
  // 兼容已解析在 submission / agt_response_status 里的结构
  let agtStatus = data.agt_response_status
  if (typeof agtStatus === 'string') {
    try {
      agtStatus = JSON.parse(agtStatus)
    } catch (e) {
      agtStatus = null
    }
  }
  if (agtStatus) {
    ;(agtStatus.documentStatusList || []).forEach((doc) => {
      if (!doc || typeof doc === 'string') return
      ;(doc.errorList || []).forEach(pushErr)
    })
    ;(agtStatus.requestErrorList || []).forEach(pushErr)
  }
  ;(data.error_list || []).forEach(pushErr)
  return errors
}

/** 解析 AGT validation_status / documentStatus */
function getAgtDocStatuses(res) {
  const data = getAgtInvoiceData(res)
  const submission = data.submission || {}
  const validationStatus = String(
    data.validation_status || submission.validation_status || ''
  ).toUpperCase()
  const statusData = (data.status_result && data.status_result.data) || {}
  const docList = statusData.documentStatusList || []
  let docStatus = ''
  if (docList[0] && typeof docList[0] === 'object') {
    docStatus = String(
      docList[0].documentStatus || docList[0].document_status || ''
    ).toUpperCase()
  }
  if (!docStatus && typeof data.agt_response_status === 'string') {
    try {
      const parsed = JSON.parse(data.agt_response_status)
      const list = (parsed && parsed.documentStatusList) || []
      if (list[0] && typeof list[0] === 'object') {
        docStatus = String(list[0].documentStatus || '').toUpperCase()
      }
    } catch (e) { /* ignore */ }
  }
  return { validationStatus, docStatus }
}

/**
 * 已提交但校验结果未返回（如 obterEstado 429 限流）
 * 此时不可当开票成功，也不宜只提示笼统失败
 * @param {Object} [res] 接口返回
 * @param {Object} [hints] 已知信息兜底（查询返回可能不含票号/请求号）
 * @param {string} [hints.documentNo] 已取得的 AGT 票号
 * @param {string} [hints.requestId] 已取得的 AGT 请求号
 */
function isAgtValidationPending(res, hints) {
  if (isAgtValidationPassed(res)) return false
  const data = getAgtInvoiceData(res)
  const { validationStatus, docStatus } = getAgtDocStatuses(res)
  // 已有明确无效态，不算 pending
  if (validationStatus === 'I' || docStatus === 'I') return false
  // P=处理中（AGT 文档）；与空状态不同，属 pending
  if (validationStatus === 'P' || docStatus === 'P') return true
  if (data.rate_limited === true) return true
  const h = hints || {}
  const hasDocNo = !!(data.document_no || data.documentNo
    || (data.submission && (data.submission.document_no || data.submission.documentNo))
    || h.documentNo)
  const submitOk = !!(data.submit_result && data.submit_result.success !== false)
  const hasRequestId = !!(data.request_id || data.requestID || h.requestId)
  if (!hasDocNo && !submitOk && !hasRequestId) return false
  // 尚无校验状态
  if (validationStatus || docStatus) return false
  const errors = getAgtValidationErrors(res)
  const is429 = errors.some((e) => String(e).indexOf('429') !== -1
    || /limite|限流|excedido/i.test(String(e)))
  const nextStep = String(data.next_step || '')
  const suggestRetry = /obter_estado|继续查询|稍后/i.test(nextStep)
  return is429 || suggestRetry || data.agt_response_status == null
    || (data.invoice_ok !== true && !validationStatus && !docStatus)
}

/**
 * AGT 校验是否通过：invoice_ok===true 或 validation_status/documentStatus===V
 * 通过后才可走打印；I=无效；null/空=未出结果（pending）
 */
function isAgtValidationPassed(res) {
  const payload = (res && res.data) || res || {}
  const data = getAgtInvoiceData(res)
  // tr_obter_agt_estado：invoice_ok 为权威成功标记
  if (data.invoice_ok === true) {
    return true
  }
  if (payload.success === false || data.success === false) {
    return false
  }
  if (data.error || payload.error) {
    return false
  }
  if (data.rate_limited === true) {
    return false
  }
  const { validationStatus, docStatus } = getAgtDocStatuses(res)
  // V=校验通过；I=无效（号已占用但开票失败，不可当成功发票号）
  if (validationStatus === 'I' || docStatus === 'I') {
    return false
  }
  if (validationStatus !== 'V' && docStatus !== 'V') {
    return false
  }
  if (getAgtValidationErrors(res).length) {
    return false
  }
  return true
}

/** 从开票/查询结果解析 request_id */
function extractAgtRequestId(res) {
  const data = getAgtInvoiceData(res)
  const submission = data.submission || {}
  return String(
    data.request_id
    || data.requestID
    || submission.request_id
    || (data.submit_result && data.submit_result.data && data.submit_result.data.requestID)
    || ''
  )
}

/** 缴费记录删除：AGT/业务态（2 已开票 / 4 开票中 / 6 已冲红） */
function getAgtPayLogBusinessStatus(item, estadoRes) {
  const data = getAgtInvoiceData(estadoRes)
  const raw = data.agt_business_status
    ?? data.business_status
    ?? data.agt_invoice_status
    ?? (item && (item.agt_business_status ?? item.agt_invoice_status ?? item.agt_status))
  const n = Number(raw)
  return Number.isFinite(n) ? n : 0
}

function isAgtObterNcResponse(estadoRes) {
  const data = getAgtInvoiceData(estadoRes)
  const t = String(data.document_type || data.documentType || '').toUpperCase()
  return t === 'NC'
}

function isAgtPayLogRedInkDone(item, estadoRes) {
  const data = getAgtInvoiceData(estadoRes)
  if (getAgtPayLogBusinessStatus(item, estadoRes) === 6) return true
  if (data.credit_note_ok === true || data.nc_ok === true) return true
  if (item && (item.agt_business_status === 6 || item.agt_invoice_status === 6)) return true
  // 后端或查询已落库冲红号 → 视为税局侧已冲红，删除时勿再次 issue NC
  if (item && item.cancel_invoice_number) return true
  if (estadoRes && isAgtObterNcResponse(estadoRes) && isAgtValidationPassed(estadoRes)) {
    return true
  }
  return false
}

/**
 * 将 obter 结果合并到缴费记录 item（仅内存/展示；持久化依赖后端在 issue/obter 时回写）
 * 实际票种优先按返回编号前两位判断，避免 UI 传错 kind 时把 FR 成功写进 receipt_status
 * @param {Object} item
 * @param {'FT'|'FR'|'RG'|'NC'} kind
 * @param {Object} res obter 响应
 */
function mergePayLogItemFromAgtObter(item, kind, res) {
  const base = Object.assign({}, item || {})
  const documentNo = String(mergeAgtDocumentNo(null, res) || '').trim()
  const requestId = extractAgtRequestId(res)
  if (requestId) base.agt_request_id = requestId
  const passed = isAgtValidationPassed(res)
  const { validationStatus } = getAgtDocStatuses(res)
  const data = getAgtInvoiceData(res)
  const biz = getAgtPayLogBusinessStatus(base, res)
  const uiKind = String(kind || '').toUpperCase()
  // NC 以调用方为准；其余以票号前缀为准（防止 FR 成功被当成 RG 改收据状态）
  const kindFromNo = detectAgtDocTypeFromNumber(documentNo)
  const effectiveKind = uiKind === 'NC'
    ? 'NC'
    : (kindFromNo || uiKind || 'FT')

  const ncConfirmed = effectiveKind === 'NC' && (
    passed || biz === 6 || data.credit_note_ok === true || data.nc_ok === true
  )

  if (effectiveKind === 'NC') {
    if (documentNo) base.cancel_invoice_number = documentNo
    if (ncConfirmed) {
      base.agt_business_status = 6
      base.agt_invoice_status = 6
      base.invoice_status = 6
    }
    return base
  }
  if (effectiveKind === 'FR') {
    base.agt_document_type = 'FR'
    if (documentNo) {
      base.agt_document_no = documentNo
      base.invoice_code = documentNo
      base.bill_invoice_code = documentNo
      base.bill_fr_code = documentNo
    }
    // FR 只更新发票字段，绝不改 receipt_status
    if (passed) base.invoice_status = 2
    return base
  }
  if (effectiveKind === 'RG' || effectiveKind === 'RC') {
    base.agt_document_type = 'RG'
    if (documentNo) base.agt_document_no = documentNo
    if (passed) base.receipt_status = 2
    return base
  }
  base.agt_document_type = effectiveKind === 'FA' ? 'FA' : 'FT'
  if (documentNo) {
    base.invoice_code = documentNo
    base.agt_document_no = documentNo
    base.bill_invoice_code = documentNo
  }
  if (passed) {
    base.invoice_status = 2
  } else if (validationStatus === 'I') {
    base.invoice_status = 5
    base.invoice_code = ''
    base.agt_document_no = ''
    base.bill_invoice_code = ''
  }
  return base
}

/**
 * 删除缴费记录前的 AGT 门禁
 * @returns {'delete_ok'|'need_nc'|'forbid_issuing'}
 */
function resolveAgtPayLogDeleteGate(item, estadoRes) {
  if (isAgtPayLogRedInkDone(item, estadoRes)) {
    return 'delete_ok'
  }
  const biz = getAgtPayLogBusinessStatus(item, estadoRes)
  if (biz === 4) {
    return 'forbid_issuing'
  }
  const data = getAgtInvoiceData(estadoRes)
  const {
    isPayLogInvoiceMarkedIssued,
  } = require('./agtInvoiceStatusGuard')
  const localIssued = isPayLogInvoiceMarkedIssued(item)
  const hasCode = !!(item && (item.bill_invoice_code || item.agt_document_no))
    || !!(data.document_no || data.documentNo)
  const agtValid = isAgtValidationPassed(estadoRes)
  if (biz === 2 || localIssued || hasCode || agtValid) {
    return 'need_nc'
  }
  if (isAgtValidationPending(estadoRes)) {
    return 'forbid_issuing'
  }
  return 'delete_ok'
}

const AGT_DOC_TYPE_RE = /^(FT|FR|FA|RG|NC)$/i

/**
 * 按 AGT 编号前两位字母判断票种（如 "FT 0001/2026" → FT）
 * @param {string} docNo
 * @returns {string} FT|FR|FA|RG|NC|''
 */
function detectAgtDocTypeFromNumber(docNo) {
  const s = String(docNo || '').trim().toUpperCase()
  if (!s) return ''
  const m = s.match(/^([A-Z]{2})(?=[\s/\-]|$)/)
  if (!m) return ''
  const t = m[1]
  return AGT_DOC_TYPE_RE.test(t) ? t : ''
}

function getUserPaymentDocType(item) {
  const it = item || {}
  const agt = it.agt_invoice || {}
  const fromAgt = String(agt.document_type || it.agt_document_type || '').toUpperCase()
  if (fromAgt === 'FT' || fromAgt === 'FR' || fromAgt === 'RG' || fromAgt === 'FA') {
    return fromAgt
  }
  return detectAgtDocTypeFromNumber(
    it.invoice_code || it.bill_invoice_code || it.agt_document_no || agt.document_no
  )
}

function isUserPaymentFtIssued(item) {
  const it = item || {}
  const type = getUserPaymentDocType(it)
  if (type === 'FR') return false
  const status = Number(it.invoice_status)
  if (type === 'FT' && (status === 2 || status === 4)) return true
  if (!type && (status === 2 || status === 4)) {
    const code = String(it.invoice_code || it.bill_invoice_code || it.agt_document_no || '')
    return code.toUpperCase().indexOf('FR') !== 0
  }
  return false
}

function isUserPaymentFrIssued(item) {
  const it = item || {}
  const type = getUserPaymentDocType(it)
  const status = Number(it.invoice_status)
  return type === 'FR' && (status === 2 || status === 4)
}

function isUserPaymentRgIssued(item) {
  const it = item || {}
  if (Number(it.receipt_status) === 2 || Number(it.receipt_status) === 4) return true
  return detectAgtDocTypeFromNumber(it.receipt_number) === 'RG'
}

/** UI/业务 payDocType → AGT tr_issue_agt_invoice 的 document_type */
function resolveAgtIssueDocumentType(payDocType) {
  const t = String(payDocType || 'FR').toUpperCase()
  if (t === 'FT') return 'FT'
  if (t === 'RC' || t === 'RG') return 'RG'
  return 'FR'
}

function isAgtDocumentFr(item) {
  const fromNo = detectAgtDocTypeFromNumber(
    (item && (item.agt_document_no || item.invoice_code || item.bill_invoice_code || item.bill_fr_code || item.fr_code)) || ''
  )
  if (fromNo === 'FR') return true
  const t = String((item && (item.agt_document_type || item.document_type)) || '').toUpperCase()
  return t === 'FR'
}

/** 已开 FR（发票/收据二合一），不可再开 FT / RC(RG) */
function isFrCombinedIssued(item) {
  if (!item) return false
  if (isAgtDocumentFr(item)) return true
  const frCode = item.bill_fr_code || item.fr_code || item.agt_fr_no || ''
  if (frCode) return true
  const agtNo = String(item.agt_document_no || item.bill_invoice_code || item.invoice_code || '')
  if (detectAgtDocTypeFromNumber(agtNo) === 'FR') return true
  const {
    isPayLogInvoiceMarkedIssued,
  } = require('./agtInvoiceStatusGuard')
  const invoiceDone = isPayLogInvoiceMarkedIssued(item)
  const receiptDone = item.receipt_status == 2 && !item.cancel_receipt_number
  return invoiceDone && receiptDone
}

function isRgAgtIssued(item, agtDocumentNo) {
  const no = String(agtDocumentNo || (item && (item.agt_document_no || item.invoice_code || item.bill_invoice_code)) || '')
  if (detectAgtDocTypeFromNumber(no) === 'RG') return true
  const t = String((item && item.agt_document_type) || '').toUpperCase()
  return t === 'RG'
}

/**
 * 推断 tr_obter_agt_estado 的 document_type（与开票类型一致）
 * 查询时优先按编号前两位字母判断；NC 显式指定时除外
 * @param {Object} [hints]
 * @param {string} [hints.document_type]
 * @param {string} [hints.agt_document_type]
 * @param {string} [hints.payDocType]
 * @param {string} [hints.document_no]
 * @param {Object} [hints.item] 缴费记录等
 * @param {string} [hints.defaultType='FT']
 */
function resolveAgtObterDocumentType(hints) {
  const h = hints || {}
  const pick = (v) => {
    const t = String(v || '').trim().toUpperCase()
    if (t === 'RC') return 'RG'
    return AGT_DOC_TYPE_RE.test(t) ? t : ''
  }

  // 冲红查询必须显式 NC，不可被原票编号（FT/FR）覆盖
  const explicitType = pick(h.document_type)
  if (explicitType === 'NC') return 'NC'

  const item = h.item
  const docNo = String(
    h.document_no || h.documentNo
    || (item && (
      item.agt_document_no
      || item.invoice_code
      || item.bill_invoice_code
      || item.bill_fr_code
      || item.fr_code
      || item.agt_fr_no
      || item.cancel_invoice_number
      || ''
    ))
    || ''
  ).trim()
  // 优先：编号前两位字母（FT/FR/RG/FA/NC）
  const fromNo = detectAgtDocTypeFromNumber(docNo)
  if (fromNo) return fromNo

  if (explicitType) return explicitType

  const payDocUi = String(h.payDocType || '').toUpperCase()
  if (payDocUi === 'RC' || payDocUi === 'RG') return 'RG'

  let docType = pick(h.agt_document_type || h.payDocType)
  if (docType) return docType

  if (item) {
    docType = pick(item.agt_document_type || item.document_type)
    if (docType) return docType
    const frCode = item.bill_fr_code || item.fr_code || item.agt_fr_no
    if (frCode) return 'FR'
    const {
      isPayLogInvoiceMarkedIssued,
    } = require('./agtInvoiceStatusGuard')
    const invoiceDone = isPayLogInvoiceMarkedIssued(item)
    const receiptDone = item.receipt_status == 2 && !item.cancel_receipt_number
    if (invoiceDone && receiptDone && !item.bill_invoice_code && !item.agt_document_no) {
      return 'FR'
    }
  }

  return pick(h.defaultType) || 'FT'
}

/** 提交 obter 时的 document_type：收据查询传 RG */
function normalizeObterDocumentTypeForApi(docType, options) {
  const opts = options || {}
  if (opts.ncOnly) return 'NC'
  const t = String(docType || 'FT').toUpperCase()
  if (t === 'NC') return 'NC'
  if (t === 'RG' || t === 'RC') return 'RG'
  if (t === 'FT' || t === 'FR' || t === 'FA') return t
  return 'FT'
}

/**
 * 组装 tr_obter_agt_estado 请求体（不向后端传 item）
 *
 * 三选一主键：request_id / submission_id / 业务单 ID（user_pay_log_id 或 demand_note_id）
 * document_type：原票 FT/FR/RG；查冲红须传 NC；不传则后端取该业务最新一条
 *
 * @param {Object} data
 * @param {Object} [data.item]              缴费/收费单（仅前端：推断票种、取 id）
 * @param {string} [data.defaultType]       票种推断失败默认 FT
 * @param {boolean} [data.ncQuery]          true：强制 document_type=NC（冲红轮询）
 * @param {string} [data.source_type]       user_pay_log | user_pay_demand_note
 * @param {number} [data.source_id]         与 source_type 搭配
 */
function normalizeObterAgtEstadoParams(data) {
  const raw = Object.assign({}, data || {})
  const item = raw.item
  delete raw.item
  const defaultType = raw.defaultType
  delete raw.defaultType
  const ncQuery = !!raw.ncQuery
  delete raw.ncQuery

  const inferredDoc = resolveAgtObterDocumentType({
    document_type: ncQuery ? 'NC' : raw.document_type,
    document_no: raw.document_no,
    item,
    defaultType,
  })
  const apiDocType = normalizeObterDocumentTypeForApi(inferredDoc, { ncOnly: ncQuery })

  const requestId = String(
    raw.request_id
    || raw.requestID
    || (item && (item.agt_request_id || item.request_id || item.agt_requestId || ''))
    || ''
  ).trim()
  const submissionId = raw.submission_id
    || (item && (item.submission_id || item.agt_submission_id || item.agt_invoice_submission_id))
    || 0

  const sourceType = String(
    raw.source_type || (item && item.source_type) || ''
  ).trim()
  const upId = raw.up_id
    || (sourceType === 'user_payment' ? raw.source_id : 0)
    || 0
  const payLogId = raw.user_pay_log_id
    || (item && sourceType === 'user_pay_log' && item.id)
    || (item && sourceType !== 'user_payment' && !raw.up_id && !sourceType && item.id && !raw.demand_note_id ? item.id : null)
  const demandNoteId = raw.demand_note_id
    || (sourceType === 'user_pay_demand_note' && (raw.source_id || (item && item.id)))
    || 0

  const ncRequestId = String(
    raw.nc_request_id
    || (item && (item.agt_nc_request_id || item.nc_request_id || item.agt_credit_request_id))
    || ''
  ).trim()

  const out = {}
  if (raw.document_no) out.document_no = raw.document_no

  // FT 催缴单冲红：显式 source_type=user_payment
  if (apiDocType === 'NC' && upId && sourceType === 'user_payment' && !ncRequestId) {
    return {
      source_type: 'user_payment',
      up_id: Number(upId),
      document_type: 'NC',
    }
  }
  // NC + 缴费记录：后端契约示例仅 user_pay_log_id + document_type（勿带 source_type / poll）
  if (apiDocType === 'NC' && payLogId && !ncRequestId) {
    return {
      user_pay_log_id: Number(payLogId),
      document_type: 'NC',
    }
  }
  if (apiDocType === 'NC' && ncRequestId) {
    return {
      request_id: ncRequestId,
      document_type: 'NC',
    }
  }

  if (raw.poll != null) out.poll = raw.poll
  if (raw.poll_times != null) out.poll_times = raw.poll_times
  if (raw.poll_interval != null) out.poll_interval = raw.poll_interval

  // 1) request_id（开票成功后推荐）
  if (!ncQuery && requestId) {
    out.request_id = requestId
    out.document_type = apiDocType
    return out
  }
  // 2) submission_id（本地 agt_invoice_submission_id）
  if (!ncQuery && submissionId) {
    out.submission_id = submissionId
    out.document_type = apiDocType
    return out
  }
  // 3) 业务单 ID + 票种
  if (demandNoteId) {
    out.demand_note_id = demandNoteId
    if (sourceType) out.source_type = sourceType
    else out.source_type = 'user_pay_demand_note'
    out.document_type = apiDocType
    return out
  }
  if (upId && sourceType === 'user_payment') {
    out.up_id = Number(upId)
    out.source_type = 'user_payment'
    out.document_type = apiDocType
    return out
  }
  if (payLogId) {
    out.user_pay_log_id = payLogId
    if (sourceType) out.source_type = sourceType
    out.document_type = apiDocType
    return out
  }
  if (raw.source_id && sourceType) {
    out.source_id = raw.source_id
    out.source_type = sourceType
    out.document_type = apiDocType
    return out
  }
  return out
}

/**
 * 推断 obter 实际查法（与 normalizeObterAgtEstadoParams 同源）
 * @returns {'request_id'|'submission_id'|'pay_log'|'pay_log_nc'|'demand_note'|'demand_note_nc'|'source'|'none'}
 */
function resolveAgtObterLookupForm(data) {
  const normalized = normalizeObterAgtEstadoParams(data)
  if (normalized.request_id) return 'request_id'
  if (normalized.submission_id) return 'submission_id'
  if (normalized.demand_note_id) {
    return normalized.document_type === 'NC' ? 'demand_note_nc' : 'demand_note'
  }
  if (normalized.user_pay_log_id) {
    return normalized.document_type === 'NC' ? 'pay_log_nc' : 'pay_log'
  }
  if (normalized.source_id && normalized.source_type) return 'source'
  return 'none'
}

/** 合并开票结果与查询结果的发票号 */
function mergeAgtDocumentNo(issueRes, estadoRes) {
  const fromEstado = getAgtInvoiceData(estadoRes || {})
  const fromIssue = getAgtInvoiceData(issueRes || {})
  return String(
    fromEstado.document_no
    || fromEstado.documentNo
    || fromEstado.invoice_code
    || (fromEstado.submission && (fromEstado.submission.document_no || fromEstado.submission.documentNo))
    || fromIssue.document_no
    || fromIssue.documentNo
    || (fromIssue.submission && (fromIssue.submission.document_no || fromIssue.submission.documentNo))
    || ''
  )
}

/** 仅从 tr_issue_agt_invoice 开票响应取票号 */
function extractAgtDocumentNoFromIssue(issueRes) {
  return mergeAgtDocumentNo(issueRes, null)
}

/**
 * 开票接口已返回 document_no 且无明显失败 → 可跳过 obter、「仍打印」确认，直接打小票
 */
function isAgtIssueDocumentReadyForPrint(issueRes) {
  const doc = extractAgtDocumentNoFromIssue(issueRes)
  if (!doc) return false
  if (isAgtValidationPassed(issueRes)) return true
  const { validationStatus, docStatus } = getAgtDocStatuses(issueRes)
  if (validationStatus === 'I' || docStatus === 'I') return false
  const payload = (issueRes && issueRes.data) || issueRes || {}
  const data = getAgtInvoiceData(issueRes)
  if (payload.success === false || data.success === false) return false
  if (data.submit_result && data.submit_result.success === false) return false
  if (data.error || payload.error) return false
  return true
}

/** 校验通过(V) 或开票已给出可打印票号 */
function shouldDirectPrintAgtAfterIssue(issueRes, finalRes) {
  const res = finalRes || issueRes
  if (isAgtValidationPassed(res)) return true
  return isAgtIssueDocumentReadyForPrint(issueRes)
}

/** AGT 买方 NIF 兜底占位值（未标识买方的国内纳税人可用） */
const AGT_DEFAULT_CUSTOMER_TAX_ID = '999999999'

/**
 * AGT customer_tax_id（买方 NIF）
 * 优先级：显式入参 > 水表 NIF（meter.nif / meter.user_card）> 999999999 占位
 * @param {Object} [meter] 水表/用户对象
 * @param {string} [explicitTaxId] 显式传入的税号（最高优先）
 * @returns {string}
 */
function resolveAgtCustomerTaxId(meter, explicitTaxId) {
  const pick = (v) => {
    if (v === null || v === undefined) return ''
    const t = String(v).trim()
    return t && t !== 'undefined' && t !== 'null' ? t : ''
  }
  const explicit = pick(explicitTaxId)
  if (explicit) return explicit
  const m = meter || {}
  return pick(m.nif) || pick(m.user_card) || pick(m.tax_id) || pick(m.taxId) || AGT_DEFAULT_CUSTOMER_TAX_ID
}

/**
 * 临时测试开关：FT 流程跳过 AGT 开票
 * true  = FT 收款后不调 tr_issue_agt_invoice / tr_obter_agt_estado，直接本地打印
 * false = 恢复正常（走 AGT 开票后再打印）  ← 当前状态
 * 只影响 FT；FR / RG / FA / NC 不受影响。
 */
const AGT_FT_SKIP = false

/**
 * 是否跳过 AGT 开票（仅 FT 生效）
 * @param {string} [payDocType] FT / FR / RG / FA
 * @returns {boolean}
 */
function isAgtFtSkipped(payDocType) {
  if (!AGT_FT_SKIP) return false
  return String(payDocType || '').toUpperCase() === 'FT'
}

/** 本地（非 AGT）单号候选字段，按优先级排列 */
const LOCAL_DOC_NO_FIELDS = [
  'invoice_number',
  'receipt_number',
  'local_invoice_code',
  'invoice_code',
  'order_no',
  'doc_number',
  'bill_code',
]

/**
 * 解析小票要打印的订单号（催缴单号 order_no）
 * 数据源可以是对象（缴费记录 / 催缴单）或数组（缴费单列表 / 催缴单列表），
 * 按传入顺序取第一个非空 order_no。
 * @param {...any} sources
 * @returns {string}
 */
function resolvePrintOrderNo(...sources) {
  const pick = (v) => {
    if (v === null || v === undefined) return ''
    const t = String(v).trim()
    return t && t !== 'undefined' && t !== 'null' ? t : ''
  }
  const fromOne = (obj) => {
    if (!obj || typeof obj !== 'object') return ''
    return pick(obj.order_no || obj.orderNo || obj.order_number)
  }
  for (const src of sources) {
    if (!src) continue
    if (Array.isArray(src)) {
      for (let i = 0; i < src.length; i++) {
        const no = fromOne(src[i])
        if (no) return no
      }
      continue
    }
    const no = fromOne(src)
    if (no) return no
  }
  return ''
}

/**
 * 本地单号兜底：未接 AGT 时也能拿到可打印的单号
 * 优先级：显式入参 > 来源对象上的候选字段
 * @param {Object} [source] 收费单 / 缴费记录 / 接口响应
 * @param {string} [explicit] 显式单号（最高优先）
 * @param {string[]} [fields] 候选字段（默认 LOCAL_DOC_NO_FIELDS）
 * @returns {string}
 */
function resolveLocalDocNo(source, explicit, fields) {
  const pick = (v) => {
    if (v === null || v === undefined) return ''
    const t = String(v).trim()
    return t && t !== 'undefined' && t !== 'null' ? t : ''
  }
  const direct = pick(explicit)
  if (direct) return direct
  const s = source || {}
  const list = fields && fields.length ? fields : LOCAL_DOC_NO_FIELDS
  for (let i = 0; i < list.length; i++) {
    const v = pick(s[list[i]])
    if (v) return v
  }
  return ''
}

module.exports = {
  wxAsyncApi,
  debounce,
  throttle,
  fmoney,
  parseMoneyNumber,
  judgmentData,
  handleTimeValue,
  AGT_DEFAULT_CUSTOMER_TAX_ID,
  resolveAgtCustomerTaxId,
  AGT_FT_SKIP,
  isAgtFtSkipped,
  LOCAL_DOC_NO_FIELDS,
  resolveLocalDocNo,
  resolvePrintOrderNo,
  getAgtErrorDescription,
  isAgtRegistarUnauthorized,
  getAgtInvoiceData,
  getAgtValidationErrors,
  getAgtDocStatuses,
  isAgtValidationPending,
  isAgtValidationPassed,
  extractAgtRequestId,
  mergeAgtDocumentNo,
  extractAgtDocumentNoFromIssue,
  isAgtIssueDocumentReadyForPrint,
  shouldDirectPrintAgtAfterIssue,
  getAgtPayLogBusinessStatus,
  isAgtPayLogRedInkDone,
  isAgtObterNcResponse,
  mergePayLogItemFromAgtObter,
  resolveAgtPayLogDeleteGate,
  detectAgtDocTypeFromNumber,
  getUserPaymentDocType,
  isUserPaymentFtIssued,
  isUserPaymentFrIssued,
  isUserPaymentRgIssued,
  resolveAgtObterDocumentType,
  normalizeObterAgtEstadoParams,
  resolveAgtObterLookupForm,
  normalizeObterDocumentTypeForApi,
  resolveAgtIssueDocumentType,
  isAgtDocumentFr,
  isFrCombinedIssued,
  isRgAgtIssued,
  ...require('./agtInvoiceStatusGuard'),
}