import { formatPoints } from '../../../utils/billing.js'

export const modes = { COUNT: '按次', MINUTE: '按分钟', SECOND: '按秒' }
export const checks = {
  NORMAL: { label: '一致', type: 'success', note: '实扣点数与按本次会话规则重算的点数一致。' },
  LESS: { label: '实扣较少', type: 'warning', note: '实扣低于重算应扣，可能受到扣点时余额上限的影响。账单未留存余额快照，仅凭本笔记录无法确认原因。' },
  MORE: { label: '实扣较多', type: 'danger', note: '实扣高于重算应扣。请按会话编号核实服务记录、计费规则和有效时长。' },
  ZERO: { label: '零点结算', type: 'info', note: '按会话规则重算为 0 点，本次已结算，实际未扣点。' },
  UNKNOWN: { label: '数据不足', type: 'info', note: '账单中的计费信息不足，无法完成核对。缺失值以 “—” 表示，不计作 0 点。' }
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

// 查询参数保留原始十进制文本，仅为比较上下限转成定点整数。
function scaledPoints(value) {
  if (!/^\d{1,10}(?:\.\d{1,10})?$/.test(value)) {
    throw new Error('实扣点数须为非负数，整数和小数部分各最多 10 位')
  }
  const [integer, fraction = ''] = value.split('.')
  return BigInt(integer + fraction.padEnd(10, '0'))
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
