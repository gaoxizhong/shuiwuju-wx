// pages/query-water/status/print-info/index.js
const app = getApp()
console.log(new Date().getDay())
let lang = app.globalData.lang
const {
  wxAsyncApi,
  fmoney,
  parseMoneyNumber,
  judgmentData,
  handleTimeValue,
  isAgtValidationPassed,
  isAgtValidationPending,
  getAgtValidationErrors,
  getAgtDocStatuses,
  mergeAgtDocumentNo,
  extractAgtRequestId,
  isAgtFtSkipped,
  resolvePrintOrderNo,
  shouldDirectPrintAgtAfterIssue,
  isAgtIssueDocumentReadyForPrint,
  detectAgtDocTypeFromNumber,
  getUserPaymentDocType,
  isUserPaymentFtIssued,
  isUserPaymentFrIssued,
} = require('./../../utils/util')
const blueToolth = require('./../../utils/bluetoolth')
//只需要引用encoding.js,注意路径
var encoding = require("./../../utils/encoding.js")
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
  getArrearsMoneySum,
  new_payWater,
  getUserBluetoolthInfoData,
  getUserPayItemDetail,
} = require('./../../apis/water')
const {
  handleCheckBill
} = require('./../../apis/financial-manager')
import {
  handleBusinessHallBillReceipt
} from './../../apis/business-hall'
import {
  issueAgtInvoiceThenQueryEstado,
  obterAgtEstado,
  pollObterAgtEstadoUntilDone,
} from './../../apis/admin'
Page({

  /**
   * 页面的初始数据
   */
  data: {
    lang: lang.userWaterInfo,
    btnName: lang.btnName,
    langDialog: lang.dialog,
    bluetoolthDevice: lang.admin.bluetoolthDevice,
    wm_no: '',
    wm_name: '',
    form: {},

    status: 'pay',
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
    arrears_money_sum: 0,
    arrears_money_t: 0,
    paid_total_money: '',
    discount_money: 0, // 优惠价格
    no_error: false,
    descontos_error: false,
    payStatusList: [],
    pay_way: '',
    pay_text: '',
    receiptInfo: '', //  收据
    invoiceInfo: '', //  发票
    pay_success: false,
    user_PayFees_info: {}, // 缴费记录信息
    user_payment_info: [], // 缴费记录下的缴费单信息
    total_water: 0, // 总用水量
    is_return: true,
    invoice_code: '', // 发票号（AGT document_no）
    agt_document_no: '',
    agt_request_id: '',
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
    is_yujiao: '', // 'automatica' 预缴
    pay_log_id: '',
    up_id: '',
    print_order_no: '', // 小票订单号（催缴单号）
    price: 0,
    fromOtherAmount: false,
    fromBillPay: false,
    fromMeterReadingFr: false,
    billPaid: false,
    frEnabled: true,
    rgEnabled: false,
    showCashierBills: false,
    cashierBills: [],
    cashierBusy: false,
    cashierAllIssued: false,
    cashierReceipting: false,
    cashierReceiptDone: false,
    cashierInvoiceMode: '',
    cashierInvoiceHint: '',
    bill_quota_display: '',
    pendingPrintFlow: '',
    payDocType: 'FT',
    otherInvoices: lang.otherInvoices,
    automatica_title:`
Factura Automatica`,
  },

  /**
   * 生命周期函数--监听页面加载
   */
  onLoad(options) {
    console.log(options)
    lang = app.globalData.lang
    // const payStatusList = options.payWayList
    const source = options.source; // 'search-person' 查表员-- pos机子 ,'business-hall'  营业厅
    let status = '';
    if (source === 'search-person') {
      status = 'pay'
    }
    if (source === 'business-hall') {
      status = 'bank_pay'
    }

    const wm_no = options.wm_no;
    let wm_name = options.wm_name || ''
    try {
      wm_name = decodeURIComponent(wm_name)
    } catch (e) {}
    const price = Number(options.price);
    const fromMeterReadingFr = options.from === 'meter-fr'
    const fromBillPay = options.from === 'bill-pay'
    const up_id = options.up_id != null && options.up_id !== '' ? String(options.up_id) : ''
    const userInfo = app.globalData.userInfo || {}
    const billQuotaPatch = {}
    if ((fromMeterReadingFr || fromBillPay) && Number.isFinite(price)) {
      billQuotaPatch.bill_quota_display = fmoney(price, 2)
      billQuotaPatch.paid_total_money = String(price)
      billQuotaPatch.print_type = fromBillPay ? 'receiptInfo' : 'invoiceInfo'
      if (fromMeterReadingFr) {
        billQuotaPatch.payDocType = ''
        billQuotaPatch.paid_total_money = String(price)
      }
    }
    if (fromBillPay) {
      billQuotaPatch.payDocType = ''
      billQuotaPatch.print_type = 'receiptInfo'
    }
    const invoiceCode = options.invoice_code ? decodeURIComponent(options.invoice_code) : ''
    const receiptNumber = options.receipt_number ? decodeURIComponent(options.receipt_number) : ''
    const billItem = {
      invoice_status: options.invoice_status,
      invoice_code: invoiceCode,
      receipt_status: options.receipt_status,
      receipt_number: receiptNumber,
    }
    const billPaid = fromBillPay && options.status != null && options.status !== '' && Number(options.status) !== 1
    const ftIssued = isUserPaymentFtIssued(billItem)
    const frIssued = isUserPaymentFrIssued(billItem)
    const rgDone = Number(options.receipt_status) === 2
    this.setData({
      lang: lang.userWaterInfo,
      btnName: lang.btnName,
      langDialog: lang.dialog,
      bluetoolthDevice: lang.admin.bluetoolthDevice,
      otherInvoices: lang.otherInvoices,
      price,
      wm_no,
      wm_name,
      source,
      status,
      userInfo,
      is_yujiao: options.is_yujiao,
      fromOtherAmount: options.from === 'other-amount',
      fromBillPay,
      fromMeterReadingFr,
      up_id,
      billPaid,
      frEnabled: fromBillPay ? (!billPaid && !ftIssued && !frIssued) : true,
      rgEnabled: fromBillPay ? (ftIssued && Number(options.invoice_status) === 2 && !frIssued && !rgDone) : false,
      invoice_code: invoiceCode || '',
      ...billQuotaPatch,
      // payStatusList: JSON.parse(payStatusList || '[]')
    })
    this.getArrearsMoneySum(options.wm_no)

    if (wx.getStorageSync('operatorNameList')) {
      let operatorNameList = JSON.parse(wx.getStorageSync('operatorNameList'));
      console.log(operatorNameList)
      this.setData({
        operatorNameList
      })
    }
  },
  onShow() {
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
    if (flow === 'cashier_rg') {
      if (this.data.pay_success && this.data.cashierAllIssued && !this.data.cashierReceiptDone) {
        this.setData({ showCashierBills: true })
        this.submitCashierReceipt()
      } else if (this.data.pay_success) {
        this.setData({ showCashierBills: true })
        if (this.data.cashierInvoiceMode === 'RG' && !this.data.cashierAllIssued) {
          this.prepareCashierBillsThenIssue()
        } else if (this.data.cashierInvoiceMode !== 'RG') {
          this.openPayDecidePopup()
        }
      }
      return
    }
    if (flow === 'cashier_fr') {
      if (this.data.pay_success) {
        this.setData({ showCashierBills: true })
        if (this.data.cashierInvoiceMode === 'FR') {
          this.issuePayLogFr()
        } else {
          this.openPayDecidePopup()
        }
      }
      return
    }
    if (flow === 'ftfr') {
      if (!this.data.pay_success) {
        this.new_onConfirmPay()
      } else if (isAgtFtSkipped(this.data.payDocType)) {
        // 临时测试：FT 不走 AGT，收款后直接本地打印
        this.getUserBluetoolthInfoData()
      } else if (this.data.pay_success && (this.data.fromBillPay || this.data.fromOtherAmount || this.data.fromMeterReadingFr)) {
        this.openPayDecidePopup()
      } else {
        this.getUserBluetoolthInfoData()
      }
      return
    }
    if (flow === 'local_invoice') {
      if (!this.data.pay_success) {
        this.new_onConfirmPay()
      } else {
        this.getUserBluetoolthInfoData()
      }
      return
    }
    if (flow === 'local_receipt_pw') {
      this.setData({ password_layer: true })
      return
    }
    if (flow === 'local_receipt_pay') {
      this.continueReceiptPayAfterOperator()
      return
    }
    if (flow === 'local_print_only') {
      this.getUserBluetoolthInfoData()
    }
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
      let money = arrears_money_sum;
      that.setData({
        last_reading,
        last_time,
        arrears_money_sum,
        arrears_money_t: fmoney(money,2)
      })
      if(that.data.payStatusList.length <= 0){
        const payWayList = Object.keys(res.data.pay_way).map(i => ({
          text: res.data.pay_way[i].title,
          key: res.data.pay_way[i].key
        }))
        if (that.data.source == 'search-person') {
          let payStatusList = [];
          payStatusList.push(payWayList[1])
          that.setData({
            totIndex: 1,
            payStatusList,
            pay_way: payStatusList[0].key,
            pay_text: payStatusList[0].text
          })
        }
        if (that.data.source == 'business-hall') {
          that.setData({
            totIndex: 0,
            payStatusList: payWayList,
            pay_way: '',
            pay_text: '',
            cheque_number: ''
          })
        }
        console.log(that.data.payStatusList)
      }
      
    }).catch((res) => {
      wx.showToast({
        title: res.desc,
        icon: 'none',
        duration: 2000
      })
    })
  },
  handleInputdescontos(e){
    const discount_money = Number(e.detail)
    const max = 100;
    if (max > Number(discount_money) ) {
      this.setData({
        discount_money:discount_money
      })
    }else{
      this.setData({
        discount_money:max
      })
    }
  },
  //输入实缴金额
  handleInputMoney(e) {
    if (this.data.fromMeterReadingFr) {
      this.lockMeterFrBillAmount()
      return
    }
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
  lockMeterFrBillAmount() {
    const price = Number(this.data.price)
    if (!Number.isFinite(price)) {
      return
    }
    this.setData({
      paid_total_money: String(price),
      bill_quota_display: fmoney(price, 2),
      no_error: false,
    })
  },
  handBlurdescontos(e){
    const discount_money = Number(e.detail.value);
    const max = 100;
    if (max > Number(discount_money) ) {
      this.setData({
        discount_money:discount_money
      })
    }else{
      this.setData({
        discount_money:max
      })
    }
    
  },
  // 失焦赋值
  handleReading(e) {
    if (this.data.fromMeterReadingFr) {
      this.lockMeterFrBillAmount()
      return
    }
    console.log(e)
    const paid_total_money = e.detail.value;
    this.setData({
      paid_total_money
    })
  },
  //  新的确认支付
  new_onConfirmPay() {
    let that = this;
    let pay_success = that.data.pay_success;
    let arrears_money_sum = Math.abs(that.data.arrears_money_sum);
    console.log('pay_success',pay_success)
    if (pay_success) {
      that.getUserBluetoolthInfoData();
    } else {
      let date = handleTimeValue();
      // 支付接口要求 total_money 为纯数字，禁止 "1,628.00" 这类千分位字符串
      const meterFrPay = !!that.data.fromMeterReadingFr
      if (meterFrPay) {
        that.lockMeterFrBillAmount()
      }
      const total_money = meterFrPay
        ? parseMoneyNumber(that.data.price)
        : parseMoneyNumber(that.data.paid_total_money)
      if (!Number.isFinite(total_money)) {
        that.setData({
          no_error: true,
          cashierBusy: that.data.fromBillPay ? false : that.data.cashierBusy,
        })
        wx.showToast({
          title: lang.message.formWarning,
          icon: 'none'
        })
        return
      }
      if (meterFrPay && !that.data.up_id) {
        wx.showToast({
          title: (that.data.otherInvoices || lang.otherInvoices).noDemandNoteId,
          icon: 'none',
        })
        return
      }
      const params = {
        wm_no: that.data.wm_no,
        total_money,
        pay_way: that.data.pay_way,
        pay_time: date.time,
        discount_money: Number(Number(arrears_money_sum * (that.data.discount_money / 100)).toFixed(2)),
        operator_name: that.data.operator_name
      }
      // 抄表开 FR：只支付本催缴单
      if (meterFrPay) {
        params.user_payment_id = that.data.up_id
        params.discount_money = 0
      }
      if(params.pay_way == 4){
        params.cheque_number = that.data.cheque_number;
      }
      new_payWater(params).then(res => {
        // 支付成功：data.data.id = 缴费单支付记录ID，用于 AGT source_id
        const pay_log_id = (res.data && res.data.data && res.data.data.id) || ''
        that.setData({
          status: 'print',
          showPay: false,
          pay_success: true,
          password_layer: false,
          user_PayFees_info: res.data.data, // 缴费记录信息
          user_payment_info: res.data.user_payment_info, // 缴费记录下的缴费单信息
          total_water: res.data.total_water, // 总用水量
          invoice_code: res.data.invoice_code,
          pay_log_id,
          billPaid: that.data.fromBillPay ? true : that.data.billPaid,
          frEnabled: that.data.fromBillPay ? false : that.data.frEnabled,
        })
        //获取用户待缴费金额接口 
        that.getArrearsMoneySum(that.data.wm_no);
        // 收银 / 抄表缴费 / 其他金额：支付只收款，开票到缴费记录详情处理
        if (that.data.fromBillPay || that.data.fromOtherAmount || that.data.fromMeterReadingFr) {
          that.goPayLogInvoiceDetail(res.data && res.data.data)
          return
        }
        if (isAgtFtSkipped(that.data.payDocType)) {
          // 临时测试：FT 不走 AGT，收款后直接本地打印（本地发号 fb_add_user_pay_log_number）
          that.getUserBluetoolthInfoData();
        } else {
          that.getUserBluetoolthInfoData();
        }
      }).catch((res) => {
        if (that.data.fromBillPay) {
          that.setData({ cashierBusy: false })
        }
        wx.showToast({
          title: res.desc,
          icon: 'none'
        })
      })
    }


  },
  /**
   * 从 tr_issue_agt_invoice 成功返回中解析发票号
   * 优先 data.document_no / submission.document_no
   */
  parseAgtInvoiceResult(res) {
    const root = res || {}
    const data = root.data || root
    const submission = data.submission || {}
    let document_no = data.document_no
      || data.documentNo
      || submission.document_no
      || submission.documentNo
      || ''
    if (!document_no) {
      const statusData = (data.status_result && data.status_result.data) || {}
      const list = statusData.documentStatusList || []
      if (list[0] && (list[0].documentNo || list[0].document_no)) {
        document_no = list[0].documentNo || list[0].document_no
      }
    }
    if (!document_no) {
      document_no = data.invoice_no
        || data.invoiceNo
        || (data.seriesFEResult && data.seriesFEResult.seriesCode)
        || ''
    }
    const request_id = data.request_id
      || data.requestID
      || submission.request_id
      || (data.submit_result && data.submit_result.data && data.submit_result.data.requestID)
      || ''
    return {
      document_no: document_no ? String(document_no) : '',
      request_id: request_id ? String(request_id) : '',
      validation_status: data.validation_status || submission.validation_status || '',
    }
  },
  extractAgtDocumentNo(agtData) {
    return this.parseAgtInvoiceResult(agtData).document_no
  },
  isAgtIssueSuccess(res) {
    return isAgtValidationPassed(res)
  },
  /**
   * customer_tax_id：入参 > 水表 NIF(user_card) > 999999999 占位
   * company_name 可选：默认用水表户名
   */
  resolveAgtCompanyName(meter, explicitName) {
    if (explicitName) return String(explicitName)
    return (meter && (meter.wm_name || meter.user_name)) || this.data.wm_name || ''
  },
  buildAgtInvoiceParams(documentType, sourceId, options) {
    const opts = options || {}
    const meter = opts.meter || {}
    const companyName = this.resolveAgtCompanyName(meter, opts.company_name)
    // customer_tax_id：取水表用户信息里的 NIF；本地取不到则按 wm_no 拉取
    return fetchAgtCustomerTaxId({
      wm_no: this.data.wm_no,
      meter,
      explicitTaxId: opts.customer_tax_id,
    }).then((customerTaxId) => {
      const docType = String(documentType || 'FT').toUpperCase()
      const hangRgOnBill = docType === 'RG' && this.data.fromBillPay && this.data.up_id
      const params = {
        document_type: docType,
        poll: 0,
        poll_times: 0,
        poll_interval: 3,
        customer_tax_id: customerTaxId,
      }
      if (hangRgOnBill) {
        params.source_type = 'user_payment'
        params.up_id = this.data.up_id
      } else {
        params.source_type = 'user_pay_log'
        // 缴费单支付记录ID：支付接口返回 data.data.id
        params.source_id = sourceId || this.data.pay_log_id || (this.data.user_PayFees_info && this.data.user_PayFees_info.id)
      }
      if (companyName) {
        params.company_name = companyName
      }
      return params
    })
  },
  /** 对齐抄表：有 request_id/票号先 obter，再必要时开票；pending/失败可「仍打印」 */
  issueAgtInvoiceThenPrint(payLogId) {
    const that = this
    const otherInvoices = that.data.otherInvoices || lang.otherInvoices
    const dialog = (getApp().globalData.lang || {}).dialog || {}
    const documentType = String(that.data.payDocType || 'FT').toUpperCase()
    const hangRgOnBill = documentType === 'RG' && that.data.fromBillPay && that.data.up_id
    const sourceId = hangRgOnBill
      ? that.data.up_id
      : (payLogId || that.data.pay_log_id || (that.data.user_PayFees_info && that.data.user_PayFees_info.id))
    if (!sourceId) {
      wx.showToast({
        title: otherInvoices.noDemandNoteId,
        icon: 'none'
      })
      that.getUserBluetoolthInfoData()
      return
    }

    const saveMeta = (documentNo, requestId) => {
      const patch = {}
      if (documentNo) {
        patch.invoice_code = documentNo
        patch.agt_document_no = documentNo
      }
      if (requestId) {
        patch.agt_request_id = requestId
      }
      if (Object.keys(patch).length) {
        that.setData(patch)
      }
    }

    const doPrint = (documentNo, requestId) => {
      saveMeta(documentNo, requestId)
      that.getUserBluetoolthInfoData()
    }

    const promptPrintAnyway = (title, documentNo, requestId) => {
      wx.showModal({
        title: title || otherInvoices.agtFailTitle || otherInvoices.agtIssueFail,
        content: `${otherInvoices.agtPendingPrintConfirm || otherInvoices.agtFailPrintAnyway || ''}\n${otherInvoices.agtInvoiceNo}: ${documentNo}`.slice(0, 500),
        showCancel: true,
        confirmText: otherInvoices.printAnywayBtn || otherInvoices.printAnyway,
        cancelText: dialog.cancelText || 'Cancel',
        success: (r) => {
          if (r.confirm) {
            doPrint(documentNo, requestId)
          }
        },
      })
    }

    const handleAgtOutcome = ({ issueRes, finalRes, request_id }) => {
      // 只用 AGT 返回票号 / 已存 agt_document_no，勿用支付接口本地 invoice_code
      const documentNo = String(
        mergeAgtDocumentNo(issueRes, finalRes)
        || that.data.agt_document_no
        || ''
      ).trim()
      const requestId = request_id
        || extractAgtRequestId(finalRes)
        || extractAgtRequestId(issueRes)
        || that.data.agt_request_id
        || ''
      saveMeta(documentNo, requestId)

      if (documentNo && shouldDirectPrintAgtAfterIssue(issueRes, finalRes)) {
        wx.showToast({
          title: that.isAgtIssueSuccess(finalRes)
            ? otherInvoices.agtSuccessTitle
            : `${otherInvoices.agtInvoiceNo}: ${documentNo}`,
          icon: 'none',
        })
        doPrint(documentNo, requestId)
        return
      }

      const res = finalRes || issueRes
      const agtHints = { documentNo, requestId }
      if (isAgtValidationPending(res, agtHints) && documentNo && !isAgtIssueDocumentReadyForPrint(issueRes)) {
        promptPrintAnyway(otherInvoices.agtPending, documentNo, requestId)
        return
      }
      if (documentNo && !isAgtIssueDocumentReadyForPrint(issueRes)) {
        promptPrintAnyway(otherInvoices.agtFailTitle || otherInvoices.agtIssueFail, documentNo, requestId)
        return
      }

      let title = otherInvoices.agtIssueFail
      if (isAgtValidationPending(res, agtHints)) {
        const errors = getAgtValidationErrors(res)
        const is429 = errors.some((e) => String(e).indexOf('429') !== -1
          || /limite|限流|excedido/i.test(String(e)))
        title = is429
          ? (otherInvoices.agtRateLimit || otherInvoices.agtPending)
          : (otherInvoices.agtPending || otherInvoices.agtIssueFail)
      } else {
        const errors = getAgtValidationErrors(res)
        const detail = errors.length ? errors.slice(0, 2).join('；') : ''
        if (detail) {
          title = `${otherInvoices.agtIssueFail}：${detail}`.slice(0, 60)
        }
      }
      wx.showToast({
        title,
        icon: 'none',
        duration: 3000,
      })
    }

    const startNewIssue = () => {
      that.buildAgtInvoiceParams(documentType, sourceId, {
        company_name: that.data.wm_name,
      }).then((params) => issueAgtInvoiceThenQueryEstado(params)).then(({ issueRes, finalRes, request_id }) => {
        wx.hideLoading()
        handleAgtOutcome({ issueRes, finalRes, request_id })
      }).catch((err) => {
        wx.hideLoading()
        const req = extractAgtRequestId(err) || that.data.agt_request_id
        const doc = mergeAgtDocumentNo(err, null) || that.data.agt_document_no
        if (req || doc) {
          saveMeta(doc, req)
        }
        if (doc) {
          promptPrintAnyway(otherInvoices.agtFailTitle || otherInvoices.agtIssueFail, doc, req)
          return
        }
        wx.showToast({
          title: (err && err.desc) || otherInvoices.agtIssueFail,
          icon: 'none',
        })
      })
    }

    wx.showLoading({
      title: otherInvoices.agtLoading,
      mask: true,
    })

    // 仅真实 AGT 票号（FT/FR/… 前缀）或 request_id 才续查 obter
    // 支付接口返回的本地 invoice_code（如 20261227…）不是 AGT 编号，首次开票应直接 issue
    const rawDoc = String(
      hangRgOnBill
        ? (that.data.agt_document_no || '')
        : (that.data.agt_document_no || that.data.invoice_code || '')
    ).trim()
    const resumeDocNo = detectAgtDocTypeFromNumber(rawDoc) === documentType
      || (documentType === 'RG' && detectAgtDocTypeFromNumber(rawDoc) === 'RG')
      ? rawDoc
      : ''
    const resumeReq = String(that.data.agt_request_id || '').trim()
    if (resumeReq || resumeDocNo) {
      const queryParams = {
        defaultType: detectAgtDocTypeFromNumber(resumeDocNo) || documentType,
        source_type: hangRgOnBill ? 'user_payment' : 'user_pay_log',
      }
      if (hangRgOnBill) {
        queryParams.up_id = sourceId
      } else {
        queryParams.user_pay_log_id = sourceId
      }
      if (resumeDocNo) {
        queryParams.document_no = resumeDocNo
      } else {
        queryParams.document_type = documentType
      }
      if (resumeReq) {
        queryParams.request_id = resumeReq
      }
      pollObterAgtEstadoUntilDone(queryParams).then((queryPack) => {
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
  // 校验缴费表单（实缴金额 / 支付方式 / 支票号）
  validatePayForm() {
    const paid_total_money = this.data.paid_total_money
    const pay_text = this.data.pay_text
    if (!paid_total_money) {
      this.setData({
        no_error: true
      })
      wx.showToast({
        title: lang.message.formWarning,
        duration: 2000,
        icon: 'none'
      })
      return false
    }
    if (!pay_text) {
      this.setData({
        pay_type_error: true
      })
      wx.showToast({
        title: lang.message.formWarning,
        duration: 2000,
        icon: 'none'
      })
      return false
    }
    if (this.data.pay_way == 4 && !this.data.cheque_number) {
      this.setData({
        check_num_error: true
      })
      wx.showToast({
        title: lang.message.formWarning,
        duration: 2000,
        icon: 'none'
      })
      return false
    }
    return true
  },
  onCloseCashierBills() {
    this.setData({ showCashierBills: false })
  },
  onCashierRgSubmit() {
    if (!this.data.is_return || this.data.cashierBusy) {
      return
    }
    if (this.data.pay_success) {
      this.setData({ showCashierBills: true })
      if (!this.data.cashierAllIssued) {
        this.prepareCashierBillsThenIssue()
      }
      return
    }
    if (!this.validatePayForm()) {
      return
    }
    this.setData({
      payDocType: 'RG',
      print_type: 'receiptInfo',
    })
    this.payThenOpenCashierBills()
  },
  payThenOpenCashierBills() {
    if (this.data.cashierBusy || this.data.pay_success) {
      if (this.data.pay_success) {
        this.goPayLogInvoiceDetail(this.data.user_PayFees_info)
      }
      return
    }
    this.setData({ cashierBusy: true })
    this.new_onConfirmPay()
  },
  goPayLogInvoiceDetail(payLog) {
    const log = payLog || this.data.user_PayFees_info || {}
    const item = Object.assign({}, log, {
      id: log.id || this.data.pay_log_id,
      wm_no: log.wm_no || this.data.wm_no,
      wm_name: log.wm_name || this.data.wm_name,
      total_money: log.total_money != null && log.total_money !== ''
        ? log.total_money
        : this.data.paid_total_money,
      pay_time: log.pay_time || '',
      pay_way: log.pay_way != null ? log.pay_way : this.data.pay_way,
      invoice_code: log.invoice_code || this.data.invoice_code || '',
    })
    if (!item.id) {
      wx.showToast({
        title: (this.data.otherInvoices || lang.otherInvoices).noDemandNoteId,
        icon: 'none',
      })
      return
    }
    const source = this.data.fromMeterReadingFr
      ? 'search-person'
      : (this.data.source || 'business-hall')
    const ui = this.data.lang || lang.userWaterInfo
    wx.showToast({
      title: ui.paySuccessGoInvoice || '收款成功，请继续开票',
      icon: 'none',
      duration: 1500,
    })
    wx.redirectTo({
      url: `/pages/business-hall/user-pay-info/index?item=${encodeURIComponent(JSON.stringify(item))}&source=${source}&fromPay=1`,
      fail: () => {
        wx.navigateTo({
          url: `/pages/business-hall/user-pay-info/index?item=${encodeURIComponent(JSON.stringify(item))}&source=${source}&fromPay=1`,
        })
      },
    })
  },
  mapCashierBills(list) {
    const rows = Array.isArray(list) ? list : []
    return rows.map((item, index) => {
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
      const issued = invoiceStatus === 2 && !!ftNo
      const frIssued = !!frNo || isUserPaymentFrIssued(item)
      // 缴费金额取本催缴单自身字段，不用页面实缴金额
      const relation = item.user_pay_payment_relation || {}
      const price = relation.pay_money != null && relation.pay_money !== ''
        ? relation.pay_money
        : (item.pay_money != null && item.pay_money !== ''
          ? item.pay_money
          : (item.arrears_money != null && item.arrears_money !== ''
            ? item.arrears_money
            : (item.price != null && item.price !== '' ? item.price : '')))
      const upId = item.up_id || item.user_payment_id || item.payment_id || item.id || ''
      return {
        rowKey: upId || `bill-${index}`,
        up_id: upId,
        price,
        ftNo,
        frNo,
        frIssued,
        status: issued ? 'done' : 'wait',
        requestId: item.agt_request_id || agt.request_id || '',
        invoiceStatus,
      }
    })
  },
  openCashierBillPopup(payRes) {
    this.openPayDecidePopup(payRes)
  },
  onAmountPaySubmit() {
    if (!this.data.is_return || this.data.cashierBusy) {
      return
    }
    if (this.data.fromBillPay) {
      if (this.data.pay_success) {
        this.goPayLogInvoiceDetail(this.data.user_PayFees_info)
        return
      }
      if (!this.validatePayForm()) {
        return
      }
      this.setData({
        payDocType: '',
        print_type: 'receiptInfo',
      })
      this.payThenOpenCashierBills()
      return
    }
    if (this.data.pay_success) {
      this.goPayLogInvoiceDetail(this.data.user_PayFees_info)
      return
    }
    if (this.data.fromMeterReadingFr) {
      this.lockMeterFrBillAmount()
      if (!this.data.up_id) {
        wx.showToast({
          title: (this.data.otherInvoices || lang.otherInvoices).noDemandNoteId,
          icon: 'none',
        })
        return
      }
    }
    if (!this.validatePayForm()) {
      return
    }
    this.setData({
      payDocType: '',
      print_type: 'invoiceInfo',
    })
    this.new_onConfirmPay()
  },
  billHasIssuedInvoice(bill) {
    const item = bill || {}
    if (item.frIssued || item.frNo) {
      return true
    }
    if (item.ftNo) {
      return true
    }
    const status = Number(item.invoiceStatus)
    return status === 2 || status === 4
  },
  resolvePayInvoiceMode(bills) {
    const rows = Array.isArray(bills) ? bills : []
    if (rows.some((item) => item.frIssued || item.frNo)) {
      return 'BLOCK_FR'
    }
    if (rows.some((item) => this.billHasIssuedInvoice(item))) {
      return 'RG'
    }
    return 'FR'
  },
  loadRelatedBillsForDecide(payRes) {
    const that = this
    const callbackList = (payRes && payRes.data && payRes.data.user_payment_info) || that.data.user_payment_info || []
    const payLogId = that.data.pay_log_id
    const mapList = (list) => {
      let bills = that.mapCashierBills(list)
      bills = that.applyCashierBillIdFallback(bills)
      if (that.data.fromMeterReadingFr && that.data.up_id && !bills.length) {
        bills = [{
          rowKey: that.data.up_id,
          up_id: that.data.up_id,
          price: that.data.price,
          ftNo: '',
          frNo: '',
          frIssued: false,
          status: 'wait',
          requestId: '',
          invoiceStatus: 1,
        }]
      }
      return bills
    }
    if (!payLogId) {
      return Promise.resolve(mapList(callbackList))
    }
    return getUserPayItemDetail({ user_pay_log_id: payLogId }).then((res) => {
      const detailList = (res && res.data && (res.data.list || res.data.user_payment_info)) || []
      return mapList(detailList.length ? detailList : callbackList)
    }).catch(() => mapList(callbackList))
  },
  queryBillInvoiceForDecide(bill) {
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
        frIssued: docType === 'FR' || bill.frIssued,
        invoiceStatus: passed ? 2 : ((pending || docNo) ? 4 : bill.invoiceStatus),
        status: passed && docType === 'FT' ? 'done' : bill.status,
        requestId: extractAgtRequestId(finalRes) || bill.requestId,
      })
    }).catch(() => bill)
  },
  openPayDecidePopup(payRes) {
    const that = this
    const ui = that.data.lang || lang.userWaterInfo
    that.setData({
      cashierBusy: true,
      showCashierBills: true,
      cashierInvoiceMode: '',
      cashierInvoiceHint: ui.confirmPaySub,
    })
    that.loadRelatedBillsForDecide(payRes).then((bills) => {
      const queryNext = (index, rows) => {
        if (index >= rows.length) {
          return Promise.resolve(rows)
        }
        return that.queryBillInvoiceForDecide(rows[index]).then((nextBill) => {
          const nextRows = rows.slice()
          nextRows[index] = nextBill
          return queryNext(index + 1, nextRows)
        })
      }
      return queryNext(0, bills)
    }).then((bills) => {
      const mode = that.resolvePayInvoiceMode(bills)
      if (mode === 'BLOCK_FR') {
        that.setData({
          cashierBills: bills,
          cashierBusy: false,
          cashierInvoiceMode: '',
          cashierInvoiceHint: ui.payFrBlocked,
        })
        wx.showToast({
          title: ui.payFrBlocked,
          icon: 'none',
        })
        return
      }
      if (mode === 'FR') {
        that.setData({
          cashierBills: bills,
          cashierAllIssued: false,
          cashierBusy: false,
          cashierInvoiceMode: 'FR',
          cashierInvoiceHint: ui.payDecideFrHint,
          payDocType: 'FR',
          print_type: 'invoiceInfo',
        })
        return
      }
      const cashierAllIssued = bills.length > 0 && bills.every((item) => item.status === 'done')
      that.setData({
        cashierBills: bills,
        cashierAllIssued,
        cashierBusy: !cashierAllIssued,
        cashierInvoiceMode: 'RG',
        cashierInvoiceHint: cashierAllIssued
          ? (ui.payDecideRgHint || ui.cashierRgNeedAllFt)
          : (ui.cashierRgNeedAllFt || ui.payDecideRgHint),
        payDocType: 'RG',
        print_type: 'receiptInfo',
      })
      // 只有判定只能开 RG 后，才给剩余未开 FT 的催缴单自动开 FT
      if (!cashierAllIssued) {
        that.prepareCashierBillsThenIssue()
      }
    }).catch((err) => {
      that.setData({ cashierBusy: false })
      wx.showToast({
        title: (err && err.desc) || ui.agtStatusUnavailable || '开票状态查询失败',
        icon: 'none',
      })
    })
  },
  issuePayLogFr() {
    const that = this
    if (that.data.cashierBusy || that.data.cashierInvoiceMode !== 'FR') {
      return
    }
    runAfterBluetoothGate(that, 'cashier_fr', () => {
      that.submitPayLogFr()
    })
  },
  submitPayLogFr() {
    const that = this
    if (that.data.cashierBusy || that.data.cashierInvoiceMode !== 'FR') {
      return
    }
    const payLogId = that.data.pay_log_id
    if (!payLogId) {
      wx.showToast({
        title: (that.data.otherInvoices || lang.otherInvoices).noDemandNoteId,
        icon: 'none',
      })
      return
    }
    that.setData({
      cashierBusy: true,
      cashierReceipting: true,
      payDocType: 'FR',
      print_type: 'invoiceInfo',
    })
    that.issueAgtInvoiceThenPrint(payLogId)
    that.setData({
      cashierBusy: false,
      cashierReceipting: false,
      showCashierBills: false,
    })
  },
  applyCashierBillIdFallback(bills) {
    const rows = (bills || []).slice()
    const pageUpId = this.data.up_id
    if (pageUpId && rows.length === 1 && !rows[0].up_id) {
      rows[0] = Object.assign({}, rows[0], {
        up_id: pageUpId,
        rowKey: pageUpId,
      })
    }
    return rows
  },
  prepareCashierBillsThenIssue() {
    const that = this
    if (that.data.cashierInvoiceMode !== 'RG') {
      return
    }
    const bills = that.data.cashierBills || []
    const missingId = !bills.length || bills.some((item) => !item.up_id)
    const startIssue = (nextBills) => {
      const cashierBills = that.applyCashierBillIdFallback(nextBills)
      const cashierAllIssued = cashierBills.length > 0 && cashierBills.every((item) => item.status === 'done')
      that.setData({
        cashierBills,
        cashierAllIssued,
        cashierBusy: !cashierAllIssued,
      })
      if (!cashierAllIssued) {
        that.issuePendingCashierBills(0)
      }
    }
    if (!missingId) {
      startIssue(bills)
      return
    }
    const payLogId = that.data.pay_log_id
    if (!payLogId) {
      startIssue(bills)
      return
    }
    getUserPayItemDetail({ user_pay_log_id: payLogId }).then((res) => {
      const detailList = (res && res.data && (res.data.list || res.data.user_payment_info)) || []
      if (detailList.length) {
        const mapped = that.mapCashierBills(detailList)
        const merged = mapped.map((item, index) => {
          const prev = bills[index] || {}
          return Object.assign({}, item, {
            price: item.price !== '' && item.price != null ? item.price : prev.price,
            up_id: item.up_id || prev.up_id,
            rowKey: item.up_id || prev.up_id || item.rowKey,
          })
        })
        startIssue(merged.length ? merged : bills)
        return
      }
      startIssue(bills)
    }).catch(() => {
      startIssue(bills)
    })
  },
  patchCashierBill(index, patch) {
    const cashierBills = (this.data.cashierBills || []).slice()
    if (!cashierBills[index]) {
      return
    }
    cashierBills[index] = Object.assign({}, cashierBills[index], patch)
    const cashierAllIssued = cashierBills.length > 0 && cashierBills.every((item) => item.status === 'done')
    this.setData({
      cashierBills,
      cashierAllIssued,
    })
  },
  issuePendingCashierBills(startIndex) {
    const bills = this.data.cashierBills || []
    let index = Number(startIndex) || 0
    while (index < bills.length && bills[index].status === 'done') {
      index += 1
    }
    if (index >= bills.length) {
      const cashierAllIssued = bills.length > 0 && bills.every((item) => item.status === 'done')
      this.setData({ cashierBusy: false, cashierAllIssued })
      return
    }
    this.setData({ cashierBusy: true })
    this.issueOneCashierBill(index).then(() => {
      this.issuePendingCashierBills(index + 1)
    }).catch(() => {
      this.issuePendingCashierBills(index + 1)
    })
  },
  issueOneCashierBill(index) {
    const that = this
    const bill = (that.data.cashierBills || [])[index]
    that.patchCashierBill(index, { status: 'loading' })
    if (!bill || !bill.up_id) {
      that.patchCashierBill(index, { status: 'fail' })
      wx.showToast({
        title: (that.data.otherInvoices || {}).noDemandNoteId || '缺少催缴单ID，无法开具 FT',
        icon: 'none',
      })
      return Promise.reject(new Error('no up_id'))
    }
    const failBill = (err, extra) => {
      that.patchCashierBill(index, Object.assign({ status: 'fail' }, extra || {}))
      wx.showToast({
        title: (err && err.desc) || (that.data.otherInvoices || {}).agtIssueFail || '开票失败',
        icon: 'none',
      })
      return Promise.reject(err || {})
    }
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
        const nextRequestId = (pack && pack.request_id) || requestId || ''
        if (finalRes && isAgtValidationPassed(finalRes)) {
          that.patchCashierBill(index, {
            status: 'done',
            ftNo: detectAgtDocTypeFromNumber(ftNo) === 'FT' ? ftNo : (bill.ftNo || ftNo),
            requestId: nextRequestId,
            invoiceStatus: 2,
          })
          return { passed: true, ftNo, requestId: nextRequestId }
        }
        return {
          passed: false,
          pending: !!(finalRes && isAgtValidationPending(finalRes)),
          ftNo: ftNo || bill.ftNo,
          requestId: nextRequestId,
          finalRes,
        }
      })
    }
    const startIssue = () => fetchAgtCustomerTaxId({
      wm_no: that.data.wm_no,
    }).then((customerTaxId) => issueAgtInvoiceThenQueryEstado({
      document_type: 'FT',
      poll: 0,
      poll_times: 0,
      poll_interval: 3,
      source_type: 'user_payment',
      up_id: bill.up_id,
      customer_tax_id: customerTaxId,
      company_name: that.data.wm_name || '',
    })).then(({ issueRes, finalRes, request_id }) => {
      const ftNo = mergeAgtDocumentNo(issueRes, finalRes)
      const requestId = request_id || extractAgtRequestId(finalRes) || extractAgtRequestId(issueRes)
      if (isAgtValidationPassed(finalRes) || isAgtValidationPassed(issueRes)) {
        that.patchCashierBill(index, {
          status: 'done',
          ftNo: ftNo || bill.ftNo,
          requestId: requestId || '',
          invoiceStatus: 2,
        })
        return
      }
      return queryBill(requestId, ftNo).then((result) => {
        if (result && result.passed) {
          return
        }
        return failBill(result && result.finalRes, {
          ftNo: (result && result.ftNo) || ftNo || bill.ftNo,
          requestId: (result && result.requestId) || requestId || '',
        })
      })
    })

    const shouldQueryFirst = Number(bill.invoiceStatus) === 2
      || Number(bill.invoiceStatus) === 4
      || !!bill.requestId
      || !!bill.ftNo
      || bill.status === 'fail'
    const run = shouldQueryFirst
      ? queryBill(bill.requestId, bill.ftNo).then((result) => {
        if (result && result.passed) {
          return
        }
        if (result && result.pending) {
          return failBill(result.finalRes, {
            ftNo: result.ftNo,
            requestId: result.requestId,
          })
        }
        return startIssue()
      }).catch(() => startIssue())
      : startIssue()

    return run.catch((err) => {
      const current = (that.data.cashierBills || [])[index] || {}
      if (current.status === 'fail') {
        return Promise.reject(err)
      }
      return failBill(err)
    })
  },
  issueCashierReceipt() {
    const that = this
    if (!that.data.cashierAllIssued || that.data.cashierBusy || that.data.cashierReceipting) {
      return
    }
    runAfterBluetoothGate(that, 'cashier_rg', () => {
      that.submitCashierReceipt()
    })
  },
  submitCashierReceipt() {
    const that = this
    if (!that.data.cashierAllIssued || that.data.cashierReceipting) {
      return
    }
    const upIds = (that.data.cashierBills || []).map((item) => item.up_id).filter(Boolean)
    if (!upIds.length) {
      return
    }
    that.setData({ cashierReceipting: true, cashierBusy: true })
    fetchAgtCustomerTaxId({
      wm_no: that.data.wm_no,
    }).then((customerTaxId) => {
      const payload = {
        document_type: 'RG',
        poll: 0,
        poll_times: 0,
        poll_interval: 3,
        source_type: 'user_payment',
        customer_tax_id: customerTaxId,
        company_name: that.data.wm_name || '',
      }
      if (upIds.length > 1) {
        payload.up_ids = upIds
      } else {
        payload.up_id = upIds[0]
      }
      return issueAgtInvoiceThenQueryEstado(payload)
    }).then(({ issueRes, finalRes, request_id }) => {
      const documentNo = mergeAgtDocumentNo(issueRes, finalRes)
      const requestId = request_id || extractAgtRequestId(finalRes) || extractAgtRequestId(issueRes)
      const afterRg = () => that.markCashierReceiptAndPrint(upIds, documentNo)
      if (isAgtValidationPassed(finalRes) || isAgtValidationPassed(issueRes)) {
        return afterRg()
      }
      const queryParams = {
        source_type: 'user_payment',
        up_id: upIds[0],
        document_type: 'RG',
        defaultType: 'RG',
      }
      if (requestId) queryParams.request_id = requestId
      if (documentNo) queryParams.document_no = documentNo
      return pollObterAgtEstadoUntilDone(queryParams).then((pack) => {
        const estado = pack && (pack.finalRes || pack.estadoRes)
        if (estado && isAgtValidationPassed(estado)) {
          return afterRg()
        }
        return Promise.reject(estado || {})
      })
    }).catch((err) => {
      that.setData({ cashierReceipting: false, cashierBusy: false })
      wx.showToast({
        title: (err && err.desc) || '收据开具失败',
        icon: 'none',
      })
    })
  },
  markCashierReceiptAndPrint(upIds, documentNo) {
    const that = this
    that.setData({
      cashierReceipting: false,
      cashierBusy: false,
      cashierReceiptDone: true,
      showCashierBills: false,
      print_type: 'receiptInfo',
      agt_document_no: documentNo || that.data.agt_document_no,
      invoice_code: documentNo || that.data.invoice_code,
    })
    that.getUserBluetoolthInfoData()
    return Promise.resolve()
  },
  // 从「其他金额」进入：底部 FT / FR
  onFtFrSubmit(e) {
    if (!this.data.is_return) {
      return
    }
    const payDocType = ((e.currentTarget.dataset.type) || 'FT').toUpperCase()
    if (this.data.fromBillPay) {
      if (payDocType === 'FR' && !this.data.frEnabled) {
        return
      }
      if (payDocType === 'RG' && !this.data.rgEnabled) {
        wx.showToast({
          title: (this.data.lang || lang.userWaterInfo).rgNeedFt,
          icon: 'none',
        })
        return
      }
    }
    // 已收款且只需补开 RG：不再重复缴费
    if (this.data.fromBillPay && payDocType === 'RG' && this.data.billPaid) {
      this.setData({
        payDocType,
        print_type: 'invoiceInfo',
      })
      runAfterBluetoothGate(this, 'ftfr', () => {
        this.issueAgtInvoiceThenPrint(this.data.up_id)
      })
      return
    }
    if (this.data.fromMeterReadingFr) {
      this.lockMeterFrBillAmount()
      if (!this.data.up_id) {
        wx.showToast({
          title: (this.data.otherInvoices || lang.otherInvoices).noDemandNoteId,
          icon: 'none',
        })
        return
      }
    }
    if (!this.validatePayForm()) {
      return
    }
    this.setData({
      payDocType,
      print_type: 'invoiceInfo',
    })
    runAfterBluetoothGate(this, 'ftfr', () => {
      this.new_onConfirmPay()
    })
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
  // 收据按钮 ---  收银员
  printWaterInfo() {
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
    // if(!is_judgmentData){
    //   wx.showToast({
    //     title: lang.message.businessHours,
    //     duration: 2000,
    //     icon: 'none'
    //   })
    //   return
    // }

    const paid_total_money = this.data.paid_total_money;
    const pay_text = this.data.pay_text;
    if (!paid_total_money) {
      this.setData({
        no_error: true
      })
      wx.showToast({
        title: lang.message.formWarning,
        duration: 2000,
        icon: 'none'
      })
      return
    }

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

    runAfterBluetoothGate(this, 'local_receipt_pw', () => {
      this.setData({ password_layer: true })
    })
    return
  },
  clickoperatorName(e) {
    this.setData({
      operator_name: e.currentTarget.dataset.name,
      is_operatorLsPop: false
    })
  },
  continueReceiptPayAfterOperator() {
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
    this.new_onConfirmPay()
  },
  //  确认姓名
  clickPrint() {
    if (!this.data.operator_name) {
      this.setData({ name_error: true })
      return
    }
    runAfterBluetoothGate(this, 'local_receipt_pay', () => {
      this.continueReceiptPayAfterOperator()
    })
  },
  // 点击历史姓名记录
  operatorLs(){
    this.setData({
      is_operatorLsPop: true
    })
  },
  // 发票
  blueToothInvoice() {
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
    // if(!is_judgmentData){
    //   wx.showToast({
    //     title: lang.message.businessHours,
    //     duration: 2000,
    //     icon: 'none'
    //   })
    //   return
    // }
    const paid_total_money = this.data.paid_total_money
    const pay_text = this.data.pay_text
    if (!paid_total_money) {
      this.setData({
        no_error: true
      })
      wx.showToast({
        title: lang.message.formWarning,
        duration: 2000,
        icon: 'none'
      })
      return
    }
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

    this.setData({
      print_type: 'invoiceInfo'
    })
    runAfterBluetoothGate(this, 'local_invoice', () => {
      this.new_onConfirmPay()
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
    let print_type = that.data.print_type;
    let info = [];
    if (print_type == 'invoiceInfo') {
      info = [
        ...blueToolth.printCommand.clear,
        ...blueToolth.printCommand.center,
        ...blueToolth.printCommand.ct,
        ...arrEncoderCopy(that.data.invoiceInfo_title),
        ...blueToolth.printCommand.ct_zc,
        ...arrEncoderCopy(that.data.invoiceInfo_title_1),
        ...arrEncoderCopy(that.data.invoiceInfo_invoice_code),
        ...arrEncoderCopy(that.data.print_order_no ? `N° Ordem: ${that.data.print_order_no}\n` : ''),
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
      info = maybeAppendAgtInvoiceQr(info, that.data)
    }
    if (print_type == 'receiptInfo') {
      info = [
        ...blueToolth.printCommand.clear,
        ...blueToolth.printCommand.center,
        ...blueToolth.printCommand.ct,
        ...arrEncoderCopy(that.data.receiptInfo_title),
        ...blueToolth.printCommand.ct_zc,
        ...arrEncoderCopy(that.data.receiptInfo_title_1),
        ...arrEncoderCopy(that.data.print_order_no ? `N° Ordem: ${that.data.print_order_no}\n` : ''),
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
      info = maybeAppendAgtInvoiceQr(info, that.data)
    }
    console.log('开始打印，蓝牙 writeBLECharacteristicValue...')
    that.writeBLECharacteristicValue(p, info, 1)
  },
  writeBLECharacteristicValue(data, i, n) {
    let p = data;
    let info = i;
    let num = n;
    let that = this;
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
          paid_total_money: '',
          pay_success: false,
          pay_way: '',
          pay_text: '',
          cheque_number: '',
        })
        let print_type = that.data.print_type;
        if (print_type == 'receiptInfo') {
          num++;
          if (num <= 2) {
            that.writeBLECharacteristicValue(p, i, num);
          }
        }
      },
      onFail(res) {
        console.log('打印失败...', res)
      }
    });
  },
  // 获取用户打印信息
  getUserBluetoolthInfoData() {
    let that = this;
    console.log(that.data.pay_text)
    const params = {
      wm_no: that.data.wm_no,
    }
    if (!that.data.is_return) {
      return
    }
    that.setData({
      is_return: false
    })
    getUserBluetoolthInfoData(params).then(res => {
      const userBluetoolthInfoData = res.data;
      console.log(userBluetoolthInfoData)
      let date = handleTimeValue();
      let info = that.data.user_payment_info; // 缴费记录下的缴费单信息
      let arrears_money_sum = Math.abs(that.data.arrears_money_sum);
      let user_info = '';
      info.forEach(ele => {
        user_info += `${ele.check_time} ${ele.arrears_money}KZ  ${ele.pay_money}KZ  ${ele.arrears_money}KZ
`
      })
      let total_water = that.data.total_water;
      let sewage_rate_num = 0; // 污水量
      let sewage_rate_price = 0; // 污水价格 
      let user_type_price = userBluetoolthInfoData.user_type.price;
      let consumo_price = 0; // 非阶段计价 水费用展示
      if (total_water) {
        sewage_rate_num = Number(Number(total_water) * Number(userBluetoolthInfoData.water_meter.sewage_rate) / 100);
        sewage_rate_price = Number(sewage_rate_num * user_type_price).toFixed(2);
        consumo_price = Number(total_water * user_type_price).toFixed(2); // 非阶段计价 水费用展示
      }
      // 发票号：优先 AGT document_no
      const printInvoiceNo = that.data.agt_document_no || that.data.invoice_code || ''
      // 订单号（催缴单号）：小票在原「Ref. Recibo」位置打印
      const printOrderNo = resolvePrintOrderNo(
        that.data.user_payment_info,
        userBluetoolthInfoData.user_payment
      )
      that.setData({ print_order_no: printOrderNo })
      const payDocType = (that.data.payDocType || '').toUpperCase()
      let facturaTitle = 'Factura/Recibo'
      if (payDocType === 'RG' || String(printInvoiceNo).indexOf('RG ') === 0 || String(printInvoiceNo).indexOf('RC ') === 0) {
        facturaTitle = 'Recibo'
      } else if (payDocType === 'FT' || String(printInvoiceNo).indexOf('FT ') === 0) {
        facturaTitle = 'Factura'
      } else if (payDocType === 'FR' || String(printInvoiceNo).indexOf('FR ') === 0) {
        facturaTitle = 'Factura/Recibo'
      }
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
${facturaTitle} N°: ${printInvoiceNo}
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
TOTAL A PAGAR  ${that.data.user_PayFees_info.total_money} KZ

limite de pagamento: ${this.getMoreDay(15)}`;
      let invoiceInfo_valores = `
Saldo
${userBluetoolthInfoData.water_meter.user_bal} KZ
Water manager
Processado por programaválido FE/440/AGT/2026
${date.time}
      
`;
//收据

      let receiptInfo_title = `EPASKS-E.P.`;
      let receiptInfo_title_1 = `
Empresa Publica de Aguas e Saneamento do Cuanza Su7Sul Sul EP
Avenida 14 de Abril. N° 15-zona 1 Sumbe- Cuanza-Sul
NIF: 5601022917
Recibo N°: ${that.data.invoice_code}
ORIGINAL
Nome: ${userBluetoolthInfoData.water_meter.wm_name}
Contribuinte: ${userBluetoolthInfoData.water_meter.user_card}`;
      let receiptInfo_historyData = `
DATA: ${date.time}
  Data    Total    Liq.    Pend.
--------------------------------
${user_info?user_info:''}
--------------------------------
Desconto: ${Number(arrears_money_sum * (that.data.discount_money / 100)).toFixed(2)} KZ`;

      let receiptInfo_TOTAL = `
TOTAL: ${that.data.user_PayFees_info.total_money} KZ`;
      let receiptInfo_Pagamento = `Modos de Pagamento`;
      let receiptInfo_Modos = `
Método       Moeda       Total
--------------------------------
${that.data.pay_text}     AOA      ${that.data.user_PayFees_info.total_money} KZ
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
        invoiceInfo_title,
        invoiceInfo_title_1,
        invoiceInfo_invoice_code,
        invoiceInfo_CustomerData,
        invoiceInfo_historyData_title,
        invoiceInfo_historyData_info,
        invoiceInfo_facturacao_title,
        invoiceInfo_facturacao_info,
        invoiceInfo_valores,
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
      that.blueToothPrint()
      
      
    }).catch((res) => {
      wx.showToast({
        title: res.desc,
        icon: 'none',
        duration: 2000
      })
      setTimeout(() => {
        that.setData({
          is_return: true
        })
      }, 1000)
    })
  },

  // 4.修改打印收据状态
  // 营业厅 打印（补开）
  businessHallPrint() {
    const up_id = this.data.form.up_id
    const params = {
      up_id,
    }
    handleBusinessHallBillReceipt(params).then(res => {
      wx.showToast({
        title: lang.message.success,
        icon: 'none'
      })
      this.setData({
        status: 'print_two'
      })
    })
  },

  handleOpenResult(e) {
    const check_result = e.currentTarget.dataset.status
    this.setData({
      check_result,
      check_detail_error: false,
      check_detail: '',
      showResult: true
    })
  },
  onCloseResult() {
    this.setData({
      showResult: false
    })
  },
  // ======= 拒绝原因的方法  ↓============
  handleInputResult() {
    if (this.data.check_detail) {
      this.setData({
        showResult: false
      })
      this.handleInfoStatus()
    } else {
      this.setData({
        check_detail_error: true
      })
    }
  },
  handleInputCheckDetail(e) {
    const check_detail = e.detail
    this.setData({
      check_detail_error: false,
      check_detail
    })
  },
  handleInfoStatus(e) {
    const up_id = this.data.form.up_id
    const check_result = e ? e.currentTarget.dataset.status : this.data.check_result
    const check_detail = e ? '' : this.data.check_detail
    const params = {
      up_id,
      check_result,
      check_detail
    }
    handleCheckBill(params).then(res => {
      wx.showToast({
        title: lang.message.success,
        icon: 'none'
      })
      this.setData({
        status: 'yes'
      })
    })
  },
  // ======= 拒绝原因的方法  ↑============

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
    const operator_name = e.detail.value
  },

})