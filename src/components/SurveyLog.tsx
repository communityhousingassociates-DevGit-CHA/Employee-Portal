'use client'

import { useState } from 'react'
import { errMsg } from '@/lib/user-error'
import { checklist, type MessageKind, type SurveyData, type SurveyMessage } from '@/lib/facility-survey'
import { getSurveyMessages, postSurveyMessage, setSurveyQuestionAnswered } from '@/app/actions/facility-survey'

const KIND: Record<MessageKind, { label: string; cls: string }> = {
  update: { label: 'Update', cls: 'bg-[#e0f5f8] text-[#028a9e]' },
  question: { label: 'Question', cls: 'bg-amber-100 text-amber-700' },
  comment: { label: 'Comment', cls: 'bg-gray-100 text-gray-600' },
}
const inputCls = 'w-full px-3 py-2.5 border border-[#d4eef2] rounded-lg text-[14px] bg-white focus:outline-none focus:border-[#02ACC0]'
const when = (iso: string) => new Date(iso).toLocaleString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })

/** The survey's running thread of updates, questions and comments. Messages cannot be edited or deleted. */
export default function SurveyLog({ surveyId, data, initialMessages, about, onAboutChange }: { surveyId: string; data: SurveyData; initialMessages: SurveyMessage[]; about?: string; onAboutChange?: (slot: string) => void }) {
  const [messages, setMessages] = useState(initialMessages)
  const [kind, setKind] = useState<MessageKind>('comment')
  const [ownAbout, setOwnAbout] = useState('')
  const [body, setBody] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const slot = about ?? ownAbout
  const setSlot = onAboutChange ?? setOwnAbout
  const open = messages.filter(m => m.kind === 'question' && !m.answered_at).length

  async function run(action: () => Promise<SurveyMessage[]>, fallback: string) {
    setError(''); setBusy(true)
    try { setMessages(await action()); return true }
    catch (e) { setError(errMsg(e, fallback)); return false }
    finally { setBusy(false) }
  }

  async function send() {
    if (await run(() => postSurveyMessage(surveyId, { kind, slot: slot || null, body }), 'Could not post your message')) {
      setBody(''); setSlot(''); setKind('comment')
    }
  }

  return (
    <section id="log" className="bg-white rounded-xl border border-[#d4eef2] p-4 sm:p-6 scroll-mt-12">
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
        <h2 className="text-[16px] font-bold text-[#0b2b35]">Communication log</h2>
        <div className="flex items-center gap-3 text-[12px]">
          {open > 0 && <span className="text-amber-700 font-semibold">{open} open question{open === 1 ? '' : 's'}</span>}
          <button type="button" disabled={busy} onClick={() => void run(() => getSurveyMessages(surveyId), 'Could not refresh')} className="text-[#028a9e] hover:underline">Refresh</button>
        </div>
      </div>

      {messages.length === 0 && <p className="text-[13px] text-gray-500 mb-3">No messages yet. Post an update or ask a question below.</p>}
      <ul className="flex flex-col gap-2 mb-4">
        {messages.map(m => (
          <li key={m.id} className={`rounded-lg border border-[#d4eef2] p-3 ${m.mine ? 'bg-[#f5fbfc]' : ''}`}>
            <div className="flex flex-wrap items-center gap-2 text-[12px]">
              <span className="font-semibold text-[#0b2b35]">{m.author}{m.mine ? ' (you)' : ''}</span>
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${KIND[m.kind].cls}`}>{KIND[m.kind].label}</span>
              <span className="text-gray-400">{when(m.created_at)} ET</span>
              {m.answered_at && <span className="text-emerald-600 font-semibold">Answered</span>}
            </div>
            {m.slot_label && <div className="text-[11px] text-gray-500 mt-1">About: {m.slot_label}</div>}
            <p className="text-[13px] mt-1 whitespace-pre-wrap break-words">{m.body}</p>
            {m.kind === 'question' && (
              <button type="button" disabled={busy} onClick={() => void run(() => setSurveyQuestionAnswered(m.id, !m.answered_at), 'Could not update the question')} className="text-[12px] text-[#028a9e] hover:underline mt-1">
                {m.answered_at ? 'Reopen' : 'Mark answered'}
              </button>
            )}
          </li>
        ))}
      </ul>

      {error && <div className="bg-red-50 border border-red-200 text-red-600 text-[13px] rounded-lg px-3 py-2 mb-3">{error}</div>}
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Message type">
          {(Object.keys(KIND) as MessageKind[]).map(k => (
            <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}
              className={`px-3 py-1.5 rounded-lg border text-[13px] font-semibold ${kind === k ? 'bg-[#02ACC0] border-[#02ACC0] text-white' : 'border-[#d4eef2] text-gray-700'}`}>
              {KIND[k].label}
            </button>
          ))}
        </div>
        <select aria-label="About which area" value={slot} onChange={e => setSlot(e.target.value)} className={inputCls}>
          <option value="">About: the survey in general</option>
          {checklist(data).map(g => (
            <optgroup key={g.id} label={g.title}>
              {g.items.map(i => <option key={i.key} value={i.key}>{g.id === 'safety' ? i.label : `${g.title}: ${i.label.toLowerCase()}`}</option>)}
            </optgroup>
          ))}
        </select>
        <textarea aria-label="Message" rows={3} maxLength={2000} value={body} onChange={e => setBody(e.target.value)} placeholder="Write your message" className={inputCls} />
        <button type="button" disabled={busy || !body.trim()} onClick={() => void send()} className="bg-[#02ACC0] text-white text-[14px] font-semibold px-5 py-2.5 rounded-lg hover:bg-[#028a9e] disabled:opacity-40 w-full sm:w-fit">
          {busy ? 'Working…' : 'Post message'}
        </button>
      </div>
    </section>
  )
}
