import { reconciliationQuery, signedPoints, validatePeriod } from '../pointLedger/model.js'
import { recordedPoints } from '../deductionRecords/model.js'

export const results = {
  MATCH: { label: '一致', type: 'success' },
  MISMATCH: { label: '不一致', type: 'danger' },
  UNKNOWN: { label: '数据不足', type: 'info' }
}

export const columns = [
  { field: 'openingBalance', label: '期初余额' },
  { field: 'rechargePoints', label: '充值点数' },
  { field: 'adjustmentPoints', label: '人工扣减' },
  { field: 'deductionPoints', label: '设备扣点' },
  { field: 'closingBalance', label: '账面期末', tip: '期初余额 + 充值点数 − 人工扣减 − 设备扣点' },
  { field: 'actualBalance', label: '当前实际余额', tip: '查询时门店账户的实际余额，包含期末之后发生的变动' },
  { field: 'afterNetPoints', label: '期后净变动', signed: true, tip: '结束时间之后至本次查询时的余额净变动' },
  { field: 'comparableBalance', label: '折算至期末', tip: '当前实际余额 − 期后净变动' },
  { field: 'differencePoints', label: '差额', signed: true, tip: '折算至期末 − 账面期末' }
]

export function initialFilters(query = {}, now) {
  const text = key => typeof query[key] === 'string' ? query[key].trim() : ''
  const id = text('deptId')
  const { startTime, endTime } = reconciliationQuery(query, now)
  return {
    times: [startTime, endTime], deptField: id ? 'deptId' : 'deptName', department: id || text('deptName'),
    checkStatus: Object.keys(results).includes(text('checkStatus')) ? text('checkStatus') : ''
  }
}

export function buildQuery(filters) {
  const [startTime, endTime] = filters.times || []
  if (!startTime || !endTime) throw new Error('请选择完整的对账起止时间')
  validatePeriod(startTime, endTime)
  const params = { startTime, endTime }
  const department = filters.department.trim()
  if (department && filters.deptField === 'deptId') {
    if (!/^\d{1,19}$/.test(department) || BigInt(department) < 1n || BigInt(department) > 9223372036854775807n) {
      throw new Error('请填写有效的门店编号')
    }
    params.deptId = department
  } else if (department) {
    params.deptName = department
  }
  if (filters.checkStatus) params.checkStatus = filters.checkStatus
  return params
}

export function displayPoints(value, signed = false) {
  if (value == null || value === '') return '未记录'
  return signed ? signedPoints(value) : recordedPoints(value)
}

// 仅展开服务端返回的算式，不用当前余额补齐缺失的历史金额。
function equation(values, signs, result) {
  if ([...values, result].some(value => value == null || value === '')) return '记录不完整，无法列出算式'
  const parts = values.map((value, i) => {
    const amount = recordedPoints(value)
    if (!i) return amount
    return signs[i - 1] + (amount.startsWith('-') ? `(${amount})` : amount)
  })
  return parts.join('') + ' = ' + recordedPoints(result) + ' 点'
}

export function calculations(row) {
  return [
    {
      title: '账面期末',
      formula: '期初余额 + 充值点数 − 人工扣减 − 设备扣点',
      expression: equation([row.openingBalance, row.rechargePoints, row.adjustmentPoints, row.deductionPoints],
        [' + ', ' − ', ' − '], row.closingBalance)
    },
    {
      title: '折算至期末',
      formula: '当前实际余额 − 期后净变动',
      expression: equation([row.actualBalance, row.afterNetPoints], [' − '], row.comparableBalance)
    },
    {
      title: '差额',
      formula: '折算至期末 − 账面期末',
      expression: equation([row.comparableBalance, row.closingBalance], [' − '], row.differencePoints)
    }
  ]
}
