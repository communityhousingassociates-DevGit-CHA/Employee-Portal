'use server'

import { safeUploadExt, attachmentPathProblem } from '@/lib/upload-paths'
import { UserError } from '@/lib/user-error'
import { Resend } from 'resend'
import { revalidatePath } from 'next/cache'
import { createAdminClient } from '@/lib/supabase/admin'
import { getCurrentEmployee } from '@/lib/auth/session'
import { MESSAGE_KINDS, SURVEY_SECTIONS, checklist, checklistProgress, cleanSurveyData, findChecklistItem, keepRoomIds, hasFacilitySurveyAccess, canReviewFacilitySurveys, type MessageKind, type SurveyData, type SurveyMessage } from '@/lib/facility-survey'
import { notify, type Recipient } from '@/lib/notifications'
import { TEST_APPROVER_EMAILS } from '@/lib/constants/approvals'
import type { Employee } from '@/types'

const BUCKET = 'facility-surveys'
const NOTIFY_TO = 'rio@globalist.pro'
const MAX_PHOTOS_PER_SURVEY = 200

async function requireSurveyUser(): Promise<Employee> {
  const employee = await getCurrentEmployee()
  if (!employee || !hasFacilitySurveyAccess(employee)) throw new UserError('Forbidden')
  return employee
}

/** The signed-in person's survey: their most recent one, or a fresh draft the first time. */
export async function getMySurvey() {
  const me = await requireSurveyUser()
  const admin = createAdminClient()
  const { data: existing, error } = await admin.from('facility_surveys').select('id, title, status, data, submitted_at, updated_at').eq('employee_id', me.id).order('created_at', { ascending: false }).limit(1).maybeSingle()
  if (error) throw new Error(error.message)
  let survey = existing
  if (!survey) {
    const { data: created, error: insErr } = await admin.from('facility_surveys').insert({ employee_id: me.id }).select('id, title, status, data, submitted_at, updated_at').single()
    if (insErr) throw new Error(insErr.message)
    survey = created
  }
  const [photos, na, messages] = await Promise.all([loadPhotos(survey.id), loadNa(survey.id), loadMessages(survey.id, me.id)])
  return { survey: { ...survey, data: (survey.data ?? {}) as SurveyData }, photos, na, messages }
}

async function loadPhotos(surveyId: string) {
  const admin = createAdminClient()
  const { data, error } = await admin.from('facility_survey_photos').select('id, slot, storage_path, file_name, caption, created_at').eq('survey_id', surveyId).order('created_at', { ascending: true })
  if (error) throw new Error(error.message)
  const rows = data ?? []
  if (rows.length === 0) return []
  const { data: signed } = await admin.storage.from(BUCKET).createSignedUrls(rows.map(r => r.storage_path), 60 * 30)
  const urlByPath = new Map((signed ?? []).map(s => [s.path ?? '', s.signedUrl]))
  return rows.map(r => ({ id: r.id as string, slot: r.slot as string, file_name: (r.file_name ?? '') as string, caption: (r.caption ?? '') as string, url: urlByPath.get(r.storage_path) ?? null }))
}

async function loadNa(surveyId: string): Promise<Record<string, string>> {
  const { data, error } = await createAdminClient().from('facility_survey_na').select('slot, reason').eq('survey_id', surveyId)
  if (error) throw new Error(error.message)
  return Object.fromEntries((data ?? []).map(r => [r.slot as string, r.reason as string]))
}

async function loadMessages(surveyId: string, viewerId: string): Promise<SurveyMessage[]> {
  const { data, error } = await createAdminClient().from('facility_survey_messages')
    .select('id, author_id, kind, slot, slot_label, body, created_at, answered_at, author:employees!facility_survey_messages_author_id_fkey(name)')
    .eq('survey_id', surveyId).order('created_at', { ascending: true })
  if (error) throw new Error(error.message)
  return (data ?? []).map(m => {
    const author = Array.isArray(m.author) ? m.author[0] : m.author
    return { id: m.id, kind: m.kind as MessageKind, slot: m.slot, slot_label: m.slot_label, body: m.body, created_at: m.created_at, answered_at: m.answered_at, author: author?.name ?? 'Unknown', mine: m.author_id === viewerId }
  })
}

/** The survey, if the signed-in person may take part in its log: its owner, or a reviewer. */
async function threadSurvey(surveyId: string) {
  const me = await getCurrentEmployee()
  if (!me) throw new UserError('Forbidden')
  const { data, error } = await createAdminClient().from('facility_surveys').select('id, employee_id, title, data').eq('id', surveyId).single()
  if (error || !data) throw new UserError('Forbidden')
  const isOwner = data.employee_id === me.id && hasFacilitySurveyAccess(me)
  if (!isOwner && !canReviewFacilitySurveys(me)) throw new UserError('Forbidden')
  return { me, survey: { ...data, data: (data.data ?? {}) as SurveyData } }
}

