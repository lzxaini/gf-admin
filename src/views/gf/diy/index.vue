<template>
  <div v-loading="busy" class="app-container">
    <el-card shadow="never">
      <template #header>
        <div class="bar">
          <div>
            <strong>移动端装修</strong>
            <div class="hint">保存只更新草稿。发布后整套模板同时生效，一个站点仅使用一套模板。</div>
          </div>
          <el-button v-if="canEdit" type="primary" icon="Plus" @click="edit()">新建模板</el-button>
        </div>
      </template>
      <div class="bar filters">
        <span v-if="published">线上模板 <el-tag type="success">{{ published.name }}</el-tag></span>
        <span v-else>当前使用原版业务页面</span>
        <div class="actions">
          <el-input v-model="keyword" clearable placeholder="查找模板" prefix-icon="Search" style="width: 220px" />
          <el-button icon="Refresh" circle title="重新加载" @click="load" />
        </div>
      </div>
      <el-table :data="filtered" row-key="id">
        <el-table-column prop="name" label="模板名称" min-width="180" show-overflow-tooltip />
        <el-table-column label="线上状态" width="185">
          <template #default="{ row }">
            <el-tag :type="row.published ? 'success' : 'info'" effect="light">{{ row.published ? '线上 v' + row.publishedVersion : '未启用' }}</el-tag>
            <el-tag v-if="row.published && row.publishedVersion !== row.version" type="warning">有新草稿</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="version" label="草稿版本" width="94" />
        <el-table-column label="更新时间" min-width="168">
          <template #default="{ row }">{{ parseTime(row.updateTime) || '—' }}</template>
        </el-table-column>
        <el-table-column label="操作" width="348" fixed="right">
          <template #default="{ row }">
            <el-button v-if="canQuery" type="primary" link @click="edit(row)">{{ canEdit ? '装修' : '查看' }}</el-button>
            <el-button v-if="canQuery" type="primary" link @click="preview(row)">预览草稿</el-button>
            <el-button v-if="canEdit && canQuery" type="primary" link @click="edit(row, true)">复制</el-button>
            <el-button v-if="canPublish" type="primary" link @click="publish(row)">{{ row.published ? '重新发布' : '发布' }}</el-button>
            <el-button v-if="canPublish && row.published" type="warning" link @click="disable(row)">停用</el-button>
            <el-button v-if="canRemove" type="danger" link :disabled="row.published" @click="remove(row)">删除</el-button>
          </template>
        </el-table-column>
        <template #empty>
          <el-empty :image-size="96" :description="keyword ? '没有匹配的模板' : '暂无模板，创建后可独立设计每个页面'" />
        </template>
      </el-table>
    </el-card>

    <el-dialog v-model="editing" title="移动端装修" append-to-body destroy-on-close :close-on-click-modal="false"
      :before-close="closeEditor" :show-close="false" fullscreen class="gf-diy-dialog">
      <template #header>
        <div class="bar">
          <div class="actions">
            <el-button text icon="ArrowLeft" :disabled="busy" @click="closeEditor">模板列表</el-button>
            <el-input v-model="draft.name" maxlength="60" :readonly="!canEdit || busy" placeholder="模板名称" style="width: 220px" />
            <span class="hint">{{ dirty ? '尚未保存' : '草稿 v' + draft.version }}</span>
            <el-button v-if="upload" type="warning" link @click="upload.cancel()">取消上传</el-button>
          </div>
          <div class="actions">
            <el-button v-if="canEdit && draft.id" :disabled="busy" text @click="saveAs">另存为</el-button>
            <el-button v-if="canEdit" :disabled="busy || !dirty" icon="FolderChecked" @click="save">保存草稿</el-button>
            <el-button v-if="canQuery" :disabled="busy" icon="View" @click="preview(draft, code)">
              {{ dirty ? '保存并预览' : '预览草稿' }}
            </el-button>
            <el-button v-if="canPublish" type="primary" :disabled="busy" icon="Promotion" @click="publish(draft)">
              {{ dirty ? '保存并发布' : '发布' }}
            </el-button>
          </div>
        </div>
      </template>
      <Designer v-if="editing" v-loading="busy" :element-loading-text="upload ? '素材上传中，请稍候' : ''"
        :inert="upload ? '' : null" :uploading="!!upload" v-model:code="code" :config="draft.config" :editable="canEdit && !busy" />
    </el-dialog>

    <el-dialog v-model="previewing" title="草稿预览" width="500px" append-to-body @closed="ticket = null">
      <template v-if="ticket">
        <div>凭证有效期 {{ ticket.expiresIn }} 秒，仅分享给参与验收的人员。</div>
        <el-form label-position="top" style="margin-top: 16px">
          <el-form-item label="GF H5 部署地址">
            <el-input v-model.trim="h5" placeholder="请输入 H5 根地址（含部署子目录）" />
            <span class="hint">可通过 VITE_APP_DIY_H5_URL 设置默认地址。</span>
          </el-form-item>
          <el-form-item label="预览链接">
            <el-input readonly type="textarea" :rows="3" :model-value="link" placeholder="请先填写有效的 H5 部署地址" />
          </el-form-item>
        </el-form>
      </template>
      <template #footer>
        <el-button :disabled="!link" @click="copyLink">复制链接</el-button>
        <a v-if="link" class="launch" :href="link" target="_blank" rel="noopener noreferrer"><el-button type="primary">打开预览</el-button></a>
      </template>
    </el-dialog>
  </div>
