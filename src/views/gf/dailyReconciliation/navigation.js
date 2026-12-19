import { useRouter } from 'vue-router'
import { checkPermi } from '@/utils/permission'
import { historyQuery } from './model'

export function useDailyReconciliationLink() {
  const router = useRouter()
  const name = 'DailyReconciliation'
  const canViewDaily = checkPermi(['gf:dailyReconciliation:list']) && router.hasRoute(name)

  function viewDaily(applied) {
    if (!canViewDaily) return
    return router.push({ name, query: historyQuery(applied) })
  }

  return { canViewDaily, viewDaily }
}
