/**
 * AGT 买方 NIF（customer_tax_id）统一取值
 *
 * 优先级：显式入参 > 水表 NIF（meter.nif / meter.user_card）> 999999999 占位
 *
 * 说明：项目内水表的 NIF 字段统一为 `user_card`（小票 "NIF:" 行取的就是它）；
 *      部分页面手上没有水表对象（只有 wm_no），此时按 wm_no 调 fb_user_info 取。
 */
const {
  resolveAgtCustomerTaxId,
  AGT_DEFAULT_CUSTOMER_TAX_ID,
} = require('./util')
const {
  getUserBluetoolthInfoData,
} = require('../apis/water')

/**
 * 取 AGT customer_tax_id
 * @param {Object} [options]
 * @param {string} [options.wm_no]        水表号（本地无 meter 时用于拉取水表用户信息）
 * @param {Object} [options.meter]        本地已有的水表/用户对象
 * @param {string} [options.explicitTaxId] 显式税号（最高优先）
 * @returns {Promise<string>}
 */
function fetchAgtCustomerTaxId(options) {
  const opts = options || {}
  const explicit = String(opts.explicitTaxId == null ? '' : opts.explicitTaxId).trim()
  if (explicit) {
    return Promise.resolve(explicit)
  }
  const local = resolveAgtCustomerTaxId(opts.meter)
  if (local !== AGT_DEFAULT_CUSTOMER_TAX_ID) {
    return Promise.resolve(local)
  }
  const wmNo = opts.wm_no
  if (!wmNo) {
    return Promise.resolve(AGT_DEFAULT_CUSTOMER_TAX_ID)
  }
  return getUserBluetoolthInfoData({ wm_no: wmNo })
    .then((res) => {
      const meter = (res && res.data && res.data.water_meter) || {}
      return resolveAgtCustomerTaxId(meter)
    })
    .catch(() => AGT_DEFAULT_CUSTOMER_TAX_ID)
}

module.exports = {
  fetchAgtCustomerTaxId,
  resolveAgtCustomerTaxId,
  AGT_DEFAULT_CUSTOMER_TAX_ID,
}
