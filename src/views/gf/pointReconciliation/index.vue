<template>
  <div class="app-container reconciliation">
    <el-result v-if="!canList" icon="warning" title="没有查看门店点数对账的权限" />
    <template v-else>
      <div class="heading">
        <h2>门店点数余额对账</h2>
        <span>按门店汇总期内流水，将当前实际余额折算至期末后核对。</span>
      </div>
      <el-form :model="filters" label-position="top" class="filters" @submit.prevent="search">
        <el-form-item label="对账时间（北京时间）" required class="time-range">
          <el-date-picker v-model="filters.times" type="datetimerange" value-format="YYYY-MM-DD HH:mm:ss"
            :default-time="dayBounds" :shortcuts="shortcuts" :clearable="false" unlink-panels
            start-placeholder="开始时间" end-placeholder="结束时间" range-separator="至" />
        </el-form-item>
        <el-form-item label="门店">
          <el-input v-model="filters.department" maxlength="255" clearable
            :placeholder="filters.deptField === 'deptId' ? '完整门店编号' : '门店名称'">
            <template #prepend>
              <el-select v-model="filters.deptField" aria-label="门店查询方式" style="width: 84px" @change="filters.department = ''">
                <el-option label="名称" value="deptName" /><el-option label="编号" value="deptId" />
              </el-select>
            </template>
          </el-input>
        </el-form-item>
        <el-form-item label="对账结果">
          <el-select v-model="filters.checkStatus" clearable placeholder="全部结果">
            <el-option v-for="(item, key) in results" :key="key" :label="item.label" :value="key" />
          </el-select>
        </el-form-item>
        <div class="actions">
          <el-button type="primary" icon="Search" native-type="submit">查询</el-button>
          <el-button icon="Refresh" @click="reset">重置</el-button>
        </div>
      </el-form>
      <el-alert v-if="validation" :title="validation" type="warning" :closable="false" class="message" />
      <div v-if="applied" v-loading="state.loading" class="report">
        <el-alert v-if="state.failed" type="error" title="门店对账加载失败" :closable="false">
          <el-button link type="primary" @click="reload">重试</el-button>
        </el-alert>
        <template v-else>
          <div class="toolbar">
            <strong>{{ applied.startTime }} 至 {{ applied.endTime }}</strong>
            <div class="actions">
              <el-button v-if="canViewDaily" type="primary" plain title="按已查询的门店和自然日查看日对账历史"
                @click="viewDaily(applied)">日对账历史</el-button>
              <el-button type="danger" plain @click="toggleMismatch">
                {{ applied.checkStatus === 'MISMATCH' ? '查看全部结果' : '只看不一致' }}
              </el-button>
              <el-button text icon="Refresh" @click="reload">刷新结果</el-button>
            </div>
          </div>
          <dl v-if="summary" class="summary">
            <div><dt>查询门店</dt><dd>{{ summary.total }} 家</dd></div>
            <div><dt>一致</dt><dd class="matched">{{ summary.matchCount }} 家</dd></div>
            <div><dt>不一致</dt><dd class="mismatch">{{ summary.mismatchCount }} 家</dd></div>
            <div><dt>数据不足</dt><dd>{{ summary.unknownCount }} 家</dd></div>
          </dl>
          <p class="hint">金额单位为点。差额 = 折算至期末 − 账面期末。缺失的余额不按 0 点处理，点击详情可查看期初依据和核对原因。</p>
          <el-table :data="state.rows" row-key="deptId" :row-class-name="rowClass" empty-text="当前条件下暂无门店对账结果">
            <el-table-column label="门店 / 编号" min-width="158" :fixed="wide ? 'left' : false">
              <template #default="{ row }">
                {{ row.deptName || '未记录' }}<span class="secondary">{{ row.deptId ?? '未记录' }}</span>
              </template>
            </el-table-column>
            <el-table-column label="对账结果" width="98" align="center">
              <template #default="{ row }">
                <el-tag :type="results[row.checkStatus]?.type || 'info'" :effect="row.checkStatus === 'MISMATCH' ? 'dark' : 'light'">
                  {{ results[row.checkStatus]?.label || '数据不足' }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column v-for="col in tableColumns" :key="col.field" :prop="col.field" align="right" :min-width="col.width">
              <template #header>
                {{ col.label }}
                <el-tooltip v-if="col.tip" :content="col.tip" placement="top">
                  <el-icon class="help"><QuestionFilled /></el-icon>
                </el-tooltip>
              </template>
              <template #default="{ row }">
                <span :class="{ mismatch: col.field === 'differencePoints' && row.checkStatus === 'MISMATCH' }">
                  {{ displayPoints(row[col.field], col.signed) }}
                </span>
              </template>
            </el-table-column>
            <el-table-column label="操作" :width="canViewLedger ? 116 : 72" fixed="right" align="center">
              <template #default="{ row }">
                <el-button link type="primary" @click="showDetail(row)">详情</el-button>
                <el-button v-if="canViewLedger && row.deptId" link type="primary" @click="openLedger(row)">流水</el-button>
              </template>
            </el-table-column>
          </el-table>
          <pagination v-if="state.total" :total="state.total" v-model:page="page" v-model:limit="limit" @pagination="reload" />
        </template>
      </div>
      <el-drawer v-model="opened" title="门店对账详情" size="min(600px, 100%)" append-to-body destroy-on-close>
        <ReconciliationDetail v-if="selected && applied" :record="selected" :period="applied"
          :can-view-ledger="canViewLedger" @ledger="openLedger(selected)" />
      </el-drawer>
    </template>
  </div>
</template>

<script setup name="PointReconciliation">
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useMediaQuery } from '@vueuse/core'
import { dayjs } from 'element-plus'
import { QuestionFilled } from '@element-plus/icons-vue'
import { listPointReconciliation } from '@/api/gf/pointReconciliation'
import { checkPermi } from '@/utils/permission'
import { createPageLoader } from '../deductionRecords/model'
import { ledgerRange } from '../pointLedger/model'
import { usePointLedgerLink } from '../pointLedger/navigation'
import { useDailyReconciliationLink } from '../dailyReconciliation/navigation'
import { buildQuery, columns, displayPoints, initialFilters, results } from './model'
import ReconciliationDetail from './ReconciliationDetail.vue'

