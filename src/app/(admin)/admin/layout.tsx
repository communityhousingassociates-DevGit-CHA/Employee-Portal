import Link from 'next/link'
import Image from 'next/image'
import { redirect } from 'next/navigation'
import ResponsiveShell from '@/components/ResponsiveShell'
import { getCurrentEmployee } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import { canViewSalaries, hasPayrollAccess } from '@/lib/constants/salary-access'
import { ADMIN_ROLES } from '@/lib/constants/admin-access'
import IdleLogout from '@/components/IdleLogout'
import ThemeToggle from '@/components/ThemeToggle'
import { canAccessFunding } from '@/lib/constants/funding'

const CONSOLE_ROLES = ['admin', 'ceo', 'accounting_manager']

const navItems = [
  { href: '/admin', icon: '🛡️', label: 'Admin Overview', exact: true, roles: CONSOLE_ROLES },
  { href: '/admin/users', icon: '👥', label: 'User Management', roles: ADMIN_ROLES },
  { href: '/admin/import', icon: '📥', label: 'Data Import', roles: ADMIN_ROLES },
  { href: '/admin/grants', icon: '🏷️', label: 'Grants', roles: ADMIN_ROLES },
  { href: '/admin/funding', icon: '🤝', label: 'Executive Funding', roles: ADMIN_ROLES },
  { href: '/admin/facility-surveys', icon: '🧯', label: 'Facility Surveys', roles: ADMIN_ROLES },
  { href: '/admin/salary', icon: '💰', label: 'Salary', roles: CONSOLE_ROLES },
  { href: '/admin/tags', icon: '🏷️', label: 'Timesheet Tags', roles: CONSOLE_ROLES },
  { href: '/admin/balances', icon: '⚖️', label: 'Leave Balances', roles: CONSOLE_ROLES },
  { href: '/admin/settings', icon: '⚙️', label: 'Portal Settings', roles: CONSOLE_ROLES },
  { href: '/admin/system', icon: '📊', label: 'System', roles: CONSOLE_ROLES },
]

const ROLE_BADGE: Record<string, string> = { admin: 'ADMIN', ceo: 'CEO', accounting_manager: 'ACCOUNTING' }

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const employee = await getCurrentEmployee()
  if (!employee || !CONSOLE_ROLES.includes(employee.role)) {
    redirect('/dashboard')
  }

  const displayName = employee.name || 'Admin'
  const initials = displayName.split(' ').map((n: string) => n[0]).join('').toUpperCase().slice(0, 2)
  const visibleNavItems = navItems.filter(item => item.roles.includes(employee.role) && (item.href !== '/admin/funding' || canAccessFunding(employee)) && (item.href !== '/admin/salary' || canViewSalaries(employee)) && (item.href !== '/admin/tags' || hasPayrollAccess(employee)) && (item.href !== '/admin/balances' || hasPayrollAccess(employee)) && (item.href !== '/admin/system' || employee.is_super_admin))
  const roleBadge = ROLE_BADGE[employee.role] ?? employee.role.toUpperCase()

  // Only a superadmin can act on a pending import, so only they see the count.
  let pendingImportCount = 0
  if (employee.is_super_admin) {
    const admin = createAdminClient()
    const { count } = await admin.from('import_batches').select('id', { count: 'exact', head: true }).eq('status', 'pending')
    pendingImportCount = count ?? 0
  }

  return (
    <ResponsiveShell
      topbarLeft={
        <div className="flex items-center gap-3 min-w-0">
          <div className="bg-white keep-light rounded-lg px-2.5 py-1.5 flex items-center flex-shrink-0">
            <Image src="/cha-logo.png" alt="Community Housing Associates" width={160} height={26} className="object-contain" />
          </div>
          <span className="text-white/50 text-[12px] font-medium tracking-wide hidden sm:block">Admin Console</span>
        </div>
      }
      topbarRight={
        <div className="flex items-center gap-3 min-w-0">
          <ThemeToggle />
          <Link href="/dashboard"
            className="text-[12px] text-white/60 hover:text-white transition-colors items-center gap-1.5 hidden sm:flex flex-shrink-0">
            ← Back to Portal
          </Link>
          <div className="flex items-center gap-2 bg-white/10 rounded-full px-3 py-1 min-w-0">
            <div className="w-7 h-7 rounded-full bg-red-500 flex items-center justify-center text-[11px] font-bold flex-shrink-0">
              {initials}
            </div>
            <span className="text-[13px] truncate hidden sm:inline">{displayName}</span>
            <span className="text-[10px] bg-red-500/80 px-1.5 py-0.5 rounded-full font-semibold ml-1 flex-shrink-0">{roleBadge}</span>
          </div>
        </div>
      }
      sidebar={
        <nav className="w-[220px] bg-[#0b2b35] flex flex-col flex-shrink-0 overflow-y-auto h-full">
          <div className="p-3 pt-5">
            <p className="text-[10px] uppercase tracking-widest text-white/30 px-2 mb-2">Admin</p>
            {visibleNavItems.map(item => (
              <Link key={item.href} href={item.href}
                className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium mb-0.5 text-white/70 hover:bg-white/10 hover:text-white transition-colors">
                <span className="w-5 text-center">{item.icon}</span>
                {item.label}
                {item.href === '/admin/import' && pendingImportCount > 0 && (
                  <span className="ml-auto bg-amber-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full">
                    {pendingImportCount}
                  </span>
                )}
              </Link>
            ))}
          </div>

          <div className="mt-auto p-3 border-t border-white/10">
            <div className="px-3 py-2 text-[11px] text-white/30 leading-relaxed">
              Admin actions are logged and auditable. Changes take effect immediately.
            </div>
          </div>
        </nav>
      }
    >
      <div className="bg-[#f0f7f8] -m-4 sm:-m-6 md:-m-8 p-4 sm:p-6 md:p-8 min-h-full">
        <IdleLogout />
        {children}
      </div>
    </ResponsiveShell>
  )
}
