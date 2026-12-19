import { useRouter } from 'vue-router'
import { checkPermi } from '@/utils/permission'

export function usePointLedgerLink() {
  const router = useRouter()
  const name = 'PointLedger'
  const canViewLedger = checkPermi(['gf:pointLedger:list']) && router.hasRoute(name)

  function open(query) {
    if (canViewLedger && (query.deptId || query.sourceId)) return router.push({ name, query })
  }

  return {
    canViewLedger,
    viewDepartmentLedger: deptId => open({ deptId }),
    viewPeriodLedger: (deptId, startTime, endTime) => open({ deptId, startTime, endTime }),
    viewRechargeLedger: row => open({
      sourceId: row.id,
      changeType: row.rechargeAmount < 0 ? 'ADJUSTMENT' : 'RECHARGE'
    }),
    viewDeductionLedger: sessionId => open({ sourceId: sessionId, changeType: 'DEDUCTION' })
  }
}
