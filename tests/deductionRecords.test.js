import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildQuery, calculation, createPageLoader, formatDifference, initialFilters } from '../src/views/gf/deductionRecords/model.js'

const recent = ['2026-12-13', '2026-12-19']
const largeId = '9214748364800000001'
const defaults = query => initialFilters(query, recent)

test('首页入口限定今天，机构入口按完整编号筛选，会话入口不受日期范围影响', () => {
  assert.deepEqual(buildQuery(defaults({})), { startDate: recent[0], endDate: recent[1] })
  assert.deepEqual(buildQuery(defaults({ today: '1' })), { startDate: recent[1], endDate: recent[1] })
  assert.deepEqual(buildQuery(defaults({ deptId: largeId })), { startDate: recent[0], endDate: recent[1], deptId: largeId })
  assert.deepEqual(buildQuery(defaults({ sessionId: largeId })), { sessionId: largeId })
  assert.throws(() => buildQuery(defaults({ deptId: '9223372036854775808' })), /机构编号/)
  assert.throws(() => buildQuery(defaults({ sessionId: '1.01' })), /会话编号/)
})

test('多条件查询区分白名单否、未筛选和零点，保留实扣十位小数', () => {
  const query = { userName: '张三', serialNumber: 'GFKM', mode: 'SECOND', checkStatus: 'LESS',
    whitelist: false, minPoints: '0', maxPoints: '0.0000000001' }
  assert.deepEqual(buildQuery({ ...defaults({}), ...query, dates: null, department: '  测试店 ' }),
    { ...query, deptName: '测试店' })
  const range = { ...defaults({}), minPoints: '9000000000.0000000002', maxPoints: '9000000000.0000000001' }
  assert.throws(() => buildQuery(range), /上限/)
  range.maxPoints = range.minPoints
  assert.equal(buildQuery(range).maxPoints, range.minPoints)
  for (const invalid of ['0.00000000001', '-1', '1e3', 'NaN', '10000000000']) {
    assert.throws(() => buildQuery({ ...range, minPoints: invalid }), /非负数/)
  }
})

test('重算只解释账单返回的计费量和应扣，差额保留方向并区分缺失与零值', () => {
  assert.equal(formatDifference('-0.0000000001'), '-0.0000000001')
  assert.equal(formatDifference('1E-10'), '+0.0000000001')
  assert.equal(formatDifference('0.0000000000'), '0')
  assert.equal(formatDifference(null), '—')
  assert.match(calculation({ mode: 'COUNT', billableUnits: '1', calculatedPoints: '1' }), /会话开始/)
  assert.equal(calculation({ mode: 'SECOND', billableUnits: '91', minutesPerPoint: 80, calculatedPoints: '0.0189583333' }),
    '91 秒 ÷ 4800 秒/点 ≈ 0.0189583333 点')
  assert.equal(calculation({ mode: 'MINUTE', billableUnits: '0', minutesPerPoint: 80, calculatedPoints: '0' }),
    '0 分钟 ÷ 80 分钟/点 ≈ 0 点')
  assert.match(calculation({ mode: 'SECOND', calculatedPoints: null }), /数据不足/)
})

test('新请求先完成时，旧结果和旧错误都不能覆盖最新分页和全量汇总', async () => {
  const state = {}
  const pending = []
  const load = createPageLoader(() => new Promise((resolve, reject) => pending.push({ resolve, reject })), state)
  const first = load({ pageNum: 1 })
  const second = load({ pageNum: 2 })
  const last = load({ pageNum: 3 })
  pending[0].reject(new Error('旧请求超时'))
  await first
  assert.equal(state.loading, true)
  const summary = { total: '41', chargedPoints: '14.0000000001' }
  pending[2].resolve({ data: { rows: [{ sessionId: largeId }], total: '41', summary } })
  await last
  pending[1].resolve({ data: { rows: [], total: 0, summary: {} } })
  await second
  assert.deepEqual(state, { loading: false, failed: false, rows: [{ sessionId: largeId }], total: 41, summary })
  const failure = load({ pageNum: 1 })
  pending[3].reject(new Error('网络断开'))
  await failure
  assert.deepEqual(state, { loading: false, failed: true, rows: [], total: 0, summary: null })
})
