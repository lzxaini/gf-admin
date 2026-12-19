<template>
  <el-card class="billing" v-loading="loading">
    <template #header>
      <div class="heading">
        <span>设备扣点规则</span>
        <el-tag v-if="changed" type="warning" size="small">修改未保存</el-tag>
        <el-button class="refresh" text icon="Refresh" :disabled="busy" @click="load">刷新规则</el-button>
      </div>
    </template>
    <template v-if="current">
      <div class="active-rule">
        <el-tag type="success" size="small">当前生效</el-tag>
        {{ describeRule(current.mode, current.minutesPerPoint, current.rounding) }}
      </div>
      <div class="layout">
        <el-form :model="form" :disabled="busy || !canEdit" label-position="top" @submit.prevent>
          <el-form-item label="扣点方式">
            <el-radio-group v-model="form.mode">
              <el-radio-button value="COUNT">按次</el-radio-button>
              <el-radio-button value="MINUTE">按分钟</el-radio-button>
              <el-radio-button value="SECOND">按秒</el-radio-button>
            </el-radio-group>
          </el-form-item>
          <template v-if="timed">
            <el-form-item label="每点对应时长" :error="valid ? '' : '请输入 1 至 10080 之间的整数'">
              <el-input-number v-model="form.minutesPerPoint" :min="1" :max="10080" :precision="0" />
              <span class="unit">分钟 = 1 点</span>
            </el-form-item>
            <el-form-item :label="'不足 1 ' + unit + ' 的部分'">
              <el-radio-group v-model="form.rounding">
                <el-radio value="FLOOR">舍去</el-radio>
                <el-radio value="CEIL">按 1 {{ unit }}计</el-radio>
              </el-radio-group>
            </el-form-item>
            <p class="note">会话结束时，先合计各段运行时长，再按{{ unit }}取整并折算点数。暂停时间不计入，运行 0 秒扣 0 点。</p>
            <p class="note">余额不足 1 {{ unit }}的费用时，不能开启下一次服务。</p>
          </template>
          <p v-else class="note">每个新会话开始时扣 1 点。运行时长不影响点数，同一会话内暂停、恢复均不重复扣点。</p>
        </el-form>
        <div class="preview" aria-live="polite">
          <div class="heading">
            <strong>折算示例</strong>
            <span v-if="valid" class="rate">{{ describeRule(form.mode, form.minutesPerPoint, form.rounding) }}</span>
          </div>
          <table v-if="valid">
            <thead><tr><th>有效时长</th><th>计费量</th><th>应扣点数</th></tr></thead>
            <tbody>
              <tr v-for="item in examples" :key="item.duration">
                <td>{{ item.duration }}</td><td>{{ item.quantity }}</td><td>{{ item.points }}</td>
              </tr>
            </tbody>
          </table>
          <p v-else class="note">填入每点对应的分钟数后可查看示例。</p>
          <p class="note">示例按余额充足计算。实际扣点以账户余额为限，最低扣至 0 点。</p>
        </div>
      </div>
      <div class="actions">
        <el-button v-if="canEdit" type="primary" :loading="saving" :disabled="busy || !valid || !changed" @click="save">
          保存扣点规则
        </el-button>
        <span v-if="canEdit" class="note">保存后对所有设备的新会话生效，进行中的会话沿用原规则。</span>
        <span v-else class="note">当前仅可查看。全局扣点规则由系统租户中获授权的人员修改。</span>
      </div>
    </template>
    <el-alert v-else-if="!loading" type="error" title="未能获取扣点规则，请刷新规则后重试。" :closable="false" />
  </el-card>
</template>

<script setup>
import { computed, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { getBillingConfig, updateBillingConfig } from '@/api/gf/appConfig'
import { checkPermi } from '@/utils/permission'
import useUserStore from '@/store/modules/user'
import { describeRule, formatDuration, previewCharge } from '@/utils/billing'

const canEdit = String(useUserStore().userInfo?.tenantId) === '0' && checkPermi(['gf:billingConfig:edit'])
const current = ref(null)
const form = reactive({})
const loading = ref(false)
const saving = ref(false)
const busy = computed(() => loading.value || saving.value)
const timed = computed(() => form.mode !== 'COUNT')
const unit = computed(() => form.mode === 'MINUTE' ? '分钟' : '秒')
const valid = computed(() => !timed.value || (Number.isInteger(form.minutesPerPoint)
  && form.minutesPerPoint >= 1 && form.minutesPerPoint <= 10080))
const changed = computed(() => {
  if (!current.value) return false
  if (current.value.mode !== form.mode) return true
  return timed.value && (current.value.minutesPerPoint !== form.minutesPerPoint || current.value.rounding !== form.rounding)
})
const examples = computed(() => [500, 60000, 90500, 1800000].map(ms => ({
  duration: formatDuration(ms), ...previewCharge(form, ms)
})))

function applyRule(data) {
  current.value = data
  Object.assign(form, data)
}

async function load() {
  if (busy.value) return
  loading.value = true
  try {
    if (changed.value) await ElMessageBox.confirm('刷新将丢弃未保存的扣点规则，是否继续？', '刷新规则')
    applyRule((await getBillingConfig()).data)
  } catch (error) {
    // 接口失败由请求拦截器提示。刷新失败时保留原规则和版本。
    if (error !== 'cancel' && error !== 'close') console.error('读取扣点规则失败', error)
  } finally {
    loading.value = false
  }
}

async function save() {
  if (!canEdit || busy.value || !changed.value || !valid.value) return
  saving.value = true
  try {
    const { mode } = form
    const { minutesPerPoint, rounding } = timed.value ? form : current.value
    await ElMessageBox.confirm(
      `所有设备的新会话将采用「${describeRule(mode, minutesPerPoint, rounding)}」。确认保存？`,
      '修改扣点规则', { type: 'warning', confirmButtonText: '保存', cancelButtonText: '取消' }
    )
    const { data } = await updateBillingConfig({ mode, minutesPerPoint, rounding, expectedRevision: current.value.revision })
    applyRule(data)
    ElMessage.success('扣点规则已保存')
  } catch (error) {
    if (error !== 'cancel' && error !== 'close') console.error('保存扣点规则失败', error)
  } finally {
    saving.value = false
  }
}

load()
</script>

<style scoped>
.billing { margin-bottom: 16px; }
.heading, .active-rule, .actions { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.refresh { margin-left: auto; }
.active-rule { color: var(--el-text-color-regular); font-size: 14px; margin-bottom: 18px; }
.layout { display: grid; grid-template-columns: minmax(290px, 400px) minmax(370px, 500px); gap: 24px; align-items: start; }
.unit { margin-left: 10px; }
.note { margin: 0; color: var(--el-text-color-regular); font-size: 13px; line-height: 1.7; }
.preview { padding: 16px; background: var(--el-fill-color-light); border-radius: 8px; font-size: 14px; }
.rate { color: var(--el-color-primary); font-size: 13px; }
table { width: 100%; margin: 12px 0; border-collapse: collapse; font-variant-numeric: tabular-nums; }
th, td { padding: 8px 0; font-weight: normal; text-align: left; font-size: 13px; }
th { color: var(--el-text-color-secondary); }
td { border-top: 1px solid var(--el-border-color-lighter); }
th:last-child, td:last-child { text-align: right; }
td:last-child { font-weight: 600; }
.actions { margin-top: 20px; }
@media (max-width: 1024px) {
  .layout { grid-template-columns: 1fr; gap: 16px; }
}
@media (max-width: 480px) {
  .preview { padding: 12px; }
  .unit { margin-left: 6px; }
  .el-input-number { width: 148px; }
}
</style>
