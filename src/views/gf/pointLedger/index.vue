<template>
  <div class="app-container ledger">
    <el-result v-if="!canList" icon="warning" title="没有查看点数余额流水的权限" />
    <template v-else>
      <div class="heading">
        <h2>点数余额流水</h2>
        <span>按入账时间从新到旧排列。历史充值时间仅精确到秒，同秒流水无法确定先后。已删除的充值记录不计入。</span>
      </div>
      <el-form :model="filters" label-position="top" class="filters" @submit.prevent="search">
        <el-form-item label="入账时间（北京时间）" class="time-range">
          <el-date-picker v-model="filters.times" type="datetimerange" value-format="YYYY-MM-DD HH:mm:ss"
            :default-time="dayBounds" :shortcuts="shortcuts" start-placeholder="开始时间" end-placeholder="结束时间"
            range-separator="至" clearable unlink-panels />
        </el-form-item>
        <el-form-item label="门店">
          <el-input v-model="filters.department" clearable maxlength="255"
            :placeholder="filters.deptField === 'deptId' ? '完整门店编号' : '门店名称'">
            <template #prepend>
              <el-select v-model="filters.deptField" aria-label="门店查询方式" style="width: 84px" @change="filters.department = ''">
                <el-option label="名称" value="deptName" /><el-option label="编号" value="deptId" />
              </el-select>
            </template>
          </el-input>
        </el-form-item>
        <el-form-item label="变动类型">
          <el-select v-model="filters.changeType" clearable placeholder="全部类型">
            <el-option v-for="(item, key) in changeTypes" :key="key" :label="item.label" :value="key" />
          </el-select>
        </el-form-item>
        <el-form-item label="来源编号">
          <el-input v-model="filters.sourceId" clearable inputmode="numeric" placeholder="充值记录编号或设备会话编号" />
        </el-form-item>
        <el-form-item label="核对结果">
          <el-select v-model="filters.checkStatus" clearable placeholder="全部结果">
            <el-option v-for="(item, key) in checks" :key="key" :label="item.label" :value="key" />
          </el-select>
        </el-form-item>
        <div class="actions">
          <el-button type="primary" icon="Search" native-type="submit">查询</el-button>
          <el-button icon="Refresh" @click="reset">重置</el-button>
        </div>
      </el-form>
      <el-alert v-if="validation" :title="validation" type="warning" :closable="false" class="message" />
      <div v-if="applied" v-loading="state.loading" class="results">
        <el-alert v-if="state.failed" type="error" title="流水加载失败" :closable="false">
          <el-button link type="primary" @click="reload">重试</el-button>
        </el-alert>
        <template v-else>
          <div v-if="summary" class="summary">
            <div class="summary-header">
              <strong>符合条件的流水共 {{ summary.total }} 笔</strong>
              <el-button link icon="Refresh" type="primary" @click="reload">刷新结果</el-button>
            </div>
            <dl class="totals">
              <div><dt>净变动（点）</dt><dd :class="changeClass(summary.netPoints)">{{ signedPoints(summary.netPoints) }}</dd></div>
              <div><dt>充值合计（点）</dt><dd>{{ formatPoints(summary.rechargePoints) }}</dd></div>
              <div><dt>设备扣点（点）</dt><dd>{{ formatPoints(summary.deductionPoints) }}</dd></div>
              <div><dt>人工扣减（点）</dt><dd>{{ formatPoints(summary.adjustmentPoints) }}</dd></div>
            </dl>
            <div class="counts">
              <el-tag type="warning">余额不足扣至 0（{{ summary.cappedCount }} 笔）</el-tag>
              <el-tag type="danger">账目不符 {{ summary.mismatchCount }} 笔</el-tag>
              <el-tag type="info">余额未记录 {{ summary.missingBalanceCount }} 笔</el-tag>
            </div>
            <div v-if="canViewReconciliation" class="reconcile hint">
              <el-button link type="primary" :disabled="state.loading" @click="viewReconciliation(applied)">自动对账</el-button>
              <span>核对{{ applied.deptId || applied.deptName ? '已查询门店' : '全部可见门店' }}{{ applied.startTime ? '在所查时段内' : '最近 7 天' }}的全部流水，忽略变动类型、来源编号和核对结果。</span>
            </div>
          </div>
          <p class="hint">净变动 = 充值合计 − 设备扣点 − 人工扣减。人工扣减来自负数充值。未记录的余额不按 0 点处理。</p>
          <el-table :data="state.rows" :row-key="entryKey" empty-text="当前条件下暂无流水">
            <el-table-column label="入账时间 / 来源编号" min-width="203">
              <template #default="{ row }">{{ row.changeTime }}<span class="secondary">{{ row.sourceId }}</span></template>
            </el-table-column>
            <el-table-column label="门店 / 编号" min-width="156">
              <template #default="{ row }">{{ row.deptName || '未记录' }}<span class="secondary">{{ row.deptId ?? '未记录' }}</span></template>
            </el-table-column>
            <el-table-column label="变动类型" width="100" align="center">
              <template #default="{ row }">
                <el-tag :type="changeTypes[row.changeType]?.type">{{ changeTypes[row.changeType]?.label || '未知' }}</el-tag>
              </template>
            </el-table-column>
            <el-table-column label="变动前余额" min-width="174" align="right">
              <template #default="{ row }">{{ recordedPoints(row.balanceBefore) }}</template>
            </el-table-column>
            <el-table-column label="本次变动" min-width="184" align="right">
              <template #default="{ row }"><strong :class="changeClass(row.changePoints)">{{ signedPoints(row.changePoints) }}</strong></template>
            </el-table-column>
            <el-table-column label="变动后余额" min-width="174" align="right">
              <template #default="{ row }">{{ recordedPoints(row.balanceAfter) }}</template>
            </el-table-column>
            <el-table-column label="核对结果" width="145" align="center">
              <template #default="{ row }">
                <el-tag :type="ledgerCheck(row).type" :effect="row.checkStatus === 'CAPPED' ? 'dark' : 'light'">
                  {{ ledgerCheck(row).label }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="操作" fixed="right" width="74" align="center">
              <template #default="{ row }">
                <el-button link type="primary" @click="showEntry(row)">核对</el-button>
              </template>
            </el-table-column>
          </el-table>
          <pagination v-if="state.total" :total="state.total" v-model:page="page" v-model:limit="limit" @pagination="reload" />
        </template>
      </div>
      <el-drawer v-model="opened" title="流水核对" size="min(580px, 100%)" append-to-body destroy-on-close>
        <LedgerDetail v-if="selected" :record="selected" />
      </el-drawer>
    </template>
  </div>
</template>

<script setup name="PointLedger">
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { dayjs } from 'element-plus'
import { checkPermi } from '@/utils/permission'
import { formatPoints } from '@/utils/billing'
import { listPointLedger } from '@/api/gf/pointLedger'
import { checks, createPageLoader, recordedPoints } from '../deductionRecords/model'
import { usePointReconciliationLink } from '../pointReconciliation/navigation'
import { buildQuery, changeClass, changeTypes, entryKey, initialFilters, ledgerCheck, ledgerRange, signedPoints } from './model'
import LedgerDetail from './LedgerDetail.vue'

const canList = checkPermi(['gf:pointLedger:list'])
const { canViewReconciliation, viewReconciliation } = usePointReconciliationLink()
const route = useRoute()
const router = useRouter()
const filters = ref(initialFilters())
const validation = ref('')
const dayBounds = [new Date(2000, 0, 1), new Date(2000, 0, 1, 23, 59, 59)]
const shortcuts = [1, 7, 30].map(days => ({
  text: days === 1 ? '今天' : `最近 ${days} 天`,
  value: () => ledgerRange(days).map(value => dayjs(value).toDate())
}))
const state = reactive({ loading: false, failed: false, rows: [], summary: null, total: 0 })
const summary = computed(() => state.summary)
const load = createPageLoader(listPointLedger, state)
const page = ref(1)
const limit = ref(20)
const opened = ref(false)
const selected = ref(null)
const applied = ref(null)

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

function reset() {
  if (Object.keys(route.query).length) return router.replace({ name: 'PointLedger' })
  filters.value = initialFilters()
  search()
}

function showEntry(row) {
  selected.value = row
  opened.value = true
}

watch(() => route.fullPath, () => {
  opened.value = false
  if (!canList || route.name !== 'PointLedger') return
  applied.value = null
  try {
    filters.value = initialFilters(route.query)
  } catch (error) {
    filters.value = initialFilters()
    validation.value = error.message
    return
  }
  search()
}, { immediate: true })
</script>

<style scoped>
.ledger { font-variant-numeric: tabular-nums; }
.heading, .summary-header, .counts, .actions { display: flex; align-items: center; }
.heading, .counts { gap: 10px; flex-wrap: wrap; }
.reconcile { display: flex; align-items: baseline; gap: 8px; margin-top: 12px; }
.heading, .hint, dt { font-size: 13px; color: var(--el-text-color-regular); line-height: 1.65; }
h2 { margin: 0; font-size: 20px; color: var(--el-text-color-primary); }
.filters { display: grid; grid-template-columns: minmax(398px, 1.6fr) minmax(242px, 1fr) minmax(198px, 1fr); gap: 16px; margin: 18px 0; }
.filters :deep(.el-form-item) { min-width: 0; margin: 0; }
.filters :deep(.el-range-editor) { width: 100%; min-width: 0; }
.actions { align-self: end; }
.message { margin-bottom: 14px; }
.results { min-height: 170px; }
.summary { padding: 18px 20px; border-radius: 8px; background: var(--el-fill-color-light); }
.summary-header { justify-content: space-between; gap: 12px; font-size: 14px; }
.totals { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; }
dd { margin: 4px 0 0; font-weight: 600; font-size: 20px; overflow-wrap: anywhere; }
.increase { color: var(--el-color-success-dark-2); }
.decrease { color: var(--el-color-danger-dark-2); }
.secondary { display: block; font-size: 12px; color: var(--el-text-color-regular); }
@media (max-width: 1150px) {
  .filters, .totals { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .time-range { grid-column: 1 / -1; }
}
@media (max-width: 640px) {
  .filters { grid-template-columns: minmax(0, 1fr); gap: 10px; }
  .summary { padding: 12px; }
  dd { font-size: 16px; }
  .ledger :deep(.el-pagination) { flex-wrap: wrap; gap: 6px; }
}
</style>
