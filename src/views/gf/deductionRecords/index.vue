<template>
  <div class="app-container deductions">
    <div class="heading">
      <h2>扣点明细</h2>
      <span>按扣点时间查询已入账会话，含零点结算。未结算会话和没有账单的历史服务不计入。</span>
    </div>
    <el-form :model="filters" label-position="top" class="filters" @submit.prevent="search">
      <el-form-item label="扣点日期">
        <el-date-picker v-model="filters.dates" type="daterange" value-format="YYYY-MM-DD" :shortcuts="shortcuts"
          range-separator="至" start-placeholder="开始日期" end-placeholder="结束日期" unlink-panels />
      </el-form-item>
      <el-form-item label="机构">
        <el-input v-model="filters.department" clearable maxlength="255" :placeholder="filters.deptField === 'deptId' ? '机构编号' : '当前名称'">
          <template #prepend>
            <el-select v-model="filters.deptField" aria-label="机构查询方式" style="width: 84px" @change="filters.department = ''">
              <el-option label="名称" value="deptName" /><el-option label="编号" value="deptId" />
            </el-select>
          </template>
        </el-input>
      </el-form-item>
      <el-form-item label="设备识别号">
        <el-input v-model="filters.serialNumber" maxlength="64" placeholder="当前设备识别号" clearable />
      </el-form-item>
      <el-form-item label="操作人">
        <el-input v-model="filters.userName" maxlength="255" placeholder="操作人名称" clearable />
      </el-form-item>
      <el-form-item label="核对结果">
        <el-select v-model="filters.checkStatus" clearable placeholder="全部结果">
          <el-option v-for="(item, key) in checks" :key="key" :label="item.label" :value="key" />
        </el-select>
      </el-form-item>
      <el-form-item label="实扣点数范围">
        <div class="bounds">
          <el-input v-model="filters.minPoints" clearable inputmode="decimal" placeholder="最低点数" />
          <span>至</span>
          <el-input v-model="filters.maxPoints" clearable inputmode="decimal" placeholder="最高点数" />
        </div>
      </el-form-item>
      <el-form-item label="会话编号">
        <el-input v-model="filters.sessionId" clearable inputmode="numeric" placeholder="完整会话编号" />
      </el-form-item>
      <el-form-item label="扣点方式">
        <el-select v-model="filters.mode" clearable placeholder="全部方式">
          <el-option v-for="(label, key) in modes" :key="key" :label="label" :value="key" />
        </el-select>
      </el-form-item>
      <el-form-item label="白名单授权">
        <el-select v-model="filters.whitelist" clearable placeholder="全部授权">
          <el-option label="使用" :value="true" /><el-option label="未使用" :value="false" />
        </el-select>
      </el-form-item>
      <div class="actions">
        <el-button type="primary" icon="Search" native-type="submit">查询</el-button>
        <el-button icon="Refresh" @click="reset()">重置</el-button>
      </div>
    </el-form>
    <el-alert v-if="validation" :title="validation" type="warning" :closable="false" class="message" />
    <div v-loading="state.loading" class="results">
      <el-alert v-if="state.failed" type="error" title="扣点记录加载失败" :closable="false">
        <el-button link type="primary" @click="reload">重试</el-button>
      </el-alert>
      <template v-else>
        <div v-if="summary" class="summary">
          <div><span>符合条件</span><strong>{{ summary.total }} 笔</strong></div>
          <div><span>实扣合计</span><strong>{{ formatPoints(summary.chargedPoints) }} 点</strong></div>
          <div>
            <span>{{ recalculated.label }}</span>
            <strong>{{ recalculated.amount }}</strong>
          </div>
          <div class="counts">
            <el-tag type="warning">余额不足扣至 0（{{ summary.cappedCount ?? '—' }} 笔）</el-tag>
            <el-tag type="danger">账目不符 {{ summary.mismatchCount ?? '—' }} 笔</el-tag>
            <el-tag type="warning">实扣较少 {{ summary.lessCount }} 笔</el-tag>
            <el-tag type="danger">实扣较多 {{ summary.moreCount }} 笔</el-tag>
            <el-tag type="info">零点结算 {{ summary.zeroCount }} 笔</el-tag>
            <el-tag type="info">数据不足 {{ summary.unknownCount }} 笔</el-tag>
          </div>
        </div>
        <div class="caption">
          <span>差额 = 实扣 − 重算应扣。扣前余额低于当时应扣才算余额不足，刚好用尽算足额扣除。历史账单缺失的余额显示为“未记录”。</span>
          <el-button v-if="summary" text type="primary" icon="Refresh" @click="reload">刷新结果</el-button>
        </div>
        <el-table :data="state.rows" row-key="sessionId" empty-text="当前条件下没有已入账的扣点记录">
          <el-table-column label="扣点时间 / 会话编号" min-width="204">
            <template #default="{ row }">
              {{ row.chargedAt }}<span class="secondary">{{ row.sessionId }}</span>
            </template>
          </el-table-column>
          <el-table-column label="机构 / 设备识别号" min-width="170">
            <template #default="{ row }">
              {{ row.deptName || '—' }}<span class="secondary">{{ row.serialNumber || '—' }}</span>
            </template>
          </el-table-column>
          <el-table-column label="扣前余额" min-width="175" align="right">
            <template #default="{ row }">{{ recordedPoints(row.balanceBefore) }}</template>
          </el-table-column>
          <el-table-column label="实扣点数" min-width="146" align="right">
            <template #default="{ row }"><strong>{{ formatPoints(row.chargedPoints) }}</strong></template>
          </el-table-column>
          <el-table-column label="扣后余额" min-width="175" align="right">
            <template #default="{ row }">
              <span :class="{ capped: row.checkStatus === 'CAPPED' }">{{ recordedPoints(row.balanceAfter) }}</span>
            </template>
          </el-table-column>
          <el-table-column label="核对结果" width="146" align="center">
            <template #default="{ row }">
              <el-tag :type="checks[row.checkStatus]?.type || 'info'" :effect="row.checkStatus === 'CAPPED' ? 'dark' : 'light'">
                {{ checks[row.checkStatus]?.label || '数据不足' }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="操作人" min-width="120">
            <template #default="{ row }">
              {{ row.userName || '—' }}
              <span v-if="row.whitelist" class="secondary">白名单授权</span>
            </template>
          </el-table-column>
          <el-table-column label="扣点方式 / 有效时长" min-width="150">
            <template #default="{ row }">
              {{ modes[row.mode] || '—' }}
              <span class="secondary">{{ row.status === 'OPEN' ? '进行中' : formatDuration(row.durationMs) }}</span>
            </template>
          </el-table-column>
          <el-table-column label="重算应扣" min-width="146" align="right">
            <template #default="{ row }">{{ formatPoints(row.calculatedPoints) }}</template>
          </el-table-column>
          <el-table-column label="差额" min-width="150" align="right">
            <template #default="{ row }">{{ formatDifference(row.differencePoints) }}</template>
          </el-table-column>
          <el-table-column label="操作" :width="canViewLedger ? 116 : 76" fixed="right" align="center">
            <template #default="{ row }">
              <el-button link type="primary" @click="showDetail(row)">核对</el-button>
              <el-button v-if="canViewLedger" link type="primary" title="查看余额流水"
                :disabled="!row.sessionId" @click="viewDeductionLedger(row.sessionId)">流水</el-button>
            </template>
          </el-table-column>
        </el-table>
        <pagination v-if="state.total" v-model:page="page" v-model:limit="limit" :total="state.total" @pagination="reload" />
      </template>
    </div>
    <el-drawer v-model="opened" title="扣点核对" size="min(580px, 100%)" append-to-body destroy-on-close>
      <DeductionDetail v-if="selected" :record="selected" />
    </el-drawer>
  </div>
</template>

<script setup name="DeductionRecords">
import { computed, reactive, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { dayjs } from 'element-plus'
import { listDeductionRecords } from '@/api/gf/deductionRecords'
import { formatDuration, formatPoints } from '@/utils/billing'
import { usePointLedgerLink } from '../pointLedger/navigation'
import { buildQuery, calculatedTotal, checks, createPageLoader, formatDifference, initialFilters, modes, recordedPoints } from './model'
import DeductionDetail from './DeductionDetail.vue'

const route = useRoute()
const { canViewLedger, viewDeductionLedger } = usePointLedgerLink()
const filters = ref({})
const validation = ref('')
const state = reactive({ loading: false, failed: false, rows: [], summary: null, total: 0 })
const summary = computed(() => state.summary)
const recalculated = computed(() => summary.value && calculatedTotal(summary.value))
const load = createPageLoader(listDeductionRecords, state)
const page = ref(1)
const limit = ref(20)
const selected = ref(null)
const opened = ref(false)
let applied = {}

function dateRange(days) {
  // 扣点时间以北京时间展示，跨时区查看时保持日期口径一致。
  const today = dayjs(new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(new Date()))
  return [today.subtract(days - 1, 'day'), today]
}
const shortcuts = [1, 7, 30].map(days => ({
  text: days === 1 ? '今天' : `最近 ${days} 天`,
  value: () => dateRange(days).map(date => date.toDate())
}))

// 翻页始终沿用上次提交的筛选，未提交的输入不影响汇总和明细。
function reload() {
  load({ ...applied, pageNum: page.value, pageSize: limit.value })
}

function search() {
  try {
    applied = buildQuery(filters.value)
  } catch (error) {
    validation.value = error.message
    return
  }
  validation.value = ''
  page.value = 1
  reload()
}

function reset(query = {}) {
  opened.value = false
  filters.value = initialFilters(query, dateRange(7).map(date => date.format('YYYY-MM-DD')))
  search()
}

function showDetail(row) {
  selected.value = row
  opened.value = true
}

watch(() => route.fullPath, () => {
  if (route.name === 'DeductionRecords') reset(route.query)
}, { immediate: true })
</script>

<style scoped>
.deductions { font-variant-numeric: tabular-nums; }
.heading, .caption, .summary, .counts, .bounds, .actions { display: flex; align-items: center; }
.heading, .caption { gap: 10px; flex-wrap: wrap; color: var(--el-text-color-regular); font-size: 13px; line-height: 1.65; }
h2 { margin: 0; color: var(--el-text-color-primary); font-size: 20px; }
.filters { margin: 18px 0; display: grid; grid-template-columns: minmax(250px, 1.5fr) minmax(214px, 1.4fr) repeat(3, minmax(162px, 1fr)); gap: 16px; }
.filters :deep(.el-form-item) { margin: 0; min-width: 0; }
.filters :deep(.el-range-editor) { width: 100%; min-width: 0; }
.bounds { width: 100%; gap: 6px; }
.actions { align-self: end; }
.actions .el-button { padding-inline: 12px; }
.message { margin-bottom: 16px; }
.results { min-height: 180px; }
.summary { padding: 18px; gap: 20px 32px; flex-wrap: wrap; background: var(--el-fill-color-light); border-radius: 8px; }
.summary > div > span { font-size: 13px; }
.summary strong { display: block; margin-top: 7px; font-size: 19px; font-weight: 600; }
.counts { flex-wrap: wrap; gap: 8px; margin-left: auto; }
.caption { justify-content: space-between; margin: 12px 0; }
.secondary { display: block; color: var(--el-text-color-regular); font-size: 12px; }
.capped { color: var(--el-color-warning-dark-2); font-weight: 700; }
@media (max-width: 1360px) {
  .filters { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .counts { margin-left: 0; }
}
@media (max-width: 1080px) {
  .filters { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 640px) {
  .filters { grid-template-columns: minmax(0, 1fr); gap: 10px; }
  .deductions :deep(.el-pagination) { flex-wrap: wrap; gap: 6px; }
}
</style>
