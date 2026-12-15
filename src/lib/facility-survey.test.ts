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
