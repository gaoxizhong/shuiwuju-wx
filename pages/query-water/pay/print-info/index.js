// pages/query-water/status/print-info/index.js
const app = getApp()
let lang = app.globalData.lang
const {
  wxAsyncApi,
  isAgtValidationPassed,
  isAgtValidationPending,
  mergeAgtDocumentNo,
  extractAgtRequestId,
  shouldDirectPrintAgtAfterIssue,
  detectAgtDocTypeFromNumber,
} = require('./../../../../utils/util')
const blueToolth = require('./../../../../utils/bluetoolth')
const {
  arrEncoderCopy,
  maybeAppendAgtInvoiceQr,
} = require('./../../../../utils/print')
const {
  fetchAgtCustomerTaxId,
} = require('./../../../../utils/agtCustomerTaxId')
const {
  getStoredConnectDevice,
  runAfterBluetoothGate,
} = require('./../../../../utils/printBluetoothGate')
const {
  getArrearsMoneySum,
  payWater,
  getUserBluetoolthInfoData,
} = require('./../../../../apis/water')
import {
  getBusinessHallList,
} from '../../../../apis/business-hall'
import {
  issueAgtInvoiceThenQueryEstado,
  pollObterAgtEstadoUntilDone,
} from '../../../../apis/admin'

Page({

  /**
   * 页面的初始数据
   */
  data: {
    lang: lang.pay.collectInfo,
    otherInvoices: lang.otherInvoices,
    langDialog: lang.dialog,
    bluetoolthDevice: lang.admin.bluetoolthDevice,
    paid_total_money: '',
    btnName: lang.btnName,
    form: {},
    payStatusList: [],
    active: 2,
    steps: lang.pay.steps,
    status: 'pay',
    showPay: false,
    printDeviceInfo: null,
    arrears_money_sum: '', //欠费
    printInfo: '', // 缴费单信息打印内容
    print_type: '',
    last_reading:'', // 本次读数
    is_Printreturn: true,
    is_Invoicereturn: true,
    demandPrinted: false,
    ftIssuing: false,
    ftIssued: false,
    agt_document_no: '',
    agt_request_id: '',
    // 打印机纸张宽度，我用的打印几的纸张最大宽度是384，可以修改其他的
    paperWidth: 384,
    canvasWidth: 1,
    canvasHeight: 1,
    img: '',
    printing: false,
    is_T: false,
    is_yujiao: '', // 'automatica' 预缴
    automatica_title: `
Factura Automatica`,
    historyPaymentBills: [],
    indexLang: lang.index,
    pendingPrintFlow: '',
  },

  /**
   * 生命周期函数--监听页面加载
   */
  onLoad(options) {
    console.log(options)
    lang = app.globalData.lang
    const {
      imageUrl,
      reading,
      total_money,
      total_water,
      order_no,
      wm_no,
      wm_name,
      last_reading,
      up_id,
      check_time_text,
      is_T,
      now_time,
      months,
      is_yujiao
    } = options
    let arr = [];
    let payStatusList = JSON.parse(options.payStatusList);
    arr.push(payStatusList[1])
    this.setData({
      form: {
        imageUrl,
        reading,
        total_money,
        total_water,
        order_no,
        wm_no,
        wm_name,
        up_id,
        last_reading,
        check_time_text,
        now_time,
        months,
      },
      is_T: is_T == 'true'?true:false,
      payStatusList: arr,
      lang: lang.pay.collectInfo,
      otherInvoices: lang.otherInvoices,
      langDialog: lang.dialog,
      btnName: lang.btnName,
      steps: lang.pay.steps,
      bluetoolthDevice: lang.admin.bluetoolthDevice,
      is_yujiao,
      indexLang: lang.index,
    })
    if (wm_no) {
      this.getArrearsMoneySum(wm_no)
      this.loadHistoryPaymentBills(wm_no)
    }
  },
  onShow() {
    lang = app.globalData.lang
    this.setData({
      lang: lang.pay.collectInfo,
      otherInvoices: lang.otherInvoices,
      langDialog: lang.dialog,
      btnName: lang.btnName,
    })
    this.resumePendingPrintFlow()
  },

  resumePendingPrintFlow() {
    const flow = this.data.pendingPrintFlow
    if (!flow || !getStoredConnectDevice()) {
      return
    }
    this.setData({ pendingPrintFlow: '' })
    if (flow === 'demand_note_print') {
      this.setData({ print_type: 'printInfo' })
      this.getUserBluetoolthInfoData(this.verifyBlueToothPrint)
      return
    }
    if (flow === 'ft_issue') {
      this.doIssueFtForBill()
      return
    }
    if (flow === 'ft_print') {
      this.printFtInvoice(this.data.agt_document_no)
    }
  },
  // 新改版  获取用户待缴费金额接口 
  getArrearsMoneySum(n){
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
        const payWayList = Object.keys(res.data.pay_way).map(i => ({
          text: res.data.pay_way[i].title,
          key: res.data.pay_way[i].key
        }))
      this.setData({
        last_reading,
        last_time,
        arrears_money_sum,
        // arrears_money_sum: Math.abs(arrears_money_sum),
        payStatusList: payWayList
      })
    }).catch((res) => {
      wx.showToast({
        title: res.desc,
        icon: 'none',
        duration: 2000
      })
    })
  },

  loadHistoryPaymentBills(wm_no) {
    const currentUpId = this.data.form.up_id
    getBusinessHallList({
      wm_no,
      select: wm_no,
      type: 1,
      status: '',
      page: 1,
    }).then(res => {
      if (res.code != 200) return
      const raw = (res.data.list && res.data.list.data) || []
      const historyPaymentBills = raw
        .filter(item => !currentUpId || String(item.id) !== String(currentUpId))
        .map(item => ({
          ...item,
          display_reading: (Number(item.reading) * 10000) / 10000,
        }))
      this.setData({ historyPaymentBills })
    }).catch(() => {})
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
      console.log(time)
      console.log(timestamp)
  
      return {
        year,
        month,
        day,
        time,
        timestamp
      }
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
  onConfirmPay(e) {
    const {
      text,
      key
    } = e.detail.value
    const up_id = this.data.form.up_id
    const params = {
      up_id,
      pay_way: key
    }
    payWater(params).then(res => {
      this.setData({
        status: 'print',
        showPay: false
      })
    }).catch((res) => {
      wx.showToast({
        title: res.desc,
        icon: 'none'
      })
    })
  },
  // 缴费单（旧蓝牙打印机）
  blueToothPrint() {
    runAfterBluetoothGate(this, 'demand_note_print', () => {
      this.setData({ print_type: 'printInfo' })
      this.getUserBluetoolthInfoData(this.verifyBlueToothPrint)
    })
  },

  // 打印完催缴单后：为本催缴单开具 FT（不收款，挂催缴单）
  issueFtForBill() {
    if (this.data.ftIssuing || !this.data.is_Printreturn) {
      return
    }
    if (this.data.ftIssued && this.data.agt_document_no) {
      this.printFtInvoice(this.data.agt_document_no)
      return
    }
    const upId = this.data.form && this.data.form.up_id
    if (!upId) {
      wx.showToast({
        title: (this.data.otherInvoices || lang.otherInvoices).noDemandNoteId,
        icon: 'none',
      })
      return
    }
    runAfterBluetoothGate(this, 'ft_issue', () => {
      this.doIssueFtForBill()
    })
  },
  doIssueFtForBill() {
    const that = this
    const form = that.data.form || {}
    const upId = form.up_id
    const otherInvoices = that.data.otherInvoices || lang.otherInvoices
    if (!upId) {
      wx.showToast({
        title: otherInvoices.noDemandNoteId,
        icon: 'none',
      })
      return
    }
    that.setData({ ftIssuing: true })
    wx.showLoading({
      title: otherInvoices.agtLoading,
      mask: true,
    })

    const finish = () => {
      that.setData({ ftIssuing: false })
    }
    const saveMeta = (documentNo, requestId) => {
      const patch = {}
      if (documentNo) patch.agt_document_no = documentNo
      if (requestId) patch.agt_request_id = requestId
      if (Object.keys(patch).length) that.setData(patch)
    }
    const printFt = (documentNo, validated) => {
      saveMeta(documentNo, that.data.agt_request_id)
      if (validated) {
        that.setData({ ftIssued: true })
      }
      finish()
      that.printFtInvoice(documentNo)
    }
    const handleOutcome = (issueRes, finalRes, requestId) => {
      const documentNo = mergeAgtDocumentNo(issueRes, finalRes) || that.data.agt_document_no
      const req = requestId || extractAgtRequestId(finalRes) || extractAgtRequestId(issueRes) || that.data.agt_request_id
      saveMeta(documentNo, req)
      const res = finalRes || issueRes
      if (documentNo && shouldDirectPrintAgtAfterIssue(issueRes, finalRes)) {
        wx.showToast({
          title: isAgtValidationPassed(finalRes)
            ? otherInvoices.agtSuccessTitle
            : (otherInvoices.agtInvoiceNo + ': ' + documentNo),
          icon: 'none',
        })
        printFt(documentNo, isAgtValidationPassed(finalRes) || isAgtValidationPassed(issueRes))
        return
      }
      if (documentNo && isAgtValidationPending(res)) {
        wx.showModal({
          title: otherInvoices.agtPending,
          content: `${otherInvoices.agtPendingPrintConfirm}\n${otherInvoices.agtInvoiceNo}: ${documentNo}`,
          confirmText: otherInvoices.printAnywayBtn || otherInvoices.printAnyway,
          cancelText: (lang.dialog || {}).cancelText || 'Cancel',
          success: (r) => {
            if (r.confirm) {
              printFt(documentNo, false)
            } else {
              finish()
            }
          },
        })
        return
      }
      finish()
      wx.showToast({
        title: (res && res.desc) || otherInvoices.agtIssueFail,
        icon: 'none',
      })
    }
    const startNewIssue = () => {
      fetchAgtCustomerTaxId({
        wm_no: form.wm_no,
      }).then((customerTaxId) => issueAgtInvoiceThenQueryEstado({
        document_type: 'FT',
        poll: 0,
        poll_times: 0,
        poll_interval: 3,
        source_type: 'user_payment',
        up_id: upId,
        customer_tax_id: customerTaxId,
        company_name: form.wm_name || '',
      })).then(({ issueRes, finalRes, request_id }) => {
        wx.hideLoading()
        handleOutcome(issueRes, finalRes, request_id)
      }).catch((err) => {
        wx.hideLoading()
        const req = extractAgtRequestId(err) || that.data.agt_request_id
        const doc = mergeAgtDocumentNo(err, null)
        saveMeta(doc, req)
        finish()
        wx.showToast({
          title: (err && err.desc) || otherInvoices.agtIssueFail,
          icon: 'none',
        })
      })
    }

    const resumeDoc = String(that.data.agt_document_no || '').trim()
    const resumeReq = String(that.data.agt_request_id || '').trim()
    if (resumeReq || detectAgtDocTypeFromNumber(resumeDoc) === 'FT') {
      const queryParams = {
        source_type: 'user_payment',
        up_id: upId,
        document_type: 'FT',
        defaultType: 'FT',
      }
      if (resumeReq) queryParams.request_id = resumeReq
      if (detectAgtDocTypeFromNumber(resumeDoc) === 'FT') queryParams.document_no = resumeDoc
      pollObterAgtEstadoUntilDone(queryParams).then((pack) => {
        if (!pack) {
          startNewIssue()
          return
        }
        if (isAgtValidationPassed(pack.finalRes)) {
          wx.hideLoading()
          handleOutcome(pack.issueRes, pack.finalRes, pack.request_id)
          return
        }
        if (isAgtValidationPending(pack.finalRes)) {
          wx.hideLoading()
          handleOutcome(pack.issueRes, pack.finalRes, pack.request_id)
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
  printFtInvoice(documentNo) {
    const printNo = documentNo || this.data.agt_document_no
    if (!printNo) {
      return
    }
    this.setData({
      print_type: 'ftInvoice',
      agt_document_no: printNo,
    })
    runAfterBluetoothGate(this, 'ft_print', () => {
      this.getUserBluetoolthInfoData(this.verifyBlueToothPrint)
    })
  },

  // FR：跳转收款页，收款后再打印（不在本页直接开票/打印）
  blueToothInvoice() {
    const form = this.data.form || {}
    const wmNo = form.wm_no || ''
    const wmName = encodeURIComponent(form.wm_name || '')
    const isYujiao = this.data.is_yujiao || ''
    const price = form.total_money != null ? form.total_money : ''
    const upId = form.up_id != null && form.up_id !== '' ? form.up_id : ''
    if (!wmNo) {
      wx.showToast({
        title: lang.message.fail,
        icon: 'none',
      })
      return
    }
    if (!upId) {
      wx.showToast({
        title: (this.data.otherInvoices || lang.otherInvoices).noDemandNoteId,
        icon: 'none',
      })
      return
    }
    wxAsyncApi('navigateTo', {
      url: `/pages/user-total-info/index?wm_no=${wmNo}&wm_name=${wmName}&source=search-person&from=meter-fr&is_yujiao=${isYujiao}&price=${price}&up_id=${upId}`,
    }).then(() => {
      wx.setNavigationBarTitle({
        title: lang.message.info,
      })
    })
  },

  // 蓝牙设备打印：检查已连接设备后写入 ESC/POS
  verifyBlueToothPrint() {
    const connectDeviceInfo = getStoredConnectDevice()
    const blueLang = getApp().globalData.lang
    if (!connectDeviceInfo) {
      const flow = this.data.print_type === 'ftInvoice' ? 'ft_print' : 'demand_note_print'
      runAfterBluetoothGate(this, flow, () => {
        this.verifyBlueToothPrint()
      })
      return
    }
    wx.showToast({
      title: blueLang.blueToolth.connectDevice,
      icon: 'none',
      duration: 30000,
    })
    this.handlePrint(connectDeviceInfo)
  },

  // 旧打印机：组装 ESC/POS 指令并通过蓝牙特征值发送
  handlePrint(p) {
    let that = this;
    let print_type = that.data.print_type;
    let is_yujiao = that.data.is_yujiao;
    let info = [];
    if (print_type == 'printInfo' || print_type == 'ftInvoice') {
      if (is_yujiao == 'automatica') {
        info = [
          ...blueToolth.printCommand.clear,
          ...blueToolth.printCommand.center,
          ...blueToolth.printCommand.ct,
          ...arrEncoderCopy(that.data.printInfo_title),
          ...blueToolth.printCommand.ct_zc,
          ...arrEncoderCopy(that.data.printInfo_title_1),
          ...arrEncoderCopy(that.data.printInfo_Comsumidor),
          ...blueToolth.printCommand.ct_zc,
          ...blueToolth.printCommand.left,
          ...arrEncoderCopy(that.data.printInfo_CustomerData),
          ...blueToolth.printCommand.center,
          ...arrEncoderCopy(that.data.printInfo_historyData_title),
          ...blueToolth.printCommand.left,
          ...arrEncoderCopy(that.data.printInfo_historyData_info),
          ...blueToolth.printCommand.center,
          ...arrEncoderCopy(that.data.printInfo_facturacao_title),
          ...blueToolth.printCommand.left,
          ...arrEncoderCopy(that.data.printInfo_facturacao_info),
          ...blueToolth.printCommand.center,
          ...arrEncoderCopy(that.data.printInfo_TOTAL),
          ...blueToolth.printCommand.ct_zc,
          ...blueToolth.printCommand.center,
          ...arrEncoderCopy(that.data.pagamento_pagamento),
          ...arrEncoderCopy(that.data.printInfo_valores),
          ...blueToolth.printCommand.ct_zc,
          ...blueToolth.printCommand.center,
          ...arrEncoderCopy(that.data.printInfo_footer),
          ...arrEncoderCopy(that.data.automatica_title),
          ...arrEncoderCopy(that.data.printInfo_time),
          ...blueToolth.printCommand.enter
        ]
      } else {
        info = [
          ...blueToolth.printCommand.clear,
          ...blueToolth.printCommand.center,
          ...blueToolth.printCommand.ct,
          ...arrEncoderCopy(that.data.printInfo_title),
          ...blueToolth.printCommand.ct_zc,
          ...arrEncoderCopy(that.data.printInfo_title_1),
          ...arrEncoderCopy(that.data.printInfo_Comsumidor),
          ...blueToolth.printCommand.ct_zc,
          ...blueToolth.printCommand.left,
          ...arrEncoderCopy(that.data.printInfo_CustomerData),
          ...blueToolth.printCommand.center,
          ...arrEncoderCopy(that.data.printInfo_historyData_title),
          ...blueToolth.printCommand.left,
          ...arrEncoderCopy(that.data.printInfo_historyData_info),
          ...blueToolth.printCommand.center,
          ...arrEncoderCopy(that.data.printInfo_facturacao_title),
          ...blueToolth.printCommand.left,
          ...arrEncoderCopy(that.data.printInfo_facturacao_info),
          ...blueToolth.printCommand.center,
          ...arrEncoderCopy(that.data.printInfo_TOTAL),
          ...blueToolth.printCommand.ct_zc,
          ...blueToolth.printCommand.center,
          ...arrEncoderCopy(that.data.pagamento_pagamento),
          ...arrEncoderCopy(that.data.printInfo_valores),
          ...blueToolth.printCommand.ct_zc,
          ...blueToolth.printCommand.center,
          ...arrEncoderCopy(that.data.printInfo_footer),
          ...arrEncoderCopy(that.data.printInfo_time),
          ...blueToolth.printCommand.enter
        ]
      }
    }
    if (print_type == 'ftInvoice') {
      info = maybeAppendAgtInvoiceQr(info, {
        agt_document_no: that.data.agt_document_no,
        form: that.data.form,
      })
    }
    console.log('开始打印，蓝牙传信息...')
    blueToolth.writeBLECharacteristicValue({
      ...p,
      value: new Uint8Array(info).buffer,
      lasterSuccess() {
        console.log('打印成功...')
        wx.showToast({
          title: lang.blueToolth.printSuccess,
          icon: 'none',
          duration: 3000,
        })
        const patch = {
          is_Printreturn: true,
          is_Invoicereturn: true,
        }
        if (that.data.print_type === 'printInfo') {
          patch.demandPrinted = true
        }
        that.setData(patch)
      },
      onFail(res) {
        console.log('打印失败...', res)
        that.setData({
          is_Printreturn: true,
          is_Invoicereturn: true,
        })
      }
    });
  },
  //输入实缴金额
  handleInputMoney(e){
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
  // 获取用户打印信息（写入 data 后回调旧蓝牙打印）
  getUserBluetoolthInfoData(f){
    let that = this;
    const params = {
      wm_no: that.data.form.wm_no,
    }
    if (that.data.print_type === 'printInfo' || that.data.print_type === 'ftInvoice') {
      if (!that.data.is_Printreturn) {
        return
      }
      that.setData({ is_Printreturn: false })
    }

    getUserBluetoolthInfoData(params).then(res => {
      const userBluetoolthInfoData = res.data
      console.log(userBluetoolthInfoData)
      let date = that.handleTimeValue();
      let user_type_price = userBluetoolthInfoData.user_type.price; // 用户类型单价
      let total_water = that.data.form.total_water;
      let sewage_rate_num = Number( Number(total_water) * Number(userBluetoolthInfoData.water_meter.sewage_rate)/100).toFixed(2); // 污水量
      let sewage_rate_price =  Number(Number(sewage_rate_num) * Number(user_type_price)).toFixed(2); // 污水价格
   
      let first_step_water = userBluetoolthInfoData.user_payment[0]?userBluetoolthInfoData.user_payment[0].first_step_water:0;
      let first_step_price = userBluetoolthInfoData.user_payment[0]?userBluetoolthInfoData.user_payment[0].first_step_price:0;
      let second_step_water = userBluetoolthInfoData.user_payment[0]?userBluetoolthInfoData.user_payment[0].second_step_water:0;
      let second_step_price = userBluetoolthInfoData.user_payment[0]?userBluetoolthInfoData.user_payment[0].second_step_price:0;

      let months = userBluetoolthInfoData.user_payment[0]?userBluetoolthInfoData.user_payment[0].months:0; // 月份
      let T_Fixa = Number(userBluetoolthInfoData.user_type.rent_money * months).toFixed(2);
      let consumo_price =Number(total_water * user_type_price).toFixed(2); // 非阶段计价 水费用展示
      let household_num = userBluetoolthInfoData.water_meter.household_num; // 供用水表户数；
      let average_pairce = userBluetoolthInfoData.user_payment[0]?userBluetoolthInfoData.user_payment[0].price/household_num.toFixed(2) : userBluetoolthInfoData.water_meter.user_bal/household_num.toFixed(2);  // 平均户数费用

      const localOrderNo = userBluetoolthInfoData.user_payment[0] ? userBluetoolthInfoData.user_payment[0].order_no : ''
      const docLine = that.data.print_type === 'ftInvoice' && that.data.agt_document_no
        ? `Factura N°: ${that.data.agt_document_no}`
        : `Nota de cobrança N°: ${localOrderNo}`

      that.setData({
        printInfo_title: `EPASKS-E.P.`,
        printInfo_title_1: `
Empresa Publica de Aquas e Saneamento do Kwanza Sul EP
Avenida 14 de Abril. N° 15-zona 1 Sumbe- Cuanza-Sul
NIF:5601022917
Atendimento ao Cliente941648993
Comunicação de Roturas941648999
Email info.epasksagmail.com
0040.0000.9258.2876.1026.4 Banco Bai
0055.0000.4694.8358.1011.7 Banco Atlantica

${docLine}

Dados do Cliente
`,
        printInfo_Comsumidor: `
Comsumidor: ${userBluetoolthInfoData.water_meter.wm_name}`,
        printInfo_CustomerData: `
N° do Cliente: ${userBluetoolthInfoData.water_meter.user_code}
N° Contador: ${userBluetoolthInfoData.water_meter.wm_no}
NIF: ${userBluetoolthInfoData.water_meter.user_card}
EMAIL: ${userBluetoolthInfoData.water_meter.email}
Endereco detalhado: ${userBluetoolthInfoData.water_meter.wm_address}
N° da Porta: ${userBluetoolthInfoData.water_meter.house_number}
Giro: ${userBluetoolthInfoData.water_meter.area_code}
Totalizador/Normal: ${userBluetoolthInfoData.water_meter.is_share ? 'Totalizador':'Normal' }
Unidades: ${userBluetoolthInfoData.water_meter.household_num }  
        `,
        printInfo_historyData_title: `
Histórico de Leituras
        `,
        printInfo_historyData_info: `
   Data       m³      Leitor
--------------------------------
${userBluetoolthInfoData.user_payment[0]?userBluetoolthInfoData.user_payment[0].check_date:''}   ${userBluetoolthInfoData.user_payment[0]?userBluetoolthInfoData.user_payment[0].reading:''}   ${userBluetoolthInfoData.user_payment[0]?userBluetoolthInfoData.user_payment[0].reading_user:''}
${userBluetoolthInfoData.user_payment[1]?userBluetoolthInfoData.user_payment[1].check_date:''}   ${userBluetoolthInfoData.user_payment[1]?userBluetoolthInfoData.user_payment[1].reading:''}   ${userBluetoolthInfoData.user_payment[1]?userBluetoolthInfoData.user_payment[1].reading_user:''}
${userBluetoolthInfoData.user_payment[2]?userBluetoolthInfoData.user_payment[2].check_date:''}   ${userBluetoolthInfoData.user_payment[2]?userBluetoolthInfoData.user_payment[2].reading:''}   ${userBluetoolthInfoData.user_payment[2]?userBluetoolthInfoData.user_payment[2].reading_user:''}
-------------------------------- `,
        printInfo_facturacao_title: `Detalhes de Coberanca`,
        printInfo_facturacao_info: `
Categoria Tarifaria: ${userBluetoolthInfoData.user_type?userBluetoolthInfoData.user_type.type_name:''}
Consumo: ${userBluetoolthInfoData.user_type.is_constant == 0?total_water + '(m³)': total_water + '* ' + user_type_price +'=' + consumo_price}
T.Fixa ${userBluetoolthInfoData.user_type?userBluetoolthInfoData.user_type.type_name:''}: ${ userBluetoolthInfoData.user_type.rent_money +' * '+months +'=' + T_Fixa }
Agua Resid: (${userBluetoolthInfoData.water_meter.sewage_rate}%): ${ sewage_rate_num+ '* ' + user_type_price + ' = ' + sewage_rate_price}  
${userBluetoolthInfoData.water_meter.is_share?'O custo médio: ' +average_pairce +'KZ':'' }
IVA(0%) M04
CFR: 11.00 Kz X ${userBluetoolthInfoData.user_payment[0].CFR_total_price?userBluetoolthInfoData.user_payment[0].months:0} = ${userBluetoolthInfoData.user_payment[0].CFR_total_price} Kz
`,
        printInfo_TOTAL: `
TOTAL A PAGAR  ${userBluetoolthInfoData.user_payment[0]?userBluetoolthInfoData.user_payment[0].price:userBluetoolthInfoData.water_meter.user_bal} KZ`,
        pagamento_pagamento: `
limite de pagamento: ${that.getMoreDay(15)}`,
        printInfo_valores: `
Saldo
${userBluetoolthInfoData.water_meter.user_bal} KZ
`,
        // 底部说明：正常字号，不加粗
        printInfo_footer: `
Water manager
Processado por programaválido FE/440/AGT/2026
`,
        printInfo_time: `
${date.time}

`,
      })
      setTimeout(() => {
        that.setData({ is_Printreturn: true })
      }, 1000)
      if (typeof f == 'function') {
        return f()
      }
    }).catch((res) => {
      that.setData({
        is_Printreturn: true,
      })
      wx.showToast({
        title: res.desc,
        icon: 'none',
        duration: 2000
      })
    })
  },
})