import { Resend } from 'resend'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { NotificationKind, Role } from '@/types'
import { NOTIFICATION_TEST_MODE, APPROVER_ALERT_COPY_TO, FINAL_APPROVER_ROLES } from '@/lib/constants/approvals'
import { todayET } from '@/lib/pay-periods'
import { PORTAL_REPLY_TO, SUPPORT_EMAIL } from '@/lib/constants/email'

const FROM = 'CHA Employee Portal <portal@communityhousingassociates.org>'

export type Recipient = { id: string; email: string; name: string; role?: Role }

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function siteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL || 'https://portal.communityhousingassociates.org').replace(/\/$/, '')
}

const ACCENT: Record<NotificationKind, string> = {
  approval_needed: '#02ACC0',
  approved: '#059669',
  denied: '#dc2626',
  returned: '#d97706',
  cancelled: '#6b7280',
  on_behalf: '#d97706',
  submitted: '#02ACC0',
  message: '#02ACC0',
}

function renderEmail(recipient: Pick<Recipient, 'name'>, n: { kind: NotificationKind; title: string; body: string; link: string; cta: string; testNote?: string; copyNote?: string }) {
  const firstName = escapeHtml(recipient.name.split(' ')[0] || 'there')
  return `
    <div style="font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;max-width:560px;margin:0 auto">
      <div style="background:#0b2b35;padding:16px 20px;border-radius:12px 12px 0 0">
        <span style="color:#fff;font-size:15px;font-weight:700">CHA Employee Portal</span>
      </div>
      <div style="border:1px solid #d4eef2;border-top:none;border-radius:0 0 12px 12px;padding:20px;color:#0b2b35">
        ${n.copyNote ? `<div style="background:#eff6ff;border:1px solid #bfdbfe;border-radius:8px;padding:8px 12px;font-size:12px;color:#1e40af;margin:0 0 14px"><strong>COPY</strong> — ${escapeHtml(n.copyNote)}</div>` : ''}
        ${n.testNote ? `<div style="background:#fffbeb;border:1px solid #fde68a;border-radius:8px;padding:8px 12px;font-size:12px;color:#92400e;margin:0 0 14px"><strong>TEST MODE</strong> — ${escapeHtml(n.testNote)}</div>` : ''}
        <p style="font-size:14px;margin:0 0 12px">Hi ${firstName},</p>
        <p style="font-size:16px;font-weight:700;margin:0 0 8px;color:${ACCENT[n.kind]}">${escapeHtml(n.title)}</p>
        <div style="background:#f9fefe;border:1px solid #f0f7f8;border-radius:8px;padding:12px 14px;font-size:13px;white-space:pre-wrap">${escapeHtml(n.body)}</div>
        <p style="margin:20px 0 0"><a href="${siteUrl()}${n.link}" style="background:#02ACC0;color:#fff;text-decoration:none;font-size:13px;font-weight:600;padding:9px 18px;border-radius:8px;display:inline-block">${escapeHtml(n.cta)}</a></p>
        <p style="font-size:11px;color:#9ca3af;margin-top:20px">You're receiving this because of activity on your Community Housing Associates employee portal account.</p>
        <p style="font-size:11px;color:#9ca3af;margin:8px 0 0">This email address is send-only and does not receive incoming messages. If you need help, email <a href="mailto:${SUPPORT_EMAIL}" style="color:#9ca3af">${SUPPORT_EMAIL}</a> or <a href="${siteUrl()}/report-issue" style="color:#9ca3af">submit a ticket</a> in the portal.</p>
      </div>
    </div>`
}

export type EmailLogEntry = { source: 'notification' | 'issue_report'; kind?: string; recipient_email: string; subject: string; status: 'sent' | 'failed' | 'skipped'; resend_id?: string | null; error?: string | null }

/** Records the outcome of an email send in `email_log`. Never throws — logging must not break the action that sent the email. */
export async function logEmails(admin: SupabaseClient, entries: EmailLogEntry[]) {
  if (entries.length === 0) return
  try {
    const { error } = await admin.from('email_log').insert(entries.map(e => ({ ...e, kind: e.kind ?? null, resend_id: e.resend_id ?? null, error: e.error ?? null })))
    if (error) console.error('logEmails: could not save email log', error.message)
  } catch (e) {
    console.error('logEmails: could not save email log', e)
  }
}

/**
 * Notifies each recipient in-portal (a `notifications` row, shown in the topbar
 * bell) and by email. Best-effort by design: the request/expense/timesheet the
 * caller just saved is the source of truth, so a delivery failure here is
 * logged and swallowed — it must never make the underlying action look failed.
 */
