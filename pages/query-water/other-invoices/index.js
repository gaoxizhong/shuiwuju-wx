// pages/business-hall/hecho/index.js
const app = getApp()
let lang = app.globalData.lang
const blueToolth = require('../../../utils/bluetoolth')
const {
  arrEncoderCopy,
  maybeAppendAgtInvoiceQr,
} = require('./../../../utils/print')


const {
  wxAsyncApi,
  fmoney,
  isAgtValidationPassed,
  isAgtValidationPending,
  getAgtInvoiceData,
  extractAgtRequestId,
} = require('../../../utils/util')
import {
  isAdmin,
  getTrPriceList, //获取收费及目标
  createPayDemandNote, // 创建收费账单
  getDemandNoteList,  // 订单列表
  trUpPayDemandMote, // 转换形式发票
  getTrDemandNoteTotalMoney,
  deletePayDemandNote, // 删除缴费单
  obterAgtEstado,
  pollObterAgtEstadoUntilDone,
  issueAgtCreditNote,
} from '../../../apis/admin'
const {
  getFbSelectWmList
} = require('../../../apis/water')
//只需要引用encoding.js,注意路径
var encoding = require("../../../utils/encoding.js")
Page({

  /**
   * 页面的初始数据
   */
  data: {
    userWaterInfo: lang.userWaterInfo,
    lang: lang.index,
    otherInvoices: lang.otherInvoices,
    langDialog: lang.dialog,
    btnName: lang.btnName,
    bluetoolthDevice: lang.admin.bluetoolthDevice,
    operator_name: '',
    name_error: false,
    printInfo:'', //  打印数据
    infoData: null,
    total_price: 0,
    cash_sum: 0,
    pos_sum: 0,
    transfer_accounts_sum: 0,
    actual_amount: '',
    searchStatusList: [],
    type_seach: 'type', // type - - 选类型  seach 输入
    select_type: 1, // 1:水表号/ 2:用户名/3:用户地址/ 4:门牌号 5 . 附近
    select_value:'', // 查询内容
    radioList: [],
    selectTypeIndex: 0,
    page: 1,
    selectradio_info: null,
    dialog_show: false,
    typeLabel_1: '', // 打印发票的种类 text
    seltTypeInfo:{}, // 选择的打印种类
    columns_1: [], // 打印发票的种类列表
    parent_type_error: false,
    amount_error: false,
    amount: '',
    show_1:false,

    title_active: 3,
    hideTabs: false,
    demandNoteList: [],// 收费项目订单列表
    page_demandNote: 1,
    isScroll: true,
    total: 0,
    page_proForm: 1,
    is_zhuanhuan: false,
    yjfwmList: [],

    selectIndex: 0,
    show: false,
    typeStatusList: [], // 其他类发票记录类型
    proforma_number: '',
    agt_document_no: '', // AGT 电子发票编号
    agtInvoiceResult: null, // AGT 开票返回（测试调试用）
  },

  /**
   * 生命周期函数--监听页面加载
   */
  onLoad(options) {
    this.getTrPriceList()
    const titleActive = options.title_active ? Number(options.title_active) : 3
    const hideTabs = false
    this.setData({
      title_active: titleActive,
      hideTabs
    })
    if (titleActive === 4) {
      this.getFbSelectWmList()
    } else if (titleActive === 2) {
      this.getDemandNoteList()
    }
  },

  /**
   * 生命周期函数--监听页面初次渲染完成
   */
  onReady() {

  },

  /**
   * 生命周期函数--监听页面显示
   */
  onShow() {
    lang = app.globalData.lang;
    this.setData({
      userWaterInfo: lang.userWaterInfo,
      lang: lang.index,
      otherInvoices: lang.otherInvoices,
      langDialog: lang.dialog,
      btnName: lang.btnName,
      searchStatusList: lang.searchStatusList, 
      typeStatusList: lang.typeStatusList, 
      bluetoolthDevice: lang.admin.bluetoolthDevice
    })
    if (this.data.title_active == 2) {
      this.setData({
        page_demandNote: 1,
        demandNoteList: [],
      })
      this.getDemandNoteList()
    }
  },
  // 页面tab
  onTabChange(e){
    let title_active = Number(e.currentTarget.dataset.index)
    this.setData({
      select_value:'',
      page: 1,
      radioList: [],
      selectTypeIndex: 0,
      selectradio_info: null,
      seltTypeInfo: {},
      title_active,
      page_demandNote: 1,
      demandNoteList: [],// 收费项目订单列表
      page_proForm: 1,
      is_zhuanhuan: false, // 是否点击转换按钮
      yjfwmList: [],
      selectIndex: 0,
      agt_document_no: '',
      agtInvoiceResult: null
    })
    if(title_active == 2){
      // 收费项目列表
      this.getDemandNoteList();
    }
    if(title_active == 4){
      this.getFbSelectWmList();
    }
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
  /**
   * 生命周期函数--监听页面隐藏
   */
  onHide() {

  },

  /**
   * 生命周期函数--监听页面卸载
   */
  onUnload() {

  },

  /**
   * 页面相关事件处理函数--监听用户下拉动作
   */
  onPullDownRefresh() {

  },

  /**
   * 页面上拉触底事件的处理函数
   */
  onReachBottom() {

  },

  /**
   * 用户点击右上角分享
   */
  onShareAppMessage() {

  },
  getTrDemandNoteTotalMoney(){
    const that = this;
    const selectradio_info = that.data.selectradio_info
    const seltTypeInfo = that.data.seltTypeInfo
    if (!selectradio_info || !selectradio_info.wm_id || !seltTypeInfo || !seltTypeInfo.id) {
      return
    }
    let price_list_id = seltTypeInfo.id;
    let wm_id = selectradio_info.wm_id;
    let date_time = that.handleTimeValue().time
    getTrDemandNoteTotalMoney({
      wm_id,
      price_list_id,
      date_time
    }).then( res =>{
      if(res.code == 200){
        that.setData({
          amount: res.data.data.total_money
        })
      }
      
    }).catch(e =>{
      console.log(e)
    })
  },
   //获取收费及目标
  getTrPriceList(){
    getTrPriceList({}).then(res => {
      if(res.code == 200){
        let data = res.data.data;
        let columns_1 = this.data.columns_1;
        data.forEach( ele =>{
          columns_1.push({
            id: ele.id,
            amount: ele.price,
            text: ele.name
          });
        })
        this.setData({
          columns_1
        })
      }
    })
  },
  onShowTypePopup() {
    console.log('#Type_select')
    const select = this.selectComponent('#Type_select')
    select && select.setColumnIndex(0, this.data.selectTypeIndex)
    this.setData({
      Type_show: true
    })
  },
  onCloseTypePopup() {
    this.setData({
      Type_show: false
    })
  },

  // 点击搜索类型--弹窗确认按钮
  handleTypeSelectItem(e) {
    const {
      index,
      value
    } = e.detail;
    console.log(e.detail)
    this.setData({
      selectTypeIndex: index,
      select_type: value.id,
      type_seach: 'seach',
      page: 1,
      select_value: '',
      radioList: []
    });
    this.onCloseTypePopup()
  },
  // 点击搜索类型--弹窗关闭按钮
  onCloseTypePopup() {
    this.setData({
      Type_show: false
    })
  },
  handleChangeInput(e) {
    const value = e.detail
    this.setData({
      select_value: value
    })
  },

//搜索 失焦赋值 
handlesearchReading(e) {
  const select_value = e.detail.value;
  this.setData({
    select_value,
    type_seach: 'type'
  })
},
// 搜索按钮
handleSearchInfo() {
  this.setData({
    page: 1,
    list: [],
    isScroll: true,
    loading: '',
    radioList: [],
    selectradio_info: null,
    radio: '',
    yjfwmList: []
  })
  if(this.data.title_active == 4){
    this.getFbSelectWmList();
  }else{
    this.getlist();

  }
},
  // 获取用户列表
  getlist(){
    let that = this;
    let p = {
      select: this.data.select_value,
      type: this.data.select_type,
      page: this.data.page,
    }
    wx.showLoading({
      title: lang.message.loading
    })
    isAdmin(p).then(res => {
      wx.hideLoading();
      if(res.code == 200){
        const radioList = this.data.radioList.concat(res.data.data || [])
        if(radioList.length > 0){
          this.setData({
            dialog_show: true
          })
        }else{
          wx.showToast({
            title: this.data.otherInvoices.noSearchData,
            icon:'none'
          })
        }
        this.setData({
          radioList
        })
      }else{
        wx.showToast({
          title: res.desc,
          icon:'none'
        })
      }
     
      // this.waterCount()
    }).catch(e =>{
      wx.hideLoading();
      console.log(e)
      wx.showToast({
        title: e.desc,
        icon:'none'
      })
    })
  },
  // 收费项目记录列表
  getDemandNoteList(){
    let that = this;
    let p = {
      page: this.data.page_demandNote,
      type: Number(that.data.selectIndex), // 0 全部 1、正式、2 形式
    }
    let selectradio_info = this.data.selectradio_info;
    if(selectradio_info){
      p.wm_id = selectradio_info.wm_id;
      p.wm_no = selectradio_info.wm_no;
    }
    wx.showLoading({
      title: `${lang.message.loading}...`
    });
    getDemandNoteList(p).then( res =>{
      wx.hideLoading();
      if(res.code == 200){
        let data = res.data.data.data;
        let columns_1 = that.data.columns_1;// 打印发票的种类列表
        console.log(columns_1)
        data.forEach(ele =>{
          columns_1.forEach( item =>{
            if(ele.price_list_id == item.id){
              ele.price_name = item.text
            }
          })
          ele.invoice_status_text = this.mapInvoiceStatusText(ele)
        })
        let list = that.data.demandNoteList.concat(data);
        that.setData({
          demandNoteList: list,
          total: res.data.data.total
        })
        console.log(that.data.demandNoteList)
      }
    }).catch( e =>{
      wx.hideLoading();
    })
  },

  // 关闭选择用户弹窗
  onClose_dialog(){
    if(!this.data.radio){
      this.setData({ 
        dialog_show: false
       });
      return
    }else{
      this.setData({ 
        dialog_show: false,
        wm_no_error:false
       });
    }
  },
  // 用户弹窗
  onChange(event) {
    console.log(event)
    this.setData({
      radio: event.detail
    });
  },
  // 选择用户弹窗  确认按钮
  onClick(event) {
    console.log(event)
    const { name } = event.currentTarget.dataset;
    this.setData({
      selectradio_info: event.currentTarget.dataset.item,
      select_value: event.currentTarget.dataset.item.wm_no,
      radio: name
    });
    if(this.data.title_active == 2){
      this.setData({
        page_demandNote: 1,
        demandNoteList: []
      })
      // 收费项目列表
      this.getDemandNoteList();
    }
  },
  // 打印类型
  onType1Open() {
    this.setData({
      show_1: true
    })
  },
  // 打印类型 弹窗关闭按钮
  onCloseType1Select() {
    this.setData({
      show_1: false
    })
  },
  // 弹窗选择打印类型
  onConfirmType1Select(e) {
    const that = this;
    const typeLabel_1 = e.detail.value.text
    that.setData({
      parent_type_error: false,
      typeLabel_1,
      seltTypeInfo: e.detail.value,
      showCheck: true,
      amount: e.detail.value.amount?fmoney(Number(e.detail.value.amount),2) : ''
    })
    that.onCloseType1Select();
    if(that.data.selectradio_info){
      setTimeout( () =>{
        that.getTrDemandNoteTotalMoney();
      },100)
    }
  },
  // 点击发票打印
  clickPrint(){
    let that = this;
    let selectradio_info = that.data.selectradio_info; // 选择的用户
    let seltTypeInfo = that.data.seltTypeInfo; // 选择的种类
    if (!selectradio_info || !selectradio_info.wm_no) {
      this.setData({
        wm_no_error : true
      })
      wx.showToast({
        title: lang.message.formWarning,
        icon: 'none',
        duration: 2000
      })
      return
    }
    if (!seltTypeInfo || !seltTypeInfo.id) {
      this.setData({
        parent_type_error : true
      })
      wx.showToast({
        title: lang.message.formWarning,
        icon: 'none',
        duration: 2000
      })
      return
    }
    let total_money = seltTypeInfo.id == 15 ? that.data.amount : seltTypeInfo.amount; // 选择的种类价格
    if (!total_money) {
      this.setData({
        amount_error : true
      })
      wx.showToast({
        title: lang.message.formWarning,
        icon: 'none',
        duration: 2000
      })
      return
    }

    let date = this.handleTimeValue();
    let title_active = this.data.title_active;
    let is_zhuanhuan = this.data.is_zhuanhuan;
    let p = {
      wm_id: selectradio_info.wm_id,
      price_list_id: seltTypeInfo.id,
      total_money: total_money,
      date_time: date.time,
    }
    if(title_active == 1 || is_zhuanhuan){
      p.type = 1; //  正常缴费单
    }
    if(title_active == 3 && !is_zhuanhuan){
      p.type = 2; //  形式发票
    }
    wx.showLoading({
      title: lang.message.loading,
      mask: true
    })
    createPayDemandNote(p).then( res =>{
      wx.hideLoading()
      if(p.type == 2){
        that.setData({
          proforma_number: res.data.data.proforma_number
        })
      } else {
        that.setData({
          agt_document_no: '',
          agtInvoiceResult: null
        })
      }
      that.getPrint(selectradio_info, total_money);
    }).catch( e =>{
      wx.hideLoading()
      console.log(e)
      wx.showToast({
        title: e.desc || that.data.otherInvoices.createDemandNoteFail,
        icon: 'none'
      })
    })
    // this.getPrint(selectradio_info,total_money);
  },
  // 获取打印信息
  getPrint(info,am){
    let selectradio_info = info;
    if (!selectradio_info || !selectradio_info.wm_no) {
      wx.showToast({
        title: lang.message.formWarning,
        icon: 'none',
        duration: 2000
      })
      return
    }
    let amount = am;
    let proforma_number = this.data.proforma_number;
    let agt_document_no = this.data.agt_document_no;
    const otherInvoices = this.data.otherInvoices || lang.otherInvoices;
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

Espécies: ${this.data.seltTypeInfo.text}
Montante: ${fmoney(amount,2)} KZ
${agt_document_no ? `${otherInvoices.facturaNoLabel}: ${agt_document_no}` : ''}
${proforma_number ? `${otherInvoices.proformaNoLabel}: ${proforma_number}` : ''}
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

  blueToothPrint() {
    const connectStorage = wx.getStorageSync('connectDevice')
    const connectDeviceInfo = connectStorage ? JSON.parse(connectStorage) : ''
    const lang = getApp().globalData.lang
    if (!connectDeviceInfo) {
      wx.showModal({
        title: lang.blueToolth.noConnect,
        content: lang.blueToolth.noConnectWarning,
        cancelText: lang.blueToolth.cancelText,
        confirmText: lang.blueToolth.confirmText,
        complete: (res) => {
          if (res.confirm) {
            wxAsyncApi('navigateTo', {
              url: `/pages/admin/bluetooth/index?origin=page`,
            }).then(() => {
              wx.setNavigationBarTitle({
                title: lang.blueToolth.title,
              })
            })
          }
          if (res.cancel) {
            wx.showToast({
              title: lang.blueToolth.cancel,
              icon: 'none',
            })
          }
        }
      })
      return
    }
    wx.showToast({
      title: lang.blueToolth.connectDevice,
      icon: 'none',
      duration: 30000,
    })
    this.handlePrint(connectDeviceInfo)
  },

  handlePrint(p) {
    let that = this;
    let title_active = this.data.title_active;
    let is_zhuanhuan = this.data.is_zhuanhuan;
    let info = [];
    if (title_active == 1 || is_zhuanhuan) {
      info = [
        ...blueToolth.printCommand.clear,
        ...blueToolth.printCommand.center,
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
    if (title_active == 3 && !is_zhuanhuan) {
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
    if (!info.length) {
      return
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
      },
      onFail(res) {
        console.log('打印失败...', res)
      }
    });
  },
  addListData() {
    if(this.data.title_active == 2){
      let page_demandNote = this.data.page_demandNote;
      page_demandNote += 1;
      this.setData({
        page_demandNote
      })
      this.getDemandNoteList();
    }
    if(this.data.title_active == 4){
      let page = this.data.page
      const total = this.data.total
      if (total >= page * 15) {
        page += 1
        this.setData({
          page,
          loading: `${lang.message.loading}...`
        })
        this.getFbSelectWmList()
      } else {
        this.setData({
          loading: lang.message.noMoreEmpty
        })
      }
    }



  },
  handleDetails(e) {
    const item = e.currentTarget.dataset.item;
    const data = JSON.stringify(item)
    wxAsyncApi('navigateTo', {
      url: `/pages/user-parenType-info/index?data=${data}&source=business-hall`
    }).then(res => {
      wx.setNavigationBarTitle({
        title: lang.message.info
      })
    })
  },
  mapInvoiceStatusText(item) {
    const ui = (lang && lang.userWaterInfo) || (this.data && this.data.userWaterInfo) || {}
    const s = Number(item && item.invoice_status)
    const map = {
      1: ui.wkj_status,
      2: ui.ykj_status,
      4: ui.kjz_status,
      5: ui.kjsb_status,
      6: ui.ncDone || ui.yqx_status,
    }
    return map[s] || ui.wkj_status || ''
  },
  resolveDemandInvoiceDeleteState(res, item) {
    const data = getAgtInvoiceData(res) || {}
    const status = Number(
      data.invoice_status != null
        ? data.invoice_status
        : (item && item.invoice_status)
    )
    if (status === 6) {
      return 'credited'
    }
    if (isAgtValidationPassed(res) || status === 2) {
      return 'issued'
    }
    if (isAgtValidationPending(res) || status === 4) {
      return 'pending'
    }
    return 'none'
  },
  isDemandInvoiceNeverIssuedError(err) {
    const desc = String((err && (err.desc || err.msg || err.message)) || '')
    return /尚未|未开具|没有.*发票|无发票|request_id|未找到|不存在/i.test(desc)
      || Number(err && err.code) === 400
  },
  queryDemandInvoiceForDelete(item) {
    const queryParams = {
      source_type: 'user_pay_demand_note',
      demand_note_id: item.id,
      source_id: item.id,
      item,
    }
    const invoiceNo = String(
      (item && item.agt_invoice && item.agt_invoice.document_no)
      || (item && (item.invoice_code || item.bill_invoice_code || item.agt_document_no))
      || ''
    ).trim()
    if (invoiceNo) {
      queryParams.document_no = invoiceNo
    }
    if (item && item.agt_request_id) {
      queryParams.request_id = item.agt_request_id
    }
    return obterAgtEstado(queryParams).then((res) => {
      return this.resolveDemandInvoiceDeleteState(res, item)
    }).catch((err) => {
      if (this.isDemandInvoiceNeverIssuedError(err) && Number(item && item.invoice_status) !== 2 && Number(item && item.invoice_status) !== 4) {
        return 'none'
      }
      return Promise.reject(err)
    })
  },
  pollDemandInvoiceUntilSettled(item) {
    const queryParams = {
      source_type: 'user_pay_demand_note',
      demand_note_id: item.id,
      source_id: item.id,
      item,
    }
    return pollObterAgtEstadoUntilDone(queryParams).then((pack) => {
      const finalRes = pack && (pack.finalRes || pack.estadoRes)
      return this.resolveDemandInvoiceDeleteState(finalRes, item)
    })
  },
  creditNoteThenDeleteDemand(item, doDelete) {
    const oi = lang.otherInvoices || {}
    wx.showLoading({ title: oi.agtDeleteNcLoading || '正在冲红…', mask: true })
    return issueAgtCreditNote({
      source_type: 'user_pay_demand_note',
      demand_note_id: item.id,
      source_id: item.id,
      reason: 'Erro de lançamento',
      poll: 1,
    }).then((ncRes) => {
      if (isAgtValidationPassed(ncRes) || Number((ncRes && ncRes.data && ncRes.data.invoice_status) || 0) === 6) {
        wx.hideLoading()
        doDelete()
        return
      }
      const requestId = extractAgtRequestId(ncRes)
      const queryParams = {
        source_type: 'user_pay_demand_note',
        demand_note_id: item.id,
        source_id: item.id,
        document_type: 'NC',
        ncQuery: true,
      }
      if (requestId) {
        queryParams.request_id = requestId
      }
      return pollObterAgtEstadoUntilDone(queryParams).then((pack) => {
        wx.hideLoading()
        const finalRes = pack && (pack.finalRes || pack.estadoRes)
        if (finalRes && isAgtValidationPassed(finalRes)) {
          doDelete()
          return
        }
        wx.showToast({
          title: (ncRes && ncRes.desc) || oi.agtDeleteNcFail || '冲红未完成，无法删除',
          icon: 'none',
        })
      })
    }).catch((e) => {
      wx.hideLoading()
      wx.showToast({
        title: (e && e.desc) || oi.agtDeleteNcFail || '冲红未完成，无法删除',
        icon: 'none',
      })
    })
  },
  // 删除未付款缴费单：先查开票状态，未开具直接删；已开具先冲红再删
  clickDeleteDemandNote(e) {
    const item = e.currentTarget.dataset.item
    const index = e.currentTarget.dataset.index
    if (item.pay_status !== 0) {
      return
    }
    wx.showModal({
      title: lang.historical.title,
      content: lang.historical.content,
      confirmText: lang.historical.confirmText,
      cancelText: lang.historical.cancelText,
      success: (res) => {
        if (!res.confirm) {
          return
        }
        const doDelete = () => {
          wx.showLoading({
            title: lang.message.loading,
            mask: true
          })
          deletePayDemandNote({
            demand_note_id: item.id
          }).then(() => {
            wx.hideLoading()
            const demandNoteList = this.data.demandNoteList
            demandNoteList.splice(index, 1)
            this.setData({
              demandNoteList
            })
            wx.showToast({
              title: lang.message.success,
              icon: 'success'
            })
          }).catch(err => {
            wx.hideLoading()
            wx.showToast({
              title: err.desc || lang.message.fail,
              icon: 'none'
            })
          })
        }
        if (Number(item.type) === 2) {
          doDelete()
          return
        }
        const ui = lang.userWaterInfo || {}
        wx.showLoading({
          title: ui.agtQueryLoading || '查询状态中...',
          mask: true,
        })
        this.queryDemandInvoiceForDelete(item).then((state) => {
          if (state === 'pending') {
            return this.pollDemandInvoiceUntilSettled(item)
          }
          return state
        }).then((state) => {
          if (state === 'pending') {
            wx.hideLoading()
            wx.showToast({
              title: ui.agtPendingStatus || '开具中，请稍后删除',
              icon: 'none',
            })
            return
          }
          if (state === 'issued') {
            return this.creditNoteThenDeleteDemand(item, doDelete)
          }
          wx.hideLoading()
          doDelete()
        }).catch((err) => {
          wx.hideLoading()
          wx.showToast({
            title: (err && err.desc) || ui.agtStatusUnavailable || '开票状态查询失败',
            icon: 'none',
          })
        })
      }
    })
  },
  // 点击形式发票一键转换
  clickconversion(e){
    let that = this;
    let item = e.currentTarget.dataset.item;
    let index = e.currentTarget.dataset.index;
    let demandNoteList = that.data.demandNoteList;
    let selectradio_info = item && item.water_meter;
    if (!selectradio_info || !selectradio_info.wm_no) {
      wx.showToast({
        title: lang.message.formWarning,
        icon: 'none',
        duration: 2000
      })
      return
    }
    let amount = item.total_money;
    that.setData({
      is_zhuanhuan: true, // 是否点击转换按钮
      seltTypeInfo: {
        id: item.price_list_id, // 种类发票id
        amount: item.total_money,
        text: item.price_name
      }
    })
    let p = {
      type: 1,
      demand_note_id: item.id
    }
    trUpPayDemandMote(p).then( res =>{
      if(res.code == 200){
        demandNoteList[index].type = 1;
        that.setData({
          demandNoteList
        })
        wx.showToast({
          title: lang.message.success,
          icon: 'success'
        })
        that.getPrint(selectradio_info, amount);
      }else{
        wx.showToast({
          title: res.msg,
          icon: 'none'
        })
      }
    }).catch(e =>{
      console.log(e)
    })
  },

  // 获取水表列表
  getFbSelectWmList(){
    let that = this;
    const params = {
      select: this.data.select_value,
      type: this.data.select_type?this.data.select_type:1,
      page: this.data.page,
    }
    getFbSelectWmList(params).then(res => {
      const {
        total,
        data,
        per_page,
      } = res.data
      // data.forEach(ele =>{
      //   ele.user_bal = fmoney(Number(ele.user_bal),2)
      // })
      const yjfwmList = this.data.yjfwmList.concat(data || [])
      this.setData({
        total,
        per_page,
        yjfwmList,
        isScroll: true
      })
      if (!yjfwmList.length) {
        wx.showToast({
          title: lang.message.noMoreEmpty,
          icon: 'none',
          duration: 2000
        })
      }
    }).catch((res) => {
      wx.showToast({
        title: res.desc,
        icon: 'none',
        duration: 2000
      })
    })
  },
  clickItem(e){
    console.log(e)
    let item = e.currentTarget.dataset.item;
    wx.navigateTo({
      url: '/pages/query-water/adiantamento-water/index?item=' + JSON.stringify(item)
    })
  },
// 点击搜索框右侧 ... 
  onShowPopup() {
    const select = this.selectComponent('#select')
    select && select.setColumnIndex(0, this.data.selectIndex)
    this.setData({
      show: true
    })
  },
  onClosePopup() {
    this.setData({
      show: false
    })
  },
  handleSelectItem(e) {
    console.log(e)
    const {
      index,
      value
    } = e.detail;
    this.setData({
      selectIndex: index,
      status: value.key,
      page: 1,
      page_demandNote: 1,
      demandNoteList: [],// 收费项目订单列表
      page_proForm: 1,
      is_zhuanhuan: false, // 是否点击转换按钮
      isScroll: true,
      loading: ''
    });
    this.onClosePopup()
    // 收费项目记录列表
    this.getDemandNoteList();
  },
})
