'use client'

import { errMsg } from '@/lib/user-error'
import SurveyLog from '@/components/SurveyLog'
import { useCallback, useEffect, useRef, useState } from 'react'
import { SURVEY_SECTIONS, checklist, checklistProgress, type ChecklistItem, type ListRow, type SurveyData, type SurveyMessage } from '@/lib/facility-survey'
import { addSurveyPhoto, getMySurvey, getSurveyPhotoUploadUrl, removeSurveyPhoto, saveSurveyDraft, setSurveyItemNa, setSurveyPhotoCaption, submitSurvey } from '@/app/actions/facility-survey'

type Photo = { id: string; slot: string; file_name: string; caption: string; url: string | null }
type Survey = { id: string; title: string; status: string; data: SurveyData; submitted_at: string | null }

const inputCls = 'w-full px-3 py-2.5 border border-[#d4eef2] rounded-lg text-[14px] bg-white focus:outline-none focus:border-[#02ACC0]'
const labelCls = 'text-[12px] font-semibold text-[#0b2b35]'
const card = 'bg-white rounded-xl border border-[#d4eef2] p-4 sm:p-6'

export default function FacilitySurveyClient({ survey, initialPhotos, initialNa, initialMessages, employeeName }: { survey: Survey; initialPhotos: Photo[]; initialNa: Record<string, string>; initialMessages: SurveyMessage[]; employeeName: string }) {
  const [data, setData] = useState<SurveyData>(survey.data)
  const [photos, setPhotos] = useState<Photo[]>(initialPhotos)
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'error'>('saved')
  const [na, setNa] = useState(initialNa)
  const [uploadError, setUploadError] = useState<{ slot: string; text: string } | null>(null)
  const [askAbout, setAskAbout] = useState('')
  const [status, setStatus] = useState(survey.status)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [uploading, setUploading] = useState<Record<string, string>>({})
  const dirty = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const latest = useRef(data)

  const flush = useCallback(async () => {
    if (!dirty.current) return true
    dirty.current = false
    setSaveState('saving')
    try {
      await saveSurveyDraft(survey.id, latest.current)
      setSaveState('saved')
      return true
    } catch {
      dirty.current = true
      setSaveState('error')
      return false
    }
  }, [survey.id])

  function change(next: SurveyData) {
    setData(next)
    latest.current = next
    dirty.current = true
    setSaveState('saving')
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => { void flush() }, 1500)
  }

  // Save when the page is hidden (phone locked, tab switched) so a long walk-through never loses answers.
  useEffect(() => {
    const onHide = () => { if (document.visibilityState === 'hidden') void flush() }
    document.addEventListener('visibilitychange', onHide)
    return () => document.removeEventListener('visibilitychange', onHide)
  }, [flush])

  const setField = (key: string, value: string) => change({ ...data, [key]: value })
  const rowsOf = (key: string): ListRow[] => (Array.isArray(data[key]) ? (data[key] as ListRow[]) : [])
  const setRows = (key: string, rows: ListRow[]) => change({ ...data, [key]: rows })

  async function upload(slot: ChecklistItem, files: FileList | null) {
    // Copy the files before any await: the input is reset right after this is called, which empties its live FileList.
    const chosen = Array.from(files ?? [])
    if (!chosen.length) return
    setError('')
    setUploadError(null)
    setUploading(u => ({ ...u, [slot.key]: 'Starting upload…' }))
    await flush()
    for (const file of chosen) {
      setUploading(u => ({ ...u, [slot.key]: `Uploading ${file.name}…` }))
      try {
        const { signedUrl, path } = await getSurveyPhotoUploadUrl(survey.id, file.name, slot.key)
        const res = await fetch(signedUrl, { method: 'PUT', body: file, headers: { 'Content-Type': file.type || 'application/octet-stream' } })
        if (!res.ok) throw new Error(`Upload of ${file.name} failed. Check your signal and try again.`)
        await addSurveyPhoto(survey.id, slot.key, path, file.name)
      } catch (e) {
        setUploadError({ slot: slot.key, text: errMsg(e, `Upload of ${file.name} failed. Check your signal and try again.`) })
        break
      }
    }
    setUploading(u => { const n = { ...u }; delete n[slot.key]; return n })
    // Re-read from the server so thumbnails get fresh signed URLs and single-photo slots show only the newest file.
    const fresh = await getMySurvey()
    setPhotos(fresh.photos)
    setNa(fresh.na)
  }

  async function markNa(slot: string, reason: string) {
    setError('')
    try {
      await flush()
      await setSurveyItemNa(survey.id, slot, reason)
      setNa(n => { const next = { ...n }; if (reason.trim()) next[slot] = reason.trim(); else delete next[slot]; return next })
    } catch (e) { setError(errMsg(e, 'Could not save that')) }
  }

  async function remove(id: string) {
    setPhotos(p => p.filter(x => x.id !== id))
    try { await removeSurveyPhoto(id) } catch (e) { setError(errMsg(e, 'Could not remove that file')) }
  }

  async function submit() {
    setError(''); setNotice(''); setSubmitting(true)
    try {
      if (timer.current) clearTimeout(timer.current)
      dirty.current = false
      await submitSurvey(survey.id, latest.current)
      setSaveState('saved')
      setStatus('submitted')
      setNotice('Submitted. Thank you! Globalist Pro has been notified. You can keep adding details and submit again at any time.')
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (e) {
      setError(errMsg(e, 'Could not submit'))
    } finally {
      setSubmitting(false)
    }
  }

  const photoCount = photos.length
  const groups = checklist(data)
  const progress = checklistProgress(data, photos.map(p => p.slot), Object.keys(na))
  const answered = SURVEY_SECTIONS.flatMap(s => s.fields).filter(f => (data[f.key] as string | undefined)?.trim()).length

  return (
    <div className="max-w-2xl pb-24">
      <h1 className="text-[22px] font-bold text-[#0b2b35]">Facility Safety Survey</h1>
      <p className="text-[13px] text-gray-500 mt-0.5 mb-4">
        Hi {employeeName}. Walk through the suite and fill this in as you go. It saves automatically, so you can stop and come back any time. Skip anything that does not apply, or write &quot;not sure&quot;.
      </p>

      <div className="sticky top-0 z-10 -mx-1 px-1 py-2 bg-[#f4fafb]/95 backdrop-blur flex items-center justify-between text-[12px]">
        <span className="text-gray-500">{answered} answers · {photoCount} files · {progress.left} photo items left</span>
        <span className={saveState === 'error' ? 'text-red-600 font-semibold' : saveState === 'saving' ? 'text-gray-400' : 'text-emerald-600'}>
          {saveState === 'error' ? 'Could not save. Check your signal.' : saveState === 'saving' ? 'Saving…' : status === 'submitted' ? 'Saved · submitted' : 'Saved'}
        </span>
      </div>

      {notice && <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 text-[13px] rounded-lg px-4 py-3 mb-4">{notice}</div>}
      {error && <div className="bg-red-50 border border-red-200 text-red-600 text-[13px] rounded-lg px-3 py-2 mb-4">{error}</div>}

      <div className="flex flex-col gap-4">
        <section className={card}>
          <h2 className="text-[16px] font-bold text-[#0b2b35] mb-1">Step 1: Scan with magicplan</h2>
          <p className="text-[13px] text-gray-600">
            Create one project named &quot;CHA Suite B&quot; in the free magicplan app, scan each room, then export the floor plan and upload it under <strong>Safety items and the floor plan</strong> below.
          </p>
        </section>

        <section className={card}>
          <h2 className="text-[16px] font-bold text-[#0b2b35] mb-1">Photos needed</h2>
          <p className="text-[13px] text-gray-500 mb-2">
            {progress.left === 0 ? 'Every item is covered. Tap "Send to Globalist Pro" below.' : `${progress.left} of ${progress.total} items left. Tap Add to open the camera or choose a photo. Landscape (sideways) photos work best, with the lights on.`}
          </p>
          <div className="h-2 rounded-full bg-[#e8f4f7] mb-4" role="progressbar" aria-valuenow={progress.done} aria-valuemin={0} aria-valuemax={progress.total}>
            <div className="h-2 rounded-full bg-emerald-500" style={{ width: `${progress.total ? (progress.done / progress.total) * 100 : 0}%` }} />
          </div>
          <div className="flex flex-col gap-2">
            {groups.map(group => {
              const required = group.items.filter(i => !i.optional)
              const complete = required.every(i => na[i.key] || photos.some(p => p.slot === i.key))
              return (
                <details key={group.id} className="border border-[#d4eef2] rounded-lg">
                  <summary className="cursor-pointer px-3 py-3 flex items-center justify-between gap-3">
                    <span className="text-[14px] font-semibold text-[#0b2b35]">{group.title}</span>
                    <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap ${complete ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>{complete ? 'Done' : 'Needed'}</span>
                  </summary>
                  <div className="px-3 pb-3 flex flex-col gap-3">
                    {group.hint && <p className="text-[12px] text-gray-500">Your note: {group.hint}</p>}
                    {group.items.map(slot => {
                      const mine = photos.filter(p => p.slot === slot.key)
                      return (
                        <div key={slot.key} className="border-t border-[#f0f7f8] pt-3">
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <div className={labelCls}>{slot.label}{slot.optional ? ' (optional)' : ''}</div>
                              <div className="text-[11px] text-gray-400">{slot.hint}</div>
                            </div>
                            <label className="text-[12px] font-semibold px-3 py-2 rounded-lg bg-[#02ACC0] text-white hover:bg-[#028a9e] cursor-pointer whitespace-nowrap">
                              {mine.length > 0 && !slot.multi ? 'Retake' : 'Add'}
                              <input type="file" className="hidden" accept={slot.allowPdf ? 'image/*,application/pdf' : 'image/*'} multiple={slot.multi}
                                onChange={e => { void upload(slot, e.target.files); e.target.value = '' }} />
                            </label>
                          </div>
                          {uploading[slot.key] && <div className="text-[12px] text-[#028a9e] mt-2">{uploading[slot.key]}</div>}
                          {uploadError?.slot === slot.key && <div role="alert" className="bg-red-50 border border-red-200 text-red-600 text-[13px] rounded-lg px-3 py-2 mt-2">{uploadError.text}</div>}
                          {mine.length > 0 && (
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-3">
                              {mine.map(p => (
                                <div key={p.id} className="flex flex-col gap-1">
                                  <div className="aspect-[4/3] rounded-md overflow-hidden bg-gray-100 flex items-center justify-center">
                                    {/\.(pdf)$/i.test(p.file_name) || !p.url
                                      ? <span className="text-[11px] text-gray-500 px-2 text-center break-all">{p.file_name || 'File'}</span>
                                      // eslint-disable-next-line @next/next/no-img-element
                                      : <img src={p.url} alt={p.caption || p.file_name} className="w-full h-full object-cover" />}
                                  </div>
                                  <input defaultValue={p.caption} placeholder="Caption (optional)" maxLength={300}
                                    onBlur={e => { if (e.target.value !== p.caption) void setSurveyPhotoCaption(p.id, e.target.value).catch(() => setError('Could not save a caption.')) }}
                                    className="px-2 py-1 border border-[#d4eef2] rounded text-[12px]" />
                                  <button type="button" onClick={() => void remove(p.id)} className="text-[11px] text-gray-400 hover:text-red-500 w-fit">Remove</button>
                                </div>
                              ))}
                            </div>
                          )}
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-2 text-[12px]">
                            {na[slot.key]
                              ? <><span className="text-gray-500">Not applicable: {na[slot.key]}</span><button type="button" onClick={() => void markNa(slot.key, '')} className="text-[#028a9e] hover:underline">Undo</button></>
                              : mine.length === 0 && !slot.optional && <button type="button" onClick={() => { const why = window.prompt('Why does this not apply? For example: there is no alarm panel.'); if (why?.trim()) void markNa(slot.key, why) }} className="text-gray-500 hover:underline">Does not apply</button>}
                            <button type="button" onClick={() => { setAskAbout(slot.key); document.getElementById('log')?.scrollIntoView({ behavior: 'smooth' }) }} className="text-[#028a9e] hover:underline">Ask about this</button>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </details>
              )
            })}
          </div>
        </section>

        <div className={`${card} flex flex-col gap-3`}>
          <p className="text-[13px] text-gray-600">
            Photos and answers save as you go. When you have added what you can, send it so Globalist Pro can build your evacuation map. You can add more and send again.
          </p>
          <button type="button" onClick={submit} disabled={submitting || Object.keys(uploading).length > 0}
            className="bg-[#02ACC0] text-white text-[14px] font-semibold px-5 py-3 rounded-lg hover:bg-[#028a9e] transition-colors disabled:opacity-40 disabled:cursor-not-allowed w-full sm:w-fit">
            {submitting ? 'Sending…' : 'Send to Globalist Pro'}
          </button>
        </div>

        <SurveyLog surveyId={survey.id} data={data} initialMessages={initialMessages} about={askAbout} onAboutChange={setAskAbout} />

        <details open={status !== 'submitted'}>
          <summary className="cursor-pointer text-[14px] font-semibold text-[#0b2b35] py-2">Survey answers and room list</summary>
          <div className="flex flex-col gap-4 mt-2">
        {SURVEY_SECTIONS.map(section => (
          <section key={section.id} className={card}>
            <h2 className="text-[16px] font-bold text-[#0b2b35] mb-1">{section.title}</h2>
            {section.intro && <p className="text-[13px] text-gray-500 mb-3">{section.intro}</p>}
            <div className="flex flex-col gap-4 mt-2">
              {section.fields.map(f => (
                <div key={f.key} className="flex flex-col gap-1.5">
                  <label className={labelCls} htmlFor={f.key}>{f.label}</label>
                  {f.hint && <span className="text-[11px] text-gray-400 -mt-1">{f.hint}</span>}
                  {f.type === 'textarea' && <textarea id={f.key} rows={3} value={(data[f.key] as string) ?? ''} onChange={e => setField(f.key, e.target.value)} className={inputCls} />}
                  {f.type === 'text' && <input id={f.key} value={(data[f.key] as string) ?? ''} onChange={e => setField(f.key, e.target.value)} className={inputCls} />}
                  {f.type === 'choice' && (
                    <div className="flex flex-wrap gap-2">
                      {f.options!.map(o => (
                        <button key={o} type="button" onClick={() => setField(f.key, data[f.key] === o ? '' : o)}
                          className={`px-4 py-2 rounded-lg border text-[13px] font-semibold transition-colors ${data[f.key] === o ? 'bg-[#02ACC0] border-[#02ACC0] text-white' : 'border-[#d4eef2] text-gray-700 hover:bg-[#f0f7f8]'}`}>
                          {o}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
              {(section.lists ?? []).map(list => (
                <div key={list.key} className="flex flex-col gap-2">
                  <span className={labelCls}>{list.label}</span>
                  {list.hint && <span className="text-[11px] text-gray-400 -mt-1">{list.hint}</span>}
                  {rowsOf(list.key).map((row, i) => (
                    <div key={i} className="border border-[#d4eef2] rounded-lg p-3 flex flex-col gap-2 bg-[#fafdfe]">
                      {list.columns.map(c => (
                        <input key={c.key} aria-label={c.label} placeholder={`${c.label}${c.placeholder ? ` (${c.placeholder})` : ''}`} value={row[c.key] ?? ''}
                          onChange={e => setRows(list.key, rowsOf(list.key).map((r, j) => j === i ? { ...r, [c.key]: e.target.value } : r))} className={inputCls} />
                      ))}
                      <button type="button" onClick={() => setRows(list.key, rowsOf(list.key).filter((_, j) => j !== i))} className="text-[11px] text-gray-400 hover:text-red-500 w-fit">Remove</button>
                    </div>
                  ))}
                  <button type="button" onClick={() => setRows(list.key, [...rowsOf(list.key), { ...Object.fromEntries(list.columns.map(c => [c.key, ''])), ...(list.key === 'rooms' ? { id: crypto.randomUUID() } : {}) }])}
                    className="text-[13px] font-semibold px-3 py-2 rounded-lg border border-[#d4eef2] hover:bg-[#f0f7f8] transition-colors w-fit">+ {list.addLabel}</button>
                </div>
              ))}
            </div>
          </section>
        ))}

          </div>
        </details>
      </div>
    </div>
  )
}
