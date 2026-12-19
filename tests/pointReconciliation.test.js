import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildQuery, calculations, columns, displayPoints, initialFilters, results } from '../src/views/gf/pointReconciliation/model.js'
import { buildQuery as ledgerQuery, initialFilters as ledgerFilters } from '../src/views/gf/pointLedger/model.js'

const now = new Date('2025-12-31T16:00:00Z')
const deptId = '9007199254740993123'
const period = { startTime: '2026-01-04 12:34:56', endTime: '2026-01-06 01:02:03' }

test('默认按北京时间查询最近七天，按门店名称或完整编号及核对结果筛选', () => {
  assert.deepEqual(buildQuery(initialFilters({}, now)), {
    startTime: '2025-12-26 00:00:00', endTime: '2026-01-01 23:59:59'
  })
  const byName = initialFilters({ ...period, deptName: ' 城南店 ' })
  assert.deepEqual(buildQuery(byName), { ...period, deptName: '城南店' })
  for (const checkStatus of Object.keys(results)) {
    const filters = initialFilters({ ...period, deptId, deptName: '不应同时提交', checkStatus })
    assert.deepEqual(buildQuery(filters), { ...period, deptId, checkStatus })
  }
  assert.throws(() => buildQuery(initialFilters({ deptId: '9223372036854775808' })), /门店编号/)
})

test('对账必须有完整有效时段，允许起止在同一秒，拒绝倒序和非法日期', () => {
  const filters = initialFilters(period)
  assert.throws(() => buildQuery({ ...filters, times: [] }), /起止时间/)
  assert.throws(() => buildQuery({ ...filters, times: null }), /起止时间/)
  assert.throws(() => initialFilters({ startTime: period.startTime }), /开始时间/)
  assert.throws(() => initialFilters({ ...period, startTime: '2026-02-30 12:00:00' }), /有效/)
  assert.throws(() => buildQuery({ ...filters, times: [period.endTime, period.startTime] }), /早于/)
  assert.deepEqual(buildQuery({ ...filters, times: [period.startTime, period.startTime] }),
    { startTime: period.startTime, endTime: period.startTime })
})

test('已提交条件独立于表单草稿，联查仅带所选门店编号与原时段', () => {
  const filters = initialFilters({ ...period, deptName: '城南店', checkStatus: 'MISMATCH' })
  const applied = buildQuery(filters)
  filters.times[0] = '2025-12-30 00:00:00'
  filters.department = '城北店'
  const query = ledgerFilters({ deptId, startTime: applied.startTime, endTime: applied.endTime })
  assert.deepEqual(ledgerQuery(query), { deptId, ...period })
})

test('当前实际余额与折算至期末分别列示，负的期后净变动用括号标明', () => {
  const row = {
    openingBalance: '5', rechargePoints: '3', adjustmentPoints: '1', deductionPoints: '0.5',
    closingBalance: '6.5', actualBalance: '4', afterNetPoints: '-2.5', comparableBalance: '6.5', differencePoints: '0'
  }
  assert.deepEqual(columns.map(col => col.field), Object.keys(row))
  assert.deepEqual(calculations(row).map(step => step.expression), [
    '5 + 3 − 1 − 0.5 = 6.5 点', '4 − (-2.5) = 6.5 点', '6.5 − 6.5 = 0 点'
  ])
})

test('正负差额保留十位精度，缺失依据与真实零点分开', () => {
  assert.equal(displayPoints('0.0000000001', true), '+0.0000000001')
  assert.equal(displayPoints('-0.0000000001', true), '-0.0000000001')
  assert.equal(displayPoints('9999999999.0000000001'), '9999999999.0000000001')
  assert.equal(displayPoints('0.0000000000'), '0')
  assert.equal(displayPoints(null), '未记录')
  assert.equal(displayPoints(undefined, true), '未记录')
  const steps = calculations({ openingBalance: null, actualBalance: '1', afterNetPoints: '0', comparableBalance: '1' })
  assert.match(steps[0].expression, /记录不完整/)
  assert.equal(steps[1].expression, '1 − 0 = 1 点')
  assert.match(steps[2].expression, /记录不完整/)
  assert.equal(results.MISMATCH.type, 'danger')
  assert.notEqual(results.UNKNOWN.label, results.MATCH.label)
})
