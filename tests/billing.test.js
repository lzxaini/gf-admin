import { test } from 'node:test'
import assert from 'node:assert/strict'
import { describeRule, formatDuration, formatPoints, previewCharge } from '../src/utils/billing.js'

test('新会话按次立即扣点，计时方案合计时长后取整一次', () => {
  const rule = { mode: 'COUNT', minutesPerPoint: 80, rounding: 'FLOOR' }
  assert.equal(previewCharge(rule, 0).points, '1')
  assert.equal(previewCharge(rule, 7200000).points, '1')
  for (const [mode, durationMs, floor, ceil] of [
    ['MINUTE', 0, '0', '0'],
    ['MINUTE', 59999, '0', '0.0125'],
    ['MINUTE', 90500, '0.0125', '0.025'],
    ['SECOND', 0, '0', '0'],
    ['SECOND', 999, '0', '0.0002083333'],
    ['SECOND', 90500, '0.01875', '0.0189583333'],
    ['SECOND', 4800000, '1', '1']
  ]) {
    assert.equal(previewCharge({ ...rule, mode }, durationMs).points, floor)
    assert.equal(previewCharge({ ...rule, mode, rounding: 'CEIL' }, durationMs).points, ceil)
  }
})

test('不同换算比例都按后端规则四舍五入到十位小数', () => {
  const rule = { mode: 'MINUTE', rounding: 'FLOOR' }
  assert.equal(previewCharge({ ...rule, minutesPerPoint: 1 }, 3600000).points, '60')
  assert.equal(previewCharge({ ...rule, minutesPerPoint: 2048 }, 60000).points, '0.0004882813')
  assert.equal(previewCharge({ ...rule, mode: 'SECOND', minutesPerPoint: 10080 }, 1000).points, '0.0000016534')
})

test('保留小额点数和毫秒，区分历史缺失数据与实际零值', () => {
  assert.equal(formatPoints(1e-10), '0.0000000001')
  assert.equal(formatPoints('9841207981.0000000001'), '9841207981.0000000001')
  assert.equal(formatPoints('13.5000000000'), '13.5')
  assert.equal(formatPoints('0.0000000000'), '0')
  assert.equal(formatPoints(null), '—')
  assert.equal(formatDuration('90500'), '1 分 30.5 秒')
  assert.equal(formatDuration(0), '0 秒')
  assert.equal(formatDuration(null), '—')
  assert.equal(describeRule(null, null, null), '—')
})
