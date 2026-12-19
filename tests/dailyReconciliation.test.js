import test from 'node:test'
import assert from 'node:assert/strict'
import {
  actionOptions, actionPayload, buildQuery, businessDates, businessPeriod, initialFilters,
  expectedBalanceLabel, historyQuery, issueLabel, submitAction
} from '../src/views/gf/dailyReconciliation/model.js'

const id = '9223372036854775807'
const open = { id, checkStatus: 'MISMATCH', handleStatus: 'OPEN', version: 0 }

test('在线对账联查保留门店和跨日范围，不把局部时段结论当作整日结论', () => {
  const applied = {
    startTime: '2026-12-01 23:59:59', endTime: '2026-12-02 00:00:00',
    checkStatus: 'MISMATCH', pageNum: 4
  }
  const dates = { startDate: '2026-12-01', endDate: '2026-12-02' }
  for (const store of [{}, { deptId: id }, { deptName: '南山店' }]) {
    const query = historyQuery({ ...applied, ...store })
    assert.deepEqual(query, { ...dates, ...store })
    assert.deepEqual(buildQuery(initialFilters(query)), query)
  }
})

test('当前业务日按北京时间切换，默认查询截至昨天的七个完整自然日', () => {
  const now = new Date('2025-12-31T16:00:00.000Z')
  assert.deepEqual(buildQuery(initialFilters({}, now)), { startDate: '2025-12-25', endDate: '2025-12-31' })
  assert.deepEqual(businessDates(1, new Date(now.getTime() - 1)), ['2025-12-30', '2025-12-30'])
  assert.deepEqual(businessPeriod('2024-02-29'), ['2024-02-29 00:00:00', '2024-02-29 23:59:59'])
})

test('历史查询不截断日期范围或门店编号，结论与处理状态独立', () => {
  const dates = { startDate: '2024-01-01', endDate: '2025-12-31' }
  const query = { ...dates, deptId: id, checkStatus: 'UNKNOWN', handleStatus: 'RESOLVED' }
  assert.deepEqual(buildQuery(initialFilters({ ...query, deptName: '忽略' })), query)
  const filters = initialFilters({ ...dates, deptName: ' 朝阳店 ', checkStatus: 'BAD', handleStatus: 'BAD' })
  assert.deepEqual(buildQuery(filters), { ...dates, deptName: '朝阳店' })
  assert.throws(() => buildQuery(initialFilters({ deptId: '9223372036854775808' })), /门店编号/)
  assert.throws(() => initialFilters({ startDate: '2025-02-28' }), /日期/)
  assert.throws(() => initialFilters({ ...dates, startDate: '2025-02-29' }), /日期/)
  assert.throws(() => initialFilters({ ...dates, endDate: '2023-12-31' }), /早于/)
  assert.throws(() => buildQuery({ ...filters, dates: [] }), /日期/)
})

test('已知异常原因按类别展示，未知类型有回退文案', () => {
  const types = ['BALANCE_DIFF', 'ENTRY_MISMATCH', 'CHAIN_BREAK', 'MISSING_SNAPSHOT',
    'AMBIGUOUS_ORDER', 'ACCOUNT', 'NO_OPENING', 'AFTER_PERIOD', 'DELETED_RECHARGE']
  assert.equal(issueLabel('DELETED_RECHARGE'), '已删除充值或调整')
  assert.equal(new Set(types.map(issueLabel)).size, types.length)
  assert.equal(issueLabel('FUTURE'), '核对异常')
  assert.equal(expectedBalanceLabel('ENTRY_MISMATCH'), '预期变动后余额')
  assert.equal(expectedBalanceLabel('CHAIN_BREAK'), '前序流水余额')
  assert.equal(expectedBalanceLabel('BALANCE_DIFF'), '账面期末余额')
})

test('处理、跟进、解决和重开只允许指定状态转换，不能修改对账结论', () => {
  const choices = (record, allowed = true) => actionOptions(record, allowed).map(option => option.value)
  assert.deepEqual(choices(open, false), [])
  assert.deepEqual(choices({ ...open, checkStatus: 'MATCH' }), [])
  assert.deepEqual(choices({ ...open, handleStatus: 'NORMAL' }), [])
  for (const checkStatus of ['MISMATCH', 'UNKNOWN']) {
    for (const handleStatus of ['OPEN', 'PROCESSING']) {
      assert.deepEqual(choices({ checkStatus, handleStatus }), ['PROCESSING', 'RESOLVED'])
    }
    assert.deepEqual(choices({ checkStatus, handleStatus: 'RESOLVED' }), ['PROCESSING'])
  }
  assert.throws(() => actionPayload({ ...open, handleStatus: 'RESOLVED' }, true, 'RESOLVED', '重复'))
  assert.throws(() => actionPayload(open, false, 'PROCESSING', '无权限'))
  assert.throws(() => actionPayload(open, true, 'OPEN', '无效目标'))
})

test('提交只携带原版本、目标状态和去除首尾空格的有效备注', () => {
  assert.deepEqual(actionPayload(open, true, 'PROCESSING', '  核  '),
    { expectedVersion: 0, toStatus: 'PROCESSING', note: '核' })
  assert.equal(actionPayload({ ...open, version: 7 }, true, 'RESOLVED', '查'.repeat(500)).note.length, 500)
  for (const note of ['', ' \t\n　', '查'.repeat(501)]) {
    assert.throws(() => actionPayload(open, true, 'PROCESSING', note), /说明/)
  }
  for (const version of [null, undefined, '1.2', '', -1, id]) {
    assert.throws(() => actionPayload({ ...open, version }, true, 'PROCESSING', '核对中'), /版本/)
  }
})

test('提交中以及刷新中拒绝重复写入，成功后使用最新详情并清空说明', async () => {
  const state = { detail: { record: open }, note: ' 核对完成 ', toStatus: 'RESOLVED' }
  const data = { record: { ...open, handleStatus: 'RESOLVED', version: 1 }, actions: [{ note: '核对完成' }] }
  let release
  const calls = []
  const submit = (...args) => new Promise(resolve => {
    calls.push(args)
    release = resolve
  })
  const save = () => submitAction(state, true, submit, async detail => {
    assert.equal(detail, data)
    assert.equal(state.saving, true)
    assert.equal(await save(), undefined)
    state.detail = detail
  })
  const first = save()
  assert.equal(await save(), undefined)
  release({ data })
  assert.equal(await first, true)
  assert.deepEqual(calls, [[id, { expectedVersion: 0, toStatus: 'RESOLVED', note: '核对完成' }]])
  assert.equal(state.note, '')
  assert.equal(state.detail.record.version, 1)
  assert.equal(state.saving, false)
})

test('版本冲突只刷新一次并保留草稿，核对后需重新选择操作，不自动重开', async () => {
  const state = { detail: { record: open }, note: '继续跟进', toStatus: 'PROCESSING' }
  let writes = 0
  let reads = 0
  const saved = await submitAction(state, true, async () => {
    writes++
    throw new Error('记录已更新')
  }, async detail => {
    reads++
    assert.equal(detail, undefined)
    state.detail = { record: { ...open, version: 1, handleStatus: 'RESOLVED' } }
  })
  assert.equal(saved, false)
  assert.equal(writes, 1)
  assert.equal(reads, 1)
  assert.equal(state.saving, false)
  assert.equal(state.failedSave, true)
  assert.equal(state.note, '继续跟进')
  assert.equal(state.toStatus, '')
})
