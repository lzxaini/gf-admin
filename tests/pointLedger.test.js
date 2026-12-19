import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildQuery, changeClass, entryKey, initialFilters, ledgerCheck, ledgerRange, reconciliationQuery, reviewEntry, signedPoints } from '../src/views/gf/pointLedger/model.js'

const now = new Date('2025-12-31T16:00:00.000Z')
const id = '9007199254740993123'

test('北京时间跨年时默认最近七个自然日，今日入口包含最后一秒', () => {
  assert.deepEqual(ledgerRange(7, now), ['2025-12-26 00:00:00', '2026-01-01 23:59:59'])
  assert.deepEqual(buildQuery(initialFilters({ deptId: id, today: '1' }, now)), {
    deptId: id, startTime: '2026-01-01 00:00:00', endTime: '2026-01-01 23:59:59'
  })
  assert.equal(ledgerRange(1, new Date(now.getTime() - 1))[1], '2025-12-31 23:59:59')
})

test('门店、秒级时间范围、变动类型和核对状态可以组合查询或清空', () => {
  const time = '2026-01-01 12:34:56'
  const filters = { ...initialFilters({}, now), times: [time, time], department: '  西湖门店 ',
    changeType: 'DEDUCTION', checkStatus: 'CAPPED' }
  assert.deepEqual(buildQuery(filters), {
    deptName: '西湖门店', startTime: time, endTime: time, changeType: 'DEDUCTION', checkStatus: 'CAPPED'
  })
  assert.throws(() => buildQuery({ ...filters, times: [time, '2026-01-01 12:34:55'] }), /结束时间/)
  assert.deepEqual(buildQuery({ ...initialFilters({}, now), times: null }), {})
})

test('联查保留完整来源编号并清除日期限制，三类来源编号相同时行键仍唯一', () => {
  const keys = ['RECHARGE', 'ADJUSTMENT', 'DEDUCTION'].map(changeType => {
    const source = { sourceId: id, changeType }
    assert.deepEqual(buildQuery(initialFilters({ ...source, today: '1' }, now)), source)
    return entryKey(source)
  })
  assert.equal(new Set(keys).size, 3)
  assert.throws(() => buildQuery(initialFilters({ sourceId: '9223372036854775808' })), /来源编号/)
  assert.throws(() => buildQuery(initialFilters({ deptId: '-1' })), /门店编号/)
})

test('自动对账返回指定门店时保留完整秒级时段，不套用近七天或今日范围', () => {
  const period = { deptId: id, startTime: '2024-02-29 23:59:59', endTime: '2024-03-01 00:00:01' }
  assert.deepEqual(buildQuery(initialFilters({ ...period, today: '1' }, now)), period)
  const sameSecond = { ...period, endTime: period.startTime }
  assert.deepEqual(buildQuery(initialFilters(sameSecond, now)), sameSecond)
})

test('流水联查拒绝单边时间、非法日历日期、不完整格式、重复参数和倒序区间', () => {
  const startTime = '2026-01-01 00:00:00'
  const endTime = '2026-12-31 23:59:59'
  for (const query of [
    { startTime }, { endTime }, { startTime: null, endTime }, { startTime, endTime: [endTime] },
    { startTime: '2026-02-29 12:00:00', endTime }, { startTime, endTime: '2026-03-01 24:00:00' },
    { startTime: '2026-1-01 00:00:00', endTime }, { startTime, endTime: '2026-03-01 12:00' },
    { startTime, endTime: '2026-03-01 12:00:00.123' }, { startTime: endTime, endTime: startTime }
  ]) {
    assert.throws(() => buildQuery(initialFilters(query, now)), /时间/)
  }
  assert.throws(() => buildQuery({ ...initialFilters(), times: [startTime] }), /完整/)
})