</template>

<script setup name="GfDiy">
import { computed, onBeforeUnmount, provide, ref, shallowRef } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { checkPermi } from '@/utils/permission'
import {
  listTemplates, getTemplate, saveTemplate, previewTemplate, publishTemplate,
  disableTemplate, deleteTemplate
} from '@/api/gf/diy'
import { createTemplate, hydrateTemplate, validateDraft, previewUrl } from './model'
import { validateContent } from './design'
import Designer from './Designer.vue'

const canEdit = checkPermi(['gf:diy:edit'])
const canQuery = checkPermi(['gf:diy:query'])
const canPublish = checkPermi(['gf:diy:publish'])
const canRemove = checkPermi(['gf:diy:remove'])
const rows = ref([])
const running = ref(false)
const upload = shallowRef(null)
const busy = computed(() => running.value || !!upload.value)
const keyword = ref('')
const published = computed(() => rows.value.find(item => item.published))
const filtered = computed(() => rows.value.filter(item => item.name.includes(keyword.value.trim())))
const editing = ref(false)
const draft = ref(createTemplate())
const baseline = ref('')
const code = ref('my')
const dirty = computed(() => editing.value && baseline.value !== JSON.stringify(draft.value))
const previewing = ref(false)
const ticket = ref(null)
const h5 = ref(import.meta.env.VITE_APP_DIY_H5_URL || '')
const link = computed(() => ticket.value ? previewUrl(h5.value, ticket.value.code, ticket.value.token) : '')

// 图片和视频共用同一编辑锁。上传期间不切换目标、保存或发布；取消后忽略旧请求的迟到回调。
provide('gfDiyUpload', {
  begin(uid, cancel) {
    if (busy.value || !editing.value || !canEdit) return false
    upload.value = { uid, cancel }
    return true
  },
  finish(uid) {
    if (!upload.value || upload.value.uid !== uid) return false
    upload.value = null
    return true
  }
})

async function run(action) {
  if (busy.value) return
  running.value = true
  try {
    await action()
  } catch (reason) {
    // 接口错误由项目的请求拦截器提示。失败时保留草稿和原版本，避免覆盖其他操作人的更改。
    if (reason !== 'cancel' && reason !== 'close') console.error('装修操作失败', reason)
  } finally {
    running.value = false
  }
}

async function refresh() {
  rows.value = (await listTemplates()).data || []
}
function load() {
  return run(refresh)
}

function edit(row, duplicate = false) {
  return run(async () => {
    const data = row ? hydrateTemplate((await getTemplate(row.id)).data) : createTemplate()
    if (duplicate) {
      delete data.version
      delete data.id
      data.name = data.name.slice(0, 55) + ' 副本'
    }
    draft.value = data
    baseline.value = data.id ? JSON.stringify(data) : ''
    code.value = data.config.pages.some(p => p.code === 'my') ? 'my' : data.config.pages[0].code
    editing.value = true
  })
}

