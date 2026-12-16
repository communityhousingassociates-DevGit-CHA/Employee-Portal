'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { addFundingNote, deleteFunding, getFundingActivity, saveFunding, setFundingStage } from '@/app/actions/funding'
import {
  FUNDING_STAGES, GEOGRAPHIES, safeUrl, GEO_LABEL, OPEN_STAGES, RELATIONSHIPS, REL_LABEL, STAGE_LABEL,
  CAUSE_TAGS, FOUND_VIA, FOUND_VIA_LABEL, type FoundVia,
  type FundingActivity, type FundingInput, type FundingRow, type FundingStage, type Geography, type FundingSuggestion, type ProfileField, type Relationship, type SearchStatus,
} from '@/lib/constants/funding'
import FundingReference, { type ReferenceTab } from '@/components/FundingReference'
import GrantsProfile from '@/components/GrantsProfile'
import FundingSuggestions from '@/components/FundingSuggestions'

const money = (n: number | null | undefined) => (n == null ? '—' : '$' + Math.round(n).toLocaleString('en-US'))
const day = (d: string | null) => (d ? new Date(d + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '—')

const STAGE_BADGE: Record<FundingStage, string> = {
  research: 'bg-[#e8f4f7] text-[#0b2b35]',
  intro_call: 'bg-sky-50 text-sky-700',
  loi_drafted: 'bg-sky-50 text-sky-700',
  loi_submitted: 'bg-indigo-50 text-indigo-700',
  invited_to_apply: 'bg-indigo-50 text-indigo-700',
  proposal_submitted: 'bg-violet-50 text-violet-700',
  awarded: 'bg-emerald-50 text-emerald-700',
  declined: 'bg-red-50 text-red-700',
  reporting: 'bg-[#e0f5f8] text-[#028a9e]',
  skipped: 'bg-[#f0f7f8] text-gray-400',
}
const PRIORITY_BADGE: Record<string, string> = { A: 'bg-[#02ACC0] text-white', B: 'bg-[#e0f5f8] text-[#028a9e]', C: 'bg-[#f0f7f8] text-gray-500' }

const EMPTY: FundingInput = { funder: '', priority: 'B', stage: 'research', geography: 'baltimore', relationship: 'none', tags: [], found_via: 'research' }

type SortKey = 'funder' | 'priority' | 'region' | 'stage' | 'ask' | 'prob' | 'next' | 'due'
const SORT_VALUE: Record<SortKey, (r: FundingRow) => string | number | null> = {
  funder: r => r.funder.toLowerCase(),
  priority: r => r.priority,
  region: r => GEOGRAPHIES.indexOf(r.geography),
  stage: r => FUNDING_STAGES.indexOf(r.stage),
  ask: r => r.ask_amount,
  prob: r => r.probability,
  next: r => r.next_step?.toLowerCase() ?? null,
  due: r => r.next_step_due,
}
const SEARCH_FIELDS: (keyof FundingRow)[] = ['funder', 'funder_type', 'fit_notes', 'process_notes', 'eligibility_notes', 'purpose', 'owner', 'next_step', 'ask_size_published']

type TabId = 'pipeline' | 'suggested' | 'profile' | ReferenceTab
const TABS: { id: TabId; label: string }[] = [
  { id: 'pipeline', label: 'Pipeline' },
  { id: 'suggested', label: 'Suggested' },
  { id: 'profile', label: 'Grants profile' },
  { id: 'finances', label: 'CHA finances' },
  { id: 'leverage', label: 'Public leverage' },
  { id: 'plan', label: '90-day plan' },
]
const SUBMITTED_STAGES: FundingStage[] = ['loi_submitted', 'invited_to_apply', 'proposal_submitted', 'awarded', 'reporting']

export default function FundingClient({ initialRows, initialProfile, initialSuggestions, searchStatus }: { initialRows: FundingRow[]; initialProfile: ProfileField[]; initialSuggestions: FundingSuggestion[]; searchStatus: SearchStatus }) {
  const router = useRouter()
  const [, startTransition] = useTransition()
  const [rows, setRows] = useState<FundingRow[]>(initialRows)
  const [stageFilter, setStageFilter] = useState<'active' | 'all' | FundingStage>('active')
  const [priorityFilter, setPriorityFilter] = useState<'all' | 'A' | 'B' | 'C'>('all')
  const [editing, setEditing] = useState<{ id: string | null; form: FundingInput } | null>(null)
  const [activity, setActivity] = useState<FundingActivity[]>([])
  const [note, setNote] = useState('')
  const [tab, setTab] = useState<TabId>('pipeline')
  const [geoFilter, setGeoFilter] = useState<'all' | Geography>('all')
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<{ key: SortKey; dir: 'asc' | 'desc' } | null>(null)
  const [relFilter, setRelFilter] = useState<'all' | 'new' | Relationship>('all')
  const [tagFilter, setTagFilter] = useState('all')
  const [viaFilter, setViaFilter] = useState<'all' | FoundVia>('all')
  const [toast, setToast] = useState('')
  const [error, setError] = useState('')

  // Resync when the server sends fresh rows after router.refresh().
  const [seenInitial, setSeenInitial] = useState(initialRows)
  if (seenInitial !== initialRows) { setSeenInitial(initialRows); setRows(initialRows) }
  const [now] = useState(() => Date.now())
  const todayStr = new Date(now).toISOString().slice(0, 10)
  const soonStr = new Date(now + 14 * 864e5).toISOString().slice(0, 10)

  const openRows = rows.filter(r => OPEN_STAGES.includes(r.stage))
  const weighted = openRows.reduce((s, r) => s + (r.ask_amount ?? 0) * ((r.probability ?? 0) / 100), 0)
  const requested = openRows.reduce((s, r) => s + (r.ask_amount ?? 0), 0)
  const awarded = rows.filter(r => r.stage === 'awarded' || r.stage === 'reporting').reduce((s, r) => s + (r.awarded_amount ?? r.ask_amount ?? 0), 0)
  const inConversation = rows.filter(r => r.stage !== 'research' && r.stage !== 'skipped').length
  const submitted = rows.filter(r => SUBMITTED_STAGES.includes(r.stage)).length
  const dueSoon = rows.filter(r => r.next_step_due && OPEN_STAGES.concat('research').includes(r.stage) && r.next_step_due <= soonStr)

  const visible = rows.filter(r => {
    if (priorityFilter !== 'all' && r.priority !== priorityFilter) return false
    const q = query.trim().toLowerCase()
    if (q && !SEARCH_FIELDS.some(f => String(r[f] ?? '').toLowerCase().includes(q)) && !GEO_LABEL[r.geography].toLowerCase().includes(q) && !r.tags.join(' ').toLowerCase().includes(q)) return false
    if (tagFilter !== 'all' && !r.tags.includes(tagFilter)) return false
    if (viaFilter !== 'all' && r.found_via !== viaFilter) return false
    if (geoFilter !== 'all' && r.geography !== geoFilter) return false
    // 'new' hides funders CHA already has a relationship with, so the list shows only fresh prospects.
    if (relFilter === 'new' ? r.relationship === 'existing' : relFilter !== 'all' && r.relationship !== relFilter) return false
    if (stageFilter === 'active') return r.stage !== 'skipped' && r.stage !== 'declined'
    if (stageFilter === 'all') return true
    return r.stage === stageFilter
  })

  // Empty values always sort last, whichever direction is chosen.
  const sorted = sort ? [...visible].sort((a, b) => {
    const x = SORT_VALUE[sort.key](a), y = SORT_VALUE[sort.key](b)
    if (x == null && y == null) return 0
    if (x == null) return 1
    if (y == null) return -1
    const c = x < y ? -1 : x > y ? 1 : 0
    return sort.dir === 'asc' ? c : -c
  }) : visible

  function toggleSort(key: SortKey) {
    setSort(cur => (!cur || cur.key !== key ? { key, dir: 'asc' } : cur.dir === 'asc' ? { key, dir: 'desc' } : null))
  }

  function showToast(msg: string) { setToast(msg); setTimeout(() => setToast(''), 3000) }

  async function openEdit(r: FundingRow | null) {
    setError(''); setNote(''); setActivity([])
    if (!r) { setEditing({ id: null, form: { ...EMPTY } }); return }
    const { id, updated_at, ...form } = r
    void updated_at
    setEditing({ id, form })
    try { setActivity(await getFundingActivity(id)) } catch { /* log is optional */ }
  }

  function set<K extends keyof FundingInput>(key: K, value: FundingInput[K]) {
    setEditing(e => (e ? { ...e, form: { ...e.form, [key]: value } } : e))
  }

  async function handleSave() {
    if (!editing) return
    setError('')
    try {
      await saveFunding(editing.id, editing.form)
      showToast(editing.id ? 'Funder updated' : 'Funder added')
      setEditing(null)
      startTransition(() => router.refresh())
    } catch (e: unknown) { setError(e instanceof Error ? e.message : 'Something went wrong') }
  }

  async function handleStage(r: FundingRow, stage: FundingStage) {
    const prev = r.stage
    setRows(rs => rs.map(x => (x.id === r.id ? { ...x, stage } : x)))
    try { await setFundingStage(r.id, stage) } catch (e: unknown) {
      setRows(rs => rs.map(x => (x.id === r.id ? { ...x, stage: prev } : x)))
      showToast(e instanceof Error ? e.message : 'Could not update stage')
    }
  }

  async function handleNote() {
    if (!editing?.id || !note.trim()) return
    try {
      await addFundingNote(editing.id, note)
      setNote('')
      setActivity(await getFundingActivity(editing.id))
    } catch (e: unknown) { setError(e instanceof Error ? e.message : 'Could not add note') }
  }

  async function handleDelete() {
    if (!editing?.id) return
    if (!window.confirm(`Delete ${editing.form.funder} and its activity log? This cannot be undone.`)) return
    try {
      await deleteFunding(editing.id)
      setRows(rs => rs.filter(r => r.id !== editing.id))
      setEditing(null)
      showToast('Funder deleted')
    } catch (e: unknown) { setError(e instanceof Error ? e.message : 'Could not delete') }
  }

  const inputCls = 'w-full px-3 py-2 border border-[#d4eef2] rounded-lg text-[13px] focus:outline-none focus:border-[#02ACC0] bg-white'
  const labelCls = 'block text-[11px] font-semibold uppercase tracking-wide text-gray-500 mb-1'

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3 mb-6">
        <div>
          <h1 className="text-[22px] font-bold text-[#0b2b35]">Executive Funding</h1>
          <p className="text-[13px] text-gray-500 mt-0.5">Grant prospects and a reusable grants profile for CHA · super admin only while in testing</p>
        </div>
        {tab === 'pipeline' && (
          <button onClick={() => openEdit(null)} className="bg-[#02ACC0] text-white text-[13px] font-semibold px-4 py-2 rounded-lg hover:bg-[#028a9e] transition-colors">
            + Add Funder
          </button>
        )}
      </div>

      <div className="inline-flex max-w-full gap-1 overflow-x-auto bg-white border border-[#d4eef2] rounded-lg p-1 mb-5" role="tablist" aria-label="Executive Funding sections">
        {TABS.map(t => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}
            className={`whitespace-nowrap px-4 py-1.5 rounded-md text-[13px] font-medium transition-colors ${tab === t.id ? 'bg-[#0b2b35] text-white' : 'text-gray-500 hover:bg-[#f0f7f8]'}`}>
            {t.label}{t.id === 'suggested' && initialSuggestions.length > 0 && <span className="ml-1.5 text-[11px] font-bold bg-[#02ACC0] text-white rounded-full px-1.5 py-0.5">{initialSuggestions.length}</span>}
          </button>
        ))}
      </div>

      {toast && <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 text-[13px] rounded-lg px-4 py-2.5 mb-4">{toast}</div>}

      {tab === 'suggested' ? <FundingSuggestions initialSuggestions={initialSuggestions} status={searchStatus} /> : tab === 'profile' ? <GrantsProfile initialFields={initialProfile} /> : tab !== 'pipeline' ? <FundingReference tab={tab} /> : (<>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-3">
        {[
          { label: 'Weighted pipeline', value: money(weighted), sub: 'ask × probability', cls: 'bg-[#02ACC0] border-[#02ACC0]', text: 'text-white', subText: 'text-white/80' },
          { label: 'Open requests', value: money(requested), sub: `${openRows.length} funders in motion`, cls: 'bg-white border-[#d4eef2]', text: 'text-[#0b2b35]', subText: 'text-gray-400' },
          { label: 'Awarded', value: money(awarded), sub: 'awarded + reporting', cls: 'bg-[#e0f5f8] border-[#b9dfe6]', text: 'text-[#0b2b35]', subText: 'text-[#028a9e]' },
          { label: 'Due in 14 days', value: String(dueSoon.length), sub: dueSoon.length ? dueSoon.map(d => d.funder).slice(0, 2).join(', ') : 'nothing urgent', cls: 'bg-white border-[#d4eef2]', text: 'text-[#0b2b35]', subText: 'text-gray-400' },
        ].map(c => (
          <div key={c.label} className={`border rounded-xl p-4 ${c.cls}`}>
            <p className={`text-[11px] uppercase tracking-wide font-semibold ${c.subText}`}>{c.label}</p>
            <p className={`text-[22px] font-bold mt-1 ${c.text}`}>{c.value}</p>
            <p className={`text-[12px] truncate ${c.subText}`}>{c.sub}</p>
          </div>
        ))}
      </div>
      <p className="text-[12px] text-[#028a9e] font-medium mb-5">6-month goals: {inConversation} of 6+ funder conversations · {submitted} of 3+ LOIs or applications submitted</p>

      <div className="flex flex-wrap gap-2 mb-4">
        <input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search funders, notes, next steps"
          aria-label="Search funders" className={inputCls + ' !w-full sm:!w-[260px]'} />
        <select value={stageFilter} onChange={e => setStageFilter(e.target.value as typeof stageFilter)} className={inputCls + ' !w-auto'}>
          <option value="active">Active (hide declined / not pursuing)</option>
          <option value="all">All stages</option>
          {FUNDING_STAGES.map(s => <option key={s} value={s}>{STAGE_LABEL[s]}</option>)}
        </select>
        <select value={priorityFilter} onChange={e => setPriorityFilter(e.target.value as typeof priorityFilter)} className={inputCls + ' !w-auto'}>
          <option value="all">All priorities</option>
          <option value="A">Priority A</option>
          <option value="B">Priority B</option>
          <option value="C">Priority C</option>
        </select>
        <select value={geoFilter} onChange={e => setGeoFilter(e.target.value as typeof geoFilter)} className={inputCls + ' !w-auto'}>
          <option value="all">All regions</option>
          {GEOGRAPHIES.map(g => <option key={g} value={g}>{GEO_LABEL[g]}</option>)}
        </select>
        <select value={relFilter} onChange={e => setRelFilter(e.target.value as typeof relFilter)} className={inputCls + ' !w-auto'}>
          <option value="all">All relationships</option>
          <option value="new">New prospects only</option>
          {RELATIONSHIPS.map(r => <option key={r} value={r}>{REL_LABEL[r]}</option>)}
        </select>
        <select value={tagFilter} onChange={e => setTagFilter(e.target.value)} className={inputCls + ' !w-auto'} aria-label="Filter by cause">
          <option value="all">All causes</option>
          {CAUSE_TAGS.map(t => <option key={t} value={t}>{t}</option>)}
        </select>
        <select value={viaFilter} onChange={e => setViaFilter(e.target.value as typeof viaFilter)} className={inputCls + ' !w-auto'} aria-label="Filter by where found">
          <option value="all">Found anywhere</option>
          {FOUND_VIA.map(v => <option key={v} value={v}>{FOUND_VIA_LABEL[v]}</option>)}
        </select>
        <a href="https://www.zeffy.com/grant-finder" target="_blank" rel="noopener noreferrer" className="self-center text-[12px] text-[#02ACC0] hover:underline">Search Zeffy Grant Finder ↗</a>
        <a href="https://www.zeffy.com/blog/operational-grants-for-nonprofits" target="_blank" rel="noopener noreferrer" className="self-center text-[12px] text-[#02ACC0] hover:underline">Zeffy guide: operational grants ↗</a>
      </div>

      <div className="bg-white border border-[#d4eef2] rounded-xl overflow-x-auto shadow-sm">
        <table className="w-full text-[13px]">
          <thead>
            <tr className="text-left text-[11px] uppercase tracking-wide bg-[#0b2b35] text-white/80">
              {([
                ['funder', 'Funder', 'px-4 py-3'], ['priority', 'Pri', 'px-3 py-3'], ['region', 'Region', 'px-3 py-3'], ['stage', 'Stage', 'px-3 py-3'],
                ['ask', 'Ask', 'px-3 py-3 text-right'], ['prob', 'Prob.', 'px-3 py-3 text-right'], ['next', 'Next step', 'px-3 py-3'], ['due', 'Due', 'px-3 py-3'],
              ] as [SortKey, string, string][]).map(([key, label, cls]) => (
                <th key={key} className={cls} aria-sort={sort?.key === key ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
                  <button onClick={() => toggleSort(key)} className="uppercase tracking-wide hover:text-white inline-flex items-center gap-1">
                    {label}<span aria-hidden className={sort?.key === key ? 'text-white' : 'text-white/30'}>{sort?.key === key ? (sort.dir === 'asc' ? '▲' : '▼') : '↕'}</span>
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sorted.length === 0 && (
              <tr><td colSpan={8} className="px-4 py-8 text-center text-gray-400">No funders match these filters.</td></tr>
            )}
            {sorted.map(r => (
              <tr key={r.id} className="border-b border-[#f0f7f8] last:border-0 hover:bg-[#f0fafb] cursor-pointer transition-colors" onClick={() => openEdit(r)}>
                <td className="px-4 py-3">
                  <p className="font-semibold text-[#0b2b35]">{r.funder}</p>
                  <p className="text-[11px] text-gray-400">{[r.relationship === 'none' ? null : REL_LABEL[r.relationship], r.funder_type].filter(Boolean).join(' · ')}</p>
                  {(r.tags.length > 0 || r.found_via === 'zeffy') && (
                    <p className="flex flex-wrap gap-1 mt-1">
                      {r.found_via === 'zeffy' && <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${PRIORITY_BADGE.B}`}>Zeffy</span>}
                      {r.tags.map(t => <span key={t} className={`text-[10px] px-1.5 py-0.5 rounded-full ${PRIORITY_BADGE.C}`}>{t}</span>)}
                    </p>
                  )}
                  {(safeUrl(r.website_url) || safeUrl(r.application_url)) && (
                    <p className="text-[11px] mt-0.5 space-x-3" onClick={e => e.stopPropagation()}>
                      {safeUrl(r.website_url) && <a href={safeUrl(r.website_url)!} target="_blank" rel="noopener noreferrer" className="text-[#02ACC0] hover:underline">Website ↗</a>}
                      {safeUrl(r.application_url) && <a href={safeUrl(r.application_url)!} target="_blank" rel="noopener noreferrer" className="text-[#02ACC0] hover:underline">Apply ↗</a>}
                    </p>
                  )}
                </td>
                <td className="px-3 py-3"><span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${PRIORITY_BADGE[r.priority]}`}>{r.priority}</span></td>
                <td className="px-3 py-3 whitespace-nowrap text-gray-600">{GEO_LABEL[r.geography]}</td>
                <td className="px-3 py-3" onClick={e => e.stopPropagation()}>
                  <select value={r.stage} onChange={e => handleStage(r, e.target.value as FundingStage)}
                    className={`text-[12px] font-medium rounded-full px-2 py-1 border-0 ${STAGE_BADGE[r.stage]}`}>
                    {FUNDING_STAGES.map(s => <option key={s} value={s}>{STAGE_LABEL[s]}</option>)}
                  </select>
                </td>
                <td className="px-3 py-3 text-right">{money(r.ask_amount)}</td>
                <td className="px-3 py-3 text-right">{r.probability == null ? '—' : r.probability + '%'}</td>
                <td className="px-3 py-3 max-w-[280px] truncate text-gray-600" title={r.next_step ?? undefined}>{r.next_step ?? '—'}</td>
                <td className={`px-3 py-3 whitespace-nowrap ${r.next_step_due && r.next_step_due < todayStr ? 'text-red-600 font-semibold' : 'text-gray-600'}`}>{day(r.next_step_due)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      </>)}

      {editing && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/30" onClick={() => setEditing(null)}>
          <div className="w-full max-w-[560px] bg-white h-full overflow-y-auto p-6" onClick={e => e.stopPropagation()}>
            <div className="flex items-start justify-between mb-4">
              <h2 className="text-[18px] font-bold text-[#0b2b35]">{editing.id ? 'Edit funder' : 'Add funder'}</h2>
              <button onClick={() => setEditing(null)} className="text-gray-400 hover:text-gray-600 text-[20px] leading-none" aria-label="Close">×</button>
            </div>

            {error && <div className="bg-red-50 border border-red-200 text-red-700 text-[13px] rounded-lg px-3 py-2 mb-3">{error}</div>}

            <div className="space-y-3">
              <div><label className={labelCls}>Funder</label><input className={inputCls} value={editing.form.funder} onChange={e => set('funder', e.target.value)} /></div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className={labelCls}>Type</label><input className={inputCls} value={editing.form.funder_type ?? ''} onChange={e => set('funder_type', e.target.value)} /></div>
                <div><label className={labelCls}>Priority</label>
                  <select className={inputCls} value={editing.form.priority ?? 'B'} onChange={e => set('priority', e.target.value as 'A' | 'B' | 'C')}>
                    <option value="A">A: pursue now</option><option value="B">B: pursue next</option><option value="C">C: long shot</option>
                  </select></div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className={labelCls}>Region</label>
                  <select className={inputCls} value={editing.form.geography ?? 'baltimore'} onChange={e => set('geography', e.target.value as Geography)}>
                    {GEOGRAPHIES.map(g => <option key={g} value={g}>{GEO_LABEL[g]}</option>)}
                  </select></div>
                <div><label className={labelCls}>Relationship</label>
                  <select className={inputCls} value={editing.form.relationship ?? 'none'} onChange={e => set('relationship', e.target.value as Relationship)}>
                    {RELATIONSHIPS.map(r => <option key={r} value={r}>{REL_LABEL[r]}</option>)}
                  </select></div>
              </div>
              <fieldset>
                <legend className={labelCls}>Causes</legend>
                <div className="grid grid-cols-2 gap-1">
                  {CAUSE_TAGS.map(t => (
                    <label key={t} className="flex items-center gap-2 text-[12px] text-gray-700">
                      <input type="checkbox" checked={editing.form.tags?.includes(t) ?? false}
                        onChange={e => set('tags', e.target.checked ? [...(editing.form.tags ?? []), t] : (editing.form.tags ?? []).filter(x => x !== t))} />
                      {t}
                    </label>
                  ))}
                </div>
              </fieldset>
              <div><label className={labelCls}>Found via</label>
                <select className={inputCls} value={editing.form.found_via ?? 'research'} onChange={e => set('found_via', e.target.value as FoundVia)}>
                  {FOUND_VIA.map(v => <option key={v} value={v}>{FOUND_VIA_LABEL[v]}</option>)}
                </select></div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className={labelCls}>Stage</label>
                  <select className={inputCls} value={editing.form.stage ?? 'research'} onChange={e => set('stage', e.target.value as FundingStage)}>
                    {FUNDING_STAGES.map(s => <option key={s} value={s}>{STAGE_LABEL[s]}</option>)}
                  </select></div>
                <div><label className={labelCls}>Owner</label><input className={inputCls} value={editing.form.owner ?? ''} onChange={e => set('owner', e.target.value)} /></div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div><label className={labelCls}>Ask ($)</label><input type="number" min={0} className={inputCls} value={editing.form.ask_amount ?? ''} onChange={e => set('ask_amount', e.target.value === '' ? null : Number(e.target.value))} /></div>
                <div><label className={labelCls}>Probability %</label><input type="number" min={0} max={100} className={inputCls} value={editing.form.probability ?? ''} onChange={e => set('probability', e.target.value === '' ? null : Number(e.target.value))} /></div>
                <div><label className={labelCls}>Awarded ($)</label><input type="number" min={0} className={inputCls} value={editing.form.awarded_amount ?? ''} onChange={e => set('awarded_amount', e.target.value === '' ? null : Number(e.target.value))} /></div>
              </div>
              <div><label className={labelCls}>Purpose of ask</label><input className={inputCls} value={editing.form.purpose ?? ''} onChange={e => set('purpose', e.target.value)} placeholder="e.g. case management gap for PSH residents" /></div>
              <div><label className={labelCls}>Next step</label><input className={inputCls} value={editing.form.next_step ?? ''} onChange={e => set('next_step', e.target.value)} /></div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className={labelCls}>Next step due</label><input type="date" className={inputCls} value={editing.form.next_step_due ?? ''} onChange={e => set('next_step_due', e.target.value)} /></div>
                <div><label className={labelCls}>LOI sent</label><input type="date" className={inputCls} value={editing.form.loi_sent_on ?? ''} onChange={e => set('loi_sent_on', e.target.value)} /></div>
                <div><label className={labelCls}>Proposal due</label><input type="date" className={inputCls} value={editing.form.proposal_due ?? ''} onChange={e => set('proposal_due', e.target.value)} /></div>
                <div><label className={labelCls}>Decision date</label><input type="date" className={inputCls} value={editing.form.decision_date ?? ''} onChange={e => set('decision_date', e.target.value)} /></div>
              </div>
              <div><label className={labelCls}>Fit for CHA</label><textarea rows={3} className={inputCls} value={editing.form.fit_notes ?? ''} onChange={e => set('fit_notes', e.target.value)} /></div>
              <div><label className={labelCls}>Process and timing</label><textarea rows={3} className={inputCls} value={editing.form.process_notes ?? ''} onChange={e => set('process_notes', e.target.value)} /></div>
              <div><label className={labelCls}>Eligibility flags</label><textarea rows={2} className={inputCls} value={editing.form.eligibility_notes ?? ''} onChange={e => set('eligibility_notes', e.target.value)} /></div>
              <div><label className={labelCls}>Funder website</label><input className={inputCls} value={editing.form.website_url ?? ''} onChange={e => set('website_url', e.target.value)} placeholder="https://" /></div>
              <div><label className={labelCls}>Grant / application page</label><input className={inputCls} value={editing.form.application_url ?? ''} onChange={e => set('application_url', e.target.value)} placeholder="https://  (guidelines, LOI form or portal)" /></div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className={labelCls}>Research source</label><input className={inputCls} value={editing.form.source_url ?? ''} onChange={e => set('source_url', e.target.value)} placeholder="https://" /></div>
                <div><label className={labelCls}>Verification</label><input className={inputCls} value={editing.form.verification ?? ''} onChange={e => set('verification', e.target.value)} /></div>
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1">
                {([['Open website', editing.form.website_url], ['Open application page', editing.form.application_url], ['Open research source', editing.form.source_url]] as [string, string | null | undefined][])
                  .filter(([, u]) => safeUrl(u)).map(([label, u]) => (
                    <a key={label} href={safeUrl(u)!} target="_blank" rel="noopener noreferrer" className="text-[12px] text-[#02ACC0] hover:underline">{label} ↗</a>
                  ))}
              </div>
            </div>

            <div className="flex items-center gap-2 mt-5">
              <button onClick={handleSave} className="bg-[#02ACC0] text-white text-[13px] font-semibold px-4 py-2 rounded-lg hover:bg-[#028a9e]">Save</button>
              <button onClick={() => setEditing(null)} className="text-[13px] px-4 py-2 rounded-lg border border-[#d4eef2] text-gray-600">Cancel</button>
              {editing.id && <button onClick={handleDelete} className="ml-auto text-[12px] text-red-600 hover:underline">Delete funder</button>}
            </div>

            {editing.id && (
              <div className="mt-8 border-t border-[#d4eef2] pt-4">
                <h3 className="text-[13px] font-bold text-[#0b2b35] mb-2">Activity log</h3>
                <div className="flex gap-2 mb-3">
                  <input className={inputCls} value={note} onChange={e => setNote(e.target.value)} placeholder="Log a call, email, or decision" onKeyDown={e => { if (e.key === 'Enter') handleNote() }} />
                  <button onClick={handleNote} className="text-[13px] font-semibold px-3 rounded-lg border border-[#02ACC0] text-[#02ACC0]">Add</button>
                </div>
                <ul className="space-y-2">
                  {activity.length === 0 && <li className="text-[12px] text-gray-400">No activity yet.</li>}
                  {activity.map(a => (
                    <li key={a.id} className="text-[12px] text-gray-700 bg-[#f7fcfd] rounded-lg px-3 py-2">
                      {a.note}
                      <span className="block text-[11px] text-gray-400 mt-0.5">{a.author_name ?? 'Unknown'} · {new Date(a.created_at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
