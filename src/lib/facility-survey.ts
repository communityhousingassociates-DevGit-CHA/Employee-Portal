// The Facility Safety Survey is defined as data so one definition drives the form, the admin review page and the notification email.
// To reuse it for another site, change SURVEY_SECTIONS / PHOTO_SLOTS — nothing else needs to know the questions.

export type FieldType = 'text' | 'textarea' | 'choice'
export type SurveyField = { key: string; label: string; type: FieldType; hint?: string; options?: string[] }
export type ListColumn = { key: string; label: string; placeholder?: string }
export type SurveyList = { key: string; label: string; hint?: string; addLabel: string; columns: ListColumn[] }
export type SurveySection = { id: string; title: string; intro?: string; fields: SurveyField[]; lists?: SurveyList[] }
export type PhotoSlot = { key: string; label: string; hint: string; multi: boolean; allowPdf?: boolean }

const YNU = ['Yes', 'No', 'Not sure']

export const SURVEY_SECTIONS: SurveySection[] = [
  {
    id: 'rooms',
    title: 'Rooms',
    intro: 'List every room, hallway-side closet and bathroom in the suite as you walk through. Use the same names you used in magicplan.',
    fields: [],
    lists: [{
      key: 'rooms', label: 'Rooms', addLabel: 'Add a room',
      columns: [
        { key: 'name', label: 'Room name', placeholder: 'e.g. Office 1' },
        { key: 'use', label: 'What it is used for', placeholder: 'e.g. staff office, 2 desks' },
        { key: 'notes', label: 'Notes', placeholder: 'Windows, doors, anything unusual' },
      ],
    }],
  },
  {
    id: 'exits',
    title: 'Exits and routes',
    fields: [
      { key: 'exits_outside', label: 'Which doors lead directly outside?', type: 'textarea', hint: 'Name the room or hallway each one is in.' },
      { key: 'fire_escape_opens', label: 'Does the fire escape door open easily from the inside and stay unlocked during business hours?', type: 'choice', options: YNU },
      { key: 'fire_escape_clear', label: 'Is the fire escape stairway clear and usable?', type: 'choice', options: YNU },
      { key: 'fire_escape_notes', label: 'Anything stored on or blocking the fire escape door or stairs?', type: 'textarea' },
      { key: 'door_swing', label: 'Door swing and locks', type: 'textarea', hint: 'Note any door that opens inward, and any door that is normally kept locked.' },
      { key: 'second_exit', label: 'Is there a second way out from every room?', type: 'textarea', hint: 'Which routes would people take to get out?' },
      { key: 'elevator_sign', label: 'Is the elevator posted "do not use in fire"?', type: 'choice', options: [...YNU, 'No elevator'] },
    ],
  },
  {
    id: 'equipment',
    title: 'Fire equipment',
    fields: [
      { key: 'smoke_detectors', label: 'Smoke detectors and alarms', type: 'textarea', hint: 'Where they are, and whether any are missing or beeping.' },
      { key: 'pull_stations', label: 'Pull stations and alarm panel', type: 'textarea', hint: 'Where, if there are any.' },
      { key: 'exit_signs', label: 'Exit signs and emergency lights', type: 'textarea', hint: 'Where they are, and whether they light up.' },
      { key: 'sprinklers', label: 'Are there sprinklers?', type: 'choice', options: YNU },
    ],
    lists: [{
      key: 'extinguishers', label: 'Fire extinguishers', addLabel: 'Add an extinguisher',
      hint: 'Check the tag for the type and the date of the last inspection.',
      columns: [
        { key: 'location', label: 'Where it is mounted', placeholder: 'e.g. hallway by Office 3' },
        { key: 'type', label: 'Type', placeholder: 'e.g. ABC' },
        { key: 'inspected', label: 'Last inspection date', placeholder: 'e.g. 03/2026' },
      ],
    }],
  },
  {
    id: 'other',
    title: 'Other emergency items',
    fields: [
      { key: 'first_aid_aed', label: 'First aid kit and AED', type: 'textarea', hint: 'Where they are kept, if you have them.' },
      { key: 'shutoffs', label: 'Electrical panel and any gas or water shutoffs', type: 'textarea', hint: 'Where each one is.' },
      { key: 'mobility', label: 'Where would someone with limited mobility need help getting out?', type: 'textarea', hint: 'Upper floors, the long hallway, the stairs.' },
    ],
  },
  {
    id: 'questions',
    title: 'Questions only you can answer',
    fields: [
      { key: 'suite_boundaries', label: 'Is the whole space Suite B, or only part of it?', type: 'textarea' },
      { key: 'assembly_point', label: 'Where should everyone meet outside once they are out?', type: 'textarea', hint: 'For example a corner of the parking lot. Well away from the building and not blocking fire trucks.' },
      { key: 'other_floors', label: 'Is there more than one floor that needs a plan?', type: 'textarea' },
      { key: 'remodel', label: 'Who did the remodel, and who is the landlord or property manager?', type: 'textarea', hint: 'The city lists Glenmore Housing, Inc. as owner. They may already have current drawings.' },
      { key: 'permit', label: 'Is this plan needed for the Use and Occupancy application (BUSE-26-006541)? Is there a deadline or inspection date?', type: 'textarea' },
      { key: 'format_requirements', label: 'Has the fire marshal or your insurer asked for a specific format?', type: 'textarea' },
      { key: 'headcount', label: 'Roughly how many staff and visitors are in the suite at once?', type: 'text' },
      { key: 'anything_else', label: 'Anything else we should know?', type: 'textarea' },
    ],
  },
]

