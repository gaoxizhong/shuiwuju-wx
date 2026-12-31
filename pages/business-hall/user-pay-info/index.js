// pages/query-water/status/print-info/index.js
const app = getApp()
let lang = app.globalData.lang
const blueToolth = require('../../../utils/bluetoolth')
const {
  arrEncoderCopy,
  maybeAppendAgtInvoiceQr,
} = require('./../../../utils/print')
const {
  getStoredConnectDevice,
  runAfterBluetoothGate,
} = require('../../../utils/printBluetoothGate')
const {
  fetchAgtCustomerTaxId,
} = require('../../../utils/agtCustomerTaxId')

const {
  wxAsyncApi,judgmentData,handleTimeValue,fmoney,
  getAgtInvoiceData,isAgtValidationPassed,isAgtValidationPending,mergeAgtDocumentNo,
  extractAgtRequestId,
  getAgtValidationErrors,
  isAgtRegistarUnauthorized,
  resolvePrintOrderNo,
  isFrCombinedIssued,
  isAgtDocumentFr,
  isRgAgtIssued,
  detectAgtDocTypeFromNumber,
  getAgtDocStatuses,
  mergePayLogItemFromAgtObter,
} = require('../../../utils/util')
const {
  getUserPayItemDetail,
  getUserBluetoolthInfoData,
} = require('../../../apis/water')
import {
  obterAgtEstado,
  issueAgtInvoiceThenQueryEstado,
  pollObterAgtEstadoUntilDone,
} from '../../../apis/admin'
Page({

  /**
   * 页面的初始数据
   */
  data: {
    lang: lang.userWaterInfo,
    btnName: lang.btnName,
    langDialog: lang.dialog,
    bluetoolthDevice: lang.admin.bluetoolthDevice,
    from: {},
    printDeviceInfo: null,

    showResult: false,
    check_result: '',
    check_detail: '',
    check_detail_error: false,
    size: {
      maxHeight: 100,
      minHeight: 100
    },
    last_reading:'',
    last_time:'',
    arrears_money_sum:'',
    paid_total_money: '',
    no_error: false,
    payStatusList: [
      {key: 1,title: "Numerário"},
      {key: 2,title: "Cartão Multicaixa"},
      {key: 3,title: "Pagamento bancário"},
    ],
    print_type: '',
    pay_way:'',
    pay_text:'',
    receiptInfo:'', //  收据
    invoiceInfo:'',//  发票
    pay_success: false,
    user_payment_info: [], // 缴费记录下的缴费单信息
    total_water: 0, // 总用水量
    is_return: true,
    invoice_code: '', // 发票号
    source: '',
    password_layer: false,
    operator_name: '',
    name_error: false,
    operatorNameList: [],
    is_operatorLsPop: false,
    del_admin_id: '',
    item: {},
    cancelShowPop: false,
    cancelList: [], // 取消原因
    selt_cancel_status: {}, // 选中的取消原因
    status_type: '',
    agt_status_text: '',
    agt_receipt_status_text: '',
    agt_fr_status_text: '',
    agt_nc_status_text: '',
    agtDocRows: [],
    relatedBills: [],
    relatedBillsExpanded: false,
    querying_agt: false,
    submitting_agt_ft: false,
    canIssueAgtFt: false,
    pendingPrintFlow: '',
    fromPay: false,
    invoiceMode: '',
    invoiceHint: '',
    invoiceBusy: false,
    issuingFt: false,
  },

  /**
   * 生命周期函数--监听页面加载
   */
  onLoad(options) {
    lang = app.globalData.lang
    this.setData({
      lang: lang.userWaterInfo,
      btnName: lang.btnName,
      langDialog: lang.dialog,
      bluetoolthDevice: lang.admin.bluetoolthDevice
    })
    let rawItem = options.item || '{}'
    try {
      rawItem = decodeURIComponent(rawItem)
    } catch (e) {}
    let item = JSON.parse(rawItem);
    console.log(item)

    const {
      id,
      wm_no,
      wm_name,
      total_money,
      pay_time,
      discount_money,
      invoice_code,
      operator_name,
      pay_way
    } = item;
    const source = options.source; // 'search-person' 查表员-- pos机子 ,'business-hall'  营业厅
    const fromPay = options.fromPay === '1' || options.fromPay === 1
    this.setData({
      from: {
        id,
        wm_no,
        wm_name,
        total_money,
        pay_time,
        discount_money
      },
      item,
      invoice_code,
      pay_way,
      source,
      operator_name,
      fromPay,
      relatedBillsExpanded: fromPay,
    })
    if(item.del_admin_id){
      this.setData({
        del_admin_id: item.del_admin_id
      })
    }
    this.syncCanIssueAgtFt(item)
    this.refreshAgtDocStatusPanel()
    this.getUserPayItemDetail(id)
  },

  mapPayLogFieldStatus(item, field) {
    const langUi = this.data.lang || {}
    const it = item || {}
    const cancelled = field === 'receipt'
      ? !!it.cancel_receipt_number
      : !!it.cancel_invoice_number
    if (cancelled) {
      return { text: langUi.yqx_status || '', tone: 'muted' }
    }
    const raw = field === 'receipt' ? it.receipt_status : it.invoice_status
    const s = Number(raw)
    const map = {
      1: { text: field === 'receipt' ? langUi.wkj_receipt_status : langUi.wkj_status, tone: 'warn' },
      2: { text: langUi.ykj_status, tone: 'ok' },
      3: { text: langUi.bk_status, tone: 'muted' },
      4: { text: langUi.kjz_status, tone: 'pending' },
      5: { text: langUi.kjsb_status, tone: 'error' },
      6: { text: langUi.ncDone || langUi.yqx_status, tone: 'muted' },
    }
    return map[s] || { text: langUi.wkj_status || '', tone: 'warn' }
  },

  refreshAgtDocStatusPanel() {
    const item = this.data.item || {}
    const langUi = this.data.lang || {}
    const code = String(item.invoice_code || item.bill_invoice_code || item.agt_document_no || '').trim()
    const codeType = detectAgtDocTypeFromNumber(code)
    const agtType = String(item.agt_document_type || '').toUpperCase()
    const frIssued = isFrCombinedIssued(item) || isAgtDocumentFr(item)
    // 仅当编号确为 RG 时才视为 AGT 收据已开；勿把 FR 发票号传给 isRgAgtIssued
    const rgCode = codeType === 'RG' ? code : ''
    const rgIssued = isRgAgtIssued(item, rgCode)
    const ncDone = !!(item.cancel_invoice_number)
      || Number(item.invoice_status) === 6
      || Number(item.agt_business_status) === 6
    const invoiceLocal = this.mapPayLogFieldStatus(item, 'invoice')
    const rgLocal = this.mapPayLogFieldStatus(item, 'receipt')
    const hints = {
      FT: this.data.agt_status_text,
      FR: this.data.agt_fr_status_text,
      RG: this.data.agt_receipt_status_text,
      NC: this.data.agt_nc_status_text,
    }
    // FT/FR 共用 invoice_status / invoice_code，合并为一行「发票类型」
    const invoiceDocType = (codeType === 'FT' || codeType === 'FR' || codeType === 'FA')
      ? codeType
      : (frIssued || agtType === 'FR' ? 'FR' : '')
        || (agtType === 'FT' ? 'FT' : '')
        || (Number(item.invoice_status) !== 1 || code ? 'FT' : '')
    const invoiceDocNo = (codeType === 'FT' || codeType === 'FR' || codeType === 'FA' || !codeType)
      ? code
      : ''
    const invoiceDocNoFinal = invoiceDocNo
      || (frIssued ? String(item.bill_fr_code || item.fr_code || item.agt_fr_no || '').trim() : '')
    const invoiceTitleBase = langUi.invoiceTypeLabel || '发票类型'
    const invoiceTitle = invoiceDocType
      ? `${invoiceTitleBase} · ${invoiceDocType}`
      : invoiceTitleBase
    const invoiceHint = (invoiceDocType === 'FR' ? hints.FR : hints.FT) || hints.FT
    const invoiceStatusNum = Number(item.invoice_status)
    const receiptStatusNum = Number(item.receipt_status)
    const receiptNo = String(item.receipt_number || item.agt_rg_no || item.receipt_code || '').trim()
    const receiptNoType = detectAgtDocTypeFromNumber(receiptNo)
    // receipt_number 若是 FR/FT，不能当成这张缴费记录已开 RG
    const receiptNoIsInvoice = receiptNoType === 'FR' || receiptNoType === 'FT' || receiptNoType === 'FA'
    const rgNo = receiptNoType === 'RG' ? receiptNo : rgCode
    const rgIssuedNow = !receiptNoIsInvoice && (
      !!rgNo
      || rgIssued
      || (receiptStatusNum === 2 && !item.cancel_receipt_number)
    )
    const rgDocNo = rgIssuedNow ? rgNo : ''
    // 已开 FR（发票/收据二合一）后不应再把本地 receipt_status 显示成「AGT RG 已开具」
    const rgStatusLocal = frIssued
      ? { text: langUi.docFrReplaced || '已由 FR 开具', tone: 'muted' }
      : (receiptNoIsInvoice
        ? { text: langUi.wkj_receipt_status || '未开具收据', tone: 'warn' }
        : (rgIssuedNow ? { text: langUi.ykj_status, tone: 'ok' } : rgLocal))
    const ncDocNo = String(item.cancel_invoice_number || '').trim()
    const source = this.data.source
    const isReturn = !!this.data.is_return
    const canPrintRg = isReturn && !frIssued && !receiptNoIsInvoice && rgIssuedNow
    // AGT 模块不展示 FT，始终展示 FR
    const frDocNo = (codeType === 'FR' ? code : '')
      || String(item.bill_fr_code || item.fr_code || item.agt_fr_no || '').trim()
    const frRowIssued = frIssued || detectAgtDocTypeFromNumber(frDocNo) === 'FR'
    const frStatusNum = frRowIssued
      ? (invoiceStatusNum === 1 ? 2 : invoiceStatusNum)
      : 1
    const frLocal = frRowIssued
      ? this.mapPayLogFieldStatus(Object.assign({}, item, { invoice_status: frStatusNum }), 'invoice')
      : { text: langUi.wkj_status || langUi.docFrNa || '未开具', tone: 'warn' }
    const canQueryFr = frRowIssued
      && frStatusNum !== 1
      && frStatusNum !== 2
      && !item.cancel_invoice_number
    const canPrintFr = isReturn && frRowIssued
      && frStatusNum === 2 && !!frDocNo && !item.cancel_invoice_number

    const rows = []
    rows.push({
      key: 'FR',
      title: langUi.docFrLabel || 'FR',
      local: frLocal,
      docNo: frRowIssued ? frDocNo : '',
      agtHint: hints.FR,
      canQuery: canQueryFr,
      actionType: canPrintFr ? 'print' : '',
      actionLabel: canPrintFr ? (langUi.printFrShort || '打印FR') : '',
      actionDisabled: !canPrintFr,
    })
    rows.push(
      {
        key: 'RG',
        title: langUi.docRgLabel || 'RG',
        local: rgStatusLocal,
        docNo: rgDocNo,
        agtHint: frIssued ? '' : hints.RG,
        canQuery: !frIssued
          && !item.cancel_receipt_number
          && receiptStatusNum !== 1
          && receiptStatusNum !== 2,
        actionType: canPrintRg ? 'print' : '',
        actionLabel: canPrintRg ? (langUi.printRgShort || langUi.printDocBtn) : '',
        actionDisabled: !canPrintRg,
      },
      {
        key: 'NC',
        title: langUi.docNcLabel || 'NC',
        local: ncDone
          ? { text: langUi.ncDone || '已冲红', tone: 'muted' }
          : { text: langUi.ncNone || '未冲红', tone: 'warn' },
        docNo: ncDocNo,
        agtHint: hints.NC,
        canQuery: ncDone || !!item.cancel_invoice_number
          || Number(item.invoice_status) === 6
          || Number(item.agt_business_status) === 6
          || !!(item.agt_nc_request_id || item.nc_request_id),
        actionType: '',
        actionLabel: '',
        actionDisabled: true,
      },
    )
    this.setData({ agtDocRows: rows })
  },

  onAgtDocRowAction(e) {
    const ds = (e && e.currentTarget && e.currentTarget.dataset) || {}
    const doc = String(ds.doc || 'FT').toUpperCase()
    const actionType = String(ds.actionType || '')
    if (actionType === 'issue') {
      return
    }
    if (actionType === 'print') {
      if (!this.data.is_return) {
        return
      }
      if (doc === 'RG') {
        this.printWaterInfo()
        return
      }
      if (doc === 'FR' || doc === 'FA') {
        this.blueToothInvoice()
      }
    }
  },

  submitAgtDocIssue(e) {
    if (this.data.submitting_agt_ft || !this.data.is_return) {
      return
    }
    const doc = String((e && e.currentTarget && e.currentTarget.dataset.doc) || '').toUpperCase()
    if (doc === 'FT') {
      return
    }
    const langUi = this.data.lang || {}
    wx.showToast({
      title: langUi.docIssueElsewhere || '请在对应收款页开具',
      icon: 'none',
      duration: 2500,
    })
  },

  /** 缴费记录不再开具 FT */
  canIssueAgtFtByItem() {
    return false
  },

  syncCanIssueAgtFt(item) {
    const it = item || this.data.item
    this.setData({
      canIssueAgtFt: this.canIssueAgtFtByItem(it),
    })
    this.refreshAgtDocStatusPanel()
  },

  buildAgtFtParams() {
    const item = this.data.item || {}
    const from = this.data.from || {}
    const payLogId = item.id || from.id
    const companyName = item.wm_name || from.wm_name || ''
    // customer_tax_id：取水表用户信息里的 NIF；本地取不到则按 wm_no 拉取
    return fetchAgtCustomerTaxId({
      wm_no: item.wm_no || from.wm_no,
      meter: item.water_meter || item.meter || from.water_meter || from.meter,
    }).then((customerTaxId) => {
      const params = {
        document_type: 'FT',
        poll: 0,
        poll_times: 0,
        poll_interval: 3,
        source_type: 'user_pay_log',
        source_id: payLogId,
        customer_tax_id: customerTaxId,
      }
      if (companyName) {
        params.company_name = companyName
      }
      return params
    })
  },

  patchLocalInvoiceStatus(invoiceStatus, extra) {
    const item = Object.assign({}, this.data.item, extra || {}, {
      invoice_status: invoiceStatus,
    })
    this.setData({
      item,
      invoice_code: extra && extra.invoice_code != null
        ? extra.invoice_code
        : this.data.invoice_code,
    })
    this.syncCanIssueAgtFt(item)
  },

  submitAgtFt() {
    return
  },

  onShow(){
    this.setData({
      is_return: true
    })
    this.resumePendingPrintFlow()
  },

  resumePendingPrintFlow() {
    const flow = this.data.pendingPrintFlow
    if (!flow || !getStoredConnectDevice()) {
      return
    }
    this.setData({ pendingPrintFlow: '' })
    const that = this
    if (flow === 'detail_receipt_print') {
      that.getUserBluetoolthInfoData(that.blueToothPrint)
      return
    }
    if (flow === 'detail_invoice_print') {
      that.getUserBluetoolthInfoData(that.blueToothPrint)
      return
    }
    if (flow === 'detail_issue_fr') {
      that.issuePayLogFr()
      return
    }
    if (flow === 'detail_issue_rg') {
      that.issuePayLogRg()
    }
  },
  // 获取当前缴费记录下的 包含的缴费单数据
  getUserPayItemDetail(i){
    let that = this;
    const id = i;
    const params = {
      user_pay_log_id: id,
    }
    getUserPayItemDetail(params).then(res => {
      let infoData = res.data.list || []; // 当前缴费记录下的 包含的缴费单数据
      let pay_way = that.data.pay_way;
      const relatedBills = that.mapRelatedPaymentBills(infoData)
        this.setData({
          infoData,
          relatedBills,
        })
        const payStatusList = that.data.payStatusList;
        payStatusList.forEach( ele =>{
          if(ele.key == pay_way){
            that.setData({
              pay_text: ele.title
            })
          }
        })
        that.preparePayLogInvoiceMode()
    }).catch((res) => {
      wx.showToast({
        title: res.desc,
        icon: 'none',
        duration: 2000
      })
    })
  },

  toggleRelatedBills() {
    this.setData({
      relatedBillsExpanded: !this.data.relatedBillsExpanded,
    })
  },
  mapRelatedPaymentBills(list) {
    return (Array.isArray(list) ? list : []).map((item) => {
      const relation = item.user_pay_payment_relation || {}
      const price = relation.pay_money != null && relation.pay_money !== ''
        ? relation.pay_money
        : ''
      const agt = item.agt_invoice || {}
      const code = String(
        (String(agt.document_type || '').toUpperCase() === 'FT' ? agt.document_no : '')
        || item.invoice_code
        || item.bill_invoice_code
        || item.agt_document_no
        || ''
      ).trim()
      const codeType = detectAgtDocTypeFromNumber(code)
      const ftNo = codeType === 'FT' ? code : ''
      const frNo = codeType === 'FR' ? code : ''
      const invoiceStatus = Number(item.invoice_status)
      return {
        up_id: item.up_id || item.user_payment_id || item.id || '',
        order_no: item.order_no || '',
        check_date: item.check_date || item.created_at || '',
        price,
        ftNo,
        frNo,
        invoiceStatus,
        requestId: item.agt_request_id || agt.request_id || '',
        statusText: '',
        ftReady: invoiceStatus === 2 && !!ftNo,
      }
    })
  },
  billHasFt(bill) {
    const item = bill || {}
    if (item.ftNo) return true
    const status = Number(item.invoiceStatus)
    return (status === 2 || status === 4) && !item.frNo
  },
  resolvePayLogInvoiceMode(bills, payLog) {
    const item = payLog || {}
    const invoiceCode = String(item.invoice_code || item.agt_document_no || '').trim()
    const receiptNo = String(item.receipt_number || '').trim()
    if (detectAgtDocTypeFromNumber(invoiceCode) === 'FR' || isAgtDocumentFr(item) || isFrCombinedIssued(item)) {
      return 'FR_DONE'
    }
    if (detectAgtDocTypeFromNumber(receiptNo) === 'RG' && !item.cancel_receipt_number) {
      return 'RG_DONE'
    }
    const rows = Array.isArray(bills) ? bills : []
    if (rows.some((bill) => bill.frNo || detectAgtDocTypeFromNumber(bill.frNo) === 'FR')) {
      return 'BLOCK_FR'
    }
    if (rows.some((bill) => this.billHasFt(bill))) {
      return 'RG'
    }
    return 'FR'
  },
  queryRelatedBillInvoice(bill) {
    if (!bill || !bill.up_id) {
      return Promise.resolve(bill)
    }
    const queryParams = {
      source_type: 'user_payment',
      up_id: bill.up_id,
      defaultType: bill.frNo ? 'FR' : 'FT',
    }
    if (bill.requestId) queryParams.request_id = bill.requestId
    if (bill.frNo || bill.ftNo) queryParams.document_no = bill.frNo || bill.ftNo
    return obterAgtEstado(queryParams).then((finalRes) => {
      const docNo = mergeAgtDocumentNo(null, finalRes) || bill.frNo || bill.ftNo || ''
      const docType = detectAgtDocTypeFromNumber(docNo)
      const passed = !!(finalRes && isAgtValidationPassed(finalRes))
      const pending = !!(finalRes && isAgtValidationPending(finalRes))
      return Object.assign({}, bill, {
        ftNo: docType === 'FT' ? docNo : bill.ftNo,
        frNo: docType === 'FR' ? docNo : bill.frNo,
        invoiceStatus: passed ? 2 : ((pending || docNo) ? 4 : bill.invoiceStatus),
        ftReady: passed && docType === 'FT',
        requestId: extractAgtRequestId(finalRes) || bill.requestId,
      })
    }).catch(() => bill)
  },
  preparePayLogInvoiceMode() {
    const that = this
    const ui = that.data.lang || lang.userWaterInfo
    const bills = that.data.relatedBills || []
    that.setData({
      invoiceBusy: true,
      invoiceHint: ui.confirmPaySub,
    })
    const queryNext = (index, rows) => {
      if (index >= rows.length) {
        return Promise.resolve(rows)
      }
      return that.queryRelatedBillInvoice(rows[index]).then((nextBill) => {
        const nextRows = rows.slice()
        nextRows[index] = nextBill
        return queryNext(index + 1, nextRows)
      })
    }
    return queryNext(0, bills).then((nextBills) => {
      const mode = nextBills.length ? that.resolvePayLogInvoiceMode(nextBills, that.data.item) : ''
      let hint = ''
      if (!nextBills.length) hint = ui.noData || '暂无关联催缴单'
      else if (mode === 'BLOCK_FR') hint = ui.payFrBlocked
      else if (mode === 'FR') hint = ui.payDecideFrHint
      else if (mode === 'RG') {
        const allFt = nextBills.length > 0 && nextBills.every((bill) => bill.ftReady)
        hint = allFt ? ui.payDecideRgHint : (ui.cashierRgNeedAllFt || ui.payDecideRgHint)
      }
      that.setData({
        relatedBills: nextBills,
        invoiceMode: mode,
        invoiceHint: hint,
        invoiceBusy: false,
        relatedBillsExpanded: that.data.fromPay || mode === 'FR' || mode === 'RG' || mode === 'BLOCK_FR'
          ? true
          : that.data.relatedBillsExpanded,
      })
      if (mode === 'BLOCK_FR') {
        wx.showToast({
          title: ui.payFrBlocked,
          icon: 'none',
        })
      }
    }).catch((err) => {
      that.setData({ invoiceBusy: false })
      wx.showToast({
        title: (err && err.desc) || ui.agtStatusUnavailable || '开票状态查询失败',
        icon: 'none',
      })
    })
  },
  issuePayLogFr() {
    if (this.data.invoiceBusy || this.data.invoiceMode !== 'FR') {
      return
    }
    runAfterBluetoothGate(this, 'detail_issue_fr', () => {
      this.submitPayLogDoc('FR')
    })
  },
  issuePayLogRg() {
    if (this.data.invoiceBusy || this.data.invoiceMode !== 'RG') {
      return
    }
    const that = this
    that.ensureRelatedBillsFtReady().then((ready) => {
      if (!ready) {
        return
      }
      that.setData({ invoiceBusy: false, issuingFt: false })
      runAfterBluetoothGate(that, 'detail_issue_rg', () => {
        that.submitPayLogDoc('RG')
      })
    })
  },
  ensureRelatedBillsFtReady() {
    const that = this
    const bills = that.data.relatedBills || []
    const pendingIndex = bills.findIndex((bill) => !bill.ftReady)
    if (pendingIndex < 0) {
      return Promise.resolve(bills.length > 0)
    }
    that.setData({
      invoiceBusy: true,
      issuingFt: true,
      invoiceHint: (that.data.lang || lang.userWaterInfo).payLogIssuingFt,
      relatedBillsExpanded: true,
    })
    return that.issueOneRelatedBillFt(pendingIndex).then(() => {
      return that.ensureRelatedBillsFtReady()
    }).catch(() => {
      that.setData({ invoiceBusy: false, issuingFt: false })
      return false
    })
  },
  patchRelatedBill(index, patch) {
    const relatedBills = (this.data.relatedBills || []).slice()
    if (!relatedBills[index]) {
      return
    }
    relatedBills[index] = Object.assign({}, relatedBills[index], patch)
    this.setData({ relatedBills })
  },
  issueOneRelatedBillFt(index) {
    const that = this
    const bill = (that.data.relatedBills || [])[index]
    const ui = that.data.lang || lang.userWaterInfo
    if (!bill || !bill.up_id) {
      that.patchRelatedBill(index, { statusText: ui.kjsb_status })
      wx.showToast({
        title: (that.data.otherInvoices || lang.otherInvoices).noDemandNoteId || '缺少催缴单ID，无法开具 FT',
        icon: 'none',
      })
      return Promise.reject(new Error('no up_id'))
    }
    that.patchRelatedBill(index, { statusText: ui.kjz_status })
    const queryBill = (requestId, documentNo) => {
      const queryParams = {
        source_type: 'user_payment',
        up_id: bill.up_id,
        document_type: 'FT',
        defaultType: 'FT',
      }
      if (requestId) queryParams.request_id = requestId
      if (documentNo) queryParams.document_no = documentNo
      return pollObterAgtEstadoUntilDone(queryParams).then((pack) => {
        const finalRes = pack && (pack.finalRes || pack.estadoRes)
        const ftNo = mergeAgtDocumentNo(null, finalRes) || documentNo || ''
        if (finalRes && isAgtValidationPassed(finalRes)) {
          that.patchRelatedBill(index, {
            ftNo: detectAgtDocTypeFromNumber(ftNo) === 'FT' ? ftNo : (bill.ftNo || ftNo),
            invoiceStatus: 2,
            ftReady: true,
            statusText: ui.ykj_status,
            requestId: (pack && pack.request_id) || requestId || '',
          })
          return true
        }
        return false
      })
    }
    const startIssue = () => fetchAgtCustomerTaxId({
      wm_no: (that.data.from && that.data.from.wm_no) || (that.data.item && that.data.item.wm_no),
    }).then((customerTaxId) => issueAgtInvoiceThenQueryEstado({
      document_type: 'FT',
      poll: 0,
      poll_times: 0,
      poll_interval: 3,
      source_type: 'user_payment',
      up_id: bill.up_id,
      customer_tax_id: customerTaxId,
      company_name: (that.data.from && that.data.from.wm_name) || '',
    })).then(({ issueRes, finalRes, request_id }) => {
      const ftNo = mergeAgtDocumentNo(issueRes, finalRes)
      const requestId = request_id || extractAgtRequestId(finalRes) || extractAgtRequestId(issueRes)
      if (isAgtValidationPassed(finalRes) || isAgtValidationPassed(issueRes)) {
        that.patchRelatedBill(index, {
          ftNo: ftNo || bill.ftNo,
          invoiceStatus: 2,
          ftReady: true,
          statusText: ui.ykj_status,
          requestId: requestId || '',
        })
        return true
      }
      return queryBill(requestId, ftNo).then((passed) => {
        if (passed) return true
        that.patchRelatedBill(index, {
          ftNo: ftNo || bill.ftNo,
          invoiceStatus: 4,
          ftReady: false,
          statusText: ui.kjz_status,
          requestId: requestId || '',
        })
        return Promise.reject(finalRes || issueRes || {})
      })
    })
    const shouldQueryFirst = Number(bill.invoiceStatus) === 2
      || Number(bill.invoiceStatus) === 4
      || !!bill.requestId
      || !!bill.ftNo
    const run = shouldQueryFirst
      ? queryBill(bill.requestId, bill.ftNo).then((passed) => {
        if (passed) return true
        return startIssue()
      }).catch(() => startIssue())
      : startIssue()
    return run.then((passed) => {
      if (!passed) {
        return Promise.reject(new Error('ft not ready'))
      }
      return true
    }).catch((err) => {
      that.patchRelatedBill(index, { statusText: ui.kjsb_status, ftReady: false })
      wx.showToast({
        title: (err && err.desc) || ui.kjsb_status || '开票失败',
        icon: 'none',
      })
      return Promise.reject(err)
    })
  },
  submitPayLogDoc(documentType) {
    const that = this
    const docType = String(documentType || '').toUpperCase()
    const item = that.data.item || {}
    const payLogId = item.id || (that.data.from && that.data.from.id)
    const ui = that.data.lang || lang.userWaterInfo
    if (!payLogId) {
      wx.showToast({
        title: (lang.otherInvoices || {}).noDemandNoteId,
        icon: 'none',
      })
      return
    }
    that.setData({ invoiceBusy: true })
    wx.showLoading({
      title: ui.agtQueryLoading || '开具中...',
      mask: true,
    })
    fetchAgtCustomerTaxId({
      wm_no: (that.data.from && that.data.from.wm_no) || item.wm_no,
    }).then((customerTaxId) => issueAgtInvoiceThenQueryEstado({
      document_type: docType,
      poll: 0,
      poll_times: 0,
      poll_interval: 3,
      user_pay_log_id: payLogId,
      source_type: 'user_pay_log',
      source_id: payLogId,
      customer_tax_id: customerTaxId,
      company_name: (that.data.from && that.data.from.wm_name) || item.wm_name || '',
    })).then(({ issueRes, finalRes, request_id }) => {
      const documentNo = mergeAgtDocumentNo(issueRes, finalRes)
      const requestId = request_id || extractAgtRequestId(finalRes) || extractAgtRequestId(issueRes)
      const afterPass = () => {
        wx.hideLoading()
        const patchItem = Object.assign({}, that.data.item)
        if (docType === 'FR') {
          patchItem.invoice_code = documentNo || patchItem.invoice_code
          patchItem.receipt_number = documentNo || patchItem.receipt_number
          patchItem.invoice_status = 2
          patchItem.receipt_status = 2
          patchItem.agt_document_type = 'FR'
        } else {
          patchItem.receipt_number = documentNo || patchItem.receipt_number
          patchItem.receipt_status = 2
        }
        if (requestId) patchItem.agt_request_id = requestId
        that.setData({
          item: patchItem,
          invoice_code: docType === 'FR' ? (documentNo || that.data.invoice_code) : that.data.invoice_code,
          invoiceBusy: false,
          issuingFt: false,
          invoiceMode: docType === 'FR' ? 'FR_DONE' : 'RG_DONE',
          invoiceHint: '',
        })
        that.refreshAgtDocStatusPanel()
        if (docType === 'FR') {
          that.setData({ print_type: 'invoiceInfo' })
          that.blueToothInvoice()
        } else {
          that.printWaterInfo()
        }
      }
      if (isAgtValidationPassed(finalRes) || isAgtValidationPassed(issueRes)) {
        afterPass()
        return
      }
      const queryParams = {
        user_pay_log_id: payLogId,
        source_type: 'user_pay_log',
        document_type: docType,
        defaultType: docType,
      }
      if (requestId) queryParams.request_id = requestId
      if (documentNo) queryParams.document_no = documentNo
      return pollObterAgtEstadoUntilDone(queryParams).then((pack) => {
        const estado = pack && (pack.finalRes || pack.estadoRes)
        if (estado && isAgtValidationPassed(estado)) {
          afterPass()
          return
        }
        return Promise.reject(estado || {})
      })
    }).catch((err) => {
      wx.hideLoading()
      that.setData({ invoiceBusy: false, issuingFt: false })
      wx.showToast({
        title: (err && err.desc) || ui.kjsb_status || '开票失败',
        icon: 'none',
      })
    })
  },
  /** 将 obter 返回的 document_no / 冲红态 同步到详情页展示 */
  buildPagePatchFromAgtQuery(kind, res) {
    const patch = {}
    const item = mergePayLogItemFromAgtObter(this.data.item || {}, kind, res)
    const documentNo = String(mergeAgtDocumentNo(null, res) || '').trim()
    if (kind === 'FR' || kind === 'FT') {
      patch.invoice_code = item.invoice_code || documentNo || ''
    }
    if (Object.keys(item).length) {
      patch.item = item
    }
    return patch
  },

  promptLocalDeleteAfterNcConfirmed(ncDocNo) {
    const oi = getApp().globalData.lang.otherInvoices || {}
    const dialog = getApp().globalData.lang.dialog || {}
    wx.showModal({
      title: oi.agtNcPassedLocalRemainTitle || '税局已冲红',
      content: `${oi.agtNcPassedLocalRemain || 'AGT 冲红已校验通过，但本地缴费记录仍在。请返回列表再次执行删除，不会重复冲红。'}`
        + (ncDocNo ? `\n${oi.agtInvoiceNo || '发票号'}: ${ncDocNo}` : ''),
      showCancel: true,
      confirmText: dialog.confirmText || '知道了',
      cancelText: dialog.cancelText || '取消',
    })
  },

  mergeAgtQueryPatch(patch, kind, res) {
    return Object.assign(patch || {}, this.buildPagePatchFromAgtQuery(kind, res))
  },

  finalizeAgtQueryUi(patch) {
    this.setData(patch)
    this.syncCanIssueAgtFt(patch.item || this.data.item)
    this.refreshAgtDocStatusPanel()
  },

  /** 按票种查 AGT 状态；FT/FR 优先按编号前两位字母判断；RG 勿复用发票号 */
  queryAgtStatus(e) {
    const uiDocType = String(
      (e && e.currentTarget && (e.currentTarget.dataset.docType || e.currentTarget.dataset.kind))
      || 'FT'
    ).toUpperCase()
    const that = this
    const lang = that.data.lang
    const oiLang = getApp().globalData.lang.otherInvoices || {}
    const item = that.data.item || {}
    const invoiceCode = String(
      item.invoice_code || item.bill_invoice_code || item.agt_document_no
      || item.bill_fr_code || item.fr_code || ''
    ).trim()
    const invoiceFromNo = detectAgtDocTypeFromNumber(invoiceCode)
    // 收据查询只用 RG 编号；发票号是 FT/FR 时不能带去查 RG，否则会串票种
    const receiptNumber = String(item.receipt_number || '').trim()
    const rgCode = (invoiceFromNo === 'RG')
      ? invoiceCode
      : (detectAgtDocTypeFromNumber(receiptNumber) === 'RG'
        ? receiptNumber
        : String(item.agt_rg_no || item.receipt_code || item.bill_rg_code || '').trim())
    const rgFromNo = detectAgtDocTypeFromNumber(rgCode)
    let kindLegacy
    let queryDoc
    let queryDocNo = ''
    if (uiDocType === 'NC') {
      kindLegacy = 'NC'
      queryDoc = 'NC'
      queryDocNo = String(item.cancel_invoice_number || '').trim()
    } else if (uiDocType === 'RG' || uiDocType === 'RECEIPT') {
      kindLegacy = 'RG'
      queryDoc = 'RG'
      queryDocNo = rgFromNo === 'RG' ? rgCode : ''
    } else {
      // 发票类型行（FT/FR 合并）：编号前两位优先
      queryDoc = invoiceFromNo || uiDocType || 'FT'
      if (queryDoc !== 'FT' && queryDoc !== 'FR' && queryDoc !== 'FA') {
        queryDoc = 'FT'
      }
      kindLegacy = queryDoc
      queryDocNo = invoiceCode
    }
    if (kindLegacy === 'RG' && (item.cancel_receipt_number || Number(item.receipt_status) === 1)) {
      return
    }
    if ((kindLegacy === 'FT' || kindLegacy === 'FR')
      && (item.cancel_invoice_number || Number(item.invoice_status) === 1)) {
      return
    }
    const payLogId = item.id || (that.data.from && that.data.from.id)
    if (!payLogId) {
      wx.showToast({
        title: getApp().globalData.lang.message.noMoreEmpty,
        icon: 'none',
      })
      return
    }
    if (that.data.querying_agt) {
      return
    }
    const hintKeyMap = {
      FT: 'agt_status_text',
      FR: 'agt_fr_status_text',
      RG: 'agt_receipt_status_text',
      NC: 'agt_nc_status_text',
    }
    const agtTextKey = hintKeyMap[kindLegacy] || 'agt_status_text'
    that.setData({ querying_agt: true })
    wx.showLoading({
      title: lang.agtQueryLoading || lang.agtPendingStatus || '查询状态中...',
      mask: true,
    })
    const obterParams = {
      user_pay_log_id: payLogId,
      item,
      defaultType: queryDoc,
      ncQuery: queryDoc === 'NC',
    }
    if (queryDocNo) {
      obterParams.document_no = queryDocNo
    }
    // NC 必须显式；其余交给 resolveAgtObterDocumentType（编号前两位优先）
    if (queryDoc === 'NC') {
      obterParams.document_type = 'NC'
    } else {
      obterParams.source_type = 'user_pay_log'
      if (!detectAgtDocTypeFromNumber(queryDocNo)) {
        obterParams.document_type = queryDoc
      }
    }
    obterAgtEstado(obterParams).then((res) => {
      wx.hideLoading()
      that.setData({ querying_agt: false })
      const data = getAgtInvoiceData(res)
      const documentNo = mergeAgtDocumentNo(null, res)
      // 合并时以返回票号前缀为准，避免把 FR 成功写进收据
      const mergeKind = kindLegacy === 'NC'
        ? 'NC'
        : (detectAgtDocTypeFromNumber(documentNo) || kindLegacy)
      const textKey = hintKeyMap[mergeKind] || agtTextKey
      let patch = that.mergeAgtQueryPatch({}, mergeKind, res)
      if (data.rate_limited === true) {
        patch[textKey] = lang.agtPendingStatus
        that.finalizeAgtQueryUi(patch)
        wx.showToast({
          title: oiLang.agtRateLimit || lang.agtPendingStatus,
          icon: 'none',
          duration: 3000,
        })
        return
      }
      if (isAgtValidationPassed(res)) {
        patch[textKey] = lang.agtValid
        that.finalizeAgtQueryUi(patch)
        wx.showToast({
          title: documentNo
            ? `${lang.agtValid} · ${documentNo}`
            : lang.agtValid,
          icon: 'none',
          duration: 3000,
        })
        if (mergeKind === 'NC') {
          that.promptLocalDeleteAfterNcConfirmed(documentNo)
        }
        return
      }
      if (isAgtValidationPending(res)) {
        patch[textKey] = lang.agtPendingStatus
        that.finalizeAgtQueryUi(patch)
        const pendingDocNo = documentNo || that.data.invoice_code || ''
        wx.showToast({
          title: pendingDocNo
            ? `${lang.agtPendingStatus} · ${pendingDocNo}`
            : (oiLang.agtPending || lang.agtPendingStatus),
          icon: 'none',
          duration: 3000,
        })
        return
      }
      patch[textKey] = lang.agtInvalid
      patch = that.mergeAgtQueryPatch(patch, mergeKind, res)
      that.finalizeAgtQueryUi(patch)
      wx.showToast({
        title: oiLang.agtFailTitle || lang.agtInvalid,
        icon: 'none',
        duration: 3000,
      })
    }).catch((err) => {
      wx.hideLoading()
      that.setData({ querying_agt: false })
      const desc = String((err && err.desc) || '')
      let title = desc || oiLang.agtIssueFail || lang.agtInvalid
      if (queryDoc === 'NC' && (/request_id|submission_id|document_type=NC/i.test(desc) || err.code === 400)) {
        title = lang.ncQueryNone || '尚未冲红或无可查询的 NC 记录'
      }
      wx.showToast({
        title: title.slice(0, 80),
        icon: 'none',
        duration: 3000,
      })
    })
  },

  // 近n天
  getMoreDay(value) {
    const _date = new Date().getTime();
    let letenddate = _date + (value*24*60*60*1000);
    let  _days = new Date(letenddate);
    const year = _days.getFullYear()
    const month = _days.getMonth() + 1
    const day = _days.getDate()
    const time = `${day >= 10 ? day : '0' + day}.${month >= 10 ? month : '0' + month}.${year}`
    return time
  },
  handleDate(value) {
    const date = new Date(value * 1000)
    const YY = date.getFullYear()
    const MM = date.getMonth() + 1
    const DD = date.getDate()
    const hh = date.getHours()
    const mm = date.getMilliseconds()
    const ss = date.getSeconds()
    return `${YY}-${MM < 10 ? '0' + MM : MM}-${DD < 10 ? '0' + DD : DD} ${hh < 10 ? '0' + hh : hh}:${mm < 10 ? '0' + mm : mm}:${ss < 10 ? '0' + ss : ss}`
  },
 
  // 收据---收银员
  printWaterInfo(){
    let that = this;
    const dayTime = handleTimeValue().dayTime;
    const weekdays = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
    const rq = weekdays[new Date().getDay()];
    let s = '';
    let e = '';
    if(rq == '星期六'){
      s = `${dayTime} 07:00:00`;
      e = `${dayTime} 14:00:00`;
    }else if(rq == '星期日'){
      s = `${dayTime} 00:00:00`;
      e = `${dayTime} 00:00:01`;
    }else{
      s = `${dayTime} 07:00:00`;
      e = `${dayTime} 16:00:00`;
    }
    const is_judgmentData = judgmentData(s,e);
    if(!is_judgmentData){
      wx.showToast({
        title: lang.message.businessHours,
        duration: 2000,
        icon: 'none'
      })
      return
    }
    that.setData({
      print_type: 'receiptInfo',
      status_type: ''
    })
    runAfterBluetoothGate(that, 'detail_receipt_print', () => {
      that.getUserBluetoolthInfoData(that.blueToothPrint)
    })
  },
  clickoperatorName(e) {
    this.setData({
      operator_name: e.currentTarget.dataset.name,
      is_operatorLsPop: false
    })
  },
   //  确认姓名
   clickPrint() {
     let that = this;
    let operator_name = that.data.operator_name;
    if (!operator_name) {
      that.setData({
        name_error: true
      })
      return
    }
    that.setData({
      print_type: 'receiptInfo'
    })
    let operatorNameList = that.data.operatorNameList;
    if (operatorNameList.indexOf(operator_name) == -1) {
      operatorNameList.push(operator_name);
      wx.setStorageSync('operatorNameList', JSON.stringify(operatorNameList))
    }
    that.getUserBluetoolthInfoData(that.blueToothPrint);
  },
   // 点击历史姓名记录
   operatorLs(){
    this.setData({
      is_operatorLsPop: true
    })
  },
  cover_layer() {
    this.setData({
      password_layer: false,
      operator_name: ''
    })
  },
  handleInputReading(e) {
    console.log(e)
    const operator_name = e.detail
    let name_error = this.data.name_error
    if (operator_name) {
      name_error = false
    }
    let operatorNameList = wx.getStorageSync('operatorNameList') ? JSON.parse(wx.getStorageSync('operatorNameList')) : this.data.operatorNameList;

    this.setData({
      operatorNameList,
      operator_name,
      name_error,
      is_pop: true
    })
  },
  operatorNameList_cover() {
    this.setData({
      is_operatorLsPop: false
    })
  },
  handleNameBlur(e) {
    console.log(e)
    const operator_name = e.detail.value;
    this.setData({
      operator_name
    })
  },
  // 发票
  blueToothInvoice(){
    let that = this;
    const dayTime = handleTimeValue().dayTime;
    const weekdays = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
    const rq = weekdays[new Date().getDay()];
    let s = '';
    let e = '';
    if(rq == '星期六'){
      s = `${dayTime} 07:00:00`;
      e = `${dayTime} 14:00:00`;
    }else if(rq == '星期日'){
      s = `${dayTime} 00:00:00`;
      e = `${dayTime} 00:00:01`;
    }else{
      s = `${dayTime} 06:00:00`;
      e = `${dayTime} 15:00:00`;
    }
    const is_judgmentData = judgmentData(s,e);
    if(!is_judgmentData){
      wx.showToast({
        title: lang.message.businessHours,
        duration: 2000,
        icon: 'none'
      })
      return
    }
    that.setData({
      print_type: 'invoiceInfo'
    })
    runAfterBluetoothGate(that, 'detail_invoice_print', () => {
      that.getUserBluetoolthInfoData(that.blueToothPrint)
    })
  },

  // 蓝牙设备打印
  blueToothPrint() {
    const connectDeviceInfo = getStoredConnectDevice()
    const blueLang = getApp().globalData.lang.blueToolth
    if (!connectDeviceInfo) {
      const flow = this.data.print_type === 'invoiceInfo'
        ? 'detail_invoice_print'
        : 'detail_receipt_print'
      runAfterBluetoothGate(this, flow, () => {
        this.getUserBluetoolthInfoData(this.blueToothPrint)
      })
      return
    }
    wx.showToast({
      title: blueLang.connectDevice,
      icon: 'none',
      duration: 30000,
    })
    this.handlePrint(connectDeviceInfo)
  },
  handlePrint(p) {
    let that = this;
    let print_type = that.data.print_type;
    let status_type = that.data.status_type;
    let info = [];
    const buildReceiptInfo = (orderNo) => {
      return [
        ...blueToolth.printCommand.clear,
        ...blueToolth.printCommand.center,
        ...blueToolth.printCommand.ct,
        ...arrEncoderCopy(that.data.receiptInfo_title),
        ...blueToolth.printCommand.ct_zc,
        ...arrEncoderCopy(that.data.receiptInfo_title_1),
        ...arrEncoderCopy(orderNo ? `N° Ordem: ${orderNo}\n` : ''),
        ...blueToolth.printCommand.left,
        ...arrEncoderCopy(that.data.receiptInfo_historyData),
        ...blueToolth.printCommand.center,
        ...blueToolth.printCommand.ct,
        ...arrEncoderCopy(that.data.receiptInfo_TOTAL),
        ...blueToolth.printCommand.ct_zc,
        ...arrEncoderCopy(that.data.receiptInfo_Pagamento),
        ...blueToolth.printCommand.left,
        ...arrEncoderCopy(that.data.receiptInfo_Modos),
        ...blueToolth.printCommand.center,
        ...arrEncoderCopy(that.data.receiptInfo_Saldo),
        ...blueToolth.printCommand.enter
      ]
    }
    if (print_type == 'receiptInfo' && !status_type) {
      let item = that.data.item;
      // 原「Ref. Recibo」位置改为打印订单号（催缴单号）
      const orderNo = resolvePrintOrderNo(that.data.infoData, item)
      info = buildReceiptInfo(orderNo)
      info = maybeAppendAgtInvoiceQr(info, {
        agt_document_no: that.data.invoice_code || item.agt_document_no,
        invoice_code: that.data.invoice_code,
      })
      console.log('开始打印，蓝牙 writeBLECharacteristicValue...')
      that.writeBLECharacteristicValue(p, info, 1)
      return
    }
    if (print_type == 'invoiceInfo' && !status_type) {
      let item = that.data.item;
      // 原「Ref. Recibo」位置改为打印订单号（催缴单号）；发票号已在 invoiceInfo_invoice_code 上
      const orderNo = resolvePrintOrderNo(that.data.infoData, item)
      const buildInvoiceInfo = (orderNo) => [
        ...blueToolth.printCommand.clear,
        ...blueToolth.printCommand.center,
        ...blueToolth.printCommand.ct,
        ...arrEncoderCopy(that.data.invoiceInfo_title),
        ...blueToolth.printCommand.ct_zc,
        ...arrEncoderCopy(that.data.invoiceInfo_title_1),
        ...arrEncoderCopy(that.data.invoiceInfo_invoice_code),
        ...arrEncoderCopy(orderNo ? `N° Ordem: ${orderNo}\n` : ''),
        ...blueToolth.printCommand.left,
        ...arrEncoderCopy(that.data.invoiceInfo_CustomerData),
        ...blueToolth.printCommand.center,
        ...arrEncoderCopy(that.data.invoiceInfo_historyData_title),
        ...blueToolth.printCommand.left,
        ...arrEncoderCopy(that.data.invoiceInfo_historyData_info),
        ...blueToolth.printCommand.center,
        ...arrEncoderCopy(that.data.invoiceInfo_facturacao_title),
        ...blueToolth.printCommand.left,
        ...arrEncoderCopy(that.data.invoiceInfo_facturacao_info),
        ...blueToolth.printCommand.center,
        ...arrEncoderCopy(that.data.invoiceInfo_valores),
        ...blueToolth.printCommand.enter
      ]
      info = buildInvoiceInfo(orderNo)
      info = maybeAppendAgtInvoiceQr(info, {
        agt_document_no: that.data.invoice_code || item.agt_document_no,
        invoice_code: that.data.invoice_code || item.invoice_code,
      })
      that.writeBLECharacteristicValue(p, info, 1)
      return
    }
    if (status_type == 'recibo') {
      info = [
        ...blueToolth.printCommand.clear,
        ...blueToolth.printCommand.center,
        ...blueToolth.printCommand.ct,
        ...arrEncoderCopy(that.data.cancelReceipt_title),
        ...blueToolth.printCommand.ct_zc,
        ...arrEncoderCopy(that.data.cancelReceipt_title_1),
        ...blueToolth.printCommand.left,
        ...arrEncoderCopy(that.data.cancelReceipt_N),
        ...arrEncoderCopy(that.data.cancelReceipt_info),
        ...blueToolth.printCommand.enter
      ]
    }
    if (status_type == 'fatura') {
      info = [
        ...blueToolth.printCommand.clear,
        ...blueToolth.printCommand.center,
        ...blueToolth.printCommand.ct,
        ...arrEncoderCopy(that.data.cancelFatura_title),
        ...blueToolth.printCommand.ct_zc,
        ...arrEncoderCopy(that.data.cancelFatura_title_1),
        ...blueToolth.printCommand.left,
        ...arrEncoderCopy(that.data.cancelFatura_N),
        ...arrEncoderCopy(that.data.cancelFatura_info),
        ...blueToolth.printCommand.enter
      ]
    }
    if (!info.length) {
      return
    }
    const agtCtx = {
      item: that.data.item,
      invoice_code: that.data.invoice_code,
      agt_document_no: that.data.item && that.data.item.agt_document_no,
    }
    if (print_type === 'invoiceInfo' || (that.data.item && that.data.item.agt_document_no)) {
      info = maybeAppendAgtInvoiceQr(info, agtCtx)
    }
    console.log('开始打印，蓝牙 writeBLECharacteristicValue...')
    that.writeBLECharacteristicValue(p, info, 1)
  },
  writeBLECharacteristicValue(data, i, n) {
    let p = data;
    let info = i;
    let num = n;
    let that = this;
    let item = that.data.item;
    blueToolth.writeBLECharacteristicValue({
      ...p,
      value: new Uint8Array(info).buffer,
      lasterSuccess() {
        wx.showToast({
          title: lang.blueToolth.printSuccess,
          icon: 'none',
          duration: 3000,
        })
        that.setData({
          pay_success: false,
        })
        let print_type = that.data.print_type;
        let status_type = that.data.status_type;
        if (print_type == 'receiptInfo') {
          num++;
          if (num <= 2) {
            that.writeBLECharacteristicValue(p, i, num);
          }
        }
        if (status_type == 'recibo') {
          item.receipt_status = 3;
          that.setData({ item })
        }
        if (status_type == 'fatura') {
          item.invoice_status = 3;
          that.setData({ item })
        }
        that.onCloseType1Select();
      },
      onFail(res) {
        console.log('打印失败...', res)
      }
    });
  },
  // 获取用户打印信息
  getUserBluetoolthInfoData(f){
    let that = this;
    const params = {
      wm_no: that.data.from.wm_no,
    }
    if( !that.data.is_return ){
      return
    }
    that.setData({
      is_return: false
    })
    getUserBluetoolthInfoData(params).then(res => {
      const userBluetoolthInfoData = res.data
      let date = handleTimeValue();
      let info = that.data.infoData; // 缴费记录下的缴费单信息
      let user_info = '';
      console.log(user_info)

      info.forEach(ele => {
        user_info += `${ ele.check_date }   ${Number(ele.arrears_money).toFixed(2)}KZ   ${Number(ele.arrears_money).toFixed(2)}KZ   ${Number(ele.price).toFixed(2)}KZ
`
      })
      console.log(user_info)
      let total_water = that.data.total_water;
      let sewage_rate_num = 0; // 污水量
      let sewage_rate_price = 0; // 污水价格 
      let user_type_price = userBluetoolthInfoData.user_type.price;
      let consumo_price = 0;  // 非阶段计价 水费用展示
      if(total_water){
        sewage_rate_num = Number( Number(total_water) * Number(userBluetoolthInfoData.water_meter.sewage_rate)/100);
        sewage_rate_price = Number(sewage_rate_num * user_type_price).toFixed(2);
        consumo_price =Number(total_water * user_type_price).toFixed(2); // 非阶段计价 水费用展示
      }
//收据
      let receiptInfo_title = `EPASKS-E.P.`;
      let receiptInfo_title_1 = `
Empresa Publica de Aguas e Saneamento do Cuanza Su7Sul Sul EP
Avenida 14 de Abril. N° 15-zona 1 Sumbe- Cuanza-Sul
NIF: 5601022917
Recibo N° ${that.data.invoice_code}
ORIGINAL
Nome: ${userBluetoolthInfoData.water_meter.wm_name}
Contribuinte: ${userBluetoolthInfoData.water_meter.user_card}`;

      let receiptInfo_historyData = `
DATA: ${that.data.from.pay_time}
  Data    Total    Liq.    Pend.
--------------------------------
${user_info?user_info:''}
--------------------------------`;
      let receiptInfo_TOTAL = `
TOTAL: ${that.data.from.total_money} KZ`;
      let receiptInfo_Pagamento = `Modos de Pagamento`;
      let receiptInfo_Modos = `
Método       Moeda       Total
--------------------------------
${that.data.pay_text}     AOA      ${that.data.from.total_money} KZ
--------------------------------`;
      let receiptInfo_Saldo = `
Saldo: ${userBluetoolthInfoData.water_meter.user_bal} KZ

Water manager
Processado por programaválido FE/440/AGT/2026
Este documento nao serve de fatura
IVA Regime Simplificado
Utilizador: ${that.data.operator_name}
--------------------------------
*Obrigado e volte sempre!*

`;
      let invoiceInfo_title = `EPASKS-E.P.`;
      let invoiceInfo_title_1 = `
Empresa Publica de Aquas e Saneamento do Kwanza Sul EP
Avenida 14 de Abril. N° 15-zona 1 Sumbe- Cuanza-Sul
NIF:5601022917
Atendimento ao Cliente941648993
Comunicação de Roturas941648999
Email info.epasksagmail.com
`;
      let invoiceInfo_invoice_code = `
Factura/Recibo N° ${that.data.invoice_code}
`;
      let invoiceInfo_CustomerData = `
Dados do Cliente 

Comsumidor: ${userBluetoolthInfoData.water_meter.wm_name}
N° do Cliente: ${userBluetoolthInfoData.water_meter.user_code}
N° Contador: ${userBluetoolthInfoData.water_meter.wm_no}
NIF: ${userBluetoolthInfoData.water_meter.user_card}
EMAIL: ${userBluetoolthInfoData.water_meter.email}
Endereco detalhado: ${userBluetoolthInfoData.water_meter.wm_address}
N° da Porta: ${userBluetoolthInfoData.water_meter.house_number}
Giro: ${userBluetoolthInfoData.water_meter.area_code}`;
      let invoiceInfo_historyData_title = `
Histórico de Leituras `;
      let invoiceInfo_historyData_info = `
Data       m³      Leitor
--------------------------------
${userBluetoolthInfoData.user_payment[0].check_date}   ${userBluetoolthInfoData.user_payment[0].water}   ${userBluetoolthInfoData.user_payment[0].reading_user}
${userBluetoolthInfoData.user_payment[1]?userBluetoolthInfoData.user_payment[1].check_date:''}   ${userBluetoolthInfoData.user_payment[1]?userBluetoolthInfoData.user_payment[1].water:''}   ${userBluetoolthInfoData.user_payment[1]?userBluetoolthInfoData.user_payment[1].reading_user:''}
${userBluetoolthInfoData.user_payment[2]?userBluetoolthInfoData.user_payment[2].check_date:''}   ${userBluetoolthInfoData.user_payment[2]?userBluetoolthInfoData.user_payment[2].water:''}   ${userBluetoolthInfoData.user_payment[2]?userBluetoolthInfoData.user_payment[2].reading_user:''}
-------------------------------- `;
      let invoiceInfo_facturacao_title = `Detalhes de Coberanca`;
      let invoiceInfo_facturacao_info = `
Categoria Tarifaria: ${userBluetoolthInfoData.user_type?userBluetoolthInfoData.user_type.type_name:''}
Consumo: ${total_water} (m³)
${userBluetoolthInfoData.user_type.is_constant == 0?'Domestico： ' + (userBluetoolthInfoData.user_type.range_min >= 10?'> 10':(userBluetoolthInfoData.user_type.range_min + '-' + userBluetoolthInfoData.user_type.range_max) ):''}
T.Fixa ${userBluetoolthInfoData.user_type?userBluetoolthInfoData.user_type.type_name:''}: ${ userBluetoolthInfoData.user_type.rent_money }
Agua Resid: (${userBluetoolthInfoData.water_meter.sewage_rate}%)
IVA(0%) M04
TOTAL A PAGAR  ${that.data.from.total_money} KZ

limite de pagamento: ${this.getMoreDay(15)}`;
      let invoiceInfo_valores = `
Saldo
${userBluetoolthInfoData.water_meter.user_bal} KZ
Water manager
Processado por programaválido FE/440/AGT/2026
${date.time}
      
`;
      that.setData({
        receiptInfo_title,
        receiptInfo_title_1,
        receiptInfo_historyData,
        receiptInfo_TOTAL,
        receiptInfo_Pagamento,
        receiptInfo_Modos,
        receiptInfo_Saldo,
        invoiceInfo_title,
        invoiceInfo_title_1,
        invoiceInfo_invoice_code,
        invoiceInfo_CustomerData,
        invoiceInfo_historyData_title,
        invoiceInfo_historyData_info,
        invoiceInfo_facturacao_title,
        invoiceInfo_facturacao_info,
        invoiceInfo_valores,
      })
      setTimeout(()=>{
        that.setData({
          is_return: true
        })
      },1000)
      if (typeof f == 'function'){
        return f()
      }
    }).catch((res) => {
      wx.showToast({
        title: res.desc,
        icon: 'none',
        duration: 2000
      })
      setTimeout(()=>{
        that.setData({
          is_return: true
        })
      },1000)
    })
  },

  // 点击取消按钮
  clickQx(e){
    console.log(e)
    let status_type = e.currentTarget.dataset.type;
    if(status_type == 'fatura'){ // 发票
      this.setData({
        cancelList: [
          {id: 1,text:'Leitura Errada'},
          {id: 2,text:'Fatura Duplicada'},
          {id: 3,text:'Outro'},
        ]
      })
    }
    //收据
    if(status_type == 'recibo'){
      this.setData({
        cancelList: [
          {id: 1,text:'Erro de lançamento'},
          {id: 2,text:'Duplicação'},
          {id: 3,text:'Devolução do pagamento'},
          {id: 4,text:'Outro motivo justificado'},
        ]
      })
    }
    this.setData({
      status_type,
      cancelShowPop: true
    })
  },
  onCloseType1Select() {
    this.setData({
      cancelShowPop: false
    })
  },
  // 取消原因弹窗 确认
  onConfirmType1Select(e){
    let that = this;
    let valueinfo = e.detail.value;
    let datainfo = this.data.item;
    // 订单号（催缴单号）：原「Ref. Recibo」位置改为打印订单号
    const orderNo = resolvePrintOrderNo(that.data.infoData, datainfo)
    let status_type = that.data.status_type;
    let date = handleTimeValue();
    if( !that.data.is_return ){
      return
    }
    that.setData({
      is_return: false
    })
    const cancelInvoiceNo = datainfo.cancel_invoice_number || ''
    const cancelReceiptNo = datainfo.cancel_receipt_number || ''
    that.setData({
      is_return: true,
    })
    if (status_type == 'fatura') {
      that.setData({
        selt_cancel_status: valueinfo,
        cancelFatura_title:`EPASKS-E.P.`,
        cancelFatura_title_1: `
NIF: 5601022917
Av. 14 de Abril nº 15, Sumbe/Cuanza-Sul
Tel: 941648993 / 942626722
--------------------------------
    `,
        cancelFatura_N:`
NOTA DE DÉBITO Nº: ${datainfo.invoice_code}
Data: ${datainfo.pay_time.split(" ")[0]}
${orderNo ? `N° Ordem: ${orderNo}` : ''}
--------------------------------
    `,
        cancelFatura_info: `
Cliente: ${datainfo.water_meter.wm_name}
NIF: ${datainfo.water_meter.user_card}
N° Contador: ${datainfo.water_meter.wm_no}
Telefone: ${datainfo.water_meter.wm_phone}
EMAIL: ${datainfo.water_meter.email}
--------------------------------
Motivo: ${valueinfo.text}
--------------------------------
INFORMACOES DA FACTURA
${cancelInvoiceNo}
VALOR:  ${datainfo.total_money} Kz
IVA(0%) M04
${date.time}
Water manager
Processado por programaválido FE/440/AGT/2026
--------------------------------
  *Obrigado e volte sempre!*
    
    `,
      })
    }
    if (status_type == 'recibo') {
      that.setData({
        selt_cancel_status: valueinfo,
        cancelReceipt_title:`EPASKS-E.P.`,
        cancelReceipt_title_1:`
NIF: 5601022917
Av. 14 de Abril nº 15, Sumbe/Cuanza-Sul
Tel: 941648993 / 942626722
--------------------------------
    `,
        cancelReceipt_N:`
NOTA DE DÉBITO Nº: ${datainfo.invoice_code}
Data: ${datainfo.pay_time.split(" ")[0]}
${orderNo ? `N° Ordem: ${orderNo}` : ''}
--------------------------------
    `,
        cancelReceipt_info: `
Cliente: ${datainfo.water_meter.wm_name}
NIF: ${datainfo.water_meter.user_card}
N° Contador: ${datainfo.water_meter.wm_no}
Telefone: ${datainfo.water_meter.wm_phone}
EMAIL: ${datainfo.water_meter.email}
--------------------------------
Motivo: ${valueinfo.text}
--------------------------------
Nº do Recibo          Data
${cancelReceiptNo}    ${date.time}
Total:  ${datainfo.total_money} Kz
Water manager
Processado por programaválido FE/440/AGT/2026
--------------------------------
  *Obrigado e volte sempre!*
    
      `,
      })
    }
    that.blueToothPrint()
  },


  onCloseResult() {
    this.setData({
      showResult: false
    })

  },

})