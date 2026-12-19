<template>
  <div class="designer">
    <aside class="library">
      <div class="section">
        <div class="row heading">
          <b>页面</b>
          <el-button v-if="editable" type="primary" link icon="Plus" :disabled="pages.length >= 50" @click="newPage()">新增</el-button>
        </div>
        <el-select :model-value="code" :disabled="uploading" filterable @change="switchPage">
          <el-option-group v-for="(items, name) in pageGroups" :key="name" :label="name">
            <el-option v-for="item in items" :key="item.code" :label="item.name || item.code" :value="item.code">
              {{ item.name || item.code }} <small>· {{ item.components.length }} 项</small>
            </el-option>
          </el-option-group>
        </el-select>
        <div class="row options">
          <el-button :type="mode === 'page' ? 'primary' : 'default'" plain icon="Setting" @click="mode = 'page'">页面</el-button>
          <el-button :type="mode === 'tabs' ? 'primary' : 'default'" plain icon="Operation" @click="mode = 'tabs'">底栏</el-button>
        </div>
      </div>
      <div class="section">
        <div class="row heading"><b>组件库</b><small>{{ editable ? '点击或拖入' : '仅查看' }}</small></div>
        <el-input v-model="keyword" size="small" clearable prefix-icon="Search" placeholder="搜索组件" />
        <template v-for="(ids, name) in filtered" :key="name">
          <div v-if="ids.length" class="category">{{ name }}</div>
          <div class="tiles">
            <button v-for="id in ids" :key="id" :draggable="editable" :disabled="!editable" class="tile"
              @click="insert(id)" @dragstart="startDrag($event, { id })" @dragend="finishDrag">
              <el-icon :size="19"><component :is="catalog[id].icon" /></el-icon>
              {{ catalog[id].name }}
            </button>
          </div>
        </template>
      </div>
    </aside>

    <main class="stage">
      <div class="phone">
        <div class="screen" :style="{ backgroundColor: page.page.backgroundColor, ...imageStyle(page.page.backgroundImage, page.page.backgroundMode) }">
          <div v-if="!nav.hidden" class="navbar" :style="{ background: nav.bgColor, color: nav.color }" @click="mode = 'page'">
            {{ nav.title || page.name }}
          </div>
          <div ref="canvas" class="canvas" @dragover.prevent="dragOver($event, blocks.length)" @drop.prevent="drop"
            @click.self="mode = 'page'">
            <div v-for="(block, i) in blocks" :key="blockKey(block)" class="block" :data-index="i"
              :class="{ active: active === i && mode === 'block', before: gap === i }"
              :draggable="editable" @dragstart="startDrag($event, { index: i })" @dragend="finishDrag"
              @dragover.stop.prevent="dragOver($event, i, true)" @click.stop="select(i)">
              <BlockPreview :id="block.id" :p="block.property" />
              <div v-if="active === i && mode === 'block'" class="tag">{{ i + 1 }} · {{ catalog[block.id]?.name || block.id }}</div>
            </div>
            <div v-if="gap === blocks.length" class="insert-line" />
            <div v-if="!blocks.length" class="empty" @click="mode = 'page'">
              <el-icon :size="38"><Grid /></el-icon>
              <b>{{ editable ? '从左侧添加组件' : '此页暂无装修内容' }}</b>
              <p>{{ isCustom ? '请先添加内容再配置页面链接。' : '空页面发布后将保留原版界面。' }}</p>
              <el-button v-if="editable && code === 'my'" type="primary" plain @click.stop="starter">套用个人中心布局</el-button>
            </div>
          </div>
          <div v-if="showBar" class="tabbar" :style="barStyle" @click="mode = 'tabs'">
            <div v-for="(item, i) in displayedTabs" :key="i" class="tab" :style="{ color: item.key === code ? s.activeColor : s.color }">
              <img v-if="tabIcon(item)" :src="tabIcon(item)" :style="{ width: s.iconSize + 'px', height: s.iconSize + 'px' }" />
              <el-icon v-else-if="icons[item.key]" :size="s.iconSize"><component :is="icons[item.key]" /></el-icon>
              <span :style="{ fontSize: s.textSize + 'px' }">{{ item.text }}</span>
            </div>
          </div>
        </div>
      </div>
      <div class="caption">{{ page.name }} · {{ blocks.length }} 个组件 · 模拟数据</div>
    </main>

    <aside class="inspector">
      <el-form :disabled="!editable" class="inspector-form" size="small">
        <template v-if="mode === 'tabs'">
          <div class="row heading"><b>全局底栏</b>
            <el-button v-if="tabs.length" link type="danger" @click="clearBar">恢复原版</el-button>
          </div>
          <p class="note">自定义 2 至 5 项，须保留个人中心。装修页面加入底栏后显示导航，原版页面沿用已有导航能力。</p>
          <el-button v-if="!tabs.length" type="primary" plain icon="Plus" @click="setupTabs">自定义底栏</el-button>
          <template v-else>
            <div v-for="(tab, i) in tabs" :key="i" class="tab-card">
              <div class="row">
                <b>导航 {{ i + 1 }}</b>
                <div>
                  <el-button icon="Top" link title="上移" :disabled="!i" @click="moveTab(i, -1)" />
                  <el-button icon="Bottom" link title="下移" :disabled="i === tabs.length - 1" @click="moveTab(i, 1)" />
                  <el-button icon="Delete" link type="danger" title="删除" :disabled="tab.key === 'my' || tabs.length <= 2" @click="tabs.splice(i, 1)" />
                </div>
              </div>
              <el-select :model-value="tab.key" :disabled="tab.key === 'my'" @change="setTab(tab, $event)">
                <el-option v-for="item in pages" :key="item.code" :label="item.name" :value="item.code"
                  :disabled="item.code !== tab.key && tabs.some(t => t.key === item.code)" />
              </el-select>
              <FieldPanel :model="tab" :fields="tabItemFields" :pages="pages" @change="(key, value) => tab[key] = value" />
            </div>
            <el-button :disabled="tabs.length >= 5" type="primary" plain icon="Plus" @click="addTab">新增底栏项</el-button>
            <h4>底栏样式</h4>
            <FieldPanel :model="s" :fields="tabFields" :pages="pages" @change="(key, value) => s[key] = value" />
          </template>
        </template>
        <template v-else-if="selected && mode === 'block'">
          <div class="row heading">
            <b>{{ catalog[selected.id]?.name || selected.id }}</b>
            <div>
              <el-button link title="上移" icon="Top" :disabled="!active" @click="reorder(active, active - 1)" />
              <el-button link title="下移" icon="Bottom" :disabled="active === blocks.length - 1" @click="reorder(active, active + 1)" />
              <el-button link title="复制" icon="CopyDocument" @click="duplicate" />
              <el-button link title="删除" icon="Delete" type="danger" @click="remove" />
            </div>
          </div>
          <el-select :model-value="active" @change="select">
            <el-option v-for="(item, i) in blocks" :key="i" :value="i" :label="(i + 1) + ' · ' + catalog[item.id]?.name" />
          </el-select>
          <p v-if="['Popover', 'FloatingActionButton'].includes(selected.id)" class="note">浮层在画布中按顺序展示。实际悬浮位置请打开草稿预览查看。</p>
          <p v-if="selected.id === 'GfBusiness'" class="note">链接留空时打开当前页面的原版界面，自定义页默认打开原版个人中心。</p>
          <p v-if="selected.id === 'VideoPlayer'" class="note">在容器样式中设置播放高度。请在 H5 预览中检查视频播放效果。</p>
          <template v-if="catalog[selected.id]">
            <AreaPicker v-if="['MagicCube', 'HotZone'].includes(selected.id)" :key="blockKey(selected)"
              :cube="selected.id === 'MagicCube'" :model="selected.property" :disabled="!editable"
              :fields="catalog[selected.id].fields.list.fields" />
            <FieldPanel :key="blockKey(selected)" :model="selected.property" :fields="catalog[selected.id].fields"
              :pages="pages" @change="(key, value) => selected.property[key] = value" />
          </template>
        </template>
        <template v-else>
          <div class="row heading">
            <b>页面设置</b>
            <div>
              <el-button link type="primary" :disabled="pages.length >= 50" @click="newPage(page)">复制为新页</el-button>
              <el-button v-if="isCustom" link type="danger" @click="removePage">删除</el-button>
            </div>
          </div>
          <p class="note">{{ isCustom ? '自定义页' : '系统页' }} · {{ code }}</p>
          <el-input v-model="page.name" placeholder="页面名称" maxlength="60" />
          <h4>页面背景</h4>
          <FieldPanel :key="page.code" :model="page.page" :fields="pageFields" :pages="pages" @change="(key, value) => page.page[key] = value" />
          <h4>顶部导航</h4>
          <FieldPanel :model="nav" :fields="navFields" :pages="pages" @change="(key, value) => nav[key] = value" />
          <h4>组件顺序</h4>
          <p v-if="!blocks.length" class="note">左侧点击或拖动组件，即可开始装修。</p>
          <div v-for="(item, i) in blocks" :key="i" class="row layer" @click="select(i)">
            <span>{{ i + 1 }} · {{ catalog[item.id]?.name }}</span>
            <el-icon><ArrowRight /></el-icon>
          </div>
        </template>
      </el-form>
    </aside>
  </div>
