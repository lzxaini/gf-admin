import { useRouter } from 'vue-router'
import { checkPermi } from '@/utils/permission'

export function useDeductionLink() {
  const router = useRouter()
  const name = 'DeductionRecords'
  const canViewDeductions = checkPermi(['gf:deductionRecords:list']) && router.hasRoute(name)
  function viewDeductions(query) {
    if (canViewDeductions) return router.push({ name, query })
  }
  return { canViewDeductions, viewDeductions }
}
