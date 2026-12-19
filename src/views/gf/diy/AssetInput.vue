<template>
  <div class="asset">
    <el-input :model-value="modelValue" clearable placeholder="上传或输入 HTTPS 地址" maxlength="2048"
      @update:model-value="value => emit('update:modelValue', value.trim())" />
    <el-upload ref="uploader" :action="base + '/common/upload'" :headers="headers" :show-file-list="false" :disabled="loading"
      :accept="video ? 'video/mp4' : 'image/png,image/jpeg,image/gif'"
      :before-upload="before" :on-success="success" :on-error="failed">
      <el-button :loading="loading" icon="Upload" title="上传文件" />
    </el-upload>
  </div>
</template>

<script setup>
import { inject, onBeforeUnmount, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { getToken } from '@/utils/auth'

const props = defineProps({ modelValue: String, video: Boolean })
const emit = defineEmits(['update:modelValue'])
const loading = ref(false)
const uploader = ref(null)
const upload = inject('gfDiyUpload')
let active
const base = import.meta.env.VITE_APP_BASE_API
const headers = { Authorization: '' }

function before(file) {
  const allowed = props.video ? /\.mp4$/i : /\.(png|jpe?g|gif)$/i
  const size = props.video ? 100 : 10
  if (!allowed.test(file.name) || file.size > size * 1024 * 1024) {
    ElMessage.warning(props.video ? '请上传 100 MB 以内的 MP4' : '请上传 10 MB 以内的 PNG、JPG 或 GIF')
    return false
  }
  headers.Authorization = 'Bearer ' + getToken()
  if (!upload.begin(file.uid, cancel)) return false
  active = file.uid
  loading.value = true
}
function finish(uid) {
  if (!loading.value || uid !== active || !upload.finish(uid)) return false
  loading.value = false
  return true
}
function cancel() {
  if (finish(active)) uploader.value?.abort()
}
onBeforeUnmount(cancel)

function failed(error, file) {
  if (!finish(file.uid)) return
  ElMessage.error('上传失败，请检查文件和网络')
}
function success(response, file) {
  if (!finish(file.uid)) return
  if (response?.code !== 200 || !response.fileName) return ElMessage.error(response?.msg || '上传失败')
  const path = response.fileName.split('/').map(encodeURIComponent).join('/')
  emit('update:modelValue', path)
}
</script>

<style scoped>
.asset { display: flex; gap: 5px; width: 100%; }
.asset .el-button { padding: 8px; }
</style>
