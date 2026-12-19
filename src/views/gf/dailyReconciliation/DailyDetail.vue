<template>
  <div v-loading="state.loading" class="detail">
    <el-alert v-if="state.loadError" type="error" title="读取日对账详情失败" :closable="false">
      <el-button link type="primary" @click="load">重新读取</el-button>
    </el-alert>
    <template v-if="record">
      <div class="heading">
        <strong>{{ record.deptName || '门店名称未记录' }}</strong>
        <el-button v-if="canViewLedger && record.deptId" type="primary" link :disabled="state.saving"
          @click="$emit('ledger', record)">查看当日流水</el-button>
      </div>
      <p>业务日 {{ record.businessDate }} · 门店编号 {{ record.deptId }}</p>
      <p>{{ record.generatedAt }} 生成（北京时间）</p>
      <div class="labels">
        <span>原对账结论</span>
        <el-tag :type="result.type">{{ result.label }}</el-tag>
        <span>处理状态</span>
        <el-tag :type="statuses[record.handleStatus]?.type">{{ statuses[record.handleStatus]?.label || '未记录' }}</el-tag>
      </div>
      <el-alert :title="record.reason || '未记录对账原因'" :type="result.type === 'danger' ? 'error' : result.type"
        :closable="false" show-icon />
      <dl class="amounts">
        <div><dt>账面期末</dt><dd>{{ displayPoints(record.closingBalance) }}</dd></div>
        <div><dt>折算至期末</dt><dd>{{ displayPoints(record.comparableBalance) }}</dd></div>
        <div><dt>差额</dt><dd :class="{ mismatch: record.checkStatus === 'MISMATCH' }">{{ displayPoints(record.differencePoints, true) }}</dd></div>
      </dl>
      <el-tabs v-model="tab">
        <el-tab-pane :label="'异常明细（' + state.detail.issues.length + '）'" name="issues">
          <el-empty v-if="!state.detail.issues.length" :image-size="72" description="没有单独记录的异常明细" />
          <article v-for="(item, index) in state.detail.issues" :key="index" class="issue">
            <strong>{{ index + 1 }}. {{ issueLabel(item.issueType) }}</strong>
            <p>{{ item.reason || '未记录具体原因' }}</p>
            <dl class="facts">
              <template v-if="item.changeTime"><dt>变动时间</dt><dd>{{ item.changeTime }}</dd></template>
              <template v-if="item.changeType"><dt>变动类型</dt><dd>{{ changeTypes[item.changeType]?.label || '其他' }}</dd></template>
              <template v-if="item.sourceId != null"><dt>来源编号</dt><dd>{{ item.sourceId }}</dd></template>
              <template v-if="item.sourceId != null || item.changePoints != null || item.balanceBefore != null || item.balanceAfter != null">
                <dt>变动前余额</dt><dd>{{ displayPoints(item.balanceBefore) }}</dd>
                <dt>本次变动</dt><dd>{{ displayPoints(item.changePoints, true) }}</dd>
                <dt>变动后余额</dt><dd>{{ displayPoints(item.balanceAfter) }}</dd>
              </template>
              <template v-if="item.expectedBalance != null">
                <dt>{{ expectedBalanceLabel(item.issueType) }}</dt><dd>{{ displayPoints(item.expectedBalance) }}</dd>
              </template>
            </dl>
          </article>
        </el-tab-pane>
        <el-tab-pane label="当日对账" name="statement">
          <p>以下均为生成日对账时保存的数据。生成时实际余额包含业务日结束后至生成时的变动。</p>
          <dl class="facts">
            <dt>期初依据</dt><dd>{{ record.openingSource || '未记录' }}</dd>
            <dt>当日流水笔数</dt><dd>{{ record.entryCount ?? '未记录' }}</dd>
            <template v-for="col in columns.slice(0, 4)" :key="col.field">
              <dt>{{ col.label }}</dt><dd>{{ displayPoints(record[col.field]) }}</dd>
            </template>
            <dt>当日末笔留存余额</dt><dd>{{ displayPoints(record.recordedClosingBalance) }}</dd>
            <dt>生成时实际余额</dt><dd>{{ displayPoints(record.actualBalance) }}</dd>
            <dt>期后流水笔数</dt><dd>{{ record.afterCount ?? '未记录' }}</dd>
            <dt>期后净变动</dt><dd>{{ displayPoints(record.afterNetPoints, true) }}</dd>
          </dl>
          <div v-for="step in calculations(record)" :key="step.title" class="equation">
            <p>{{ step.title }} = {{ step.formula.replace('当前实际余额', '生成时实际余额') }}</p>
            <strong>{{ step.expression }}</strong>
          </div>
        </el-tab-pane>
        <el-tab-pane :label="'处理记录（' + state.detail.actions.length + '）'" name="history">
          <el-alert v-if="state.failedSave" title="提交未确认，已重新读取记录。请核对最新处理历史后再操作。"
            type="warning" :closable="false" show-icon />
          <el-form v-if="options.length" label-position="top" :disabled="state.saving || state.loading" @submit.prevent="save">
            <el-form-item label="处理操作">
              <el-radio-group v-model="state.toStatus">
                <el-radio-button v-for="option in options" :key="option.value" :value="option.value">{{ option.label }}</el-radio-button>
              </el-radio-group>
            </el-form-item>
            <el-form-item label="处理说明" required>
              <el-input v-model="state.note" type="textarea" :rows="3" maxlength="500" show-word-limit
                placeholder="填写核对过程、处理依据或解决结果" />
            </el-form-item>
            <div class="submit">
              <el-button type="primary" native-type="submit" :loading="state.saving"
                :disabled="!state.toStatus || !state.note.trim()">保存处理记录</el-button>
              <span>仅更新处理状态和记录，原对账结论与账户余额保持不变。</span>
            </div>
          </el-form>
          <el-empty v-if="!state.detail.actions.length" :image-size="64" description="暂无处理记录" />
          <el-timeline v-else>
            <el-timeline-item v-for="(action, index) in state.detail.actions" :key="index" :timestamp="action.createdAt" placement="top">
              <strong>{{ statuses[action.fromStatus]?.label }} → {{ statuses[action.toStatus]?.label }}</strong>
              <p>{{ action.operatorName || '未记录姓名' }} · 编号 {{ action.operatorId ?? '未记录' }}</p>
              <div class="note">{{ action.note }}</div>
            </el-timeline-item>
          </el-timeline>
        </el-tab-pane>
      </el-tabs>
    </template>
  </div>
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { getDailyReconciliation, handleDailyReconciliation } from '@/api/gf/dailyReconciliation'
import { calculations, columns, displayPoints, results } from '../pointReconciliation/model'
import { changeTypes } from '../pointLedger/model'
import { actionOptions, expectedBalanceLabel, issueLabel, statuses, submitAction } from './model'

