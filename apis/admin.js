import {
  httpRequest
} from '../utils/request'

// 员工认证
export const employeeCertification = (data) => {
  const baseUrl = getApp().globalData.baseUrl
  return httpRequest({
    url: `${baseUrl}/api/wx/rs/rs_bind_admin`,
    method: 'POST',
    data
  })
}

// 判断用户是否存在 查询用户现在用水量
export const isAdmin = (data) => {
  const baseUrl = getApp().globalData.baseUrl
  return httpRequest({
    url: `${baseUrl}/api/wx/fb/fb_search_wm`,
    method: 'POST',
    data
  })
}
// 获取收费及目标
export const getTrPriceList = (data) => {
  const baseUrl = getApp().globalData.baseUrl
  return httpRequest({
    url: `${baseUrl}/api/wx/tr/tr_price_list`,
    method: 'POST',
    data
  })
}
// 创建收费账单
export const createPayDemandNote = (data) => {
  const baseUrl = getApp().globalData.baseUrl
  return httpRequest({
    url: `${baseUrl}/api/wx/tr/tr_create_pay_demand_note`,
    method: 'POST',
    data
  })
}

// 收费项目列表
export const getDemandNoteList = (data) => {
  const baseUrl = getApp().globalData.baseUrl
  return httpRequest({
    url: `${baseUrl}/api/wx/tr/tr_get_demand_note_list`,
    method: 'POST',
    data
  })
}
//  收费项目缴费
export const payDemandNote= (data) => {
  const baseUrl = getApp().globalData.baseUrl
  return httpRequest({
    url: `${baseUrl}/api/wx/tr/tr_pay_demand_note`,
    method: 'POST',
    data
  })
}
//  修改缴费项目收据的开发票状态'
export const setBillInvoiceCode= (data) => {
  const baseUrl = getApp().globalData.baseUrl
  return httpRequest({
    url: `${baseUrl}/api/wx/tr/tr_bill_invoice_code`,
    method: 'POST',
    data
  })
}
// 形式发票转换
export const trUpPayDemandMote = (data) => {
  const baseUrl = getApp().globalData.baseUrl
  return httpRequest({
    url: `${baseUrl}/api/wx/tr/tr_up_pay_demand_note`,
    method: 'POST',
    data
  })
}
// 计算其他收费项目应收费用
export const getTrDemandNoteTotalMoney = (data) => {
  const baseUrl = getApp().globalData.baseUrl
  return httpRequest({
    url: `${baseUrl}/api/wx/tr/tr_demand_note_total_money`,
    method: 'POST',
    data
  })
}

// 删除缴费单（仅未付款可删）
export const deletePayDemandNote = (data) => {
  const baseUrl = getApp().globalData.baseUrl
  return httpRequest({
    url: `${baseUrl}/api/wx/tr/tr_delete_pay_demand_note`,
    method: 'POST',
    data
  })
}