export const PHOTO_SLOTS: PhotoSlot[] = [
  { key: 'scan_export', label: 'magicplan scan export', hint: 'The exported floor plan (PDF or image) from magicplan.', multi: true, allowPdf: true },
  { key: 'fire_escape_inside', label: 'Fire escape door, inside', hint: 'Inside view with the door closed.', multi: false },
  { key: 'fire_escape_open', label: 'Fire escape door, open', hint: 'Open, showing the landing and stairs outside.', multi: false },
  { key: 'fire_escape_outside', label: 'Fire escape, outside view', hint: 'From the ground, if you can get there.', multi: false },
  { key: 'exit_doors', label: 'Every exit door', hint: 'One photo per door from inside, with the exit sign in view if there is one.', multi: true },
  { key: 'extinguishers', label: 'Fire extinguishers', hint: 'A wide shot of where it is mounted, then a close-up of the tag.', multi: true },
  { key: 'exit_signs', label: 'Exit signs and emergency lights', hint: 'Each one, with a wide shot of where it sits.', multi: true },
  { key: 'detectors_pull', label: 'Smoke detectors and pull stations', hint: 'Each one, wide shot then close-up.', multi: true },
  { key: 'alarm_panel', label: 'Alarm panel', hint: 'The front of the panel, including any lights or labels.', multi: false },
  { key: 'hallways', label: 'Hallways', hint: 'Stand at each end of every hallway and shoot down its length.', multi: true },
  { key: 'stairs_elevator', label: 'Stairs and elevator', hint: 'Top and bottom of the stairs; the elevator doors and any fire warning sign.', multi: true },
  { key: 'safety_items', label: 'First aid kit, AED and shutoffs', hint: 'Each item with a wide shot that shows where it is.', multi: true },
  { key: 'assembly_point', label: 'Outside meeting spot', hint: 'Your suggested assembly point, showing where it is in relation to the building.', multi: false },
  { key: 'room_signs', label: 'Room signs', hint: 'Any sign that names a room, so we use the right names on the map.', multi: true },
  { key: 'rooms_overview', label: 'Room overviews (optional)', hint: 'One photo of each room from the doorway.', multi: true },
  { key: 'remodel_drawings', label: 'Remodel drawings or the old plan (optional)', hint: 'Anything that shows the current layout.', multi: true, allowPdf: true },
]

export type ListRow = Record<string, string>
export type SurveyData = Record<string, string | ListRow[]>

const MAX_TEXT = 4000
const MAX_ROWS = 60

/** Keeps only known keys and bounded strings, so a saved draft can't carry arbitrary junk or an enormous payload. */
export function cleanSurveyData(input: unknown): SurveyData {
  const out: SurveyData = {}
  if (!input || typeof input !== 'object') return out
  const src = input as Record<string, unknown>
  for (const s of SURVEY_SECTIONS) {
    for (const f of s.fields) {
      const v = src[f.key]
      if (typeof v === 'string' && v.trim()) out[f.key] = v.slice(0, MAX_TEXT)
    }
    for (const l of s.lists ?? []) {
      const rows = src[l.key]
      if (!Array.isArray(rows)) continue
      const cleaned: ListRow[] = []
      for (const r of rows.slice(0, MAX_ROWS)) {
        if (!r || typeof r !== 'object') continue
        const row: ListRow = {}
        for (const c of l.columns) {
          const v = (r as Record<string, unknown>)[c.key]
          row[c.key] = typeof v === 'string' ? v.slice(0, 500) : ''
        }
        if (Object.values(row).some(v => v.trim())) cleaned.push(row)
      }
      if (cleaned.length) out[l.key] = cleaned
    }
  }
  return out
}

export const PHOTO_SLOT_KEYS = new Set(PHOTO_SLOTS.map(s => s.key))

/** Who can open the survey: a super admin, or anyone a super admin (or the migration) flagged. */
export function hasFacilitySurveyAccess(employee: { is_super_admin?: boolean | null; has_facility_survey_access?: boolean | null } | null | undefined): boolean {
  return !!employee && (employee.is_super_admin === true || employee.has_facility_survey_access === true)
}

/** How many sign-ins after being switched on the Safety Survey link keeps pulsing, if it has not been opened. */
export const SURVEY_PULSE_LOGINS = 5

/** True while the link should pulse: flagged, never opened, and within the next 5 sign-ins since it was switched on. */
export function shouldPulseFacilitySurvey(e: { has_facility_survey_access?: boolean | null; facility_survey_opened_at?: string | null; facility_survey_login_baseline?: number | null; login_count?: number | null } | null | undefined): boolean {
  if (!e || e.has_facility_survey_access !== true || e.facility_survey_opened_at) return false
  if (e.facility_survey_login_baseline == null) return false
  return (e.login_count ?? 0) - e.facility_survey_login_baseline <= SURVEY_PULSE_LOGINS
}

/** Who can review every submitted survey and its photos. */
export function canReviewFacilitySurveys(employee: { role: string; is_super_admin?: boolean | null } | null | undefined): boolean {
  return !!employee && (employee.is_super_admin === true || employee.role === 'ceo' || employee.role === 'admin')
}
