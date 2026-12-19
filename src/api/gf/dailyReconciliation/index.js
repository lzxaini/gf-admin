import request from '@/utils/request'

export function listDailyReconciliation(params) {
  return request({ url: '/gf/dailyReconciliation/list', method: 'get', params })
}

export function getDailyReconciliation(id) {
  return request({ url: '/gf/dailyReconciliation/' + encodeURIComponent(id), method: 'get' })
}

export function handleDailyReconciliation(id, data) {
  return request({ url: '/gf/dailyReconciliation/' + encodeURIComponent(id) + '/handle', method: 'post', data })
}
