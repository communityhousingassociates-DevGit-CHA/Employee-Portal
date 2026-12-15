import { redirect } from 'next/navigation'
import { getCurrentEmployee } from '@/lib/auth/session'
import { hasFacilitySurveyAccess } from '@/lib/facility-survey'
import { getMySurvey } from '@/app/actions/facility-survey'
import FacilitySurveyClient from '@/components/FacilitySurveyClient'

export const dynamic = 'force-dynamic'

export default async function FacilitySurveyPage() {
  const employee = await getCurrentEmployee()
  if (!employee) redirect('/login')
  if (!hasFacilitySurveyAccess(employee)) redirect('/dashboard')
  const { survey, photos } = await getMySurvey()
  return <FacilitySurveyClient survey={survey} initialPhotos={photos} employeeName={employee.first_name} />
}