export async function getSurveyMessages(surveyId: string) {
  const { me } = await threadSurvey(surveyId)
  return loadMessages(surveyId, me.id)
}

export async function postSurveyMessage(surveyId: string, input: { kind: string; slot?: string | null; body: string }) {
  const { me, survey } = await threadSurvey(surveyId)
  const body = input.body.trim()
  if (!body) throw new UserError('Write a message first.')
  if (body.length > 2000) throw new UserError('Please keep a message under 2,000 characters.')
  const kind = MESSAGE_KINDS.find(k => k === input.kind)
  if (!kind) throw new UserError('Choose update, question or comment.')
  const item = input.slot ? findChecklistItem(survey.data, input.slot) : null
  const admin = createAdminClient()
  const { error } = await admin.from('facility_survey_messages').insert({ survey_id: surveyId, author_id: me.id, kind, slot: item?.key ?? null, slot_label: item?.fullLabel ?? null, body })
  if (error) throw new Error(error.message)

  // Who hears about it: everyone who has posted, plus the survey owner. When the owner writes, the coordinator too.
  try {
    const { data: posted } = await admin.from('facility_survey_messages').select('author_id').eq('survey_id', surveyId)
    const ids = [...new Set([survey.employee_id, ...(posted ?? []).map(p => p.author_id as string)])]
    const who = () => admin.from('employees').select('id, email, name, role').eq('is_active', true).neq('id', me.id)
    const { data: people } = await who().in('id', ids)
    const { data: coordinators } = me.id === survey.employee_id ? await who().in('email', TEST_APPROVER_EMAILS) : { data: [] }
    const all = [...new Map([...(people ?? []), ...(coordinators ?? [])].map(p => [p.id, p as Recipient])).values()]
    const title = `${me.name} posted ${kind === 'update' ? 'an update' : `a ${kind}`} on the Safety Survey`
    const text = item ? `${item.fullLabel}\n${body}` : body
    const owners = all.filter(p => p.id === survey.employee_id)
    const others = all.filter(p => p.id !== survey.employee_id)
    await notify(admin, owners, { kind: 'message', title, body: text, link: '/facility-survey#log', cta: 'Open the log' })
    await notify(admin, others, { kind: 'message', title, body: text, link: '/admin/facility-surveys', cta: 'Open the log' })
  } catch (e) {
    console.error('postSurveyMessage: notification failed (message still saved)', e)
  }
  return loadMessages(surveyId, me.id)
}

export async function setSurveyQuestionAnswered(messageId: string, answered: boolean) {
  const admin = createAdminClient()
  const { data: msg } = await admin.from('facility_survey_messages').select('id, survey_id, kind').eq('id', messageId).single()
  if (!msg || msg.kind !== 'question') throw new UserError('Question not found.')
  const { me } = await threadSurvey(msg.survey_id)
  const { error } = await admin.from('facility_survey_messages').update({ answered_at: answered ? new Date().toISOString() : null, answered_by: answered ? me.id : null }).eq('id', messageId)
  if (error) throw new Error(error.message)
  return loadMessages(msg.survey_id, me.id)
}

/** Marks a photo item "not applicable" with a reason, or clears that mark when the reason is empty. */
export async function setSurveyItemNa(surveyId: string, slot: string, reason: string) {
  const { me, survey } = await threadSurvey(surveyId)
  if (!findChecklistItem(survey.data, slot)) throw new UserError('Unknown photo item.')
  const admin = createAdminClient()
  const text = reason.trim().slice(0, 300)
  const { error } = text
    ? await admin.from('facility_survey_na').upsert({ survey_id: surveyId, slot, reason: text, created_by: me.id })
    : await admin.from('facility_survey_na').delete().eq('survey_id', surveyId).eq('slot', slot)
  if (error) throw new Error(error.message)
}

async function ownSurvey(surveyId: string, me: Employee) {
  const admin = createAdminClient()
  const { data, error } = await admin.from('facility_surveys').select('id, employee_id, title, status, data').eq('id', surveyId).single()
  if (error || !data || data.employee_id !== me.id) throw new UserError('Forbidden')
  return data
}

/** Autosave. Cheap and idempotent: the form calls it a moment after each change. */
export async function saveSurveyDraft(surveyId: string, data: unknown) {
  const me = await requireSurveyUser()
  const current = await ownSurvey(surveyId, me)
  const cleaned = keepRoomIds(cleanSurveyData(data), (current.data ?? {}) as SurveyData, () => crypto.randomUUID())
  const admin = createAdminClient()
  const { error } = await admin.from('facility_surveys').update({ data: cleaned, updated_at: new Date().toISOString() }).eq('id', surveyId)
  if (error) throw new Error(error.message)
  return { savedAt: new Date().toISOString() }
}