async function closeEditor() {
  if (busy.value) return false
  if (dirty.value) {
    try {
      await ElMessageBox.confirm('草稿尚未保存，离开后将丢失本次修改。', '离开装修', {
        type: 'warning', confirmButtonText: '放弃修改', cancelButtonText: '继续编辑'
      })
    } catch {
      return false
    }
  }
  editing.value = false
  previewing.value = false
  return true
}
onBeforeRouteLeave(() => !editing.value || closeEditor())
function warnOnLeave(event) {
  if (!dirty.value && !upload.value) return
  event.preventDefault()
  event.returnValue = ''
}
window.addEventListener('beforeunload', warnOnLeave)
onBeforeUnmount(() => window.removeEventListener('beforeunload', warnOnLeave))

async function persist() {
  if (!canEdit || !dirty.value) return draft.value
  draft.value.name = draft.value.name.trim()
  const error = validateDraft(draft.value) || validateContent(draft.value.config)
  if (error) {
    ElMessage.warning(error)
    return null
  }
  const { data } = await saveTemplate(draft.value)
  draft.value = hydrateTemplate(data)
  baseline.value = JSON.stringify(draft.value)
  ElMessage.success('草稿已保存')
  await refresh()
  return draft.value
}
function save() {
  return run(persist)
}
function saveAs() {
  return run(async () => {
    const { value } = await ElMessageBox.prompt('保留原模板，将当前编辑内容保存为新草稿。', '另存为', {
      inputValue: draft.value.name.slice(0, 55) + ' 副本',
      inputValidator: value => !!value?.trim() && value.length <= 60 || '请输入 1 至 60 个字符'
    })
    const original = draft.value
    draft.value = { name: value.trim(), config: original.config }
    try {
      await persist()
    } finally {
      if (!draft.value.id) draft.value = original
    }
  })
}

function preview(row, pageCode = 'my') {
  return run(async () => {
    const saved = row === draft.value ? await persist() : row
    if (!saved) return
    const { data } = await previewTemplate(saved)
    ticket.value = { ...data, code: pageCode }
    previewing.value = true
  })
}
async function copyLink() {
  try {
    await navigator.clipboard.writeText(link.value)
    ElMessage.success('预览链接已复制')
  } catch {
    ElMessage.warning('请选中上方链接手动复制')
  }
}

function publish(row) {
  return run(async () => {
    if (row === draft.value) {
      const error = validateDraft(row) || validateContent(row.config, true)
      if (error) return ElMessage.warning(error)
    }
    const message = dirty.value ? '保存并发布当前整套草稿' : '发布整套草稿 v' + row.version
    await ElMessageBox.confirm(message + '？所有用户将看到新版本，当前线上内容会被替换。', '发布「' + row.name + '」', {
      type: 'warning', confirmButtonText: '确认发布'
    })
    const saved = row === draft.value ? await persist() : row
    if (!saved) return
    await publishTemplate(saved)
    ElMessage.success('模板已发布')
    await refresh()
  })
}

function disable(row) {
  return run(async () => {
    await ElMessageBox.confirm('停用「' + row.name + '」线上 v' + row.publishedVersion + ' 后，将恢复原版业务页面。', '停用模板', { type: 'warning' })
    try {
      await disableTemplate(row)
      ElMessage.success('已停用')
    } finally {
      await refresh()
    }
  })
}

function remove(row) {
  return run(async () => {
    await ElMessageBox.confirm('删除「' + row.name + '」草稿 v' + row.version + ' 及其全部页面？删除后无法恢复。', '删除模板', { type: 'warning' })
    try {
      await deleteTemplate(row)
      ElMessage.success('已删除')
    } finally {
      await refresh()
    }
  })
}

load()
</script>

<style scoped>
:global(.gf-diy-dialog.el-dialog) { padding: 0; }
:global(.gf-diy-dialog .el-dialog__header) { padding: 18px 22px; margin: 0; }
:global(.gf-diy-dialog .el-dialog__body) { padding: 0; overflow-x: auto; }
.bar, .actions { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; }
.bar { justify-content: space-between; }
.actions .el-button + .el-button { margin-left: 0; }
.hint, .filters { font-size: 13px; color: var(--el-text-color-secondary); }
.hint { margin-top: 6px; }
.filters { margin-bottom: 12px; }
.launch { margin-left: 12px; }
</style>
