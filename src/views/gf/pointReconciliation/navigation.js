import { useRouter } from 'vue-router'
import { checkPermi } from '@/utils/permission'
import { reconciliationQuery } from '../pointLedger/model'

export function usePointReconciliationLink() {
  const router = useRouter()
  const name = 'PointReconciliation'
  const canViewReconciliation = checkPermi(['gf:pointReconciliation:list']) && router.hasRoute(name)

  function viewReconciliation(applied) {
    if (canViewReconciliation) return router.push({ name, query: reconciliationQuery(applied) })
  }

  return { canViewReconciliation, viewReconciliation }
}
