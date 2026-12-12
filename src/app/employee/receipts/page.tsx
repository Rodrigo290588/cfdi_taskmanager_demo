import { ProtectedRoute } from '@/components/protected-route'
import { EmployeeReceiptsPortal } from '@/components/employee/employee-receipts-portal'

export default function EmployeeReceiptsPage() {
  return (
    <ProtectedRoute>
      <EmployeeReceiptsPortal />
    </ProtectedRoute>
  )
}