const props = defineProps({
  recordId: { type: [String, Number], required: true },
  initialTab: { type: String, required: true },
  canHandle: Boolean,
  canViewLedger: Boolean
})
const emit = defineEmits(['ledger', 'refresh', 'saving'])
const tab = ref(props.initialTab)
const state = reactive({
  detail: null, loading: false, loadError: false, saving: false, failedSave: false, note: '', toStatus: ''
})
const record = computed(() => state.detail?.record)
const result = computed(() => results[record.value?.checkStatus] || results.UNKNOWN)
const options = computed(() => actionOptions(record.value, props.canHandle))
watch(() => state.saving, value => emit('saving', value), { flush: 'sync' })

async function load(updated) {
  if (state.loading) return
  state.loading = true
  state.loadError = false
  try {
    const data = updated?.record ? updated : (await getDailyReconciliation(props.recordId)).data
    if (String(data?.record?.id) !== String(props.recordId)) throw new Error('对账编号不一致')
    state.detail = { record: data.record, issues: data.issues || [], actions: data.actions || [] }
    state.toStatus = state.failedSave ? '' : options.value[0]?.value || ''
  } catch {
    state.detail = null
    state.loadError = true
  } finally {
    state.loading = false
  }
}

async function save() {
  try {
    const saved = await submitAction(state, props.canHandle, handleDailyReconciliation, updated => {
      emit('refresh')
      return load(updated)
    })
    if (saved) ElMessage.success('处理记录已保存')
  } catch (error) {
    ElMessage.warning(error.message)
  }
}

load()
</script>

<style scoped>
.detail { min-height: 180px; color: var(--el-text-color-primary); font-size: 14px; font-variant-numeric: tabular-nums; }
.heading, .labels, .submit { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; }
.heading { justify-content: space-between; font-size: 18px; overflow-wrap: anywhere; }
p, dt, .submit span, .labels > span:not(.el-tag) { color: var(--el-text-color-regular); font-size: 13px; line-height: 1.6; }
p { margin: 6px 0; }
.labels { margin: 12px 0; }
.amounts, .issue, .equation { padding: 12px 16px; border-radius: 8px; background: var(--el-fill-color-light); }
.amounts { display: flex; flex-wrap: wrap; gap: 14px; }
.amounts div { flex: 1 0 auto; }
.amounts dd { font-size: 18px; font-weight: 600; margin-top: 4px; }
.mismatch { color: var(--el-color-danger-dark-2); }
.issue, .equation { margin-bottom: 12px; overflow-wrap: anywhere; }
.facts { display: grid; grid-template-columns: 120px minmax(0, 1fr); gap: 6px 12px; line-height: 1.6; }
.issue .facts { margin: 0; }
dd { margin: 0; overflow-wrap: anywhere; }
.el-form, .el-timeline { margin-top: 16px; }
.el-timeline { padding-left: 6px; }
.note { white-space: pre-wrap; overflow-wrap: anywhere; line-height: 1.6; }
</style>