/**
 * AGT 电子发票开具
 * POST /api/wx/tr/tr_issue_agt_invoice
 * 后端封装 solicitarSerie + registarFactura + obterEstado 全流程
 *
 * @param {Object} data 请求体
 * @param {string} data.document_type  AGT 票据类型（必填）
 *   - FT  发票（催缴单不收款，直接开票，source_type=user_payment）
 *   - FR  发票/收据（收款后开票，仍挂缴费记录）
 *   - FA  预付款发票
 *   - RG  收据
 * @param {number} [data.poll=1]           是否轮询 AGT 开票状态：1 是，0 否
 * @param {number} [data.poll_times=5]     轮询最大次数
 * @param {number} [data.poll_interval=3]  轮询间隔（秒）
 * @param {string} [data.customer_tax_id]  买方税号（AGT customerTaxID / NIF）
 *   取值优先级：接口入参 > water_meter.nif/user_card > 999999999（最终消费者占位）
 * @param {string} [data.company_name]     买方名称（可选）；不传时默认用水表户名
 * @param {string} [data.schema_version]   AGT schema 版本，须 2.x（如 "2.0"）；1.2 已不被 AGT 支持
 *
 * --- 催缴单（user_payment）---
 * @param {string} data.source_type  固定为 user_payment
 * @param {number} [data.up_id]      单张催缴单 ID
 * @param {number[]} [data.up_ids]   合开时多张催缴单（须同一水表）
 *
 * --- 其他收费缴费单（user_pay_demand_note）---
 * @param {string} data.source_type  固定为 user_pay_demand_note
 * @param {number} data.source_id    其他收费缴费单 ID（demand_note_id）
 *   - FT  不收款，直接按收费单开票
 *   - FR  当场付款后开票
 *   - RG  已开 FT 并收款后开收据核销
 *
 * --- 预交费等支付记录（user_pay_log）---
 * @param {string} [data.source_type]  user_pay_log
 * @param {number} [data.source_id]    缴费记录 ID
 *
 * @example 催缴单开 FT（不收款）
 * issueAgtInvoice({
 *   document_type: 'FT',
 *   poll: 0,
 *   source_type: 'user_payment',
 *   up_id: 1001,
 *   customer_tax_id: '5601022917',
 *   schema_version: '2.0',
 * })
 *
 * @example 催缴单当场付款开 FR
 * issueAgtInvoice({ document_type: 'FR', poll: 0, source_type: 'user_payment', up_id: 1001, customer_tax_id: '5601022917' })
 *
 * @example 已开 FT 后收款补开 RG
 * issueAgtInvoice({ document_type: 'RG', poll: 0, source_type: 'user_payment', up_id: 1001 })
 *
 * @returns {Promise} 成功时 data 含 AGT 返回信息，常见字段：documentNo / document_no / invoice_no
 */
export const issueAgtInvoice = (data) => {
  const baseUrl = getApp().globalData.baseUrl
  // AGT 2026 起要求 schemaVersion 2.x；1.2 会返回 E99
  const payload = Object.assign({
    schema_version: '2.0',
    schemaVersion: '2.0',
  }, data || {})
  return httpRequest({
    url: `${baseUrl}/api/wx/tr/tr_issue_agt_invoice`,
    method: 'POST',
    data: payload,
    timeout: 60000,
  })
}

/**
 * 查询 AGT 校验状态（obterEstado）
 * POST /api/wx/tr/tr_obter_agt_estado
 *
 * 主键：request_id / submission_id / 催缴单 up_id / demand_note_id
 * 催缴单查询传 up_id（或 source_type=user_payment）；不再用缴费记录 ID
 * document_type：原票 FT、FR、RG；查冲红传 NC；可不传（取该业务最新一条）
 * 查法由 `utils/util.js` `normalizeObterAgtEstadoParams` 统一组装，页面勿手拼冲突字段。
 *
 * @param {string} [data.request_id]
 * @param {number} [data.submission_id]     本地 agt_invoice_submission_id
 * @param {number} [data.up_id]             催缴单 ID
 * @param {number} [data.user_pay_log_id]   仅预交费等支付记录场景
 * @param {number} [data.demand_note_id]
 * @param {number} [data.source_id]
 * @param {string} [data.source_type]       user_payment | user_pay_log | user_pay_demand_note
 * @param {string} [data.document_type]     FT / FR / RG / NC
 * @param {boolean} [data.ncQuery]          true → 强制 NC（冲红轮询）
 *
 * 响应关注：invoice_ok、validation_status(V|I|P)、document_no、rate_limited（约 2 分钟后再查）
 */
export const obterAgtEstado = (data) => {
  const util = require('../utils/util')
  // 单次 HTTP 只查一次 AGT；轮询由 issueAgtInvoiceThenQueryEstado / 页面间隔重试完成
  const payload = Object.assign({
    poll: 0,
    poll_times: 0,
    poll_interval: 0,
  }, util.normalizeObterAgtEstadoParams(data))
  const baseUrl = getApp().globalData.baseUrl
  return httpRequest({
    url: `${baseUrl}/api/wx/tr/tr_obter_agt_estado`,
    method: 'POST',
    data: payload,
    timeout: 60000,
  })
}