test('自动对账仅沿用已提交门店和时间，忽略流水类别、核对状态和来源编号', () => {
  const times = { startTime: '2025-11-20 10:20:30', endTime: '2025-11-27 17:30:40' }
  const applied = { ...times, changeType: 'DEDUCTION', sourceId: id, checkStatus: 'CAPPED' }
  assert.deepEqual(reconciliationQuery({ ...applied, deptName: '西湖门店' }), { ...times, deptName: '西湖门店' })
  assert.deepEqual(reconciliationQuery({ ...applied, deptId: id }), { ...times, deptId: id })
  const recent = { startTime: '2025-12-26 00:00:00', endTime: '2026-01-01 23:59:59' }
  assert.deepEqual(reconciliationQuery({ deptId: id }, now), { ...recent, deptId: id })
  assert.deepEqual(reconciliationQuery({ sourceId: id, changeType: 'RECHARGE' }, now), recent)
  assert.throws(() => reconciliationQuery({ endTime: times.endTime }, now), /时间/)
})

test('变动方向用正负号区分，保留十位小数并区分未记录与 0', () => {
  assert.equal(signedPoints('1E-10'), '+0.0000000001')
  assert.equal(signedPoints('+9999999999.0000000001'), '+9999999999.0000000001')
  assert.equal(signedPoints('-0.0000000001'), '-0.0000000001')
  assert.equal(signedPoints('-0.0000000000'), '0')
  assert.equal(signedPoints(null), '—')
  assert.equal(changeClass('10'), 'increase')
  assert.equal(changeClass('-0.01'), 'decrease')
  assert.equal(changeClass('0'), '')
})

test('核对充值、人工扣减、设备扣点时不因浮点误差漏掉最小差额', () => {
  const entry = { changeType: 'RECHARGE', balanceBefore: '9000000000.0000000001', changePoints: '0.0000000001',
    balanceAfter: '9000000000.0000000002', checkStatus: 'NORMAL' }
  assert.equal(reviewEntry(entry).equation, '9000000000.0000000001 + 0.0000000001 = 9000000000.0000000002 点')
  assert.match(reviewEntry({ ...entry, balanceAfter: entry.balanceBefore, checkStatus: 'MISMATCH' }).equation, /≠/)
  const adjustment = { ...entry, changeType: 'ADJUSTMENT', balanceBefore: '3', changePoints: '-0.1', balanceAfter: '2.9' }
  assert.equal(reviewEntry(adjustment).equation, '3 − 0.1 = 2.9 点')
  const device = { changeType: 'DEDUCTION', balanceBefore: '0.1', changePoints: '-0.1', balanceAfter: '0',
    checkStatus: 'CAPPED', expectedPoints: '1', balanceCapped: true }
  assert.equal(reviewEntry(device).equation, '0.1 − 0.1 = 0 点')
  assert.match(reviewEntry(device).note, /低于当时应扣/)
  assert.match(reviewEntry({ ...device, checkStatus: 'NORMAL', expectedPoints: '0.1', balanceCapped: false }).note, /刚好用尽/)
})

test('历史扣点的点数一致不代表已核对余额', () => {
  const old = { changeType: 'DEDUCTION', changePoints: '-1', checkStatus: 'NORMAL' }
  assert.equal(ledgerCheck(old).label, '仅点数一致')
  assert.match(reviewEntry(old).note, /未记录完整余额/)
  assert.equal(ledgerCheck({ ...old, balanceBefore: '1', balanceAfter: '0' }).label, '一致')
})

test('零点充值和扣点均保留，历史余额缺失时不推算', () => {
  for (const changeType of ['RECHARGE', 'DEDUCTION']) {
    const row = { changeType, changePoints: '0', balanceBefore: '0', balanceAfter: '0', checkStatus: 'ZERO' }
    assert.equal(reviewEntry(row).equation, '0 + 0 = 0 点')
    assert.match(reviewEntry({ ...row, balanceBefore: null }).equation, /无法核对/)
    assert.match(reviewEntry({ ...row, balanceAfter: undefined }).equation, /无法核对/)
  }
})
