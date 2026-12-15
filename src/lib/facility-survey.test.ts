import { describe, expect, it } from 'vitest'
import { cleanSurveyData, hasFacilitySurveyAccess, canReviewFacilitySurveys } from './facility-survey'

describe('cleanSurveyData', () => {
  it('keeps known fields and list rows, drops unknown keys and empty rows', () => {
    const out = cleanSurveyData({
      assembly_point: 'North corner of the lot', bogus: 'x',
      rooms: [{ name: 'Office 1', use: 'desks', notes: '', extra: 'no' }, { name: '', use: '', notes: '' }],
    })
    expect(out).toEqual({ assembly_point: 'North corner of the lot', rooms: [{ name: 'Office 1', use: 'desks', notes: '' }] })
  })
  it('bounds long text and rejects non-objects', () => {
    expect((cleanSurveyData({ anything_else: 'a'.repeat(9000) }).anything_else as string).length).toBe(4000)
    expect(cleanSurveyData(null)).toEqual({})
    expect(cleanSurveyData('x')).toEqual({})
  })
})

describe('access', () => {
  it('opens the survey only for flagged people and super admins', () => {
    expect(hasFacilitySurveyAccess({ has_facility_survey_access: true })).toBe(true)
    expect(hasFacilitySurveyAccess({ is_super_admin: true })).toBe(true)
    expect(hasFacilitySurveyAccess({ has_facility_survey_access: false, is_super_admin: false })).toBe(false)
    expect(hasFacilitySurveyAccess(null)).toBe(false)
  })
  it('lets only super admin, ceo and admin review submissions', () => {
    expect(canReviewFacilitySurveys({ role: 'employee' })).toBe(false)
    expect(canReviewFacilitySurveys({ role: 'accounting_manager' })).toBe(false)
    expect(canReviewFacilitySurveys({ role: 'ceo' })).toBe(true)
  })
})

import { shouldPulseFacilitySurvey } from './facility-survey'
describe('shouldPulseFacilitySurvey', () => {
  const base = { has_facility_survey_access: true, facility_survey_opened_at: null, facility_survey_login_baseline: 10 }
  it('pulses for the next 5 sign-ins, then stops', () => {
    expect(shouldPulseFacilitySurvey({ ...base, login_count: 10 })).toBe(true)
    expect(shouldPulseFacilitySurvey({ ...base, login_count: 15 })).toBe(true)
    expect(shouldPulseFacilitySurvey({ ...base, login_count: 16 })).toBe(false)
  })
  it('stops once opened, and never pulses without access or a baseline', () => {
    expect(shouldPulseFacilitySurvey({ ...base, login_count: 11, facility_survey_opened_at: '2026-12-16T00:00:00Z' })).toBe(false)
    expect(shouldPulseFacilitySurvey({ ...base, login_count: 11, has_facility_survey_access: false })).toBe(false)
    expect(shouldPulseFacilitySurvey({ ...base, login_count: 11, facility_survey_login_baseline: null })).toBe(false)
  })
})