/**
 * AGT 贷项通知单（NC 冲红）
 * POST /api/wx/tr/tr_issue_agt_credit_note
 *
 * @param {Object} data
 * @param {number} [data.up_id]          催缴单 ID（合开时传任意一张即可冲整张票）
 * @param {string} [data.source_type]    催缴单固定 user_payment
 * @param {number} [data.user_pay_log_id] 仅预交费等仍挂支付记录的场景
 * @param {string} [data.reason]         冲红原因
 * @param {number} [data.poll=1]
 * @param {number} [data.poll_times=5]
 * @param {number} [data.poll_interval=3]
 *
 * 催缴单示例：{ source_type: 'user_payment', up_id, reason, poll: 0 }
 * 其他收费单示例：{ source_type: 'user_pay_demand_note', demand_note_id, reason, poll: 0 }
 */
export const issueAgtCreditNote = (data) => {
  const baseUrl = getApp().globalData.baseUrl
  return httpRequest({
    url: `${baseUrl}/api/wx/tr/tr_issue_agt_credit_note`,
    method: 'POST',
    data: data || {},
    timeout: 60000,
  })
}

/**
 * 按催缴单反查同票缴费单
 * POST /api/wx/tr/tr_agt_payment_invoices
 * @param {number} data.up_id
 */
export const getAgtPaymentInvoices = (data) => {
  const baseUrl = getApp().globalData.baseUrl
  return httpRequest({
    url: `${baseUrl}/api/wx/tr/tr_agt_payment_invoices`,
    method: 'POST',
    data: data || {},
  })
}