</template>

<script setup>
import { ref, computed, nextTick } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { copy, createPage, systemPages } from './model'
import { catalog, groups, createBlock, navFields, pageFields, tabFields, tabItemFields } from './catalog'
import { asset, hasReference, imageStyle } from './design'
import AreaPicker from './AreaPicker.vue'
import FieldPanel from './FieldPanel.vue'
import BlockPreview from './BlockPreview.vue'

const props = defineProps({ config: Object, code: String, editable: Boolean, uploading: Boolean })
const emit = defineEmits(['update:code'])
const keyword = ref('')
const mode = ref('page')
const active = ref(-1)
const canvas = ref(null)
const pages = computed(() => props.config.pages)
const page = computed(() => pages.value.find(item => item.code === props.code) || pages.value[0])
const isCustom = computed(() => props.code.startsWith('custom_'))
const nav = computed(() => page.value.navigationBar)
const blocks = computed(() => page.value.components)
const selected = computed(() => blocks.value[active.value])
const pageGroups = computed(() => ({
  '系统页': pages.value.filter(item => !item.code.startsWith('custom_')),
  '自定义页': pages.value.filter(item => item.code.startsWith('custom_'))
}))
const filtered = computed(() => Object.fromEntries(Object.entries(groups).map(([name, ids]) =>
  [name, ids.filter(id => catalog[id].name.includes(keyword.value.trim()))])))
