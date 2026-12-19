import { test } from 'node:test'
import assert from 'node:assert/strict'
import { balanceReview, buildQuery, calculatedTotal, calculation, checks, createPageLoader, formatDifference, initialFilters, recordedPoints } from '../src/views/gf/deductionRecords/model.js'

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

test('余额不足扣至 0 与账目不符各自独立筛选', () => {
  for (const checkStatus of ['CAPPED', 'MISMATCH']) {
    assert.equal(buildQuery({ ...defaults({}), checkStatus }).checkStatus, checkStatus)
  }
  assert.equal(checks.CAPPED.label, '余额不足扣至 0')
  assert.equal(checks.MISMATCH.label, '账目不符')
})

test('部分账单缺少余额也保留可重算应扣合计，规则全部缺失时不显示零点', () => {
  const incomplete = { total: '6', unknownCount: '6', calculatedCount: '5', calculatedPoints: '5.0000000000' }
  assert.deepEqual(calculatedTotal(incomplete), { label: '重算应扣合计（可重算 5 笔）', amount: '5 点' })
  assert.equal(calculatedTotal({ ...incomplete, calculatedCount: '0', calculatedPoints: '0' }).amount, '—')
  assert.equal(calculatedTotal({ ...incomplete, calculatedCount: '6', calculatedPoints: '0' }).amount, '0 点')
})

test('余额不足与刚好用尽都可扣至 0，仅余额不足显示封顶', () => {
  const row = { balanceBefore: '1.0000000000', expectedPoints: '1.0000000001', chargedPoints: '1', balanceAfter: '0' }
  const capped = balanceReview({ ...row, checkStatus: 'CAPPED', balanceCapped: true })
  assert.equal(capped.capped, '是')
  assert.equal(capped.equation, '1 − 1 = 0 点')
  assert.match(capped.note, /扣前余额低于当时应扣/)
  const exact = balanceReview({ ...row, expectedPoints: '1.0', checkStatus: 'NORMAL', balanceCapped: false })
  assert.equal(exact.capped, '否')
  assert.equal(exact.equation, capped.equation)
  assert.match(exact.note, /刚好用尽/)
  const zero = balanceReview({ balanceBefore: '0', chargedPoints: '0', balanceAfter: '0', expectedPoints: '0',
    checkStatus: 'ZERO', balanceCapped: false })
  assert.equal(zero.capped, '否')
  assert.equal(zero.equation, '0 − 0 = 0 点')
  assert.match(zero.note, /未扣点/)
})

test('余额核对保留第十位小数，独立展示余额算式与后端核对结论', () => {
  const row = { balanceBefore: '9999999999.0000000001', chargedPoints: '1E-10', balanceAfter: '9999999999.0000000000' }
  assert.equal(balanceReview(row).equation, '9999999999.0000000001 − 0.0000000001 = 9999999999 点')
  const wrongBalance = balanceReview({ ...row, balanceAfter: row.balanceBefore, checkStatus: 'MISMATCH' })
  assert.match(wrongBalance.equation, /≠/)
  const wrongRule = balanceReview({ ...row, checkStatus: 'MISMATCH', expectedPoints: '0.1', calculatedPoints: '0.2' })
  assert.match(wrongRule.equation, / = /)
  assert.equal(wrongRule.note, checks.MISMATCH.note)
})

test('不推算历史账单的缺失金额，也不把缺失的余额不足标记视为否', () => {
  assert.equal(recordedPoints('0.0000000000'), '0')
  assert.equal(recordedPoints(null), '未记录')
  assert.equal(recordedPoints(undefined), '未记录')
  const historic = balanceReview({ chargedPoints: '0.5', balanceBefore: null, balanceAfter: null, checkStatus: 'LESS' })
  assert.equal(historic.capped, '未记录')
  assert.match(historic.equation, /无法核对/)
  assert.match(historic.note, /无法确认/)
  assert.match(balanceReview({ balanceBefore: '1', chargedPoints: '0.5' }).equation, /无法核对/)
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
