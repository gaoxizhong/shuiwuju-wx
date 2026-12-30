// pages/business-hall/index/index.js
const app = getApp()
let lang = app.globalData.lang
import { getAllUserPayLog,delAllUserPayLog,getDelAllUserPayLog, } from './../../../apis/financial-manager'
import { obterAgtEstado, issueAgtCreditNote } from './../../../apis/admin'
import {
  wxAsyncApi,
  fmoney,
  handleTimeValue,
  isAgtPayLogRedInkDone,
  isAgtValidationPending,
  isAgtValidationPassed,
  getAgtInvoiceData,
  mergeAgtDocumentNo,
  detectAgtDocTypeFromNumber,
  isAgtDocumentFr,
} from './../../../utils/util'
Page({

  /**
   * 页面的初始数据
   */
  data: {
    lang: lang.index,
    userWaterInfo: lang.userWaterInfo,
    otherInvoices: lang.otherInvoices,
    langDialog: lang.dialog,
    btnName: lang.btnName,
    queryingNc: false,
    page: 1,
    total: 0,
    isScroll: true,
    loading: '',
    list: [],
    stime: '', // 开始时间
    etime: '', // 结束时间


    type_seach: 'type', // type - - 选类型  seach 输入
    select_type: 1, // 1:水表号/ 2:用户名/3:用户地址/ 4:门牌号
    select_value:'', // 查询内容
    searchStatusList: [],
    selectTypeIndex: 0,
    Type_show: false,
    title_active: 1,
    del_selt_info: {},
    del_selt_index: null,
    delList: [],  // 删除记录
    cancelShowPop: false,
    cancelList: [], // 取消原因
    selt_cancel_status: {}, // 选中的取消原因
    status_type: '',
    is_return: true
  },
  /**
   * 生命周期函数--监听页面显示
   */
  onShow() {
    lang = app.globalData.lang
    const stime = this.data.startTime
    const etime = this.data.endTime
    this.setData({
      lang: lang.index,
      userWaterInfo: lang.userWaterInfo,
      otherInvoices: lang.otherInvoices,
      langDialog: lang.dialog,
      btnName: lang.btnName,
      searchStatusList: lang.searchStatusList,

    })
    // if (stime && etime) {
    //   this.getListData()
    // }
  },
  handleChangeInput(e) {
    const value = e.detail
    this.setData({
      select_value: value,
    })
  },
  // 失焦赋值
  handleReading(e) {
    console.log(e)
    const select_value = e.detail.value;
    this.setData({
      select_value,
      type_seach: 'type'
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
  handleTypeSelectItem(e) {
    const {
      index,
      value
    } = e.detail;
    console.log(e.detail)
    this.setData({
      selectTypeIndex: index,
      select_type: value.id,
      type_seach: 'seach'
    });
    this.onCloseTypePopup()
  },
  handleSearchInfo() {
    this.setData({
      page: 1,
      list: [],
      delPayLogList: [],
      isScroll: true,
      loading: ''
    })
    this.getListData();
    // if(this.title_active == 1){
    //   this.getListData();
    // }else{
    //   this.getDelAllUserPayLog();
    // }
  },
  handleGetTime(e) {
    let that = this;
    console.log(e)
    const {
      endDate,
      endTime,
      startDate,
      startTime,
    } = e.detail
    that.setData({
      endDate,
      endTime,
      startDate,
      startTime,
      list: [],
      delPayLogList: [],
      page: 1,
      total: 0,
      isScroll: true,
      loading: ''
    })
    if(this.data.title_active == 1){
      this.getListData();
    }else{
      this.getDelAllUserPayLog();
    }
  },
  getListData() {
    const params = {
      stime: this.data.startTime,
      etime: this.data.endTime,
      wm_no: this.data.wm_no,
      page: this.data.page,
      select: this.data.select_value,
      type: this.data.select_type
    }
    if(params.type == 1){
      params.wm_no = this.data.select_value
    }
    getAllUserPayLog(params).then(res => {
      const data = res.data.list.data || [];
      data.forEach(ele =>{
        ele.total_money = fmoney(Number(ele.total_money),2);
        ele.after_arrears_money = fmoney(Number(ele.after_arrears_money),2);
      })
      const list = this.data.list.concat(data)
      const total = res.data.list.total || 0
      this.setData({
        list,
        total,
        isScroll: true,
        loading: total > list.length ? lang.message.scrollLoading : lang.message.noMoreEmpty
      })
    })
  },
  addListData() {
    let page = this.data.page
    const total = this.data.total
    if (total >= page * 15) {
      page += 1
      this.setData({
        page,
        loading: `${lang.message.loading}...`,
        isScroll: false,
      })
      this.getListData()
    } else {
      this.setData({
        loading: lang.message.noMoreEmpty,
      })
    }
  },
  handleDetails(e) {
    const item = e.currentTarget.dataset.item;
    wxAsyncApi('navigateTo', {
      url: `/pages/business-hall/user-pay-info/index?item=${JSON.stringify(item)}&source=business-hall`,
    }).then(res => {
      wx.setNavigationBarTitle({
        title: lang.message.info,
      })
    })
  },
  // 点击历史记录按钮
  goToHistorio(){
 
  },
  // 点击交班按钮
  goToFecho(){
  
  },
  // 从冲红提交响应里取 NC 单号（证明 AGT 已受理）
  extractNcDocumentNo(ncRes) {
    if (!ncRes) return ''
    const root = ncRes.data || ncRes
    const inner = root.data || root
    const pick = (v) => (v == null ? '' : String(v).trim())
    return pick(
      inner.document_no
      || inner.documentNo
      || inner.invoice_no
      || (inner.submission && (inner.submission.document_no || inner.submission.documentNo))
      || (inner.business && inner.business.document_no)
      || (inner.cancel_invoice_number)
      || ''
    )
  },
  pollObterUntilRedInk(userPayLogId, payLogItem, maxTimes, intervalSec, ncDocNo) {
    const times = maxTimes != null ? maxTimes : 5
    const interval = (intervalSec != null ? intervalSec : 3) * 1000
    let count = 0
    const run = () => {
      return obterAgtEstado({
        user_pay_log_id: userPayLogId,
        source_type: 'user_pay_log',
        document_type: 'NC',
        ncQuery: true,
      }).then((estadoRes) => {
        count += 1
        if (isAgtPayLogRedInkDone(payLogItem, estadoRes)) {
          return { done: true, estadoRes, ncDocNo: ncDocNo || '' }
        }
        if (count >= times) {
          // 冲红已提交但状态未确认：不再硬性失败，交给上层询问用户
          return { done: false, estadoRes, ncDocNo: ncDocNo || '' }
        }
        return new Promise((resolve) => {
          setTimeout(resolve, interval)
        }).then(() => run())
      }).catch((err) => {
        // 状态查询接口失败：保留 NC 单号，交由上层决定，不再永久卡死
        console.log('冲红状态查询失败', err)
        return { done: false, estadoRes: null, ncDocNo: ncDocNo || '', queryFailed: true }
      })
    }
    return run()
  },

  issueNcForPayLog(item, reason) {
    return issueAgtCreditNote({
      user_pay_log_id: item.id,
      reason: reason || 'Anulacao por erro de emissao',
      poll: 1,
      poll_times: 5,
      poll_interval: 3,
    }).then((ncRes) => {
      const ncDocNo = this.extractNcDocumentNo(ncRes) || (item && item.cancel_invoice_number) || ''
      return this.pollObterUntilRedInk(item.id, item, 5, 3, ncDocNo)
    }).catch((err) => {
      // 冲红提交失败（如 AGT 返回「校验无效」）：不卡死删除流程，
      // 交由上层询问是否仍删除本地记录
      console.log('冲红提交失败', err)
      return { done: false, estadoRes: null, ncDocNo: '', ncFailed: true, error: err }
    })
  },

  // 冲红未完成（提交失败或状态未确认）：询问是否仍删除本地记录
  confirmNcUnconfirmed(ncResult, item) {
    const oi = lang.otherInvoices
    const ncDocNo = (ncResult && ncResult.ncDocNo) || (item && item.cancel_invoice_number) || ''
    const dialog = (getApp().globalData.lang || {}).dialog || {}
    const failed = !!(ncResult && ncResult.ncFailed)
    const errDesc = failed
      ? String((ncResult.error && (ncResult.error.desc || ncResult.error.msg)) || '').slice(0, 60)
      : ''
    const title = failed
      ? (oi.agtDeleteNcInvalidTitle || oi.agtDeleteNcFail)
      : (oi.agtDeleteNcUnconfirmedTitle || oi.agtDeleteNcFail)
    const body = failed
      ? (oi.agtDeleteNcInvalid || oi.agtDeleteNcUnconfirmed)
      : (oi.agtDeleteNcUnconfirmed || '')
    const content = `${body}`
      + (errDesc ? `\n${errDesc}` : '')
      + (ncDocNo ? `\n${oi.agtInvoiceNo}: ${ncDocNo}` : '')
    return new Promise((resolve, reject) => {
      wx.showModal({
        title,
        content,
        showCancel: true,
        confirmText: failed
          ? (oi.agtDeleteNcStillDelete || dialog.confirmText || 'Ok')
          : (dialog.confirmText || 'Ok'),
        cancelText: dialog.cancelText || 'Cancel',
        success: (r) => {
          if (r.confirm) {
            resolve(ncResult)
            return
          }
          const keepHint = oi.agtDeleteNcCancelledHint || ''
          if (keepHint) {
            wx.showToast({
              title: keepHint.slice(0, 80),
              icon: 'none',
              duration: 4000,
            })
          }
          reject({ skipReset: true, desc: oi.agtDeleteNcUnconfirmedKeep })
        },
        fail: () => {
          reject({ skipReset: true })
        },
      })
    })
  },

  removePayLogFromList(index) {
    const list = this.data.list.slice()
    list.splice(index, 1)
    this.setData({
      list,
      del_selt_index: null,
      del_selt_info: {},
      cancelShowPop: false,
    })
  },

  delPayLogRecord(item) {
    return delAllUserPayLog({
      user_pay_log_id: item.id,
      del_data_time: handleTimeValue().time,
    })
  },

  /** 删除前探查是否已有 NC（避免重复冲红） */
  probeNcEstadoBeforeIssue(item) {
    return obterAgtEstado({
      user_pay_log_id: item.id,
      document_type: 'NC',
      ncQuery: true,
    }).catch((err) => {
      console.log('删除前 NC 探查失败', err)
      return null
    })
  },

  runNcThenMaybeDelete(item, comment) {
    const that = this
    return that.probeNcEstadoBeforeIssue(item).then((ncEstado) => {
      if (isAgtPayLogRedInkDone(item, ncEstado)) {
        return { done: true, estadoRes: ncEstado, ncDocNo: mergeAgtDocumentNo(null, ncEstado) || '' }
      }
      const ncDocNo = mergeAgtDocumentNo(null, ncEstado) || ''
      const ncData = getAgtInvoiceData(ncEstado)
      const alreadySubmitted = !!ncDocNo
        || ncData.rate_limited === true
        || isAgtValidationPending(ncEstado)
      if (alreadySubmitted && ncEstado) {
        return that.pollObterUntilRedInk(item.id, item, 5, 3, ncDocNo)
      }
      return that.issueNcForPayLog(item, comment)
    })
  },

  queryPayLogDocEstado(item, documentType) {
    const docNo = documentType === 'RG'
      ? String(item.receipt_number || item.agt_rg_no || item.receipt_code || '').trim()
      : String(item.invoice_code || item.bill_invoice_code || item.agt_document_no || item.bill_fr_code || '').trim()
    const params = {
      user_pay_log_id: item.id,
      source_type: 'user_pay_log',
      item,
      defaultType: documentType,
      document_type: documentType,
    }
    if (detectAgtDocTypeFromNumber(docNo) === documentType) {
      params.document_no = docNo
    }
    return obterAgtEstado(params)
  },
  resolvePayLogDocType(item, estadoRes, fallbackType) {
    const data = getAgtInvoiceData(estadoRes)
    const no = String(
      mergeAgtDocumentNo(null, estadoRes)
      || data.document_no
      || data.documentNo
      || ''
    ).trim()
    return detectAgtDocTypeFromNumber(no)
      || String(data.document_type || data.documentType || fallbackType || '').toUpperCase()
  },
  isPayLogFrIssued(item, estadoRes) {
    const it = item || {}
    const type = this.resolvePayLogDocType(it, estadoRes, '')
    if (type && type !== 'FR') {
      return false
    }
    const localFr = isAgtDocumentFr(it)
      || detectAgtDocTypeFromNumber(it.invoice_code || it.bill_invoice_code || it.bill_fr_code || it.fr_code || '') === 'FR'
    if (localFr) {
      return Number(it.invoice_status) !== 5
    }
    return type === 'FR' && (isAgtValidationPassed(estadoRes) || Number(it.invoice_status) === 2)
  },
  isPayLogFrIssuing(item, estadoRes) {
    const type = this.resolvePayLogDocType(item, estadoRes, 'FR')
    if (type && type !== 'FR') {
      return false
    }
    if (Number((item || {}).invoice_status) === 4 && (isAgtDocumentFr(item) || type === 'FR' || !type)) {
      return true
    }
    return !!(estadoRes && isAgtValidationPending(estadoRes) && (type === 'FR' || isAgtDocumentFr(item)))
  },
  isPayLogRgIssued(item, estadoRes) {
    const it = item || {}
    if (isAgtDocumentFr(it) || this.isPayLogFrIssued(it, null)) {
      return false
    }
    if (it.cancel_receipt_number) {
      return false
    }
    const receiptNo = String(it.receipt_number || it.agt_rg_no || it.receipt_code || '').trim()
    if (detectAgtDocTypeFromNumber(receiptNo) === 'RG') {
      return true
    }
    if (Number(it.receipt_status) === 2 || Number(it.receipt_status) === 4) {
      return true
    }
    const type = this.resolvePayLogDocType(it, estadoRes, '')
    if (type === 'RG' || type === 'RC') {
      return isAgtValidationPassed(estadoRes) || isAgtValidationPending(estadoRes) || Number(it.receipt_status) === 2
    }
    return false
  },

  /** 先查 FR：已开 FR 则冲红并删除；已开 RG 则拦截；FR/RG 都未开则直接删除 */
  runDeletePayLogWithAgtGate(item, index, options) {
    const that = this
    const opts = options || {}
    const oi = lang.otherInvoices
    const comment = opts.comment || ''
    wx.showLoading({
      title: lang.message.loading,
      mask: true,
    })
    let agtQueryFailed = false
    if (isAgtPayLogRedInkDone(item, null)) {
      return that.delPayLogRecord(item).then((res) => {
        wx.hideLoading()
        if (res && res.code == 200) {
          wx.showToast({
            title: lang.message.success,
            icon: 'none',
            duration: 3000,
          })
          that.removePayLogFromList(index)
        } else if (res) {
          wx.showToast({ title: res.desc, icon: 'none' })
        }
      }).catch((e) => {
        wx.hideLoading()
        wx.showToast({
          title: (e && e.desc) || oi.agtDeleteNcFail,
          icon: 'none',
        })
      }).finally(() => {
        that.setData({ is_return: true })
      })
    }
    return that.queryPayLogDocEstado(item, 'FR').catch((err) => {
      console.log('删除前查询 FR 状态失败，降级为本地状态判定', err)
      agtQueryFailed = true
      return null
    }).then((frRes) => {
      if (that.isPayLogFrIssuing(item, frRes)) {
        wx.hideLoading()
        wx.showToast({
          title: oi.agtDeleteIssuing,
          icon: 'none',
          duration: 3000,
        })
        return Promise.reject({ skipReset: true })
      }
      if (that.isPayLogFrIssued(item, frRes)) {
        wx.showLoading({
          title: oi.agtDeleteNcLoading,
          mask: true,
        })
        return that.runNcThenMaybeDelete(item, comment).then((ncResult) => {
          if (ncResult && ncResult.done) {
            return ncResult
          }
          return that.confirmNcUnconfirmed(ncResult, item)
        })
      }
      return that.queryPayLogDocEstado(item, 'RG').catch((err) => {
        console.log('删除前查询 RG 状态失败，降级为本地收据状态判定', err)
        agtQueryFailed = true
        return null
      }).then((rgRes) => {
        if (that.isPayLogRgIssued(item, rgRes)) {
          wx.hideLoading()
          wx.showToast({
            title: oi.agtDeleteRgBlocked || '该缴费记录已开具收据，暂不能冲红和删除',
            icon: 'none',
            duration: 3000,
          })
          return Promise.reject({ skipReset: true })
        }
        return rgRes
      })
    }).then(() => that.delPayLogRecord(item)).then((res) => {
      wx.hideLoading()
      if (res && res.code == 200) {
        // AGT 状态查不到时（已按本地记录状态降级处理）要在结果里说明
        wx.showToast({
          title: agtQueryFailed ? oi.agtDeleteNcQueryDegraded : lang.message.success,
          icon: 'none',
          duration: 3000,
        })
        that.removePayLogFromList(index)
      } else if (res) {
        wx.showToast({ title: res.desc, icon: 'none' })
      }
    }).catch((e) => {
      wx.hideLoading()
      const desc = (e && e.desc) || ''
      if (desc && desc !== oi.agtDeleteNcFail) {
        wx.showToast({
          title: desc,
          icon: 'none',
          duration: 3000,
        })
      } else if (!e || !e.skipReset) {
        wx.showToast({
          title: (e && e.desc) || oi.agtDeleteNcFail,
          icon: 'none',
        })
      }
    }).finally(() => {
      that.setData({ is_return: true })
    })
  },

  // 点击列表删除 icon
  clickDelete(e){
    const that = this
    const item = e.currentTarget.dataset.item
    const index = e.currentTarget.dataset.index
    if (item.cancel_receipt_number) {
      wx.showModal({
        title: lang.historical.title,
        content: lang.historical.content,
        cancelText: lang.historical.cancelText,
        confirmText: lang.historical.confirmText,
        complete: (res) => {
          if (res.confirm) {
            that.setData({ is_return: false })
            that.runDeletePayLogWithAgtGate(item, index, {})
          }
        },
      })
      return
    }
    that.setData({
      cancelList: [
        { id: 1, text: 'Erro de lançamento' },
        { id: 2, text: 'Duplicação' },
        { id: 3, text: 'Devolução do pagamento' },
        { id: 4, text: 'Outro motivo justificado' },
      ],
      del_selt_index: index,
      del_selt_info: item,
      cancelShowPop: true,
    })
  },
  onChange(e){
    console.log(e)
    let title_active = Number(e.currentTarget.dataset.index)
    this.setData({
      delPayLogList: [],
      list: [],
      select_value: '',
      wm_no: '',
      admin_name:'',
      page: 1,
      total: 0,
      title_active,
    })
    
  },
  pickDelPayLogNcNo(item) {
    const it = item || {}
    return String(
      it.cancel_invoice_number
      || it.nc_document_no
      || it.agt_nc_no
      || it.cancel_invoice_no
      || it.ncNo
      || ''
    ).trim()
  },
  mapDelPayLogItem(item) {
    const ui = this.data.userWaterInfo || lang.userWaterInfo || {}
    const row = Object.assign({}, item || {})
    const ncNo = this.pickDelPayLogNcNo(row)
    const ncDone = isAgtPayLogRedInkDone(row, null) || Number(row.invoice_status) === 6
    const ncPending = !ncDone && (
      !!row.ncPending
      || !!ncNo
      || !!row.agt_nc_request_id
      || !!row.nc_request_id
    )
    row.ncNo = ncNo
    row.ncStatusText = ncDone
      ? (ui.ncDone || '已冲红')
      : (ncPending ? (ui.kjz_status || '开具中') : (ui.ncNone || '未冲红'))
    row.canQueryNc = !!(row.user_pay_log_id || row.id)
    return row
  },
  patchDelPayLogItem(index, patch) {
    const delPayLogList = (this.data.delPayLogList || []).slice()
    if (!delPayLogList[index]) {
      return
    }
    delPayLogList[index] = this.mapDelPayLogItem(Object.assign({}, delPayLogList[index], patch || {}))
    this.setData({ delPayLogList })
  },
  queryDelNcStatus(e) {
    const that = this
    if (that.data.queryingNc) {
      return
    }
    const item = (e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.item) || {}
    const index = Number(e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.index)
    const payLogId = item.user_pay_log_id || item.id
    const ui = that.data.userWaterInfo || lang.userWaterInfo || {}
    const oi = that.data.otherInvoices || lang.otherInvoices || {}
    if (!payLogId) {
      wx.showToast({
        title: ui.ncQueryNone || '尚未冲红，无法查询 NC 状态',
        icon: 'none',
      })
      return
    }
    that.setData({ queryingNc: true })
    wx.showLoading({
      title: ui.agtQueryLoading || '查询状态中...',
      mask: true,
    })
    const obterParams = {
      user_pay_log_id: payLogId,
      item,
      document_type: 'NC',
      defaultType: 'NC',
      ncQuery: true,
    }
    const ncNo = that.pickDelPayLogNcNo(item)
    if (ncNo) {
      obterParams.document_no = ncNo
    }
    obterAgtEstado(obterParams).then((res) => {
      wx.hideLoading()
      that.setData({ queryingNc: false })
      const data = getAgtInvoiceData(res) || {}
      const documentNo = mergeAgtDocumentNo(null, res) || ncNo || ''
      if (data.rate_limited === true) {
        that.patchDelPayLogItem(index, {
          cancel_invoice_number: documentNo || item.cancel_invoice_number,
          ncNo: documentNo,
        })
        wx.showToast({
          title: oi.agtRateLimit || ui.agtPendingStatus || '开具中',
          icon: 'none',
          duration: 3000,
        })
        return
      }
      if (isAgtValidationPassed(res) || isAgtPayLogRedInkDone(item, res)) {
        that.patchDelPayLogItem(index, {
          cancel_invoice_number: documentNo || item.cancel_invoice_number,
          ncNo: documentNo,
          invoice_status: 6,
          agt_business_status: 6,
        })
        wx.showToast({
          title: documentNo
            ? `${ui.agtValid || 'AGT已通过'} · ${documentNo}`
            : (ui.ncDone || '已冲红'),
          icon: 'none',
          duration: 3000,
        })
        return
      }
      if (isAgtValidationPending(res)) {
        that.patchDelPayLogItem(index, {
          cancel_invoice_number: documentNo || item.cancel_invoice_number,
          ncNo: documentNo,
          ncPending: true,
        })
        wx.showToast({
          title: documentNo
            ? `${ui.agtPendingStatus || 'AGT校验中'} · ${documentNo}`
            : (ui.agtPendingStatus || 'AGT校验中'),
          icon: 'none',
          duration: 3000,
        })
        return
      }
      that.patchDelPayLogItem(index, {
        cancel_invoice_number: documentNo || item.cancel_invoice_number,
        ncNo: documentNo,
      })
      wx.showToast({
        title: oi.agtFailTitle || ui.agtInvalid || 'AGT未通过',
        icon: 'none',
        duration: 3000,
      })
    }).catch((err) => {
      wx.hideLoading()
      that.setData({ queryingNc: false })
      const desc = String((err && err.desc) || '')
      let title = desc || oi.agtIssueFail || ui.agtInvalid || '查询失败'
      if (/request_id|submission_id|document_type=NC|尚未|未开具|没有.*发票|无发票|未找到|不存在/i.test(desc) || Number(err && err.code) === 400) {
        title = ui.ncQueryNone || '尚未冲红，无法查询 NC 状态'
      }
      wx.showToast({
        title: title.slice(0, 80),
        icon: 'none',
        duration: 3000,
      })
    })
  },
  getDelAllUserPayLog(){
    let that = this;
    const params = {
      stime: this.data.startTime + ' 00:00:00',
      etime: this.data.endTime + ' 23:59:59',
      wm_no: this.data.wm_no,
      page: this.data.page,
      select: this.data.select_value,
      type: this.data.select_type
    }
    getDelAllUserPayLog(params).then( res =>{
      const data = res.data.list.data || [];
      data.forEach(ele =>{
        ele.total_money = fmoney(Number(ele.total_money),2);
        ele.after_arrears_money = fmoney(Number(ele.after_arrears_money),2);
      })
      const mapped = data.map((ele) => that.mapDelPayLogItem(ele))
      const delPayLogList = this.data.delPayLogList.concat(mapped)
      this.setData({
        delPayLogList,
      })
    }).catch( e=>{
      console.log(e)
    })
  },
  // 点击取消按钮
  // clickQx(){

  // },
  onCloseType1Select() {
    this.setData({
      cancelShowPop: false
    })
  },
  // 取消原因弹窗 确认
  onConfirmType1Select(e){
    const that = this
    const valueinfo = e.detail.value
    const datainfo = this.data.del_selt_info
    const index = that.data.del_selt_index
    if (!that.data.is_return) {
      return
    }
    that.setData({ is_return: false })
    that.runDeletePayLogWithAgtGate(datainfo, index, {
      comment: valueinfo.text,
    })
  },
})