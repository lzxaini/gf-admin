const pointsFormat = new Intl.NumberFormat('zh-CN', { useGrouping: false, maximumFractionDigits: 10 })

// 保留接口的十进制精度，同时把 1e-10 等小额点数展开显示。
export function formatPoints(value) {
  if (value == null || value === '') return '—'
  if (typeof value === 'string' && /^-?\d+\.\d{1,10}$/.test(value)) {
    return value.replace(/0+$/, '').replace(/\.$/, '')
  }
  return Number.isFinite(Number(value)) ? pointsFormat.format(value) : '—'
}

export function formatDuration(durationMs) {
  if (durationMs == null || durationMs === '') return '—'
  const ms = Number(durationMs)
  if (!Number.isSafeInteger(ms) || ms < 0) return '—'
  const minutes = Math.floor(ms / 60000)
  const seconds = (ms % 60000) / 1000
  if (!minutes) return `${seconds} 秒`
  return seconds ? `${minutes} 分 ${seconds} 秒` : `${minutes} 分钟`
}

export function describeRule(mode, minutesPerPoint, rounding) {
  if (mode === 'COUNT') return '按次，每次 1 点'
  if (!['MINUTE', 'SECOND'].includes(mode) || !minutesPerPoint || !['CEIL', 'FLOOR'].includes(rounding)) return '—'
  const unit = mode === 'MINUTE' ? '分钟' : '秒'
  const count = mode === 'MINUTE' ? minutesPerPoint : minutesPerPoint * 60
  const remainder = rounding === 'CEIL' ? '进一' : '舍去'
  return `${count} ${unit} = 1 点，不足 1 ${unit}${remainder}`
}

// 先对整个会话的有效时长取整，再按比例换算。用整数处理第 10 位小数的四舍五入。
export function previewCharge({ mode, minutesPerPoint, rounding }, durationMs) {
  if (mode === 'COUNT') return { quantity: '1 次', points: '1' }
  const byMinute = mode === 'MINUTE'
  const rawUnits = Math.max(0, durationMs) / (byMinute ? 60000 : 1000)
  const units = rounding === 'CEIL' ? Math.ceil(rawUnits) : Math.floor(rawUnits)
  const perPoint = BigInt(byMinute ? minutesPerPoint : minutesPerPoint * 60)
  const scaled = (BigInt(units) * 10000000000n + perPoint / 2n) / perPoint
  const digits = String(scaled).padStart(11, '0')
  return {
    quantity: `${units} ${byMinute ? '分钟' : '秒'}`,
    points: formatPoints(digits.slice(0, -10) + '.' + digits.slice(-10))
  }
}
