<template>
  <section class="detail">
    <div class="headline">
      <strong>{{ record.deptName || '机构名称未提供' }}</strong>
      <el-tag :type="check.type">{{ check.label }}</el-tag>
    </div>
    <p class="time">{{ record.chargedAt }} 入账</p>
    <dl class="amounts">
      <div><dt>实扣点数</dt><dd>{{ formatPoints(record.chargedPoints) }}</dd></div>
      <div><dt>重算应扣</dt><dd>{{ formatPoints(record.calculatedPoints) }}</dd></div>
      <div><dt>差额（实扣 − 应扣）</dt><dd>{{ formatDifference(record.differencePoints) }}</dd></div>
    </dl>
    <el-alert :type="check.type === 'danger' ? 'error' : check.type" :title="check.note" :closable="false" show-icon />

    <h3>按会话规则核算</h3>
    <dl class="facts">
      <dt>计费方式</dt><dd>{{ modes[record.mode] || '—' }}</dd>
      <dt>扣点规则</dt><dd>{{ describeRule(record.mode, record.minutesPerPoint, record.rounding) }}</dd>
      <dt>有效时长</dt>
      <dd>{{ formatDuration(record.durationMs) }}<span v-if="record.status === 'OPEN'">（仅含已结束的运行段）</span></dd>
      <dt>计费量</dt><dd>{{ record.billableUnits == null ? '—' : record.billableUnits + ' ' + unit }}</dd>
      <dt>折算过程</dt><dd>{{ calculation(record) }}</dd>
    </dl>
    <p v-if="record.mode === 'MINUTE' || record.mode === 'SECOND'" class="hint">
      合计有效时长后取整一次，暂停时间不计入。折算结果四舍五入至小数点后 10 位。
    </p>

    <h3>账单来源</h3>
    <dl class="facts">
      <dt>会话编号</dt><dd>{{ record.sessionId }}</dd>
      <dt>会话状态</dt><dd>{{ record.status === 'OPEN' ? '进行中，已按次扣点' : record.status === 'CLOSED' ? '已结束' : '—' }}</dd>
      <dt>机构编号</dt><dd>{{ record.deptId ?? '—' }}</dd>
      <dt>当前设备识别号</dt><dd>{{ record.serialNumber || '—' }}</dd>
      <dt>设备编号</dt><dd>{{ record.deviceId ?? '—' }}</dd>
      <dt>操作人</dt><dd>{{ record.userName || '—' }}</dd>
      <dt>操作人编号</dt><dd>{{ record.userId ?? '—' }}</dd>
      <dt>白名单授权</dt><dd>{{ record.whitelist == null ? '—' : record.whitelist ? '使用' : '未使用' }}</dd>
    </dl>
    <p class="hint">机构名称和设备识别号取自当前档案。账单未记录扣点前后的账户余额。</p>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import { describeRule, formatDuration, formatPoints } from '@/utils/billing'
import { calculation, checks, formatDifference, modes } from './model'

const props = defineProps({ record: { type: Object, required: true } })
const check = computed(() => checks[props.record.checkStatus] || checks.UNKNOWN)
const unit = computed(() => ({ COUNT: '次', MINUTE: '分钟', SECOND: '秒' })[props.record.mode] || '')
</script>

<style scoped>
.detail { font-size: 14px; color: var(--el-text-color-primary); font-variant-numeric: tabular-nums; }
.headline { display: flex; align-items: center; justify-content: space-between; gap: 16px; font-size: 18px; overflow-wrap: anywhere; }
.time, .hint, dt { color: var(--el-text-color-regular); font-size: 13px; }
.time, .hint { margin: 8px 0 0; line-height: 1.65; }
.amounts { background: var(--el-fill-color-light); padding: 16px; border-radius: 8px; display: flex; flex-wrap: wrap; gap: 16px; }
.amounts div { flex: 1 0 auto; }
dd { margin: 0; overflow-wrap: anywhere; }
.amounts dd { margin-top: 6px; font-size: 17px; font-weight: 600; }
h3 { margin: 24px 0 12px; padding-bottom: 10px; border-bottom: 1px solid var(--el-border-color-lighter); font-size: 15px; }
.facts { display: grid; grid-template-columns: 110px 1fr; gap: 10px; line-height: 1.5; }
</style>
