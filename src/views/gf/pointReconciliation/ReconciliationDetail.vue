<template>
  <section class="detail">
    <div class="heading">
      <strong>{{ record.deptName || '门店名称未记录' }}</strong>
      <el-tag :type="result.type" :effect="mismatch ? 'dark' : 'light'">{{ result.label }}</el-tag>
    </div>
    <p>门店编号 {{ record.deptId }} · 北京时间</p>
    <p>{{ period.startTime }} 至 {{ period.endTime }}</p>
    <dl class="amounts">
      <div><dt>账面期末</dt><dd>{{ displayPoints(record.closingBalance) }}</dd></div>
      <div><dt>折算至期末</dt><dd>{{ displayPoints(record.comparableBalance) }}</dd></div>
      <div><dt>差额</dt><dd :class="{ mismatch }">{{ displayPoints(record.differencePoints, true) }}</dd></div>
    </dl>
    <el-alert :type="mismatch ? 'error' : result.type" :title="record.reason || '没有提供对账原因'" show-icon :closable="false" />

    <div class="heading section">
      <h3>期内收支</h3>
      <el-button v-if="canViewLedger && record.deptId" link type="primary" @click="$emit('ledger')">查看期内流水</el-button>
    </div>
    <dl class="facts">
      <dt>期初依据</dt><dd>{{ record.openingSource || '未记录' }}</dd>
      <dt>期内流水笔数</dt><dd>{{ record.entryCount ?? '未记录' }}</dd>
      <template v-for="col in columns.slice(0, 4)" :key="col.field">
        <dt>{{ col.label }}</dt><dd>{{ displayPoints(record[col.field]) }}</dd>
      </template>
      <dt>期内末笔留存余额</dt><dd>{{ displayPoints(record.recordedClosingBalance) }}</dd>
    </dl>
    <h3 class="section">期后变动</h3>
    <dl class="facts">
      <dt>当前实际余额</dt><dd>{{ displayPoints(record.actualBalance) }}</dd>
      <dt>期后流水笔数</dt><dd>{{ record.afterCount ?? '未记录' }}</dd>
      <dt>期后净变动</dt><dd>{{ displayPoints(record.afterNetPoints, true) }}</dd>
    </dl>
    <p>当前实际余额包含期后变动。核对时先扣除期后净变动，再与账面期末比较。</p>

    <h3 class="section">对账算式（点）</h3>
    <div v-for="step in calculations(record)" :key="step.title" class="equation">
      <span>{{ step.title }} = {{ step.formula }}</span>
      <strong>{{ step.expression }}</strong>
    </div>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import { calculations, columns, displayPoints, results } from './model'

const props = defineProps({
  record: { type: Object, required: true },
  period: { type: Object, required: true },
  canViewLedger: Boolean
})
defineEmits(['ledger'])
const result = computed(() => results[props.record.checkStatus] || results.UNKNOWN)
const mismatch = computed(() => props.record.checkStatus === 'MISMATCH')
</script>

<style scoped>
.detail { color: var(--el-text-color-primary); font-size: 14px; font-variant-numeric: tabular-nums; }
.heading { display: flex; justify-content: space-between; gap: 12px; align-items: center; font-size: 18px; overflow-wrap: anywhere; }
p, dt, .equation span { color: var(--el-text-color-regular); font-size: 13px; line-height: 1.6; }
p { margin: 5px 0; }
.amounts { display: flex; flex-wrap: wrap; gap: 14px; padding: 16px; background: var(--el-fill-color-light); border-radius: 8px; }
.amounts div { flex: 1 0 auto; }
.amounts dd { margin-top: 4px; font-weight: 600; font-size: 18px; }
.mismatch { color: var(--el-color-danger-dark-2); }
h3 { margin: 0; font-size: 15px; }
.section { margin: 24px 0 12px; border-bottom: 1px solid var(--el-border-color-lighter); padding-bottom: 10px; }
.facts { display: grid; grid-template-columns: 118px minmax(0, 1fr); gap: 8px 12px; line-height: 1.6; }
dd { margin: 0; overflow-wrap: anywhere; }
.equation { margin-top: 12px; padding: 12px 14px; border-radius: 8px; background: var(--el-fill-color-light); }
.equation strong { display: block; margin-top: 6px; overflow-wrap: anywhere; }
</style>
