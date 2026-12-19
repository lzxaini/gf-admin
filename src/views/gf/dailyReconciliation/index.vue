<template>
  <div class="app-container daily">
    <el-result v-if="!canList" icon="warning" title="没有查看日对账历史的权限" />
    <template v-else>
      <div class="heading">
        <h2>门店日对账历史</h2>
        <span>每天北京时间 00:10 自动对账前一天。查询只读取已保存的结果，不重新计算。</span>
      </div>
      <el-form :model="filters" label-position="top" class="filters" @submit.prevent="search">
        <el-form-item label="业务日期（北京时间）">
          <el-date-picker v-model="filters.dates" type="daterange" value-format="YYYY-MM-DD" range-separator="至"
            :shortcuts="shortcuts" start-placeholder="开始日期" end-placeholder="结束日期" :clearable="false" unlink-panels />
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
        <el-form-item label="原对账结论">
          <el-select v-model="filters.checkStatus" clearable placeholder="全部结论">
            <el-option v-for="(item, key) in results" :key="key" :label="item.label" :value="key" />
          </el-select>
        </el-form-item>
        <el-form-item label="处理状态">
          <el-select v-model="filters.handleStatus" clearable placeholder="全部状态">
            <el-option v-for="(item, key) in statuses" :key="key" :label="item.label" :value="key" />
          </el-select>
        </el-form-item>
        <div class="actions">
          <el-button type="primary" icon="Search" native-type="submit">查询</el-button>
          <el-button icon="Refresh" @click="reset">重置</el-button>
        </div>
      </el-form>
      <el-alert v-if="validation" :title="validation" type="warning" :closable="false" class="message" />
      <div v-if="applied" v-loading="state.loading" class="report">
        <el-alert v-if="state.failed" type="error" title="读取日对账历史失败" :closable="false">
          <el-button link type="primary" @click="reload">重试</el-button>
        </el-alert>
        <template v-else>
          <div class="toolbar">
            <strong>{{ applied.startDate }} 至 {{ applied.endDate }}</strong>
            <div class="actions">
              <el-button type="warning" plain @click="togglePending">
                {{ applied.handleStatus === 'OPEN' ? '全部处理状态' : '只看待处理' }}
              </el-button>
              <el-button text icon="Refresh" @click="reload">刷新结果</el-button>
            </div>
          </div>
          <dl v-if="summary" class="summary">
            <div><dt>日对账记录</dt><dd>{{ summary.total }}</dd></div>
            <div><dt>一致</dt><dd>{{ summary.matchCount }}</dd></div>
            <div><dt>不一致</dt><dd class="mismatch">{{ summary.mismatchCount }}</dd></div>
            <div><dt>数据不足</dt><dd>{{ summary.unknownCount }}</dd></div>
            <div><dt>待处理</dt><dd class="pending">{{ summary.openCount }}</dd></div>
            <div><dt>处理中</dt><dd>{{ summary.processingCount }}</dd></div>
            <div><dt>已处理</dt><dd>{{ summary.resolvedCount }}</dd></div>
          </dl>
          <p>金额单位为点。差额 = 折算至期末 − 账面期末。实际余额取自生成时，处理异常不会改变原对账结论。</p>
          <el-table :data="state.rows" row-key="id" empty-text="当前条件下没有已保存的日对账记录">
            <el-table-column label="业务日 / 生成时间" min-width="186">
              <template #default="{ row }">{{ row.businessDate }}<span class="secondary">{{ row.generatedAt }}</span></template>
            </el-table-column>
            <el-table-column label="门店 / 编号" min-width="148">
              <template #default="{ row }">{{ row.deptName || '未记录' }}<span class="secondary">{{ row.deptId }}</span></template>
            </el-table-column>
            <el-table-column label="原对账结论" width="108" align="center">
              <template #default="{ row }">
                <el-tag :type="results[row.checkStatus]?.type || 'info'" :effect="row.checkStatus === 'MISMATCH' ? 'dark' : 'light'">
                  {{ results[row.checkStatus]?.label || '数据不足' }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="处理状态" width="106" align="center">
              <template #default="{ row }">
                <el-tag :type="statuses[row.handleStatus]?.type || 'info'">{{ statuses[row.handleStatus]?.label || '未记录' }}</el-tag>
              </template>
            </el-table-column>
            <el-table-column v-for="col in amounts" :key="col.field" :label="col.label" :min-width="col.width" align="right">
              <template #default="{ row }">
                <span :class="{ mismatch: col.field === 'differencePoints' && row.checkStatus === 'MISMATCH' }">
                  {{ displayPoints(row[col.field], col.signed) }}
                </span>
              </template>
            </el-table-column>
            <el-table-column label="操作" :width="canHandle ? 122 : 82" fixed="right" align="center">
              <template #default="{ row }">
                <el-button link type="primary" @click="showDetail(row, row.checkStatus === 'MATCH' ? 'statement' : 'issues')">详情</el-button>
                <el-button v-if="actionOptions(row, canHandle).length" link type="primary" @click="showDetail(row, 'history')">
                  {{ row.handleStatus === 'RESOLVED' ? '重开' : row.handleStatus === 'PROCESSING' ? '跟进' : '处理' }}
                </el-button>
              </template>
            </el-table-column>
          </el-table>
          <pagination v-if="state.total" :total="state.total" v-model:page="page" v-model:limit="limit" @pagination="reload" />
        </template>
      </div>

      <el-drawer v-model="opened" title="日对账详情" size="min(660px, 100%)" append-to-body destroy-on-close
        :show-close="!saving" :close-on-click-modal="!saving" :close-on-press-escape="!saving">
        <DailyDetail v-if="opened && selected" :key="selected.id" :record-id="selected.id" :initial-tab="initialTab"
          :can-handle="canHandle" :can-view-ledger="canViewLedger" @saving="saving = $event"
          @ledger="openLedger" @refresh="refreshAfterSave" />
      </el-drawer>
    </template>
  </div>
</template>

<script setup name="DailyReconciliation">
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { dayjs } from 'element-plus'
import { checkPermi } from '@/utils/permission'
import { listDailyReconciliation } from '@/api/gf/dailyReconciliation'
import { createPageLoader } from '../deductionRecords/model'
import { usePointLedgerLink } from '../pointLedger/navigation'
import { columns, displayPoints, results } from '../pointReconciliation/model'
import { actionOptions, buildQuery, businessDates, businessPeriod, initialFilters, statuses } from './model'
import DailyDetail from './DailyDetail.vue'

const canList = checkPermi(['gf:dailyReconciliation:list'])
const canHandle = canList && checkPermi(['gf:dailyReconciliation:handle'])
const { canViewLedger, viewPeriodLedger } = usePointLedgerLink()
const route = useRoute()
const router = useRouter()
const filters = ref(initialFilters())
const applied = ref(null)
const validation = ref('')
const shortcuts = [1, 7, 30].map(days => ({
  text: days === 1 ? '昨天' : `截至昨天近 ${days} 天`,
  value: () => businessDates(days).map(value => dayjs(value).toDate())
}))
const state = reactive({ loading: false, failed: false, rows: [], total: 0, summary: null })
const load = createPageLoader(listDailyReconciliation, state)
const summary = computed(() => state.summary)
const page = ref(1)
const limit = ref(20)
const opened = ref(false)
const selected = ref(null)
const initialTab = ref('')
const saving = ref(false)

const amounts = computed(() => columns.map(col => {
  const label = col.field === 'actualBalance' ? '生成时实际余额' : col.label
  const longest = Math.max(0, ...state.rows.map(row => displayPoints(row[col.field], col.signed).length))
  return { ...col, label, width: Math.max(label.length * 15 + 28, longest * 9 + 24) }
}))

function reload() {
  if (canList && applied.value) return load({ ...applied.value, pageNum: page.value, pageSize: limit.value })
}

async function refreshAfterSave() {
  // 处理后当前记录可能不再满足筛选条件。仅在末页已空时回到有效页。
  await reload()
  const lastPage = Math.max(1, Math.ceil(state.total / limit.value))
  if (!state.loading && !state.failed && page.value > lastPage) {
    page.value = lastPage
    reload()
  }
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

function togglePending() {
  filters.value.handleStatus = applied.value.handleStatus === 'OPEN' ? '' : 'OPEN'
  if (filters.value.handleStatus === 'OPEN' && filters.value.checkStatus === 'MATCH') filters.value.checkStatus = ''
  search()
}

function reset() {
  if (Object.keys(route.query).length) return router.replace({ name: 'DailyReconciliation' })
  filters.value = initialFilters()
  search()
}

function showDetail(row, tab) {
  if (!canList || saving.value) return
  selected.value = row
  initialTab.value = tab
  opened.value = true
}

function openLedger(record) {
  if (canViewLedger && record.deptId && !saving.value) viewPeriodLedger(record.deptId, ...businessPeriod(record.businessDate))
}

watch(() => route.fullPath, () => {
  opened.value = false
  saving.value = false
  if (!canList || route.name !== 'DailyReconciliation') return
  applied.value = null
  try {
    filters.value = initialFilters(route.query)
  } catch (error) {
    filters.value = { ...initialFilters(), dates: [] }
    validation.value = error.message
    return
  }
  search()
}, { immediate: true })
</script>

<style scoped>
.daily { font-variant-numeric: tabular-nums; }
.heading, .toolbar, .actions { display: flex; align-items: center; }
.heading, .toolbar { gap: 10px; flex-wrap: wrap; }
.heading, p, dt { color: var(--el-text-color-regular); font-size: 13px; line-height: 1.65; }
h2 { margin: 0; color: var(--el-text-color-primary); font-size: 20px; }
.filters { display: grid; grid-template-columns: minmax(260px, 1.5fr) minmax(218px, 1.4fr) repeat(2, minmax(140px, 1fr)) auto; gap: 16px; margin: 18px 0; }
.filters :deep(.el-form-item) { min-width: 0; margin: 0; }
.filters :deep(.el-range-editor) { width: 100%; min-width: 0; }
.actions { align-self: end; }
.message { margin-bottom: 14px; }
.report { min-height: 180px; }
.toolbar { justify-content: space-between; font-size: 14px; }
.summary { padding: 16px 20px; border-radius: 8px; background: var(--el-fill-color-light); display: grid; grid-template-columns: repeat(7, 1fr); gap: 12px; }
dd { margin: 4px 0 0; font-size: 20px; font-weight: 600; }
.mismatch { color: var(--el-color-danger-dark-2); font-weight: 700; }
.pending { color: var(--el-color-warning-dark-2); }
.secondary { display: block; color: var(--el-text-color-regular); font-size: 12px; }
@media (max-width: 1310px) {
  .filters { grid-template-columns: minmax(264px, 1.3fr) minmax(224px, 1fr) minmax(160px, 1fr); }
}
@media (max-width: 1000px) {
  .filters { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .summary { grid-template-columns: repeat(4, 1fr); }
}
@media (max-width: 640px) {
  .filters { grid-template-columns: minmax(0, 1fr); gap: 10px; }
  .summary { grid-template-columns: repeat(3, 1fr); }
  .report :deep(.el-pagination) { flex-wrap: wrap; gap: 6px; }
}
</style>
