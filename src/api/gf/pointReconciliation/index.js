import request from '@/utils/request'

export function listPointReconciliation(params) {
  return request({ url: '/gf/pointReconciliation/list', method: 'get', params })
}
