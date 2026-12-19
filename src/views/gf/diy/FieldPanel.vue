<template>
  <div class="panel">
    <template v-for="(field, key) in fields" :key="key">
      <template v-if="visible(key)">
        <details v-if="field.kind === 'group'" class="nested">
          <summary>{{ field.label }}</summary>
          <FieldPanel :model="model[key] || {}" :fields="field.fields" :pages="pages"
            @change="(child, value) => update(key, { ...model[key], [child]: value })" />
        </details>
        <div v-else-if="field.kind === 'list'" class="collection">
          <div class="row">
            <b>{{ field.label }} ({{ model[key]?.length || 0 }})</b>
            <el-button type="primary" link icon="Plus" :disabled="model[key]?.length >= 100"
              @click="update(key, [...(model[key] || []), defaults(field.fields)])">添加</el-button>
          </div>
          <details v-for="(entry, i) in model[key]" :key="i" class="nested" :open="i === 0">
            <summary>
              <span>{{ i + 1 }} · {{ entry.title || entry.text || entry.name || field.label }}</span>
              <span class="tools" @click.prevent.stop>
                <el-button link icon="Top" title="上移" :disabled="!i" @click="move(key, i, -1)" />
                <el-button link icon="Bottom" title="下移" :disabled="i === model[key].length - 1" @click="move(key, i, 1)" />
                <el-button link icon="CopyDocument" title="复制" :disabled="model[key].length >= 100" @click="duplicate(key, i)" />
                <el-button link type="danger" icon="Delete" title="删除" @click="move(key, i, 0)" />
              </span>
            </summary>
            <FieldPanel :model="entry" :fields="field.fields" :pages="pages" @change="(child, value) => entry[child] = value" />
          </details>
        </div>
        <div v-else class="row">
          <label>{{ field.label }}</label>
          <el-switch v-if="field.kind === 'flag'" :model-value="!!model[key]" @change="update(key, $event)" />
          <el-select v-else-if="field.kind === 'choice'" :model-value="model[key]" @change="update(key, $event)">
            <el-option v-for="(label, value) in field.options" :key="value" :label="label" :value="value" />
          </el-select>
          <el-input-number v-else-if="field.kind === 'number'" :model-value="model[key]" :min="field.min" :max="field.max"
            :precision="0" controls-position="right" @change="update(key, $event ?? field.value)" />
          <div v-else-if="field.kind === 'color'" class="colors">
            <el-color-picker :model-value="model[key]" show-alpha :predefine="colors" @change="update(key, $event || 'transparent')" />
            <el-input :model-value="model[key]" @update:model-value="update(key, $event)" />
          </div>
          <AssetInput v-else-if="field.kind === 'image' || field.kind === 'video'" :model-value="model[key]" :video="field.kind === 'video'"
            @update:model-value="update(key, $event)" />
          <div v-else-if="field.kind === 'url'" class="links">
            <el-select :model-value="model[key] || ''" filterable clearable placeholder="选择链接" @change="update(key, $event || '')">
              <el-option-group v-for="(options, category) in (key === 'logoutRedirectUrl' ? pageLinks : links)" :key="category" :label="category">
                <el-option v-for="(label, link) in options" :key="link" :label="label" :value="link" />
              </el-option-group>
            </el-select>
            <el-input v-if="key !== 'logoutRedirectUrl'" :model-value="model[key]" clearable placeholder="或填写 HTTPS 外链" maxlength="2048" @update:model-value="update(key, $event.trim())" />
          </div>
          <el-select v-else-if="field.kind === 'keywords'" :model-value="model[key] || []" multiple filterable allow-create
            default-first-option :multiple-limit="100" placeholder="输入后按回车" @change="update(key, $event)" />
          <el-input v-else :model-value="model[key]" :type="field.kind === 'textarea' ? 'textarea' : 'text'"
            :autosize="{ minRows: 4, maxRows: 14 }" @update:model-value="update(key, $event)" />
        </div>
      </template>
    </template>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { defaults, linkGroups } from './catalog'
import { copy } from './model'
import AssetInput from './AssetInput.vue'

const props = defineProps({ fields: Object, model: Object, pages: Array })
const emit = defineEmits(['change'])
const colors = ['#ffffff', '#f5f6fa', '#8361b0', '#437bea', '#19a476', '#f5a623', '#e85454', '#242734']
const links = computed(() => linkGroups(props.pages))
const pageLinks = computed(() => ({ '装修页面': links.value['装修页面'] }))

function visible(key) {
  const m = props.model
  if (key === 'bgImg') return m.bgType === 'img'
  if (key === 'bgColor' && m.bgType === 'img') return false
  if (key.startsWith('shadow')) return !!m.showShadow
  if (key === 'videoUrl' && m.type) return m.type === 'video'
  if (key === 'url' && m.actionType) return m.actionType === 'link'
  if (['logoutRedirectUrl', 'confirmEnabled', 'confirmText'].includes(key)) return m.actionType === 'logout'
  if (key === 'loginOnly') return m.actionType !== 'login'
  return true
}
function update(key, value) {
  emit('change', key, value)
  if (key === 'actionType') {
    emit('change', 'loginOnly', value === 'logout')
    if (value !== 'link') emit('change', 'url', '')
  }
  if (!props.fields.margin) return
  if (key === 'margin' || key === 'padding') {
    for (const side of ['Top', 'Right', 'Bottom', 'Left']) emit('change', key + side, value)
  }
  if (key === 'borderRadius') {
    for (const corner of ['TopLeft', 'TopRight', 'BottomLeft', 'BottomRight']) emit('change', 'border' + corner + 'Radius', value)
  }
}
function move(key, index, offset) {
  const items = props.model[key].slice()
  const [item] = items.splice(index, 1)
  if (offset) items.splice(index + offset, 0, item)
  update(key, items)
}
function duplicate(key, index) {
  const items = props.model[key].slice()
  items.splice(index + 1, 0, copy(items[index]))
  update(key, items)
}
</script>

<style scoped>
.panel { min-width: 0; }
.row { display: flex; align-items: center; justify-content: space-between; gap: 6px; margin: 11px 0; font-size: 13px; }
.row label { min-width: 78px; max-width: 86px; flex-shrink: 0; color: #60677a; line-height: 18px; font-weight: 400; }
.row > :deep(.el-input-number) { flex: 1; }
.links { min-width: 0; width: 100%; display: grid; gap: 5px; }
.colors { display: flex; gap: 6px; min-width: 0; width: 100%; }
.nested { margin: 9px 0; padding: 0 10px; border: 1px solid #e3e8f0; border-radius: 7px; background: white; }
.nested summary { padding: 11px 0; color: #414c61; cursor: pointer; font-size: 13px; font-weight: 500; }
.nested summary span:first-child { display: inline-block; max-width: calc(100% - 116px); text-overflow: ellipsis; white-space: nowrap; overflow: hidden; vertical-align: middle; }
.tools { float: right; }
.tools .el-button { padding: 3px; margin: 0; }
</style>
