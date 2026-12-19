<template>
  <section class="detail">
    <div class="heading">
      <strong>{{ record.deptName || '门店名称未记录' }}</strong>
      <el-tag :type="check.type">{{ check.label }}</el-tag>
    </div>
    <p>{{ record.changeTime }} 入账 · {{ changeTypes[record.changeType]?.label }}</p>
    <dl class="amounts">
      <div><dt>变动前余额</dt><dd>{{ recordedPoints(record.balanceBefore) }}</dd></div>
      <div><dt>本次变动</dt><dd :class="changeClass(record.changePoints)">{{ signedPoints(record.changePoints) }}</dd></div>
      <div><dt>变动后余额</dt><dd>{{ recordedPoints(record.balanceAfter) }}</dd></div>
    </dl>
    <div class="equation">{{ review.equation }}</div>
    <el-alert :type="check.type === 'danger' ? 'error' : check.type" :title="review.note" :closable="false" show-icon />

    <h3>来源记录</h3>
    <dl class="facts">
      <dt>{{ isDevice ? '设备会话编号' : '充值记录编号' }}</dt><dd>{{ record.sourceId }}</dd>
      <dt>门店编号</dt><dd>{{ record.deptId ?? '未记录' }}</dd>
      <template v-if="isDevice">
        <dt>账户编号</dt><dd>{{ record.accountId ?? '未记录' }}</dd>
        <dt>操作人</dt><dd>{{ record.userName || '未记录' }}</dd>
        <dt>操作人编号</dt><dd>{{ record.userId ?? '未记录' }}</dd>
        <dt>设备识别号</dt><dd>{{ record.serialNumber || '未记录' }}</dd>
        <dt>设备编号</dt><dd>{{ record.deviceId ?? '未记录' }}</dd>
        <dt>扣点方式</dt><dd>{{ modes[record.mode] || '未记录' }}</dd>
        <dt>当时应扣</dt><dd>{{ recordedPoints(record.expectedPoints) }}</dd>
        <dt>重算应扣</dt><dd>{{ recordedPoints(record.calculatedPoints) }}</dd>
        <dt>余额不足扣至 0</dt><dd>{{ record.balanceCapped == null ? '未记录' : record.balanceCapped ? '是' : '否' }}</dd>
      </template>
      <template v-else>
        <dt>关联用户</dt><dd>{{ record.userName || '未记录' }}</dd>
        <dt>用户编号</dt><dd>{{ record.userId ?? '未记录' }}</dd>
        <dt>授权人</dt><dd>{{ record.authorizerName || '未记录' }}</dd>
        <dt>授权人编号</dt><dd>{{ record.authorizerId ?? '未记录' }}</dd>
        <dt>备注</dt><dd class="remark">{{ record.remark || '未记录' }}</dd>
      </template>
    </dl>
    <el-button v-if="isDevice && canViewDeductions && record.sourceId" type="primary" plain
      @click="viewDeductions({ sessionId: record.sourceId })">查看本次扣点明细</el-button>
    <p v-if="record.changeType === 'ADJUSTMENT'">本笔人工扣减来自金额为负的充值记录。</p>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import { modes, recordedPoints } from '../deductionRecords/model'
import { useDeductionLink } from '../deductionRecords/navigation'
import { changeClass, changeTypes, ledgerCheck, reviewEntry, signedPoints } from './model'

const props = defineProps({ record: { type: Object, required: true } })
const { canViewDeductions, viewDeductions } = useDeductionLink()
const isDevice = computed(() => props.record.changeType === 'DEDUCTION')
const check = computed(() => ledgerCheck(props.record))
const review = computed(() => reviewEntry(props.record))
</script>

<style scoped>
.detail { font-size: 14px; font-variant-numeric: tabular-nums; color: var(--el-text-color-primary); }
.heading { display: flex; gap: 12px; justify-content: space-between; align-items: center; font-size: 18px; }
p, dt { color: var(--el-text-color-regular); font-size: 13px; line-height: 1.6; }
.amounts { display: flex; gap: 14px; flex-wrap: wrap; padding: 16px; border-radius: 8px; background: var(--el-fill-color-light); }
.amounts div { flex: 1 0 auto; }
dd { margin: 0; overflow-wrap: anywhere; }
.amounts dd { margin-top: 4px; font-size: 18px; font-weight: 600; }
.equation { font-size: 16px; margin: 14px 0; }
.heading, .equation { overflow-wrap: anywhere; }
h3 { border-bottom: 1px solid var(--el-border-color-lighter); margin-top: 24px; padding-bottom: 10px; font-size: 15px; }
.facts { display: grid; grid-template-columns: 112px 1fr; gap: 12px; line-height: 1.5; }
.remark { white-space: pre-wrap; }
.increase { color: var(--el-color-success-dark-2); }
.decrease { color: var(--el-color-danger-dark-2); }
</style>
