import { redirect } from 'next/navigation'
import { getCurrentEmployee } from '@/lib/auth/session'
import { hasFacilitySurveyAccess } from '@/lib/facility-survey'
import { getMySurvey } from '@/app/actions/facility-survey'
import { createAdminClient } from '@/lib/supabase/admin'
import FacilitySurveyClient from '@/components/FacilitySurveyClient'

export const dynamic = 'force-dynamic'

export default async function FacilitySurveyPage() {
  const employee = await getCurrentEmployee()
  if (!employee) redirect('/login')
  if (!hasFacilitySurveyAccess(employee)) redirect('/dashboard')
  // First open stops the sidebar pulse for good.
  if (employee.has_facility_survey_access && !employee.facility_survey_opened_at) {
    await createAdminClient().from('employees').update({ facility_survey_opened_at: new Date().toISOString() }).eq('id', employee.id)
  }
  const { survey, photos, na, messages } = await getMySurvey()
  return <FacilitySurveyClient survey={survey} initialPhotos={photos} initialNa={na} initialMessages={messages} employeeName={employee.first_name} />
}
