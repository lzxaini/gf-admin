import request from '@/utils/request'

// 明细、总笔数与全量汇总共用同一组筛选条件。
export function listDeductionRecords(params) {
  return request({ url: '/gf/deductionRecords/list', method: 'get', params })
}