export async function notify(
  admin: SupabaseClient,
  recipients: Recipient[],
  n: { kind: NotificationKind; title: string; body: string; link: string; cta?: string },
  // Where emails actually go, when that differs from who gets the in-portal notice (test mode).
  email?: { to: Pick<Recipient, 'email' | 'name'>[]; testNote?: string },
  // Extra addresses that get a record-keeping copy of this email (live approver alerts only — see APPROVER_ALERT_COPY_TO).
  opts?: { copyTo?: string[] },
) {
  if (recipients.length === 0) return
  const cta = n.cta ?? 'Open in Portal'

  try {
    const { error } = await admin.from('notifications').insert(
      recipients.map(r => ({ employee_id: r.id, kind: n.kind, title: n.title, body: n.body, link: n.link })),
    )
    if (error) console.error('notify: failed to save in-portal notification', error.message)
  } catch (e) {
    console.error('notify: failed to save in-portal notification', e)
  }

  if (!process.env.RESEND_API_KEY) {
    console.error('notify: RESEND_API_KEY not set — skipping email')
    await logEmails(admin, recipients.map(r => ({ source: 'notification', kind: n.kind, recipient_email: r.email, subject: `[CHA Portal] ${n.title}`, status: 'skipped', error: 'RESEND_API_KEY not set' })))
    return
  }
  const emailTo = email?.to ?? recipients.filter(r => !(NOTIFICATION_TEST_MODE.enabled && r.role && NOTIFICATION_TEST_MODE.neverEmailRoles.includes(r.role)))
  if (emailTo.length === 0) return
  const resend = new Resend(process.env.RESEND_API_KEY)
  const subject = `${email?.testNote ? '[TEST] ' : ''}[CHA Portal] ${n.title}`
  const results = await Promise.allSettled(
    emailTo.map(r =>
      resend.emails.send({
        from: FROM,
        replyTo: PORTAL_REPLY_TO,
        to: r.email,
        subject,
        html: renderEmail(r, { kind: n.kind, title: n.title, body: n.body, link: n.link, cta, testNote: email?.testNote }),
      }),
    ),
  )
  // Record-keeping copy of live approver alerts (see APPROVER_ALERT_COPY_TO). A failure here never affects the real alerts.
  const copyTo = (opts?.copyTo ?? []).filter(addr => !emailTo.some(r => r.email.toLowerCase() === addr.toLowerCase()))
  const copyNote = `A copy of the alert sent to ${emailTo.map(r => r.name).join(' and ') || 'the approvers'}.`
  const copyResults = await Promise.allSettled(
    copyTo.map(addr => resend.emails.send({ from: FROM, replyTo: PORTAL_REPLY_TO, to: addr, subject, html: renderEmail({ name: 'CHA team' }, { kind: n.kind, title: n.title, body: n.body, link: n.link, cta, copyNote }) })),
  )

  const log: EmailLogEntry[] = []
  copyResults.forEach((res, i) => {
    const base = { source: 'notification' as const, kind: n.kind, recipient_email: copyTo[i], subject: `${subject} (copy)` }
    if (res.status === 'rejected') log.push({ ...base, status: 'failed', error: String(res.reason instanceof Error ? res.reason.message : res.reason) })
    else if (res.value.error) log.push({ ...base, status: 'failed', error: res.value.error.message })
    else log.push({ ...base, status: 'sent', resend_id: res.value.data?.id ?? null })
  })
  results.forEach((res, i) => {
    const base = { source: 'notification' as const, kind: n.kind, recipient_email: emailTo[i].email, subject }
    if (res.status === 'rejected') {
      console.error(`notify: email to ${emailTo[i].email} failed`, res.reason)
      log.push({ ...base, status: 'failed', error: String(res.reason instanceof Error ? res.reason.message : res.reason) })
    } else if (res.value.error) {
      console.error(`notify: email to ${emailTo[i].email} failed`, res.value.error)
      log.push({ ...base, status: 'failed', error: res.value.error.message })
    } else log.push({ ...base, status: 'sent', resend_id: res.value.data?.id ?? null })
  })
  await logEmails(admin, log)
}

/**
 * Everyone holding one of the approver roles, minus the person who just
 * submitted and minus dev/test accounts. If that leaves nobody, fall back to
 * including test accounts (same roles) so a submission is never silently unrouted.
 */