export async function getSurveyPhotoUploadUrl(surveyId: string, fileName: string, slot: string) {
  const me = await requireSurveyUser()
  const current = await ownSurvey(surveyId, me)
  if (!findChecklistItem((current.data ?? {}) as SurveyData, slot)) throw new UserError('Unknown photo slot.')
  const ext = safeUploadExt(fileName)
  if (!ext) throw new UserError('That file type is not allowed. Use a photo (JPG, PNG, HEIC) or a PDF.')
  const admin = createAdminClient()
  const { count } = await admin.from('facility_survey_photos').select('id', { count: 'exact', head: true }).eq('survey_id', surveyId)
  if ((count ?? 0) >= MAX_PHOTOS_PER_SURVEY) throw new UserError('That is the maximum number of files for one survey.')
  const path = `${me.id}/${crypto.randomUUID()}.${ext}`
  const { data, error } = await admin.storage.from(BUCKET).createSignedUploadUrl(path)
  if (error) throw new Error(error.message)
  return { signedUrl: data.signedUrl, path }
}

export async function addSurveyPhoto(surveyId: string, slot: string, path: string, fileName: string) {
  const me = await requireSurveyUser()
  const current = await ownSurvey(surveyId, me)
  const slotDef = findChecklistItem((current.data ?? {}) as SurveyData, slot)
  if (!slotDef) throw new UserError('Unknown photo slot.')
  const problem = attachmentPathProblem(path, me.id)
  if (problem || !path) throw new UserError(problem ?? 'That upload is not valid. Please try again.')
  const admin = createAdminClient()
  // A single-photo slot keeps only the newest file, so retaking a shot replaces the old one.
  if (!slotDef.multi) {
    const { data: old } = await admin.from('facility_survey_photos').select('id, storage_path').eq('survey_id', surveyId).eq('slot', slot)
    if (old?.length) {
      await admin.storage.from(BUCKET).remove(old.map(o => o.storage_path))
      await admin.from('facility_survey_photos').delete().in('id', old.map(o => o.id))
    }
  }
  const { data, error } = await admin.from('facility_survey_photos').insert({ survey_id: surveyId, slot, storage_path: path, file_name: fileName.slice(0, 200) }).select('id').single()
  if (error) throw new Error(error.message)
  await admin.from('facility_surveys').update({ updated_at: new Date().toISOString() }).eq('id', surveyId)
  await admin.from('facility_survey_na').delete().eq('survey_id', surveyId).eq('slot', slot)
  return { id: data.id as string }
}

export async function setSurveyPhotoCaption(photoId: string, caption: string) {
  const me = await requireSurveyUser()
  const admin = createAdminClient()
  const { data: photo } = await admin.from('facility_survey_photos').select('id, survey_id').eq('id', photoId).single()
  if (!photo) throw new UserError('Photo not found.')
  await ownSurvey(photo.survey_id, me)
  const { error } = await admin.from('facility_survey_photos').update({ caption: caption.trim().slice(0, 300) || null }).eq('id', photoId)
  if (error) throw new Error(error.message)
}

