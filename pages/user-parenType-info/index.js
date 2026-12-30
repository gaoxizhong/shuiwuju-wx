// pages/query-water/status/print-info/index.js
const app = getApp()
console.log(new Date().getDay())

let lang = app.globalData.lang
const blueToolth = require('./../../utils/bluetoolth')
const {
  arrEncoderCopy,
  maybeAppendAgtInvoiceQr,
} = require('./../../utils/print')
const {
  getStoredConnectDevice,
  runAfterBluetoothGate,
} = require('./../../utils/printBluetoothGate')
const {
  fetchAgtCustomerTaxId,
} = require('./../../utils/agtCustomerTaxId')

const {
  wxAsyncApi,
  fmoney,
  judgmentData,
  handleTimeValue,
  isAgtValidationPassed,
  isAgtValidationPending,
  getAgtValidationErrors,
  getAgtDocStatuses,
  getAgtErrorDescription,
  isAgtRegistarUnauthorized,
  mergeAgtDocumentNo,
  extractAgtRequestId,
  resolveAgtIssueDocumentType,
  detectAgtDocTypeFromNumber,
  isFrCombinedIssued,
  isRgAgtIssued,
  resolveLocalDocNo,
  shouldDirectPrintAgtAfterIssue,
  isAgtIssueDocumentReadyForPrint,
  getUserPaymentDocType,
  isUserPaymentFtIssued,
  isUserPaymentFrIssued,
} = require('./../../utils/util')
//只需要引用encoding.js,注意路径
var encoding = require("./../../utils/encoding.js")
const {
  convert4to1,
  convert8to1,
} = require('./../../utils/imgIrinting')

const {
  getArrearsMoneySum,
  getUserBluetoolthInfoData,
} = require('./../../apis/water')
const {
  payDemandNote,
  issueAgtInvoiceThenQueryEstado,
  pollObterAgtEstadoUntilDone,
  obterAgtEstado,
} = require('./../../apis/admin')
const GBK = require('./../../utils/gbk.min')

