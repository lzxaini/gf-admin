import { formatPoints } from '../../../utils/billing.js'
import { checks, formatDifference } from '../deductionRecords/model.js'

export const changeTypes = {
  RECHARGE: { label: '充值', type: 'success' },
  DEDUCTION: { label: '设备扣点', type: 'primary' },
  ADJUSTMENT: { label: '人工扣减', type: 'warning' }
}

export function entryKey(row) {
  return `${row.changeType}:${row.sourceId}`
}

// 接口以北京时间为准。默认范围含今天，从第一个自然日的零时查到今天最后一秒。
export function ledgerRange(days, now = new Date()) {
  const end = new Date(now.getTime() + 8 * 3600000)
  const start = new Date(end)
  start.setUTCDate(start.getUTCDate() - days + 1)
  return [start.toISOString().slice(0, 10) + ' 00:00:00', end.toISOString().slice(0, 10) + ' 23:59:59']
}

export function initialFilters(query = {}, now) {
  const deptId = typeof query.deptId === 'string' ? query.deptId.trim() : ''
  const sourceId = typeof query.sourceId === 'string' ? query.sourceId.trim() : ''
  return {
    times: sourceId ? [] : ledgerRange(query.today === '1' ? 1 : 7, now),
    deptField: deptId ? 'deptId' : 'deptName',
    department: deptId,
    changeType: Object.keys(changeTypes).includes(query.changeType) ? query.changeType : '',
    sourceId,
    checkStatus: ''
  }
}

export function buildQuery(filters) {
  const params = {}
  if (filters.times?.length === 2) {
    const [start, end] = filters.times
    if (start > end) throw new Error('结束时间不能早于开始时间')
    params.startTime = start
    params.endTime = end
  }
  const department = filters.department.trim()
  if (department) params[filters.deptField] = department
  const sourceId = filters.sourceId.trim()
  if (sourceId) params.sourceId = sourceId
  for (const [id, label] of [[params.deptId, '门店编号'], [params.sourceId, '来源编号']]) {
    if (id && (!/^\d{1,19}$/.test(id) || BigInt(id) < 1n || BigInt(id) > 9223372036854775807n)) {
      throw new Error(`请填写有效的${label}`)
    }
  }
  if (filters.changeType) params.changeType = filters.changeType
  if (filters.checkStatus) params.checkStatus = filters.checkStatus
  return params
}

export function signedPoints(value) {
  const text = formatDifference(typeof value === 'string' ? value.replace(/^\+/, '') : value)
  return text === '-0' ? '0' : text
}

export function changeClass(value) {
  const sign = signedPoints(value)[0]
  return sign === '+' ? 'increase' : sign === '-' ? 'decrease' : ''
}

// 历史扣点没有余额快照时，“一致”只代表扣点符合计费规则。
export function ledgerCheck(row) {
  if (row.changeType === 'DEDUCTION' && row.checkStatus === 'NORMAL'
    && (row.balanceBefore == null || row.balanceAfter == null)) {
    return { label: '仅点数一致', type: 'info', note: '实扣与重算应扣一致，未记录完整余额。' }
  }
  return checks[row.checkStatus] || checks.UNKNOWN
}

// 点数最多十位小数。只核对来源记录中实际保存的金额，不用相邻记录倒推旧余额。
function units(value) {
  const [integer, fraction = ''] = value.split('.')
  return BigInt(integer + fraction.padEnd(10, '0'))
}

export function reviewEntry(row) {
  const before = formatPoints(row.balanceBefore)
  const after = formatPoints(row.balanceAfter)
  const change = signedPoints(row.changePoints)
  const check = ledgerCheck(row)
  if ([before, after, change].includes('—')) {
    return { equation: '记录不完整，无法核对余额', note: check.note + '缺失的余额不从其他流水推算。' }
  }

  const balanced = units(before) + units(change) === units(after)
  const operator = change.startsWith('-') ? '−' : '+'
  const amount = change.replace(/^[+-]/, '')
  const equation = `${before} ${operator} ${amount} ${balanced ? '=' : '≠'} ${after} 点`
  let note = check.note
  if (!balanced) {
    note = '变动前余额加上本次变动，与记录的变动后余额不符。请核实来源记录。'
  } else if (row.changeType !== 'DEDUCTION') {
    note = row.checkStatus === 'MISMATCH' ? '请核对充值记录中的金额，确认变动前后余额是否为负。'
      : change === '0' ? '本次变动为 0 点，余额不变。' : '余额变动与来源记录的金额一致。'
  } else if (row.checkStatus === 'NORMAL' && row.balanceCapped === false && after === '0'
    && amount !== '0' && formatPoints(row.expectedPoints) === amount) {
    note = '本次足额扣除，扣前余额刚好用尽。'
  }
  return { equation, note }
}