const keys = new WeakMap()
let nextKey = 0
function blockKey(block) {
  if (!keys.has(block)) keys.set(block, ++nextKey)
  return keys.get(block)
}

function switchPage(code) {
  if (props.uploading) return
  emit('update:code', code)
  mode.value = 'page'
  active.value = -1
  canvas.value.scrollTop = 0
}
async function newPage(source) {
  if (!props.editable || pages.value.length >= 50) return
  const reply = await ElMessageBox.prompt('页面名称', source ? '复制为自定义页' : '新建自定义页', {
    inputValue: source ? source.name.slice(0, 55) + ' 副本' : '',
    inputValidator: val => !!val?.trim() && val.length <= 60 || '请输入 1 至 60 个字符'
  }).catch(() => null)
  if (!reply) return
  const code = 'custom_' + Date.now().toString(36)
  const name = reply.value.trim()
  const next = source ? { ...copy(source), code, name } : createPage(code, name)
  pages.value.push(next)
  switchPage(code)
}
async function removePage() {
  if (!props.editable || !isCustom.value) return
  if (hasReference(props.config, props.code)) return ElMessage.warning('请先移除底栏或其他页面中指向此页面的链接')
  const confirmed = await ElMessageBox.confirm('确定删除当前页面与全部组件吗？', '删除页面', { type: 'warning' }).catch(() => false)
  if (!confirmed) return
  pages.value.splice(pages.value.indexOf(page.value), 1)
  switchPage(pages.value[0].code)
}

