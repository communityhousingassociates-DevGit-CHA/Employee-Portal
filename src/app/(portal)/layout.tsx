import Sidebar from '@/components/Sidebar'
import ResponsiveShell from '@/components/ResponsiveShell'
import IssueAlertBell from '@/components/IssueAlertBell'
import NotificationBell from '@/components/NotificationBell'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getUnseenIssueCount, getOpenIssueCount } from '@/app/actions/report-issue'
import { getMyNotifications } from '@/app/actions/notifications'
import { getPendingApprovalCount } from '@/app/actions/approvals'
import Image from 'next/image'
import Link from 'next/link'
import IdleLogout from '@/components/IdleLogout'
import ThemeToggle from '@/components/ThemeToggle'
import AppSwitcher from '@/components/AppSwitcher'
import BetaFeedbackButton from '@/components/BetaFeedbackButton'
import { hasFacilitySurveyAccess, shouldPulseFacilitySurvey } from '@/lib/facility-survey'

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  let displayName = 'User'
  let initials = 'U'
  let role: 'employee' | 'accounting_manager' | 'ceo' | 'admin' = 'employee'
  let hasFacilitySurvey = false
  let pulseSurvey = false

  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (user) {
      const admin = createAdminClient()
      const { data: emp } = await admin
        .from('employees')
        .select('name, role, is_super_admin, has_facility_survey_access, facility_survey_opened_at, facility_survey_login_baseline, login_count')
        .eq('user_id', user.id)
        .single()
      displayName = emp?.name || user.email?.split('@')[0] || 'User'
      initials = displayName.split(' ').map((n: string) => n[0]).join('').toUpperCase().slice(0, 2)
      if (emp?.role) role = emp.role
      hasFacilitySurvey = hasFacilitySurveyAccess(emp)
      pulseSurvey = shouldPulseFacilitySurvey(emp)
    }
  } catch {}

  const unseenIssueCount = await getUnseenIssueCount().catch(() => 0)
  const openIssueCount = await getOpenIssueCount().catch(() => 0)
  const pendingApprovalCount = await getPendingApprovalCount().catch(() => 0)
  const notifications = await getMyNotifications().catch(() => ({ items: [], unreadCount: 0 }))

  return (
    <ResponsiveShell
      menuAttention={pulseSurvey}
      topbarLeft={
        <div className="flex items-center gap-3 min-w-0">
          <div className="bg-white keep-light rounded-lg px-2.5 py-1.5 flex items-center flex-shrink-0">
            <Image src="/cha-logo.png" alt="Community Housing Associates" width={160} height={26} className="object-contain" />
          </div>
          <AppSwitcher />
        </div>
      }
      topbarRight={
        <>
        <ThemeToggle />
        <NotificationBell items={notifications.items} unreadCount={notifications.unreadCount} />
        <IssueAlertBell initialUnseenCount={unseenIssueCount} />
        <Link href="/profile" className="flex items-center gap-2 bg-white/10 hover:bg-white/20 rounded-full px-3 py-1 transition-colors min-w-0">
          <div className="w-7 h-7 rounded-full bg-[#02ACC0] flex items-center justify-center text-[11px] font-bold flex-shrink-0">
            {initials}
          </div>
          <span className="text-[13px] truncate hidden sm:inline">{displayName}</span>
        </Link>
        </>
      }
      sidebar={<Sidebar role={role} openIssueCount={openIssueCount} pendingApprovalCount={pendingApprovalCount} hasFacilitySurvey={hasFacilitySurvey} pulseFacilitySurvey={pulseSurvey} />}
    >
      <IdleLogout />
      <BetaFeedbackButton />
      {children}
    </ResponsiveShell>
  )
}
