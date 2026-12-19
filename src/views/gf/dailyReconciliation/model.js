import { ledgerRange, validatePeriod } from '../pointLedger/model.js'
import { buildQuery as buildPeriodQuery, results } from '../pointReconciliation/model.js'

export const statuses = {
  NORMAL: { label: '无需处理', type: 'info' },
  OPEN: { label: '待处理', type: 'warning' },
  PROCESSING: { label: '处理中', type: 'primary' },
  RESOLVED: { label: '已处理', type: 'success' }
}

const issues = {
  BALANCE_DIFF: '期末差额', ENTRY_MISMATCH: '单笔不平', CHAIN_BREAK: '余额不衔接',
  MISSING_SNAPSHOT: '缺少余额记录', AMBIGUOUS_ORDER: '同秒流水顺序不明', ACCOUNT: '账户异常',
  NO_OPENING: '缺少期初', AFTER_PERIOD: '期后数据异常', DELETED_RECHARGE: '已删除充值或调整'
}

export function issueLabel(type) {
  return Object.prototype.hasOwnProperty.call(issues, type) ? issues[type] : '核对异常'
}

export function expectedBalanceLabel(type) {
  if (type === 'ENTRY_MISMATCH') return '预期变动后余额'
  if (type === 'CHAIN_BREAK') return '前序流水余额'
  if (type === 'BALANCE_DIFF') return '账面期末余额'
  return '预期余额'
}

export function businessDates(days, now = new Date()) {
  const yesterday = new Date(now.getTime() - 86400000)
  return ledgerRange(days, yesterday).map(value => value.slice(0, 10))
}

export function businessPeriod(start, end = start) {
  if (!start || !end) throw new Error('请选择起止业务日期')
  const times = [`${start} 00:00:00`, `${end} 23:59:59`]
  validatePeriod(...times)
  return times
}

// 在线时段可能只覆盖自然日的一部分，不能沿用该时段的对账结论。
export function historyQuery({ deptId, deptName, startTime, endTime }) {
  const query = { startDate: startTime.slice(0, 10), endDate: endTime.slice(0, 10) }
  if (deptId) query.deptId = deptId
  else if (deptName) query.deptName = deptName
  return query
}

export function initialFilters(query = {}, now) {
  const text = key => typeof query[key] === 'string' ? query[key].trim() : ''
  const id = text('deptId')
  const dates = query.startDate !== undefined || query.endDate !== undefined
    ? [text('startDate'), text('endDate')] : businessDates(7, now)
  businessPeriod(...dates)
  return {
    dates, deptField: id ? 'deptId' : 'deptName', department: id || text('deptName'),
    checkStatus: Object.keys(results).includes(query.checkStatus) ? query.checkStatus : '',
    handleStatus: Object.keys(statuses).includes(query.handleStatus) ? query.handleStatus : ''
  }
}

export function buildQuery(filters) {
  if (filters.dates?.length !== 2) throw new Error('请选择起止业务日期')
  const [startDate, endDate] = filters.dates
  const { deptId, deptName, checkStatus } = buildPeriodQuery({ ...filters, times: businessPeriod(startDate, endDate) })
  const params = { startDate, endDate }
  if (deptId) params.deptId = deptId
  if (deptName) params.deptName = deptName
  if (checkStatus) params.checkStatus = checkStatus
  if (filters.handleStatus) params.handleStatus = filters.handleStatus
  return params
}

export function actionOptions(record, canHandle) {
  if (!canHandle || !['MISMATCH', 'UNKNOWN'].includes(record?.checkStatus)) return []
  const follow = { value: 'PROCESSING', label: '补充跟进' }
  const resolve = { value: 'RESOLVED', label: '标为已处理' }
  switch (record.handleStatus) {
    case 'OPEN': return [{ value: 'PROCESSING', label: '开始处理' }, resolve]
    case 'PROCESSING': return [follow, resolve]
    case 'RESOLVED': return [{ value: 'PROCESSING', label: '重新打开' }]
    default: return []
  }
}

export function actionPayload(record, canHandle, toStatus, text) {
  if (!actionOptions(record, canHandle).some(option => option.value === toStatus)) {
    throw new Error('当前记录不支持此操作，请刷新后重试')
  }
  const note = text.trim()
  if (!note || note.length > 500) throw new Error('请填写 1 至 500 字的处理说明')
  const expectedVersion = Number(record.version)
  if (!/^\d+$/.test(String(record.version)) || !Number.isSafeInteger(expectedVersion)) {
    throw new Error('缺少有效的记录版本，请刷新后重试')
  }
  return { expectedVersion, toStatus, note }
}

// 成功后使用服务端返回的完整详情，版本冲突或网络异常时只刷新，不自动重试写入。
export async function submitAction(state, canHandle, submit, refresh) {
  if (state.saving || state.loading || !state.detail) return
  const record = state.detail.record
  const payload = actionPayload(record, canHandle, state.toStatus, state.note)
  state.saving = true
  try {
    let updated
    try {
      updated = (await submit(record.id, payload))?.data
      state.note = ''
      state.failedSave = false
    } catch {
      // 请求拦截器展示服务端错误。保留未确认的备注供核对。
      state.failedSave = true
      state.toStatus = ''
    }
    await refresh(updated)
    return !state.failedSave
  } finally {
    state.saving = false
  }
}
