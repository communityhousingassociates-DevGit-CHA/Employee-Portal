import { redirect } from 'next/navigation'
import { getCurrentEmployee } from '@/lib/auth/session'
import { canReviewFacilitySurveys, PHOTO_SLOTS, SURVEY_SECTIONS } from '@/lib/facility-survey'
import { getAllSurveysForReview } from '@/app/actions/facility-survey'

export const dynamic = 'force-dynamic'

export default async function FacilitySurveysAdminPage() {
  const employee = await getCurrentEmployee()
  if (!employee || !canReviewFacilitySurveys(employee)) redirect('/admin')
  const surveys = await getAllSurveysForReview()
  return (
    <div className="max-w-4xl">
      <h1 className="text-[22px] font-bold text-[#0b2b35]">Facility Surveys</h1>
      <p className="text-[13px] text-gray-500 mt-0.5 mb-6">Walk-through answers and photos submitted for fire escape and evacuation plans. Photo links refresh each time you open this page.</p>
      {surveys.length === 0 && <div className="bg-white rounded-xl border border-[#d4eef2] p-6 text-[13px] text-gray-500">No surveys yet.</div>}
      <div className="flex flex-col gap-6">
        {surveys.map(s => {
          const emp = Array.isArray(s.employee) ? s.employee[0] : s.employee
          return (
            <section key={s.id} className="bg-white rounded-xl border border-[#d4eef2] p-6">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-[16px] font-bold text-[#0b2b35]">{s.title}</h2>
                <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${s.status === 'submitted' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>{s.status === 'submitted' ? 'Submitted' : 'In progress'}</span>
              </div>
              <p className="text-[12px] text-gray-500 mb-4">{emp?.name} ({emp?.email}) · last updated {new Date(s.updated_at).toLocaleString('en-US', { timeZone: 'America/New_York' })} ET · {s.photos.length} files</p>
              <table className="w-full text-[13px] border-collapse"><tbody>
                {SURVEY_SECTIONS.flatMap(sec => sec.fields).filter(f => typeof s.data[f.key] === 'string').map(f => (
                  <tr key={f.key} className="border-t border-[#f0f7f8]"><td className="py-2 pr-3 text-gray-500 align-top w-2/5">{f.label}</td><td className="py-2 whitespace-pre-wrap">{s.data[f.key] as string}</td></tr>
                ))}
              </tbody></table>
              {SURVEY_SECTIONS.flatMap(sec => sec.lists ?? []).filter(l => Array.isArray(s.data[l.key])).map(l => (
                <div key={l.key} className="mt-4">
                  <div className="text-[12px] font-semibold text-[#0b2b35] mb-1">{l.label}</div>
                  <ul className="list-disc pl-5 text-[13px]">{(s.data[l.key] as Record<string, string>[]).map((r, i) => <li key={i}>{l.columns.map(c => r[c.key]).filter(Boolean).join(' · ')}</li>)}</ul>
                </div>
              ))}
              {PHOTO_SLOTS.map(slot => {
                const mine = s.photos.filter(p => p.slot === slot.key)
                if (!mine.length) return null
                return (
                  <div key={slot.key} className="mt-5">
                    <div className="text-[12px] font-semibold text-[#0b2b35] mb-1.5">{slot.label}</div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {mine.map(p => (
                        <a key={p.id} href={p.url ?? '#'} target="_blank" rel="noreferrer" className="flex flex-col gap-1">
                          <div className="aspect-[4/3] rounded-md overflow-hidden bg-gray-100 flex items-center justify-center">
                            {/\.pdf$/i.test(p.file_name) || !p.url
                              ? <span className="text-[11px] text-gray-500 px-2 text-center break-all">{p.file_name || 'File'}</span>
                              // eslint-disable-next-line @next/next/no-img-element
                              : <img src={p.url} alt={p.caption || p.file_name} className="w-full h-full object-cover" />}
                          </div>
                          {p.caption && <span className="text-[11px] text-gray-500">{p.caption}</span>}
                        </a>
                      ))}
                    </div>
                  </div>
                )
              })}
            </section>
          )
        })}
      </div>
    </div>
  )
}