function select(index) {
  mode.value = 'block'
  active.value = index
  nextTick(() => canvas.value?.querySelector('[data-index="' + index + '"]')?.scrollIntoView({ block: 'nearest' }))
}
function insert(id, index = blocks.value.length, source) {
  if (!props.editable) return
  if (blocks.value.length >= 100) return ElMessage.warning('每页最多 100 个组件')
  blocks.value.splice(index, 0, source ? copy(source) : createBlock(id))
  select(index)
}
function duplicate() {
  insert(selected.value.id, active.value + 1, selected.value)
}
function starter() {
  if (!props.editable || blocks.value.length) return
  page.value.page.backgroundColor = '#f5f0fa'
  for (const id of ['GfProfile', 'GfDepartment', 'GfMenu', 'GfScan', 'GfBusiness']) {
    const block = createBlock(id)
    const radius = id === 'GfScan' ? 28 : 14
    Object.assign(block.property.style, { marginLeft: 14, marginRight: 14, marginTop: id === 'GfProfile' ? 16 : 0, marginBottom: 12, borderRadius: radius })
    for (const corner of ['TopLeft', 'TopRight', 'BottomLeft', 'BottomRight']) block.property.style['border' + corner + 'Radius'] = radius
    blocks.value.push(block)
  }
  select(0)
}
function remove() {
  if (!props.editable) return
  blocks.value.splice(active.value, 1)
  if (blocks.value.length) select(Math.min(active.value, blocks.value.length - 1))
  else mode.value = 'page'
}
function reorder(from, to) {
  if (!props.editable || from === to || to < 0 || to >= blocks.value.length) return
  const [moved] = blocks.value.splice(from, 1)
  blocks.value.splice(to, 0, moved)
  select(to)
}

// 只响应当前编辑器自己发起的拖拽，不解析站外拖入的 HTML 或文本。
let dragging
const gap = ref(-1)
function startDrag(event, source) {
  if (!props.editable) return
  dragging = source
  event.dataTransfer.effectAllowed = source.id ? 'copy' : 'move'
  event.dataTransfer.setData('text/plain', source.id || String(source.index))
}
function dragOver(event, index, block = false) {
  if (!dragging) return
  event.dataTransfer.dropEffect = dragging.id ? 'copy' : 'move'
  const bounds = event.currentTarget.getBoundingClientRect()
  gap.value = index + (block && event.clientY > bounds.top + bounds.height / 2 ? 1 : 0)
  const screen = canvas.value.getBoundingClientRect()
  if (event.clientY < screen.top + 28) canvas.value.scrollTop -= 16
  if (event.clientY > screen.bottom - 28) canvas.value.scrollTop += 16
}
function drop() {
  if (!dragging || gap.value < 0) return
  const { id, index } = dragging
  if (id) insert(id, gap.value)
  else reorder(index, index < gap.value ? gap.value - 1 : gap.value)
  finishDrag()
}
function finishDrag() {
  dragging = null
  gap.value = -1
}

const defaultTabs = [
  { key: 'device', text: '首页' }, { key: 'operation', text: '运营' }, { key: 'statistics', text: '统计' },
  { key: 'message', text: '消息' }, { key: 'my', text: '我的' }
]
const icons = { device: 'Monitor', operation: 'Grid', statistics: 'TrendCharts', message: 'ChatDotRound', my: 'User' }
const s = computed(() => tabs.value.length ? props.config.tabBar.style : {
  height: 80, textSize: 12, iconSize: 24, bgColor: '#ffffff', color: '#5f5f5f', activeColor: '#bea6d4'
})
const tabs = computed(() => props.config.tabBar.items)
const displayedTabs = computed(() => tabs.value.length ? tabs.value : defaultTabs)
const showBar = computed(() => displayedTabs.value.some(tab => tab.key === props.code))
const barStyle = computed(() => ({
  height: s.value.height + 'px',
  ...(s.value.bgType === 'img' ? imageStyle(s.value.bgImg, 'stretch') : { backgroundColor: s.value.bgColor })
}))
function tabIcon(item) {
  return asset(item.key === props.code ? item.activeIconUrl || item.iconUrl : item.iconUrl)
}
function setupTabs() {
  tabs.value.push(...defaultTabs.map(item => ({ ...item, iconUrl: '', activeIconUrl: '' })))
}
async function clearBar() {
  const ok = await ElMessageBox.confirm('恢复原版后，当前底栏项和图标将被清空。', '恢复底栏').catch(() => false)
  if (ok) tabs.value.splice(0)
}
function setTab(tab, key) {
  tab.key = key
  tab.text = (pages.value.find(p => p.code === key)?.name || systemPages[key]).slice(0, 10)
}
function addTab() {
  const candidate = pages.value.find(p => !tabs.value.some(t => t.key === p.code))
  if (!candidate) return ElMessage.warning('没有可添加的页面')
  const tab = { iconUrl: '', activeIconUrl: '' }
  setTab(tab, candidate.code)
  tabs.value.push(tab)
}
function moveTab(i, delta) {
  const [tab] = tabs.value.splice(i, 1)
  tabs.value.splice(i + delta, 0, tab)
}
</script>