export async function removeSurveyPhoto(photoId: string) {
  const me = await requireSurveyUser()
  const admin = createAdminClient()
  const { data: photo } = await admin.from('facility_survey_photos').select('id, survey_id, storage_path').eq('id', photoId).single()
  if (!photo) return
  await ownSurvey(photo.survey_id, me)
  await admin.storage.from(BUCKET).remove([photo.storage_path])
  const { error } = await admin.from('facility_survey_photos').delete().eq('id', photoId)
  if (error) throw new Error(error.message)
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** Marks the survey submitted (it can still be edited and submitted again) and emails Globalist Pro a summary with photo links. */
export async function submitSurvey(surveyId: string, data: unknown) {
  const me = await requireSurveyUser()
  const survey = await ownSurvey(surveyId, me)
  const cleaned = keepRoomIds(cleanSurveyData(data), (survey.data ?? {}) as SurveyData, () => crypto.randomUUID())
  const admin = createAdminClient()
  const now = new Date().toISOString()
  const { error } = await admin.from('facility_surveys').update({ data: cleaned, status: 'submitted', submitted_at: now, updated_at: now }).eq('id', surveyId)
  if (error) throw new Error(error.message)

  try {
    const { data: rows } = await admin.from('facility_survey_photos').select('slot, storage_path, file_name, caption').eq('survey_id', surveyId).order('created_at')
    const photos = rows ?? []
    const { data: signed } = photos.length ? await admin.storage.from(BUCKET).createSignedUrls(photos.map(p => p.storage_path), 60 * 60 * 24 * 7) : { data: [] }
    const urlByPath = new Map((signed ?? []).map(s => [s.path ?? '', s.signedUrl]))
    const answered = SURVEY_SECTIONS.flatMap(s => s.fields).filter(f => typeof cleaned[f.key] === 'string')
    const answers = answered.map(f => `<tr><td style="padding:4px 8px 4px 0;color:#6b7280;vertical-align:top;width:45%">${esc(f.label)}</td><td style="padding:4px 0;white-space:pre-wrap">${esc(cleaned[f.key] as string)}</td></tr>`).join('')
    const lists = SURVEY_SECTIONS.flatMap(s => s.lists ?? []).filter(l => Array.isArray(cleaned[l.key])).map(l => {
      const rowsHtml = (cleaned[l.key] as Record<string, string>[]).map(r => `<li>${l.columns.map(c => esc(r[c.key] || '')).filter(Boolean).join(' · ')}</li>`).join('')
      return `<p style="margin:12px 0 4px;font-weight:600">${esc(l.label)}</p><ul style="margin:0;padding-left:18px">${rowsHtml}</ul>`
    }).join('')
    const progress = checklistProgress(cleaned, photos.map(p => p.slot), Object.keys(await loadNa(surveyId)))
    const photoLinks = checklist(cleaned).flatMap(g => g.items.map(i => ({ key: i.key, label: g.id === 'safety' ? i.label : `${g.title}: ${i.label.toLowerCase()}` }))).map(slot => {
      const mine = photos.filter(p => p.slot === slot.key)
      if (!mine.length) return ''
      const links = mine.map((p, i) => `<a href="${urlByPath.get(p.storage_path) ?? '#'}" style="color:#02ACC0">${esc(p.caption || p.file_name || `File ${i + 1}`)}</a>`).join(', ')
      return `<tr><td style="padding:3px 8px 3px 0;color:#6b7280;vertical-align:top;width:45%">${esc(slot.label)}</td><td style="padding:3px 0">${links}</td></tr>`
    }).join('')
    const resend = new Resend(process.env.RESEND_API_KEY!)
    await resend.emails.send({
      from: 'CHA Employee Portal <portal@communityhousingassociates.org>',
      to: NOTIFY_TO,
      replyTo: me.email,
      subject: `[CHA Portal] Facility survey submitted: ${survey.title} (${me.name}, ${photos.length} files)`,
      html: `<div style="font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;max-width:640px;margin:0 auto;font-size:13px;color:#0b2b35">
        <div style="background:#0b2b35;padding:16px 20px;border-radius:12px 12px 0 0"><span style="color:#fff;font-size:15px;font-weight:700">Facility Safety Survey submitted</span></div>
        <div style="border:1px solid #d4eef2;border-top:none;border-radius:0 0 12px 12px;padding:20px">
          <p style="margin:0 0 12px"><strong>${esc(me.name)}</strong> (${esc(me.email)}) submitted <strong>${esc(survey.title)}</strong> with ${photos.length} photo${photos.length === 1 ? '' : 's'} and files. Photo checklist: ${progress.done} of ${progress.total} items covered.</p>
          <table style="width:100%;font-size:13px;border-collapse:collapse">${answers}</table>${lists}
          <p style="margin:16px 0 4px;font-weight:600">Photos and files</p>
          <table style="width:100%;font-size:13px;border-collapse:collapse">${photoLinks || '<tr><td>None uploaded.</td></tr>'}</table>
          <p style="font-size:11px;color:#9ca3af;margin-top:16px">Photo links expire in 7 days. Everything stays available in the portal under Admin &gt; Facility Surveys.</p>
        </div></div>`,
    })
  } catch (e) {
    // The saved survey is the record; a failed email must not make the submit look failed.
    console.error('submitSurvey: notification email failed (survey still saved)', e)
  }
  revalidatePath('/facility-survey')
  revalidatePath('/admin/facility-surveys')
  return { submittedAt: now }
}

/** Admin review: every survey with its answers and signed photo URLs. */
export async function getAllSurveysForReview() {
  const me = await getCurrentEmployee()
  if (!me || !canReviewFacilitySurveys(me)) throw new UserError('Forbidden')
  const admin = createAdminClient()
  const { data, error } = await admin.from('facility_surveys').select('id, title, status, data, submitted_at, updated_at, employee:employees!facility_surveys_employee_id_fkey(name, email)').order('updated_at', { ascending: false })
  if (error) throw new Error(error.message)
  const out = []
  for (const s of data ?? []) {
    const [photos, na, messages] = await Promise.all([loadPhotos(s.id), loadNa(s.id), loadMessages(s.id, me.id)])
    const answers = (s.data ?? {}) as SurveyData
    // Opening the form creates an empty draft; leave those out.
    if (s.status === 'draft' && !Object.keys(answers).length && !photos.length && !messages.length) continue
    out.push({ ...s, data: answers, photos, na, messages })
  }
  return out
}
