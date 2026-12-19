import request from '@/utils/request'

const base = '/gf/diy'

export function listTemplates() {
  return request({ url: base + '/list', method: 'get' })
}

export function getTemplate(id) {
  return request({ url: base + '/' + id, method: 'get' })
}

export function saveTemplate({ id, name, config, version }) {
  return request({ url: base + '/save', method: 'post', data: { id, name, config, version } })
}

export function previewTemplate({ id, version }) {
  return request({ url: base + '/preview/' + id, method: 'post', params: { version } })
}

export function publishTemplate({ id, version }) {
  return request({ url: base + '/publish/' + id, method: 'put', params: { version } })
}

export function disableTemplate({ id, publishedVersion }) {
  return request({ url: base + '/disable/' + id, method: 'put', params: { version: publishedVersion } })
}

export function deleteTemplate({ id, version }) {
  return request({ url: base + '/' + id, method: 'delete', params: { version } })
}