/** Employees the CEO has named as backup approver for today (see approval_delegations). */
async function getActiveDelegateIds(admin: SupabaseClient): Promise<string[]> {
  const today = todayET()
  const { data } = await admin.from('approval_delegations').select('delegate_id').is('revoked_at', null).lte('starts_on', today).gte('ends_on', today)
  return [...new Set((data ?? []).map(d => d.delegate_id as string))]
}

export async function getApprovers(admin: SupabaseClient, excludeEmployeeId: string, roles: Role[]): Promise<Recipient[]> {
  // Alerts meant for the final approver (CEO) also reach whoever he has named as backup for today.
  const delegateIds = roles.some(r => FINAL_APPROVER_ROLES.includes(r)) ? await getActiveDelegateIds(admin) : []
  const base = () => {
    const q = admin.from('employees').select('id, email, name, role').eq('is_active', true).neq('id', excludeEmployeeId)
    return delegateIds.length ? q.or(`role.in.(${roles.join(',')}),id.in.(${delegateIds.join(',')})`) : q.in('role', roles)
  }
  // In test mode the dev/test accounts are legitimate approvers (that's who is doing the testing).
  if (NOTIFICATION_TEST_MODE.enabled) {
    const { data: all } = await base()
    if (all && all.length > 0) return all as Recipient[]
  }
  const { data } = await base().eq('is_test_account', false)
  if (data && data.length > 0) return data as Recipient[]
  const { data: fallback } = await base()
  return (fallback ?? []) as Recipient[]
}

export async function getRecipient(admin: SupabaseClient, employeeId: string): Promise<Recipient | null> {
  const { data } = await admin.from('employees').select('id, email, name, role').eq('id', employeeId).maybeSingle()
  return (data as Recipient | null) ?? null
}

type Payload = { kind: NotificationKind; title: string; body: string; link: string; cta?: string }

/**
 * Tells every approver holding one of `roles` (except the submitter) that something happened in their Approvals area:
 * by default a request is waiting ('approval_needed'); pass `kind: 'cancelled'` when an employee withdrew one. Never throws.
 */
export async function notifyApprovers(admin: SupabaseClient, submitterId: string, roles: Role[], payload: Omit<Payload, 'kind' | 'link'> & { kind?: NotificationKind }) {
  try {
    const n = { ...payload, kind: payload.kind ?? ('approval_needed' as NotificationKind), link: '/approvals', cta: payload.cta ?? 'Review in Portal' }

    // A test account's submission only ever reaches the test recipients (bell and email) — never the real approvers.
    const { data: who } = await admin.from('employees').select('is_test_account').eq('id', submitterId).maybeSingle()
    if (who?.is_test_account) {
      const { data: testApprovers } = await admin.from('employees').select('id, email, name, role').in('email', NOTIFICATION_TEST_MODE.emailRecipients).eq('is_active', true).neq('id', submitterId)
      return await notify(admin, (testApprovers ?? []) as Recipient[], n, { to: (testApprovers ?? []) as Recipient[], testNote: 'submitted by a test account — real approvers were not notified.' })
    }

    const approvers = await getApprovers(admin, submitterId, roles)
    if (!NOTIFICATION_TEST_MODE.enabled) return await notify(admin, approvers, n, undefined, { copyTo: APPROVER_ALERT_COPY_TO })

    // Test mode: approvers still get the in-portal notice, but the email alert goes to the test recipients
    // (never the submitter) with a note about who it would normally have reached.
    const { data: submitter } = await admin.from('employees').select('email').eq('id', submitterId).maybeSingle()
    const testAddrs = NOTIFICATION_TEST_MODE.emailRecipients.filter(addr => addr.toLowerCase() !== submitter?.email?.toLowerCase())
    const { data: known } = await admin.from('employees').select('email, name').in('email', testAddrs)
    const testTo = testAddrs.map(addr => ({ email: addr, name: known?.find(k => k.email.toLowerCase() === addr.toLowerCase())?.name ?? 'there' }))
    const normally = approvers.map(a => a.name).join(', ') || 'no one'
    await notify(admin, approvers, n, { to: testTo, testNote: `this alert would normally go to: ${normally}.` })
  } catch (e) {
    console.error('notifyApprovers failed', e)
  }
}

/** Tells one employee the outcome of something they submitted. Never throws. */
export async function notifyEmployee(admin: SupabaseClient, employeeId: string, payload: Payload) {
  try {
    const recipient = await getRecipient(admin, employeeId)
    if (recipient) await notify(admin, [recipient], payload)
  } catch (e) {
    console.error('notifyEmployee failed', e)
  }
}