const route = useRoute()
const router = useRouter()
const wide = useMediaQuery('(min-width: 960px)')
const canList = checkPermi(['gf:pointReconciliation:list'])
const { canViewLedger, viewPeriodLedger } = usePointLedgerLink()
const { canViewDaily, viewDaily } = useDailyReconciliationLink()
const filters = ref(initialFilters())
const applied = ref(null)
const validation = ref('')
const dayBounds = [new Date(2000, 0, 1), new Date(2000, 0, 1, 23, 59, 59)]
const shortcuts = [1, 7, 30].map(days => ({
  text: days === 1 ? '今天' : `最近 ${days} 天`,
  value: () => ledgerRange(days).map(value => dayjs(value).toDate())
}))
const page = ref(1)
const limit = ref(20)
const state = reactive({ loading: false, failed: false, rows: [], total: 0, summary: null })
const load = createPageLoader(listPointReconciliation, state)
const summary = computed(() => state.summary)
const opened = ref(false)
const selected = ref(null)
const tableColumns = computed(() => columns.map(col => {
  const longest = Math.max(0, ...state.rows.map(row => displayPoints(row[col.field], col.signed).length))
  return { ...col, width: Math.max(col.label.length * 15 + (col.tip ? 48 : 28), longest * 9 + 24) }
}))

function rowClass({ row }) {
  return row.checkStatus === 'MISMATCH' ? 'mismatch-row' : ''
}

// 翻页、刷新、详情和流水联查都使用上次已提交的查询时间。
function reload() {
  if (canList && applied.value) load({ ...applied.value, pageNum: page.value, pageSize: limit.value })
}

function search() {
  try {
    applied.value = buildQuery(filters.value)
  } catch (error) {
    validation.value = error.message
    return
  }
  validation.value = ''
  page.value = 1
  reload()
}

function toggleMismatch() {
  filters.value.checkStatus = applied.value.checkStatus === 'MISMATCH' ? '' : 'MISMATCH'
  search()
}

function reset() {
  if (Object.keys(route.query).length) return router.replace({ name: 'PointReconciliation' })
  filters.value = initialFilters()
  search()
}

function showDetail(row) {
  selected.value = row
  opened.value = true
}

function openLedger(row) {
  if (canViewLedger && row?.deptId && applied.value && !state.loading) {
    viewPeriodLedger(row.deptId, applied.value.startTime, applied.value.endTime)
  }
}

watch(() => route.fullPath, () => {
  opened.value = false
  if (!canList || route.name !== 'PointReconciliation') return
  applied.value = null
  try {
    filters.value = initialFilters(route.query)
  } catch (error) {
    // 不用默认七天悄悄替换无效的联查时段。
    filters.value = { ...initialFilters(), times: [] }
    validation.value = error.message
    return
  }
  search()
}, { immediate: true })
</script>

<style scoped>
.reconciliation { font-variant-numeric: tabular-nums; }
.heading, .toolbar, .actions { display: flex; align-items: center; }
.heading, .toolbar { gap: 10px; flex-wrap: wrap; }
.heading, .hint, dt { color: var(--el-text-color-regular); font-size: 13px; line-height: 1.65; }
h2 { margin: 0; color: var(--el-text-color-primary); font-size: 20px; }
.filters { display: grid; grid-template-columns: minmax(392px, 1.6fr) minmax(232px, 1fr) minmax(148px, .65fr) auto; gap: 16px; margin: 18px 0; }
.filters :deep(.el-form-item) { min-width: 0; margin: 0; }
.filters :deep(.el-range-editor) { width: 100%; min-width: 0; }
.actions { align-self: end; }
.message { margin-bottom: 14px; }
.report { min-height: 180px; }
.toolbar { justify-content: space-between; font-size: 14px; }
.toolbar .actions { flex-wrap: wrap; row-gap: 8px; }
.summary { padding: 18px 20px; border-radius: 8px; background: var(--el-fill-color-light); display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; }
dd { margin: 4px 0 0; font-size: 20px; font-weight: 600; }
.mismatch { color: var(--el-color-danger-dark-2); font-weight: 700; }
.matched { color: var(--el-color-success-dark-2); }
.report :deep(.mismatch-row) { --el-table-tr-bg-color: var(--el-color-danger-light-9); }
.secondary { display: block; font-size: 12px; color: var(--el-text-color-regular); }
.help { vertical-align: middle; cursor: help; }
@media (max-width: 1270px) {
  .filters { grid-template-columns: minmax(390px, 1.6fr) minmax(226px, 1fr); }
}
@media (max-width: 960px) {
  .filters { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .time-range { grid-column: 1 / -1; }
}
@media (max-width: 640px) {
  .filters { grid-template-columns: minmax(0, 1fr); gap: 10px; }
  .summary { grid-template-columns: repeat(2, 1fr); }
  .report :deep(.el-pagination) { flex-wrap: wrap; gap: 6px; }
}
</style>