Page({

  /**
   * 页面的初始数据
   */
  data: {
    lang: lang.index,
    userWaterInfo: lang.userWaterInfo,
    otherInvoices: lang.otherInvoices,
    btnName: lang.btnName,
    langDialog: lang.dialog,
    bluetoolthDevice: lang.admin.bluetoolthDevice,
    wm_no: '',
    wm_name: '',
    form: {},

    showPay: false,
    printDeviceInfo: null,
    source: '',

    showResult: false,
    check_result: '',
    check_detail: '',
    check_detail_error: false,
    size: {
      maxHeight: 100,
      minHeight: 100
    },
    last_reading: '',
    last_time: '',
    arrears_money_sum: '',
    no_error: false,
    payStatusList: [],
    pay_way: '',
    pay_text: '',
    receiptInfo: '', //  收据
    pay_success: false,
    user_PayFees_info: {}, // 缴费记录信息
    user_payment_info: [], // 缴费记录下的缴费单信息
    is_return: true,
    invoice_code: '', // 发票号
    userInfo: {},
    password_layer: false,
    is_operatorLsPop: false,
    operator_name: '',
    name_error: false,
    operatorNameList: [],
    is_pop: false,
    // 打印机纸张宽度，我用的打印几的纸张最大宽度是384，可以修改其他的
    paperWidth: 232,
    canvasWidth: 1,
    canvasHeight: 1,
    threshold: [200],
    img: '',
    printing: false,
    totIndex: 0, // 默认  选项下标
    showCheck: false,
    cheque_number: '',
    itemInfo: null,
    total_money: 0,
    paid_total_money: 0,
    agt_document_no: '',
    agt_request_id: '',
    agt_validation_done: false,
    agt_invoice_retryable: false,
    agtInvoiceResult: null,
    payDocType: 'FR',
    pendingPrintFlow: '',
    rcDisabled: false,
    local_doc_no: '', // 本地单号（不接 AGT 时的票号兜底）
    agt_receipt_no: '',
    ftEnabled: true,
    frEnabled: true,
    rgEnabled: true,
    ftPanelTitle: '',
    ftStatusText: '',
    ftStatusTone: 'warn',
    ftDocNo: '',
    ftCanQuery: false,
    ftCanIssue: false,
    ftCanPrint: false,
    queryingFt: false,
    ftIssuing: false,
  },

  /**
   * 生命周期函数--监听页面加载
   */
  onLoad(options) {
    console.log(options)
    lang = app.globalData.lang;
    let that = this;
    that.setData({
      lang: lang.index,
      userWaterInfo: lang.userWaterInfo,
      otherInvoices: lang.otherInvoices,
      btnName: lang.btnName,
      langDialog: lang.dialog,
      bluetoolthDevice: lang.admin.bluetoolthDevice
    })
    const source = options.source; // 'search-person' 查表员-- pos机子 ,'business-hall'  营业厅
    const itemInfo = JSON.parse(options.data);
    if(itemInfo.type == 2){
      itemInfo.pay_status = 1
    }
    console.log(itemInfo)
    const total_money = JSON.parse(options.data).total_money;
    const userInfo = app.globalData.userInfo || {};
    that.getArrearsMoneySum(options.wm_no);

    that.setData({
      wm_no: itemInfo.water_meter.wm_no,
      wm_name: itemInfo.water_meter.wm_name,
      source,
      userInfo,
      itemInfo,
      total_money: fmoney(total_money,2),
      paid_total_money: JSON.parse(options.data).total_money,
      operator_name: itemInfo.operator_name?itemInfo.operator_name: '',
      rcDisabled: isFrCombinedIssued(itemInfo),
      agt_document_no: itemInfo.agt_document_no || itemInfo.invoice_code || itemInfo.bill_invoice_code || '',
      agt_request_id: itemInfo.agt_request_id || itemInfo.request_id || '',
      agt_receipt_no: itemInfo.receipt_number || '',
      agt_validation_done: Number(itemInfo.invoice_status) === 2,
      agt_invoice_retryable: Number(itemInfo.invoice_status) === 4
        || Number(itemInfo.invoice_status) === 5
        || !!(itemInfo.agt_request_id || itemInfo.agt_document_no),
      // 未接 AGT 时的票号兜底：先取收费单自带单号，收款响应 / 收费单 ID 后续再补
      local_doc_no: resolveLocalDocNo(itemInfo),
    })
    this.syncDemandInvoiceActionState()

    if (wx.getStorageSync('operatorNameList')) {
      let operatorNameList = JSON.parse(wx.getStorageSync('operatorNameList'));
      console.log(operatorNameList)
      this.setData({
        operatorNameList
      })
    }
  },
  onShow() {
    lang = app.globalData.lang
    this.setData({
      is_return: true,
      lang: lang.index,
      userWaterInfo: lang.userWaterInfo,
      otherInvoices: lang.otherInvoices,
      btnName: lang.btnName,
      langDialog: lang.dialog
    })
    this.syncDemandInvoiceActionState()
    this.resumePendingPrintFlow()
  },

  resumePendingPrintFlow() {
    const flow = this.data.pendingPrintFlow
    if (!flow || !getStoredConnectDevice()) {
      return
    }
    this.setData({ pendingPrintFlow: '' })
    if (flow === 'demand_pw') {
      this.setData({ password_layer: true })
      return
    }
    if (flow === 'demand_pay') {
      this.continueDemandPayAfterOperator()
      return
    }
    if (flow === 'proforma_print') {
      this.getPrint(this.data.itemInfo)
      return
    }
    if (flow === 'local_print_only') {
      // 重新拉取打印数据后再打印，避免用上一次遗留的数据
      this.getUserBluetoolthInfoData(this.blueToothPrint)
      return
    }
    if (flow === 'demand_agt_issue') {
      this.issueAgtInvoiceThenPrint()
      return
    }
    if (flow === 'ft_issue') {
      this.issueFtWithoutPay()
      return
    }
    if (flow === 'ft_print') {
      this.printIssuedFt()
    }
  },

  toastRcBlockedByFr() {
    const oi = this.data.otherInvoices || lang.otherInvoices
    wx.showToast({
      title: oi.rcBlockedByFr,
      icon: 'none',
      duration: 3000,
    })
  },
  // 新改版  获取用户待缴费金额接口 
  getArrearsMoneySum(n) {
    let that = this;
    const wm_no = n
    const params = {
      wm_no,
    }
    getArrearsMoneySum(params).then(res => {
      const {
        arrears_money_sum,
        last_reading,
        last_time,
      } = res.data
      that.setData({
        last_reading,
        last_time,
        arrears_money_sum: fmoney(arrears_money_sum,2)
      })
      if(that.data.payStatusList.length <= 0){
        const payWayList = Object.keys(res.data.pay_way).map(i => ({
          text: res.data.pay_way[i].title,
          key: res.data.pay_way[i].key
        }))
        that.setData({
          totIndex: 0,
          payStatusList: payWayList,
          pay_way: '',
          pay_text: '',
          cheque_number: ''
        })
        if(that.data.itemInfo.pay_status == 1){
          let way = that.data.itemInfo.pay_way;
          let text = payWayList.find( ele => ele.key == way).text;
          that.setData({
            pay_way: way,
            pay_text: text
          })
          if (way == 4){
            that.setData({
              showCheck: true,
              cheque_number: that.data.itemInfo.cheque_number?that.data.itemInfo.cheque_number:''
            })
          }
        }
      }
      
    }).catch((res) => {
      wx.showToast({
        title: res.desc,
        icon: 'none',
        duration: 2000
      })
    })
  },
  //输入实缴金额
  handleInputMoney(e) {
    console.log(e)
    const paid_total_money = e.detail
    let no_error = this.data.no_error
    if (paid_total_money) {
      no_error = false
    }
    this.setData({
      paid_total_money,
      no_error
    })
  },

  // 失焦赋值
  handleReading(e) {
    console.log(e)
    const paid_total_money = e.detail.value;
    this.setData({
      paid_total_money
    })
  },
  extractAgtDocumentNo(agtData) {
    if (!agtData) return ''
    const inner = agtData.data || agtData
    return inner.documentNo
      || inner.document_no
      || inner.invoice_no
      || inner.invoiceNo
      || (inner.seriesFEResult && inner.seriesFEResult.seriesCode)
      || ''
  },
  formatAgtResultForDisplay(res) {
    try {
      const payload = res.data || res
      return JSON.stringify(payload, null, 2).slice(0, 800)
    } catch (e) {
      return String(res)
    }
  },
  /** 持久化 AGT request_id / 票号（与抄表缴费一致，便于续查 obter） */
  persistAgtIssueMeta({ requestId, documentNo, validated, documentType }) {
    const itemInfo = Object.assign({}, this.data.itemInfo || {})
    const docType = String(
      documentType
      || detectAgtDocTypeFromNumber(documentNo)
      || this.data.payDocType
      || ''
    ).toUpperCase()
    const isRg = docType === 'RG' || detectAgtDocTypeFromNumber(documentNo) === 'RG'
    const req = requestId != null && requestId !== ''
      ? String(requestId)
      : (isRg ? '' : (this.data.agt_request_id || itemInfo.agt_request_id || ''))
    const doc = documentNo != null && documentNo !== ''
      ? String(documentNo)
      : (isRg
        ? (this.data.agt_receipt_no || itemInfo.receipt_number || '')
        : (this.data.agt_document_no || itemInfo.agt_document_no || ''))
    if (isRg) {
      if (doc) {
        itemInfo.receipt_number = doc
      }
      itemInfo.receipt_status = validated === true ? 2 : (doc || req ? 4 : (itemInfo.receipt_status || 1))
      this.setData({
        itemInfo,
        agt_receipt_no: doc,
        rcDisabled: isFrCombinedIssued(itemInfo),
      })
      this.syncDemandInvoiceActionState()
      return
    }
    if (doc) {
      itemInfo.agt_document_no = doc
      itemInfo.invoice_code = doc
      itemInfo.bill_invoice_code = doc
      const fromNo = detectAgtDocTypeFromNumber(doc)
      if (fromNo) {
        itemInfo.agt_document_type = fromNo
      } else if (docType) {
        itemInfo.agt_document_type = docType
      }
    }
    if (req) {
      itemInfo.agt_request_id = req
    }
    const validationDone = validated === true
    if (validationDone) {
      itemInfo.invoice_status = 2
    } else if (doc || req) {
      if (Number(itemInfo.invoice_status) !== 2) {
        itemInfo.invoice_status = 4
      }
    }
    const retryable = !validationDone && !!(req || doc || (itemInfo && itemInfo.id))
    this.setData({
      itemInfo,
      agt_document_no: doc,
      agt_request_id: req,
      agt_validation_done: validationDone ? true : this.data.agt_validation_done,
      agt_invoice_retryable: retryable,
      rcDisabled: isFrCombinedIssued(itemInfo),
    })
    this.syncDemandInvoiceActionState()
  },

  mapInvoiceStatusView(status) {
    const ui = this.data.userWaterInfo || lang.userWaterInfo || {}
    const s = Number(status)
    const map = {
      1: { text: ui.wkj_status, tone: 'warn' },
      2: { text: ui.ykj_status, tone: 'ok' },
      4: { text: ui.kjz_status, tone: 'pending' },
      5: { text: ui.kjsb_status, tone: 'error' },
      6: { text: ui.ncDone || ui.yqx_status, tone: 'muted' },
    }
    return map[s] || map[1]
  },

  isDemandFtValidated() {
    const itemInfo = this.data.itemInfo || {}
    if (isUserPaymentFrIssued(itemInfo) || isFrCombinedIssued(itemInfo)) {
      return false
    }
    const docType = getUserPaymentDocType(itemInfo)
    if (docType === 'FR' || docType === 'RG') {
      return false
    }
    if (this.data.agt_validation_done && docType !== 'FR') {
      return true
    }
    const code = String(
      itemInfo.invoice_code
      || itemInfo.bill_invoice_code
      || itemInfo.agt_document_no
      || this.data.agt_document_no
      || ''
    ).trim()
    return Number(itemInfo.invoice_status) === 2
      && (docType === 'FT' || detectAgtDocTypeFromNumber(code) === 'FT' || !docType)
  },

  syncDemandInvoiceActionState() {
    const itemInfo = this.data.itemInfo || {}
    if (Number(itemInfo.type) === 2) {
      return
    }
    const ui = this.data.userWaterInfo || lang.userWaterInfo || {}
    const paid = Number(itemInfo.pay_status) === 1
    const cancelled = Number(itemInfo.invoice_status) === 6
    const docType = getUserPaymentDocType(itemInfo)
    const invoiceStatus = Number(itemInfo.invoice_status) || 1
    const retryable = this.data.agt_invoice_retryable && !this.data.agt_validation_done
    const ftIssued = isUserPaymentFtIssued(itemInfo) || this.isDemandFtValidated()
    const frIssued = isUserPaymentFrIssued(itemInfo) || isFrCombinedIssued(itemInfo)
    const ftFailed = invoiceStatus === 5 && docType !== 'FR'
    const ftEnabled = !cancelled && !frIssued && (!ftIssued || ftFailed || retryable)
    const frEnabled = !cancelled && !frIssued && !ftIssued && (!paid || retryable)
    const rgEnabled = !cancelled && !frIssued
    let panelStatus = invoiceStatus
    if (this.data.agt_validation_done && docType !== 'FR') panelStatus = 2
    else if (retryable && panelStatus === 1) panelStatus = 4
    const statusView = this.mapInvoiceStatusView(panelStatus)
    const ftDocNo = String(
      itemInfo.invoice_code
      || itemInfo.bill_invoice_code
      || itemInfo.agt_document_no
      || this.data.agt_document_no
      || ''
    ).trim()
    const panelIsFr = docType === 'FR' || frIssued
    this.setData({
      ftEnabled,
      frEnabled,
      rgEnabled,
      rcDisabled: !rgEnabled,
      ftPanelTitle: panelIsFr ? (ui.docFrLabel || 'FR') : (ui.docFtLabel || 'FT'),
      ftStatusText: statusView.text,
      ftStatusTone: statusView.tone,
      ftDocNo: panelIsFr || docType === 'FT' || ftDocNo ? ftDocNo : '',
      ftCanQuery: !cancelled && (panelStatus === 4 || panelStatus === 5 || (retryable && !!(this.data.agt_request_id || ftDocNo))),
      ftCanIssue: !panelIsFr && ftEnabled,
      ftCanPrint: !panelIsFr && panelStatus === 2 && !!ftDocNo,
    })
  },

  shouldResumeAgtByQuery(opts) {
    const docType = String((opts && opts.documentType) || this.data.payDocType || '').toUpperCase()
    const itemInfo = this.data.itemInfo || {}
    if (docType === 'RG') {
      if (isRgAgtIssued(itemInfo, itemInfo.receipt_number || this.data.agt_receipt_no)
        && Number(itemInfo.receipt_status) === 2) {
        return false
      }
      if (itemInfo.receipt_number || this.data.agt_receipt_no) {
        return true
      }
      return !!(opts && opts.resumeByDemandNote && itemInfo.id && Number(itemInfo.receipt_status) === 4)
    }
    if (this.data.agt_validation_done) {
      return false
    }
    const currentNo = String(this.data.agt_document_no || itemInfo.agt_document_no || itemInfo.invoice_code || '').trim()
    const currentType = detectAgtDocTypeFromNumber(currentNo)
    if (currentType && docType && currentType !== docType) {
      return false
    }
    if (this.data.agt_request_id || currentNo) {
      return true
    }
    if (opts && opts.resumeByDemandNote && itemInfo.id) {
      return true
    }
    return false
  },

  /** obter 轮询：统一走 admin.pollObterAgtEstadoUntilDone（按编号前缀判类型） */
  pollObterForAgtIssue(queryParams) {
    const qp = Object.assign({
      source_type: 'user_pay_demand_note',
    }, queryParams || {})
    const docNo = String(
      qp.document_no
      || this.data.agt_document_no
      || (this.data.itemInfo && (
        this.data.itemInfo.agt_document_no
        || this.data.itemInfo.invoice_code
        || this.data.itemInfo.bill_invoice_code
      ))
      || ''
    ).trim()
    if (docNo) {
      qp.document_no = docNo
    }
    if (!qp.defaultType) {
      qp.defaultType = String(qp.document_type || 'FT').toUpperCase()
    }
    return pollObterAgtEstadoUntilDone(qp).then((pack) => {
      if (!pack) return pack
      const requestId = pack.request_id
        || (qp && qp.request_id)
        || this.data.agt_request_id
      return Object.assign({}, pack, { request_id: requestId })
    })
  },

  buildDemandAgtIssueParams(documentType) {
    const itemInfo = this.data.itemInfo || {}
    const water_meter = itemInfo.water_meter || {}
    const companyName = water_meter.wm_name || water_meter.user_name || this.data.wm_name || ''
    return fetchAgtCustomerTaxId({
      wm_no: this.data.wm_no,
      meter: water_meter,
    }).then((customerTaxId) => {
      const params = {
        document_type: resolveAgtIssueDocumentType(documentType),
        poll: 0,
        poll_times: 0,
        poll_interval: 3,
        source_type: 'user_pay_demand_note',
        source_id: itemInfo.id,
        customer_tax_id: customerTaxId,
      }
      if (companyName) {
        params.company_name = companyName
      }
      return params
    })
  },

  showAgtIssueFailToast(res) {
    const otherInvoices = this.data.otherInvoices || lang.otherInvoices
    let title = otherInvoices.agtIssueFail
    if (isAgtRegistarUnauthorized(res)) {
      title = otherInvoices.agtUnauthorized || title
    } else if (res && isAgtValidationPending(res)) {
      const errors = getAgtValidationErrors(res)
      const is429 = errors.some((e) => String(e).indexOf('429') !== -1
        || /limite|限流|excedido/i.test(String(e)))
      title = is429
        ? (otherInvoices.agtRateLimit || otherInvoices.agtPending)
        : (otherInvoices.agtPending || otherInvoices.agtIssueFail)
    } else if (res) {
      const errors = getAgtValidationErrors(res)
      const detail = errors.length
        ? errors.slice(0, 2).join('；')
        : getAgtErrorDescription(res).slice(0, 40)
      if (detail) {
        title = `${otherInvoices.agtIssueFail}：${detail}`.slice(0, 60)
      }
    }
    wx.showToast({
      title,
      icon: 'none',
      duration: 3000,
    })
  },

  /**
   * 收款成功后 AGT 开票（对齐抄表缴费）：
   * 有 request_id/票号先 obter（按编号前两位判类型）→ 再必要时 issue
   * 形式发票 type=2 不走 AGT
   */
  issueAgtInvoiceThenPrint(flowOpts) {
    const that = this
    const flow = flowOpts || {}
    const itemInfo = that.data.itemInfo || {}
    if (Number(itemInfo.type) === 2) {
      that.printProforma()
      return
    }
    const otherInvoices = that.data.otherInvoices || lang.otherInvoices
    const payDocType = (that.data.payDocType || 'FR').toUpperCase()
    const documentType = resolveAgtIssueDocumentType(payDocType)
    const demandNoteId = itemInfo.id

    const doPrint = (documentNo, opts) => {
      const printNo = documentNo || (documentType === 'RG'
        ? (that.data.agt_receipt_no || that.data.agt_document_no)
        : that.data.agt_document_no)
      const validated = !(opts && opts.validated === false)
      const fromNo = detectAgtDocTypeFromNumber(printNo)
      const issuedType = fromNo || documentType
      that.persistAgtIssueMeta({
        requestId: that.data.agt_request_id,
        documentNo: printNo,
        validated,
        documentType: issuedType,
      })
      const itemPatch = Object.assign({}, that.data.itemInfo || {})
      if (issuedType === 'RG') {
        itemPatch.receipt_number = printNo || itemPatch.receipt_number
        itemPatch.receipt_status = validated ? 2 : 4
      } else {
        itemPatch.agt_document_no = printNo || that.data.agt_document_no
        itemPatch.agt_document_type = issuedType
      }
      that.setData({
        itemInfo: itemPatch,
        rcDisabled: isFrCombinedIssued(itemPatch),
        agt_validation_done: issuedType === 'RG'
          ? that.data.agt_validation_done
          : (validated ? true : that.data.agt_validation_done),
        agt_invoice_retryable: issuedType === 'RG'
          ? that.data.agt_invoice_retryable
          : (validated ? false : that.data.agt_invoice_retryable),
      })
      that.syncDemandInvoiceActionState()
      if (flow.skipPrint) {
        if (typeof flow.onSuccess === 'function') {
          flow.onSuccess(printNo, validated)
        }
        return
      }
      that.getUserBluetoolthInfoData(that.blueToothPrint)
      if (typeof flow.onSuccess === 'function') {
        flow.onSuccess(printNo, validated)
      }
    }

    const handleAgtOutcome = ({ issueRes, finalRes, request_id }) => {
      that.setData({ ftIssuing: false })
      const documentNo = mergeAgtDocumentNo(issueRes, finalRes)
      const requestId = request_id
        || extractAgtRequestId(finalRes)
        || extractAgtRequestId(issueRes)
        || that.data.agt_request_id

      that.persistAgtIssueMeta({
        requestId,
        documentNo,
        validated: false,
        documentType,
      })
      that.setData({
        agtInvoiceResult: (finalRes && finalRes.data) || finalRes || issueRes,
      })

      const res = finalRes || issueRes
      const agtHints = { documentNo, requestId }

      if (documentNo && shouldDirectPrintAgtAfterIssue(issueRes, finalRes)) {
        const validated = isAgtValidationPassed(finalRes)
        wx.showToast({
          title: validated
            ? otherInvoices.agtSuccessTitle
            : `${otherInvoices.agtInvoiceNo}: ${documentNo}`,
          icon: 'none',
        })
        doPrint(documentNo, { validated })
        return
      }

      if (isAgtValidationPending(res, agtHints)) {
        that.setData({ agt_invoice_retryable: true })
        if (documentNo && !isAgtIssueDocumentReadyForPrint(issueRes)) {
          wx.showModal({
            title: otherInvoices.agtPending,
            content: `${otherInvoices.agtPendingPrintConfirm || otherInvoices.agtPending}\n${otherInvoices.agtInvoiceNo}: ${documentNo}\n\n${that.buildLocalPrintHint()}`.slice(0, 500),
            confirmText: otherInvoices.printAnywayBtn || otherInvoices.printAnyway,
            cancelText: (lang.dialog || {}).cancelText || 'Cancel',
            success: (r) => {
              if (r.confirm) {
                doPrint(documentNo, { validated: false })
              }
            },
          })
          return
        }
        that.showAgtIssueFailToast(res)
        return
      }

      that.setData({
        agt_invoice_retryable: !!(requestId || documentNo || demandNoteId),
      })
      if (documentNo && !isAgtIssueDocumentReadyForPrint(issueRes)) {
        wx.showModal({
          title: otherInvoices.agtFailTitle || otherInvoices.agtIssueFail,
          content: `${otherInvoices.agtFailPrintAnyway || otherInvoices.agtPendingPrintConfirm || ''}\n${otherInvoices.agtInvoiceNo}: ${documentNo}\n\n${that.buildLocalPrintHint()}`.slice(0, 500),
          showCancel: true,
          confirmText: otherInvoices.printAnywayBtn || otherInvoices.printAnyway,
          cancelText: (lang.dialog || {}).cancelText || 'Cancel',
          success: (r) => {
            if (r.confirm) {
              doPrint(documentNo, { validated: false })
            }
          },
        })
        return
      }

      const errors = getAgtValidationErrors(res)
      const failContent = errors.length
        ? errors.join('\n')
        : that.formatAgtResultForDisplay(res)
      wx.showModal({
        title: otherInvoices.agtFailTitle,
        content: (failContent.slice(0, 320) + '\n\n' + that.buildLocalPrintHint()).slice(0, 500),
        showCancel: true,
        confirmText: otherInvoices.printAnywayBtn || otherInvoices.printAnyway,
        cancelText: lang.dialog.cancelText,
        success: (r) => {
          if (r.confirm) {
            that.getUserBluetoolthInfoData(that.blueToothPrint)
          }
        },
      })
    }

    const startNewIssue = () => {
      that.buildDemandAgtIssueParams(payDocType)
        .then((params) => issueAgtInvoiceThenQueryEstado(params))
        .then(({ issueRes, finalRes, request_id }) => {
          wx.hideLoading()
          handleAgtOutcome({ issueRes, finalRes, request_id })
        }).catch((e) => {
          wx.hideLoading()
          that.setData({ ftIssuing: false })
          console.log('AGT开票失败', e)
          const req = extractAgtRequestId(e) || that.data.agt_request_id
          const doc = mergeAgtDocumentNo(e, null)
          if (req || doc) {
            that.persistAgtIssueMeta({ requestId: req, documentNo: doc, validated: false, documentType })
            that.setData({ agt_invoice_retryable: true })
          }
          wx.showModal({
            title: otherInvoices.agtFailTitle,
            content: ((e.desc || e.msg || that.formatAgtResultForDisplay(e)) + '\n\n' + that.buildLocalPrintHint()).slice(0, 500),
            showCancel: true,
            confirmText: otherInvoices.printAnywayBtn || otherInvoices.printAnyway,
            cancelText: lang.dialog.cancelText,
            success: (r) => {
              if (r.confirm) {
                that.getUserBluetoolthInfoData(that.blueToothPrint)
              }
            },
          })
        })
    }

    wx.showLoading({
      title: otherInvoices.agtLoading,
      mask: true,
    })

    if (that.shouldResumeAgtByQuery({ resumeByDemandNote: true, documentType })) {
      // 仅 AGT 票号前缀可作 document_no；本地流水号勿带去 obter
      const rawDoc = String(
        documentType === 'RG'
          ? (that.data.agt_receipt_no || itemInfo.receipt_number || '')
          : (that.data.agt_document_no
            || itemInfo.agt_document_no
            || itemInfo.invoice_code
            || itemInfo.bill_invoice_code
            || '')
      ).trim()
      const resumeDocNo = detectAgtDocTypeFromNumber(rawDoc) === documentType ? rawDoc : ''
      const queryParams = {
        document_type: documentType,
        defaultType: documentType,
        source_type: 'user_pay_demand_note',
        demand_note_id: demandNoteId,
        source_id: demandNoteId,
        item: itemInfo,
      }
      if (resumeDocNo) {
        queryParams.document_no = resumeDocNo
      }
      if (documentType !== 'RG' && that.data.agt_request_id) {
        queryParams.request_id = that.data.agt_request_id
      }
      that.pollObterForAgtIssue(queryParams).then((queryPack) => {
        if (!queryPack) {
          startNewIssue()
          return
        }
        const { finalRes, request_id, issueRes } = queryPack
        if (isAgtValidationPassed(finalRes)) {
          wx.hideLoading()
          handleAgtOutcome({ issueRes, finalRes, request_id })
          return
        }
        const { validationStatus, docStatus } = getAgtDocStatuses(finalRes)
        if (validationStatus === 'I' || docStatus === 'I') {
          startNewIssue()
          return
        }
        if (isAgtValidationPending(finalRes)) {
          wx.hideLoading()
          handleAgtOutcome({ issueRes, finalRes, request_id })
          return
        }
        startNewIssue()
      }).catch(() => {
        startNewIssue()
      })
      return
    }

    startNewIssue()
  },
  continueRgAfterPay() {
    const that = this
    const itemInfo = that.data.itemInfo || {}
    const ui = that.data.userWaterInfo || lang.userWaterInfo || {}
    if (isFrCombinedIssued(itemInfo)) {
      that.toastRcBlockedByFr()
      return
    }
    const reprintRg = isRgAgtIssued(itemInfo, itemInfo.receipt_number || that.data.agt_receipt_no)
    if (reprintRg) {
      that.setData({ payDocType: 'RG' })
      runAfterBluetoothGate(that, 'local_print_only', () => {
        that.getUserBluetoolthInfoData(that.blueToothPrint)
      })
      return
    }
    const issueRg = () => {
      that.setData({ payDocType: 'RG' })
      runAfterBluetoothGate(that, 'demand_agt_issue', () => {
        that.issueAgtInvoiceThenPrint()
      })
    }
    if (that.isDemandFtValidated()) {
      issueRg()
      return
    }
    that.setData({ payDocType: 'FT' })
    that.issueAgtInvoiceThenPrint({
      skipPrint: true,
      onSuccess: (documentNo, validated) => {
        if (!validated && !that.isDemandFtValidated()) {
          wx.showToast({
            title: ui.rgNeedFt || '请先开具 FT，收款后再开 RG',
            icon: 'none',
          })
          return
        }
        issueRg()
      },
    })
  },
  //  缴费
  payDemandNote() {
    let that = this;
    let pay_success = that.data.pay_success;
    let itemInfo = that.data.itemInfo;
    if(itemInfo.pay_status == 1){
      pay_success = true;
    }
    if (pay_success) {
      const payDocType = (that.data.payDocType || '').toUpperCase()
      if (payDocType === 'RG') {
        that.continueRgAfterPay()
        return
      }
      if (payDocType === 'FR') {
        runAfterBluetoothGate(that, 'demand_agt_issue', () => {
          that.issueAgtInvoiceThenPrint()
        })
        return
      }
      that.getUserBluetoolthInfoData(that.blueToothPrint)
    } else {
      let date = handleTimeValue();
      const params = {
        wm_id: that.data.itemInfo.wm_id,
        total_money: that.data.paid_total_money,
        pay_way: that.data.pay_way,
        date_time: date.time,
        demand_note_id: that.data.itemInfo.id
      }
      if(params.pay_way == 4){
        params.cheque_number = that.data.cheque_number;
      }
      payDemandNote(params).then(res => {
        const itemInfo = Object.assign({}, that.data.itemInfo, { pay_status: 1 })
        // 收款响应可能回带本地单号（发票号/收据号），作为不接 AGT 时的打印兜底
        const localDocNo = resolveLocalDocNo(res && res.data)
          || resolveLocalDocNo(res && res.data && res.data.data)
          || that.data.local_doc_no
          || ''
        if (localDocNo) {
          itemInfo.local_doc_no = localDocNo
        }
        that.setData({
          status: 'print',
          showPay: false,
          pay_success: true,
          password_layer: false,
          local_doc_no: localDocNo,
          itemInfo
        })
        that.syncDemandInvoiceActionState()
        if (Number(itemInfo.type) === 2) {
          // 形式发票不应走收款；兜底本地打印
          that.printProforma()
          return
        }
        const payDocType = (that.data.payDocType || '').toUpperCase()
        if (payDocType === 'RG') {
          that.continueRgAfterPay()
          return
        }
        if (payDocType === 'FR') {
          runAfterBluetoothGate(that, 'demand_agt_issue', () => {
            that.issueAgtInvoiceThenPrint()
          })
          return
        }
        that.getUserBluetoolthInfoData(that.blueToothPrint)
      }).catch((res) => {
        wx.showToast({
          title: res.desc,
          icon: 'none'
        })
      })
    }
  },

  // 近n天
  getMoreDay(value) {
    const _date = new Date().getTime();
    let letenddate = _date + (value * 24 * 60 * 60 * 1000);
    let _days = new Date(letenddate);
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

  showPayPopup() {
    this.setData({
      showPay: true
    })
  },
  onClosePay() {
    this.setData({
      showPay: false
    })
  },
  onConfirmPay(e) {
    console.log(e)
    const {
      text,
      key
    } = e.detail.value
    if(key == 4){
      this.setData({
        showCheck: true
      })
    }else{
      this.setData({
        showCheck: false
      })
    }
    this.setData({
      pay_way: key,
      pay_text: text,
      showPay: false,
      no_error: false
    })
  },
  toastFrBlockedByFt() {
    const oi = this.data.otherInvoices || lang.otherInvoices
    wx.showToast({
      title: oi.frBlockedByFt || '已开具 FT，请收款后开 RG',
      icon: 'none',
      duration: 3000,
    })
  },
  // FT：不收款，直接按收费单开票并打印
  openFtIssue() {
    if (!this.data.is_return || this.data.ftIssuing) {
      return
    }
    const itemInfo = this.data.itemInfo || {}
    if (Number(itemInfo.type) === 2) {
      this.printProforma()
      return
    }
    if (isUserPaymentFrIssued(itemInfo) || isFrCombinedIssued(itemInfo)) {
      return
    }
    this.setData({ payDocType: 'FT' })
    if (this.data.ftCanPrint && this.data.ftDocNo) {
      this.printIssuedFt()
      return
    }
    if (!this.data.ftEnabled && !this.data.ftCanIssue) {
      return
    }
    runAfterBluetoothGate(this, 'ft_issue', () => {
      this.issueFtWithoutPay()
    })
  },
  issueFtWithoutPay() {
    const that = this
    const itemInfo = that.data.itemInfo || {}
    if (!itemInfo.id) {
      wx.showToast({
        title: (that.data.otherInvoices || lang.otherInvoices).noDemandNoteId,
        icon: 'none',
      })
      return
    }
    that.setData({ ftIssuing: true, payDocType: 'FT' })
    that.issueAgtInvoiceThenPrint({
      onSuccess: () => {
        that.setData({ ftIssuing: false })
      },
    })
  },
  queryFtStatus() {
    const that = this
    if (that.data.queryingFt) {
      return
    }
    const itemInfo = that.data.itemInfo || {}
    if (!itemInfo.id) {
      wx.showToast({
        title: (that.data.otherInvoices || lang.otherInvoices).noDemandNoteId,
        icon: 'none',
      })
      return
    }
    const ui = that.data.userWaterInfo || lang.userWaterInfo
    const oi = that.data.otherInvoices || lang.otherInvoices
    const docType = getUserPaymentDocType(itemInfo) === 'FR' ? 'FR' : 'FT'
    const queryDocNo = String(that.data.ftDocNo || itemInfo.invoice_code || '').trim()
    const params = {
      source_type: 'user_pay_demand_note',
      demand_note_id: itemInfo.id,
      source_id: itemInfo.id,
      document_type: docType,
      defaultType: docType,
      item: itemInfo,
    }
    if (detectAgtDocTypeFromNumber(queryDocNo) === docType) {
      params.document_no = queryDocNo
    }
    if (that.data.agt_request_id) {
      params.request_id = that.data.agt_request_id
    }
    that.setData({ queryingFt: true })
    wx.showLoading({
      title: ui.agtQueryLoading || oi.agtLoading,
      mask: true,
    })
    obterAgtEstado(params).then((res) => {
      wx.hideLoading()
      that.setData({ queryingFt: false })
      const documentNo = mergeAgtDocumentNo(null, res)
      const requestId = extractAgtRequestId(res) || that.data.agt_request_id
      if (isAgtValidationPassed(res)) {
        that.persistAgtIssueMeta({
          requestId,
          documentNo,
          validated: true,
          documentType: docType,
        })
        wx.showToast({
          title: documentNo ? `${ui.agtValid} · ${documentNo}` : ui.agtValid,
          icon: 'none',
        })
        return
      }
      if (isAgtValidationPending(res)) {
        that.persistAgtIssueMeta({
          requestId,
          documentNo,
          validated: false,
          documentType: docType,
        })
        wx.showToast({
          title: ui.agtPendingStatus,
          icon: 'none',
        })
        return
      }
      const nextItem = Object.assign({}, that.data.itemInfo || {}, { invoice_status: 5 })
      that.setData({
        itemInfo: nextItem,
        agt_invoice_retryable: true,
        agt_validation_done: false,
      })
      that.syncDemandInvoiceActionState()
      wx.showToast({
        title: ui.agtInvalid,
        icon: 'none',
      })
    }).catch((err) => {
      wx.hideLoading()
      that.setData({ queryingFt: false })
      wx.showToast({
        title: String((err && err.desc) || ui.agtInvalid).slice(0, 80),
        icon: 'none',
      })
    })
  },
  printIssuedFt() {
    const docNo = this.data.ftDocNo || this.data.agt_document_no
    if (!docNo) {
      return
    }
    this.setData({
      payDocType: getUserPaymentDocType(this.data.itemInfo) === 'FR' ? 'FR' : 'FT',
    })
    runAfterBluetoothGate(this, 'ft_print', () => {
      this.getUserBluetoolthInfoData(this.blueToothPrint)
    })
  },
  // FT / FR / RG（仅正式收费 type=1；形式发票不走此入口）
  openDocPay(e) {
    if (!this.data.is_return) {
      return
    }
    const itemInfo = this.data.itemInfo || {}
    // 形式发票不接 AGT
    if (Number(itemInfo.type) === 2) {
      this.printProforma()
      return
    }
    const payDocType = (e.currentTarget.dataset.type || 'FR').toUpperCase()
    if (payDocType === 'FT') {
      this.openFtIssue()
      return
    }
    if (payDocType === 'FR' && (isUserPaymentFtIssued(itemInfo) || this.isDemandFtValidated())) {
      this.toastFrBlockedByFt()
      return
    }
    if (payDocType === 'FR' && !this.data.frEnabled) {
      return
    }
    if (payDocType === 'RG' && isFrCombinedIssued(itemInfo)) {
      this.toastRcBlockedByFr()
      return
    }
    this.setData({
      payDocType
    })
    const canRetryAgt = this.data.agt_invoice_retryable && !this.data.agt_validation_done
    if (canRetryAgt && payDocType === 'FR' && Number(itemInfo.pay_status) === 1) {
      runAfterBluetoothGate(this, 'demand_agt_issue', () => {
        this.issueAgtInvoiceThenPrint()
      })
      return
    }
    if (payDocType === 'RG' && Number(itemInfo.pay_status) === 1) {
      this.continueRgAfterPay()
      return
    }
    this.printWaterInfo()
  },

  /** 形式发票：仅本地打印 Factura-proforma，不调 AGT */
  printProforma() {
    if (!this.data.is_return) {
      return
    }
    const itemInfo = this.data.itemInfo || {}
    if (Number(itemInfo.type) !== 2) {
      return
    }
    runAfterBluetoothGate(this, 'proforma_print', () => {
      this.getPrint(itemInfo)
    })
  },

  // 正式收费：收银员姓名 → 收款/开票
  printWaterInfo() {
    const itemInfo = this.data.itemInfo || {}
    if (Number(itemInfo.type) === 2) {
      this.printProforma()
      return
    }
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
    const pay_text = this.data.pay_text;
    // 已支付重打收据：跳过支付方式校验
    if (itemInfo.pay_status != 1) {
      if (!pay_text) {
        this.setData({
          pay_type_error: true
        })
        wx.showToast({
          title: lang.message.formWarning,
          duration: 2000,
          icon: 'none'
        })
        return
      }
      const pay_way = this.data.pay_way;
      const cheque_number = this.data.cheque_number;

      if (pay_way == 4) {
        if(!cheque_number || cheque_number == ''){
          this.setData({
            check_num_error: true
          })
          wx.showToast({
            title: lang.message.formWarning,
            duration: 2000,
            icon: 'none'
          })
          return
        }
      }
    }
    runAfterBluetoothGate(this, 'demand_pw', () => {
      this.setData({ password_layer: true })
    })
  },
  clickoperatorName(e) {
    this.setData({
      operator_name: e.currentTarget.dataset.name,
      is_operatorLsPop: false
    })
  },
  continueDemandPayAfterOperator() {
    const operator_name = this.data.operator_name
    if (!operator_name) {
      this.setData({ name_error: true })
      return
    }
    this.setData({ print_type: 'receiptInfo' })
    let operatorNameList = this.data.operatorNameList
    if (operatorNameList.indexOf(operator_name) == -1) {
      operatorNameList.push(operator_name)
      wx.setStorageSync('operatorNameList', JSON.stringify(operatorNameList))
    }
    this.payDemandNote()
  },
  //  确认姓名
  clickPrint() {
    if (!this.data.operator_name) {
      this.setData({ name_error: true })
      return
    }
    runAfterBluetoothGate(this, 'demand_pay', () => {
      this.continueDemandPayAfterOperator()
    })
  },
  // 点击历史姓名记录
  operatorLs(){
    this.setData({
      is_operatorLsPop: true
    })
  },
  blueToothPrint() {
    const connectDeviceInfo = getStoredConnectDevice()
    const blueLang = getApp().globalData.lang.blueToolth
    if (!connectDeviceInfo) {
      runAfterBluetoothGate(this, 'local_print_only', () => {
        this.blueToothPrint()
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
    let itemInfo = that.data.itemInfo;
    let info = [];
    if (itemInfo.type == 1) {
      info = [
        ...blueToolth.printCommand.clear,
        ...blueToolth.printCommand.center,
        ...blueToolth.printCommand.ct,
        ...arrEncoderCopy(that.data.receiptInfo_title),
        ...blueToolth.printCommand.ct_zc,
        ...arrEncoderCopy(that.data.receiptInfo_title_1),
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
    if (itemInfo.type == 2) {
      info = [
        ...blueToolth.printCommand.clear,
        ...blueToolth.printCommand.center,
        ...blueToolth.printCommand.ct,
        ...arrEncoderCopy(that.data.proForm_title),
        ...blueToolth.printCommand.ct_zc,
        ...blueToolth.printCommand.ct,
        ...arrEncoderCopy(that.data.invoiceInfo_title),
        ...blueToolth.printCommand.ct_zc,
        ...arrEncoderCopy(that.data.invoiceInfo_title_1),
        ...blueToolth.printCommand.left,
        ...arrEncoderCopy(that.data.invoiceInfo_CustomerData),
        ...blueToolth.printCommand.center,
        ...arrEncoderCopy(that.data.invoiceInfo_valores),
        ...blueToolth.printCommand.enter
      ]
    }
    info = maybeAppendAgtInvoiceQr(info, that.data)
    console.log('开始打印，蓝牙 writeBLECharacteristicValue...')
    blueToolth.writeBLECharacteristicValue({
      ...p,
      value: new Uint8Array(info).buffer,
      lasterSuccess() {
        wx.showToast({
          title: lang.blueToolth.printSuccess,
          icon: 'none',
          duration: 3000,
        })
        if (itemInfo.type == 1) {
          that.setData({
            pay_success: false,
            pay_way: '',
            pay_text: '',
            cheque_number: '',
          })
        }
      },
      onFail(res) {
        console.log('打印失败...', res)
      }
    });
  },
  // 本地单号（不接 AGT 时的票号兜底）：收款响应号 > 收费单自带号 > 收费单 ID
  resolveLocalDocNoValue() {
    const itemInfo = this.data.itemInfo || {}
    return String(
      this.data.local_doc_no
      || resolveLocalDocNo(itemInfo)
      || (itemInfo.id || '')
    ).trim()
  },
  // 小票票号行：优先 AGT 票号，未接 AGT 时回落本地单号；类型按编号前两位判断
  resolvePrintDocLine() {
    const otherInvoices = this.data.otherInvoices || lang.otherInvoices
    const payDocType = (this.data.payDocType || '').toUpperCase()
    const agtDocNo = String(
      (payDocType === 'RG' || payDocType === 'RC')
        ? (this.data.agt_receipt_no || (this.data.itemInfo && this.data.itemInfo.receipt_number) || '')
        : (this.data.agt_document_no || '')
    ).trim()
    const localDocNo = this.resolveLocalDocNoValue()
    const docNo = agtDocNo || localDocNo
    if (!docNo) {
      return ''
    }
    const fromNo = detectAgtDocTypeFromNumber(docNo)
    const isAgtNo = !!agtDocNo || !!fromNo
    if (isAgtNo) {
      const isReceipt = fromNo === 'RG' || (!fromNo && (payDocType === 'RG' || payDocType === 'RC'))
      return isReceipt
        ? `${otherInvoices.reciboNoLabel}: ${docNo}`
        : `${otherInvoices.facturaNoLabel}: ${docNo}`
    }
    return payDocType === 'RG'
      ? `${otherInvoices.reciboNoLabel}: ${docNo}`
      : `${otherInvoices.localDocNoLabel}: ${docNo}`
  },
  // AGT 开票失败时的本地打印提示（带本地单号）
  buildLocalPrintHint() {
    const otherInvoices = this.data.otherInvoices || lang.otherInvoices
    const hint = otherInvoices.agtFailPrintLocal || ''
    const localDocNo = this.resolveLocalDocNoValue()
    if (!localDocNo) {
      return hint
    }
    return `${hint}\n${otherInvoices.localDocNoLabel}: ${localDocNo}`
  },
  // 获取用户打印信息
  getUserBluetoolthInfoData(f) {
    let that = this;
    let itemInfo = that.data.itemInfo;
    if (!that.data.is_return) {
      return
    }
    that.setData({
      is_return: false
    })
    getUserBluetoolthInfoData({wm_no:itemInfo.water_meter.wm_no}).then(res => {
      const userBluetoolthInfoData = res.data;
      let date = handleTimeValue();
      let receiptInfo_title = `EPASKS-E.P.`;
      // 票号：AGT 票号优先，未接 AGT 时用本地单号兜底
      const docLine = that.resolvePrintDocLine()
      let receiptInfo_title_1 = `
Empresa Publica de Aguas e Saneamento do Cuanza Su7Sul Sul EP
Avenida 14 de Abril. N° 15-zona 1 Sumbe- Cuanza-Sul
NIF: 5601022917
${docLine}
Dados do Cliente
Nome: ${userBluetoolthInfoData.water_meter.wm_name}
N° Contador: ${userBluetoolthInfoData.water_meter.wm_no}
Contribuinte: ${userBluetoolthInfoData.water_meter.user_card}`;
      let receiptInfo_historyData = `
DATA: ${itemInfo.pay_status == 1 ? that.data.itemInfo.pay_time:date.time}`;
      let receiptInfo_TOTAL = `
TOTAL: ${that.data.total_money} KZ`;
      const unpaidFt = (that.data.payDocType || '').toUpperCase() === 'FT' && Number(itemInfo.pay_status) !== 1
      let receiptInfo_Pagamento = unpaidFt ? '' : `
Modos de Pagamento`;
      let receiptInfo_Modos = unpaidFt ? '' : `
Método       Moeda       Total
--------------------------------
${that.data.pay_text}     AOA      ${that.data.total_money} KZ
--------------------------------
${that.data.pay_way == 4?"N* do Cheque: " +that.data.cheque_number : ''}`;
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
      that.setData({
        receiptInfo_title,
        receiptInfo_title_1,
        receiptInfo_historyData,
        receiptInfo_TOTAL,
        receiptInfo_Pagamento,
        receiptInfo_Modos,
        receiptInfo_Saldo,
      })
      setTimeout(() => {
        that.setData({
          is_return: true
        })
      }, 1000)
      if (typeof f == 'function') {
        return f()
      }
    });
    
      
  },
  // 形式发票打印
  getPrint(info){
    let selectradio_info = info;
    let date = this.handleTimeValue();
    let invoiceInfo_title = `EPASKS-E.P.`;
    let invoiceInfo_title_1 = `
Empresa Publica de Aquas e Saneamento do Kwanza Sul EP
Avenida 14 de Abril. N° 15-zona 1 Sumbe- Cuanza-Sul
NIF:5601022917
Atendimento ao Cliente941648993
Comunicação de Roturas941648999
Email info.epasksagmail.com

Dados do Cliente
`;
    let invoiceInfo_CustomerData = `
Comsumidor: ${selectradio_info.wm_name}
N° do Cliente: ${selectradio_info.user_code}
N° Contador: ${selectradio_info.wm_no}
NIF: ${selectradio_info.user_card}
EMAIL: ${selectradio_info.email}
Endereco detalhado: ${selectradio_info.wm_address}
N° da Porta: ${selectradio_info.house_number}
Giro: ${selectradio_info.area_code}

Espécies: ${selectradio_info.price_name}
Montante: ${fmoney(selectradio_info.total_money,2)} KZ
${selectradio_info.proforma_number ? `${(this.data.otherInvoices || lang.otherInvoices).proformaNoLabel}: ${selectradio_info.proforma_number}` : ''}
`;
      let invoiceInfo_valores = `
Water manager
Processado por programaválido FE/440/AGT/2026
${date.time}

`;
    this.setData({
      proForm_title: `
Factura-proforma

`,
      invoiceInfo_title,
      invoiceInfo_title_1,
      invoiceInfo_CustomerData,
      invoiceInfo_valores,
    })
    this.blueToothPrint();
  },
    //获取当前时间
    handleTimeValue(date) {
      const _date = date ? new Date(date) : new Date()
      const year = _date.getFullYear()
      const month = _date.getMonth() + 1
      const day = _date.getDate()
      const hh = _date.getHours()
      const mm = _date.getMinutes()
      const ss = _date.getSeconds()
      const time = `${year}-${month >= 10 ? month : '0' + month}-${day >= 10 ? day : '0' + day} ${hh >= 10 ? hh : '0' + hh}:${mm >= 10 ? mm : '0' + mm}:${ss >= 10 ? ss : '0' + ss}`
      const timestamp = new Date(year, month - 1, day, hh, mm, ss).getTime() / 1000
      return {
        year,
        month,
        day,
        time,
        timestamp
      }
    },
  /**蒙板禁止滚动  bug 在开发工具模拟器底层页面上依然可以滚动，手机上不滚动*/
  myCatchTouch: function () {
    return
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

})