<style scoped>
.designer { display: grid; grid-template-columns: minmax(218px, 19%) minmax(430px, 1fr) minmax(342px, 26%); min-width: 990px; height: calc(100vh - 94px); min-height: 500px; background: #f2f5fa; border-top: 1px solid #e7eaf1; font-size: 14px; }
.library, .inspector { overflow-y: auto; background: #fff; scrollbar-width: thin; }
.library { border-right: 1px solid #e7eaf1; }
.inspector { border-left: 1px solid #e7eaf1; padding: 18px; }
.section { padding: 16px; border-bottom: 1px solid #edf0f6; }
.row { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
.heading { font-size: 15px; color: #252f46; margin-bottom: 12px; }
.options { margin-top: 10px; }
.options .el-button { flex: 1; padding: 9px 6px; margin: 0; }
small, .note, .caption { font-size: 12px; font-weight: 400; color: #808aa0; }
.note { line-height: 1.6; }
.category { margin: 19px 0 8px; font-size: 12px; color: #66728a; }
.tiles { display: grid; grid-template-columns: 1fr 1fr; gap: 7px; }
.tile { border: 1px solid #e7ebf1; border-radius: 7px; height: 60px; background: #fbfcfe; font-size: 12px; color: #454e66; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 5px; }
.tile .el-icon { color: #587bae; }
.tile:enabled { cursor: grab; }
.tile:enabled:hover { background: #eef6ff; border-color: #92c4ff; color: #2376d7; }
.stage { min-height: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 22px 0 12px; background-image: radial-gradient(#dce3ee 0.8px, transparent 1px); background-size: 16px 16px; }
.phone { display: flex; min-height: 0; width: 389px; height: min(786px, 100%); border-radius: 29px; padding: 7px; background: #283041; box-shadow: 0 15px 38px #273a581a; }
.screen { width: 375px; display: flex; flex-direction: column; border-radius: 22px; overflow: hidden; }
.navbar { height: 52px; display: grid; place-items: center; font-size: 16px; font-weight: 600; flex-shrink: 0; cursor: pointer; }
.canvas { overflow-y: auto; flex: 1; min-height: 0; scrollbar-width: none; }
.canvas::-webkit-scrollbar { width: 0; }
.empty { color: #8390a4; display: flex; flex-direction: column; align-items: center; margin-top: 32%; }
.empty b { margin-top: 14px; font-size: 16px; color: #57637a; }
.empty p { font-size: 13px; }
.block { display: flow-root; position: relative; min-height: 10px; cursor: pointer; }
.block[draggable=true] { cursor: grab; }
.block:hover, .active { outline: 2px solid #409eff; outline-offset: -2px; }
.tag { position: absolute; right: 0; top: 0; font-size: 11px; line-height: 18px; padding: 0 6px; background: #2783e8; color: white; border-radius: 0 0 0 5px; z-index: 4; }
.before::before, .insert-line { display: block; height: 3px; background: #409eff; content: ''; }
.before::before { position: absolute; top: 0; width: 100%; z-index: 5; }
.tabbar { flex-shrink: 0; display: flex; align-items: center; padding: 4px 0; cursor: pointer; }
.tab { display: flex; flex-direction: column; align-items: center; flex: 1; gap: 2px; min-width: 0; }
.tab img { object-fit: contain; }
.tab span { white-space: nowrap; text-overflow: ellipsis; overflow: hidden; max-width: 100%; }
.caption { margin-top: 12px; }
.tab-card { border: 1px solid #e7ebf1; padding: 12px; margin-bottom: 12px; border-radius: 8px; }
.tab-card .row { margin-bottom: 10px; }
.layer { border-bottom: 1px solid #edf0f6; padding: 10px 4px; font-size: 13px; color: #61718c; cursor: pointer; }
.layer:hover { color: var(--el-color-primary); }
</style>