function delayMs(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function pickAgtRequestId(res) {
  const root = res || {}
  const data = root.data || root
  const inner = data.data || data
  const submission = inner.submission || {}
  return String(
    inner.request_id
    || inner.requestID
    || submission.request_id
    || (inner.submit_result && inner.submit_result.data && inner.submit_result.data.requestID)
    || ''
  )
}

/** 开票后/续查状态：最多 3 次，间隔 30s；仍 pending（如 E92）则返回，由页面决定「仍打印」 */
export const AGT_OBTER_INTERVAL_SEC = 30
export const AGT_OBTER_MAX_TIMES = 3

/**
 * 统一 obter 轮询（有票号时按编号前两位判类型）
 * @param {Object} queryParams 同 obterAgtEstado
 * @param {Object} [options]
 * @param {number} [options.maxTimes]
 * @param {number} [options.intervalSec]
 * @returns {Promise<{finalRes:any, request_id:string, issueRes:null}>}
 */
export const pollObterAgtEstadoUntilDone = (queryParams, options) => {
  const util = require('../utils/util')
  const opts = options || {}
  const maxTimes = opts.maxTimes != null ? Number(opts.maxTimes) : AGT_OBTER_MAX_TIMES
  const intervalMs = (opts.intervalSec != null
    ? Number(opts.intervalSec)
    : AGT_OBTER_INTERVAL_SEC) * 1000
  const qp = Object.assign({}, queryParams || {})
  let pollCount = 0
  const run = () => {
    return obterAgtEstado(qp).then((estadoRes) => {
      pollCount += 1
      const requestId = util.extractAgtRequestId(estadoRes) || qp.request_id || ''
      if (util.isAgtValidationPassed(estadoRes)) {
        return { finalRes: estadoRes, request_id: requestId, issueRes: null }
      }
      const { validationStatus, docStatus } = util.getAgtDocStatuses(estadoRes)
      if (validationStatus === 'I' || docStatus === 'I') {
        return { finalRes: estadoRes, request_id: requestId, issueRes: null }
      }
      if (util.isAgtValidationPending(estadoRes) || pollCount >= maxTimes) {
        return { finalRes: estadoRes, request_id: requestId, issueRes: null }
      }
      return delayMs(intervalMs).then(run)
    })
  }
  return run()
}

/**
 * 开票成功后用 request_id 调用 tr_obter_agt_estado 查询校验结果
 * 仅 invoice_ok===true 或 validation_status===V 视为校验通过
 * 默认最多查 max_poll_times 次；仍 pending（如 E92）则返回，由页面决定「仍打印」
 *
 * @param {Object} issueData 同 issueAgtInvoice（建议 poll:0，由前端查状态）
 * @param {Object} [options]
 * @param {number} [options.poll_interval=30]  轮询间隔（秒）
 * @param {number} [options.max_poll_times=3] 最多查询次数（0=开票后不查）
 * @returns {Promise<{issueRes:any, estadoRes:any, finalRes:any, request_id:string}>}
 */
export const issueAgtInvoiceThenQueryEstado = (issueData, options) => {
  const opts = options || {}
  const pollIntervalMs = (opts.poll_interval != null
    ? Number(opts.poll_interval)
    : AGT_OBTER_INTERVAL_SEC) * 1000
  const maxPollTimes = opts.max_poll_times != null
    ? Number(opts.max_poll_times)
    : AGT_OBTER_MAX_TIMES
  const util = require('../utils/util')
  // 开票阶段不让后端轮询 obterEstado，统一由前端查询
  const issuePayload = Object.assign({}, issueData || {}, {
    poll: 0,
    poll_times: 0,
  })

  return issueAgtInvoice(issuePayload).then((issueRes) => {
    // 开票接口已直接返回 V，无需再查
    if (util.isAgtValidationPassed(issueRes)) {
      return {
        issueRes,
        estadoRes: null,
        finalRes: issueRes,
        request_id: pickAgtRequestId(issueRes),
      }
    }
    // 开票已返回票号：不再轮询 obter（首次打印由页面直接打小票）
    if (util.isAgtIssueDocumentReadyForPrint(issueRes)) {
      return {
        issueRes,
        estadoRes: null,
        finalRes: issueRes,
        request_id: pickAgtRequestId(issueRes),
      }
    }
    const requestId = pickAgtRequestId(issueRes)
    if (!requestId || maxPollTimes <= 0) {
      return {
        issueRes,
        estadoRes: null,
        finalRes: issueRes,
        request_id: requestId || '',
      }
    }

    const queryDocType = String(issuePayload.document_type || 'FT').toUpperCase()
    const issueDocNo = util.mergeAgtDocumentNo(issueRes, null)
    let pollCount = 0
    const runQuery = () => {
      // 有票号时按编号前两位判断类型；否则回退开票时的 document_type
      const obterBody = {
        request_id: requestId,
        defaultType: queryDocType,
      }
      if (issueDocNo) {
        obterBody.document_no = issueDocNo
      } else {
        obterBody.document_type = queryDocType
      }
      return obterAgtEstado(obterBody).then((estadoRes) => {
        pollCount += 1
        if (util.isAgtValidationPassed(estadoRes)) {
          return {
            issueRes,
            estadoRes,
            finalRes: estadoRes,
            request_id: requestId,
          }
        }
        const { validationStatus, docStatus } = util.getAgtDocStatuses(estadoRes)
        // 明确无效，或已达查询上限（含 E92 处理中）→ 返回给页面
        if (validationStatus === 'I' || docStatus === 'I' || pollCount >= maxPollTimes) {
          return {
            issueRes,
            estadoRes,
            finalRes: estadoRes,
            request_id: requestId,
          }
        }
        return delayMs(pollIntervalMs).then(() => runQuery())
      }).catch((err) => {
        // 查询接口本身失败（网络/5xx）：不丢开票返回，交给页面按「已登记票号」处理
        console.log('obterAgtEstado 查询失败，保留开票结果', err)
        return {
          issueRes,
          estadoRes: null,
          finalRes: issueRes,
          request_id: requestId,
          query_failed: true,
        }
      })
    }
    return runQuery()
  })
}