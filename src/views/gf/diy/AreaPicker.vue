<template>
  <div class="hint">按住鼠标拖动，在{{ cube ? '四列方格' : '底图' }}上新增区域。下方可调整位置与链接。</div>
  <div v-if="cube || asset(model.imgUrl)" class="board" :class="{ cube }" @pointerdown="start"
    @pointermove="move" @pointerup="end" @pointercancel="draft = null">
    <img v-if="!cube" :src="asset(model.imgUrl)" draggable="false" @load="measure" />
    <div v-for="(item, i) in model.list" :key="i" class="area" :style="rect(item)">{{ i + 1 }}</div>
    <div v-if="draft" class="area new" :style="rect(draft)" />
  </div>
  <div v-else class="hint">请先选择底图。</div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { asset, intersect } from './design'
import { defaults } from './catalog'

const props = defineProps({ cube: Boolean, model: Object, fields: Object, disabled: Boolean })
const draft = ref(null)
const width = computed(() => props.cube ? 4 : 375)
const sourceHeight = ref(0)
const height = computed(() => props.cube ? 4 : sourceHeight.value)
let origin
function measure(event) {
  sourceHeight.value = Math.round(375 * event.target.naturalHeight / event.target.naturalWidth)
}
function rect(item) {
  return {
    left: item.left / width.value * 100 + '%', top: item.top / height.value * 100 + '%',
    width: item.width / width.value * 100 + '%', height: item.height / height.value * 100 + '%'
  }
}
function point(event) {
  const bounds = event.currentTarget.getBoundingClientRect()
  return {
    x: Math.max(0, Math.min(width.value - 1, Math.floor(width.value * (event.clientX - bounds.left) / bounds.width))),
    y: Math.max(0, Math.min(height.value - 1, Math.floor(height.value * (event.clientY - bounds.top) / bounds.height)))
  }
}
function start(event) {
  if (props.disabled || event.button !== 0 || !height.value) return
  event.currentTarget.setPointerCapture(event.pointerId)
  origin = point(event)
  draft.value = { left: origin.x, top: origin.y, width: 1, height: 1 }
}
function move(event) {
  if (!draft.value) return
  const target = point(event)
  draft.value = {
    left: Math.min(origin.x, target.x), top: Math.min(origin.y, target.y),
    width: Math.abs(origin.x - target.x) + 1, height: Math.abs(origin.y - target.y) + 1
  }
}
function end(event) {
  if (!draft.value || props.disabled) return
  move(event)
  const area = draft.value
  draft.value = null
  if (!props.cube && (area.width < 4 || area.height < 4)) return
  if (!props.model.list) props.model.list = []
  if (props.model.list.length >= 100) return ElMessage.warning('最多可添加 100 个区域')
  if (props.cube && props.model.list.some(item => intersect(item, area))) return ElMessage.warning('请在空白格绘制')
  props.model.list.push({ ...defaults(props.fields), ...area })
}
</script>

<style scoped>
.hint { font-size: 12px; color: #7d8798; margin: 10px 0; line-height: 1.6; }
.board { position: relative; overflow: hidden; cursor: crosshair; user-select: none; touch-action: none; outline: 1px solid #d3ddeb; }
.board img { display: block; width: 100%; pointer-events: none; }
.cube { aspect-ratio: 1; background-size: 25% 25%; background-image: linear-gradient(#dae1ef 1px, transparent 1px), linear-gradient(90deg, #dae1ef 1px, transparent 1px); }
.area { position: absolute; display: grid; place-items: center; border: 1px solid #4384dd; background: #b4d5ff80; color: #1d569e; font-size: 12px; }
.new { border: 1px dashed #34a567; background: #25b96b25; }
</style>
