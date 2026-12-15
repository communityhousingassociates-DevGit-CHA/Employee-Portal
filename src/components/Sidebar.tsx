'use client'

import { ACTIVITY_COOKIE } from '@/lib/constants/session'
import { useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

type Role = 'employee' | 'accounting_manager' | 'ceo' | 'admin'

const portalItems = [
  { href: '/dashboard', icon: '🏠', label: 'Dashboard' },
  { href: '/timesheet', icon: '⏱', label: 'Timesheets' },
  { href: '/request', icon: '📋', label: 'Request/Use Leave' },
  { href: '/history', icon: '🕐', label: 'My Requests' },
  { href: '/calendar', icon: '📅', label: 'Leave Calendar' },
  { href: '/expenses', icon: '🧾', label: 'Expenses' },
]

const comingSoonItems = [
  { href: '/onboarding', icon: '📋', label: 'Onboarding',  note: 'Coming Soon' },
  { href: '/documents',  icon: '📁', label: 'Documents',   note: 'Phase 2'     },
]

type AdminItem = { href: string; icon: string; label: string; badge?: number; roles: Role[] }

const adminItems: AdminItem[] = [
  { href: '/approvals',     icon: '✅', label: 'Approvals',      roles: ['accounting_manager', 'ceo', 'admin'] },
  { href: '/close-period',  icon: '🔒', label: 'Close Period',             roles: ['accounting_manager', 'ceo', 'admin'] },
  { href: '/issues',        icon: '🎫', label: 'Issue Reports',            roles: ['accounting_manager', 'ceo', 'admin'] },
  { href: '/reports',       icon: '📊', label: 'Reports',                  roles: ['accounting_manager', 'ceo', 'admin'] },
  { href: '/employees',     icon: '👥', label: 'Employees',                roles: ['ceo', 'admin'] },
  { href: '/admin',         icon: '🛡️', label: 'Admin Console',            roles: ['admin', 'ceo', 'accounting_manager'] },
]

export default function Sidebar({ role = 'employee', openIssueCount = 0, pendingApprovalCount = 0, hasFacilitySurvey = false, pulseFacilitySurvey = false }: { role?: Role; openIssueCount?: number; pendingApprovalCount?: number; hasFacilitySurvey?: boolean; pulseFacilitySurvey?: boolean }) {
  const pathname = usePathname()
  const router = useRouter()
  // Stops the pulse the moment the link is tapped (this layout is not re-rendered on in-app navigation); the page records the open for good.
  const [surveyOpened, setSurveyOpened] = useState(false)
  const pulsing = pulseFacilitySurvey && !surveyOpened

  const visibleAdminItems = adminItems
    .filter(item => item.roles.includes(role))
    .map(item => item.href === '/issues' ? { ...item, badge: openIssueCount || undefined } : item.href === '/approvals' ? { ...item, badge: pendingApprovalCount || undefined } : item)

  async function signOut() {
    await fetch('/api/demo-logout', { method: 'POST' })
    const supabase = createClient()
    await supabase.auth.signOut()
    document.cookie = `${ACTIVITY_COOKIE}=; path=/; max-age=0`
    router.push('/login')
    router.refresh()
  }

  const linkCls = (href: string) =>
    `flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium mb-0.5 transition-colors ${
      pathname === href ? 'bg-[#e0f5f8] text-[#028a9e] font-bold' : 'text-gray-700 hover:bg-[#f0f7f8]'
    }`

  return (
    <nav className="w-[220px] bg-white border-r border-[#d4eef2] flex flex-col flex-shrink-0 overflow-y-auto h-full print:hidden">
      <div className="p-3 pt-5">
        <p className="text-[10px] uppercase tracking-widest text-gray-400 px-2 mb-1.5">My Portal</p>
        {portalItems.map(item => (
          <Link key={item.href} href={item.href} className={linkCls(item.href)}>
            <span className="w-5 text-center">{item.icon}</span>
            {item.label}
          </Link>
        ))}
        {hasFacilitySurvey && (
          <Link href="/facility-survey" onClick={() => setSurveyOpened(true)} className={`${linkCls('/facility-survey')} ${pulsing ? 'survey-attention' : ''}`}>
            <span className="w-5 text-center">🧯</span>
            Safety Survey
            {pulsing && <span className="ml-auto text-[9px] font-bold bg-[#02ACC0] text-white px-1.5 py-0.5 rounded-full">NEW</span>}
          </Link>
        )}
      </div>

      {/* Desktop has Doorstep as a header tab (AppSwitcher); this link is only the phone fallback, where the header has no room. */}
      <div className="px-3 pb-1 sm:hidden">
        <p className="text-[10px] uppercase tracking-widest text-gray-400 px-2 mb-1.5">Other Apps</p>
        <a href="/api/doorstep/launch" className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium mb-0.5 text-gray-700 hover:bg-[#f0f7f8] transition-colors">
          <span className="w-5 text-center">🚪</span>
          Doorstep
          <span className="ml-auto text-[9px] font-bold bg-[#e0f5f8] text-[#028a9e] px-1.5 py-0.5 rounded-full">Demo</span>
        </a>
      </div>

      {/* Coming soon placeholders */}
      <div className="px-3 pb-1">
        {comingSoonItems.map(item => (
          <div key={item.href} className="relative group">
            <div className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium mb-0.5 text-gray-300 cursor-not-allowed select-none">
              <span className="w-5 text-center opacity-50">{item.icon}</span>
              {item.label}
              <span className="ml-auto text-[9px] font-bold bg-gray-100 text-gray-400 px-1.5 py-0.5 rounded-full">{item.note}</span>
            </div>
            <div className="absolute left-full top-1/2 -translate-y-1/2 ml-2 hidden group-hover:block z-50 pointer-events-none">
              <div className="bg-[#0b2b35] text-white text-[11px] font-medium px-2.5 py-1.5 rounded-lg whitespace-nowrap shadow-lg">
                {item.note} — not yet available
                <div className="absolute right-full top-1/2 -translate-y-1/2 border-4 border-transparent border-r-[#0b2b35]" />
              </div>
            </div>
          </div>
        ))}
      </div>

      {visibleAdminItems.length > 0 && (
        <div className="p-3">
          <p className="text-[10px] uppercase tracking-widest text-gray-400 px-2 mb-1.5">Admin</p>
          {visibleAdminItems.map(item => (
            <Link key={item.href} href={item.href} className={linkCls(item.href)}>
              <span className="w-5 text-center">{item.icon}</span>
              {item.label}
              {item.badge ? (
                <span className="ml-auto bg-[#02ACC0] text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full">
                  {item.badge}
                </span>
              ) : null}
            </Link>
          ))}
        </div>
      )}

      <div className="mt-auto border-t border-[#d4eef2] p-3">
        <Link href="/guide" className={linkCls('/guide')}>
          <span className="w-5 text-center">📘</span> How-To Guide
        </Link>
        <Link href="/report-issue" className={linkCls('/report-issue')}>
          <span className="w-5 text-center">🆘</span> Report an Issue
        </Link>
        <Link href="/profile" className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] text-gray-400 hover:bg-[#f0f7f8] w-full">
          <span className="w-5 text-center">👤</span> My Profile
        </Link>
        <button onClick={signOut} className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] text-gray-400 hover:bg-[#f0f7f8] w-full">
          <span className="w-5 text-center">🚪</span> Sign Out
        </button>
      </div>
    </nav>
  )
}
