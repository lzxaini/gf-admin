import { formatPoints } from '../../../utils/billing.js'

export const modes = { COUNT: '按次', MINUTE: '按分钟', SECOND: '按秒' }
export const checks = {
  NORMAL: { label: '一致', type: 'success', note: '实扣点数与按本次会话规则重算的点数一致。' },
  CAPPED: { label: '余额不足扣至 0', type: 'warning', note: '扣前余额低于当时应扣，系统只扣除当时可用的余额，扣后余额为 0 点。' },
  MISMATCH: { label: '账目不符', type: 'danger', note: '账单核对未通过，请核对当时应扣、重算应扣、实扣、余额变动及余额不足标识。' },
  LESS: { label: '实扣较少', type: 'warning', note: '实扣低于重算应扣。仅凭差额无法确认当时是否余额不足。' },
  MORE: { label: '实扣较多', type: 'danger', note: '实扣高于重算应扣。请按会话编号核实服务记录、计费规则和有效时长。' },
  ZERO: { label: '零点结算', type: 'info', note: '按会话规则重算为 0 点，本次已结算，实际未扣点。' },
  UNKNOWN: { label: '数据不足', type: 'info', note: '计费规则或账户记录不完整，无法完成核对。缺失值不计作 0 点。' }
}

export function initialFilters(query, recent) {
  const sessionId = typeof query.sessionId === 'string' ? query.sessionId : ''
  const deptId = typeof query.deptId === 'string' ? query.deptId : ''
  return {
    dates: sessionId ? [] : query.today === '1' ? [recent[1], recent[1]] : recent,
    deptField: deptId ? 'deptId' : 'deptName',
    department: deptId, sessionId, serialNumber: '', userName: '',
    mode: '', checkStatus: '', whitelist: '', minPoints: '', maxPoints: ''
  }
}

// 金额比较和余额核对使用十位小数的定点整数，避免浮点误差。
function toUnits(text) {
  const [integer, fraction = ''] = text.split('.')
  return BigInt(integer + fraction.padEnd(10, '0'))
}

function scaledPoints(value) {
  if (!/^\d{1,10}(?:\.\d{1,10})?$/.test(value)) {
    throw new Error('实扣点数须为非负数，整数和小数部分各最多 10 位')
  }
  return toUnits(value)
}

export function buildQuery(filters) {
  const params = {}
  if (filters.dates?.length === 2) [params.startDate, params.endDate] = filters.dates
  const department = filters.department.trim()
  if (department) params[filters.deptField] = department
  for (const key of ['sessionId', 'serialNumber', 'userName', 'mode', 'checkStatus', 'minPoints', 'maxPoints']) {
    const value = filters[key]?.trim()
    if (value) params[key] = value
  }
  if (typeof filters.whitelist === 'boolean') params.whitelist = filters.whitelist
  for (const [key, label] of [['sessionId', '会话编号'], ['deptId', '机构编号']]) {
    const id = params[key]
    if (id && (!/^\d{1,19}$/.test(id) || BigInt(id) < 1n || BigInt(id) > 9223372036854775807n)) {
      throw new Error(`请填写有效的${label}`)
    }
  }
  const min = params.minPoints ? scaledPoints(params.minPoints) : 0n
  if (params.maxPoints && scaledPoints(params.maxPoints) < min) throw new Error('实扣上限不能小于下限')
  return params
}

export function formatDifference(value) {
  const text = formatPoints(value)
  return text !== '0' && /^\d/.test(text) ? '+' + text : text
}

export function recordedPoints(value) {
  return value == null || value === '' ? '未记录' : formatPoints(value)
}

// 有些账单缺少余额信息，仍能根据计费规则重算应扣。
export function calculatedTotal(summary) {
  const total = Number(summary.total)
  const count = Number(summary.calculatedCount ?? (total - Number(summary.unknownCount)))
  return {
    label: count < total ? `重算应扣合计（可重算 ${count} 笔）` : '重算应扣合计',
    amount: total > 0 && count === 0 ? '—' : formatPoints(summary.calculatedPoints) + ' 点'
  }
}

// 只核对接口返回的金额，不从当前账户或实扣金额反推旧账单余额。
export function balanceReview(row) {
  const before = formatPoints(row.balanceBefore)
  const after = formatPoints(row.balanceAfter)
  const charged = formatPoints(row.chargedPoints)
  const expected = formatPoints(row.expectedPoints)
  const complete = ![before, after, charged].includes('—')
  const balanced = complete && toUnits(before) - toUnits(charged) === toUnits(after)
  const equation = complete ? `${before} − ${charged} ${balanced ? '=' : '≠'} ${after} 点` : '余额记录不完整，无法核对'
  const exact = row.checkStatus === 'NORMAL' && row.balanceCapped === false
    && balanced && after === '0' && charged !== '0' && expected === charged
  return {
    equation,
    note: exact ? '扣前余额恰好等于当时应扣，本次已足额扣除，余额刚好用尽。'
      : (checks[row.checkStatus] || checks.UNKNOWN).note,
    capped: row.balanceCapped == null ? '未记录' : row.balanceCapped ? '是' : '否'
  }
}

export function calculation(row) {
  if (row.billableUnits == null || row.calculatedPoints == null) return '数据不足，无法重算'
  if (row.mode === 'COUNT') return '每次会话开始时扣 1 点，与运行时长无关。'
  const minutes = row.mode === 'MINUTE'
  const unit = minutes ? '分钟' : '秒'
  const perPoint = minutes ? row.minutesPerPoint : row.minutesPerPoint * 60
  if ((!minutes && row.mode !== 'SECOND') || !perPoint) return '数据不足，无法重算'
  return `${row.billableUnits} ${unit} ÷ ${perPoint} ${unit}/点 ≈ ${formatPoints(row.calculatedPoints)} 点`
}

// 快速切换查询或翻页时，仅最新请求能更新表格与汇总，避免两者混用。
export function createPageLoader(request, state) {
  let sequence = 0
  return async params => {
    const token = ++sequence
    state.loading = true
    state.failed = false
    try {
      const { data } = await request(params)
      if (token !== sequence) return
      state.rows = data.rows
      state.total = Number(data.total)
      state.summary = data.summary
    } catch {
      if (token !== sequence) return
      state.rows = []
      state.total = 0
      state.summary = null
      state.failed = true
    } finally {
      if (token === sequence) state.loading = false
    }
  }
}
