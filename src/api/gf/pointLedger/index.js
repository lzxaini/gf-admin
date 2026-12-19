import request from '@/utils/request'

export function listPointLedger(params) {
  return request({ url: '/gf/pointLedger/list', method: 'get', params })
}
