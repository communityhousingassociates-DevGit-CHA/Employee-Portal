export type Role = 'employee' | 'accounting_manager' | 'ceo' | 'admin'
export type LeaveStatus = 'pending' | 'approved' | 'denied' | 'cancelled'
export type LeaveType = 'PTO' | 'Sick' | 'Personal' | 'Bereavement' | 'Jury Duty' | 'Voting' | 'Workers Comp' | 'Military' | 'Unpaid' | 'Flex Time'
export type YearEndHoliday = 'christmas_eve' | 'new_years_eve'
export type EmployeeType = 'full-time' | 'part-time' | 'consultant'
export type StaffCategory = 'cha_employee' | 'resident_advocate'
export type TimesheetStatus = 'draft' | 'submitted' | 'approved'
export type ExpenseCategory = 'mileage' | 'hotel' | 'airline' | 'meals' | 'entertainment' | 'cash_advance' | 'tolls' | 'conference_fees' | 'rental_car' | 'gratuities' | 'parking' | 'other'
export type ExpenseStatus = 'pending' | 'approved' | 'denied'
export type IssueCategory = 'login' | 'pay_balance' | 'timesheet' | 'leave_request' | 'expense' | 'other'
export type IssueStatus = 'open' | 'reviewed' | 'fixed'

// DB-shaped types — mirror supabase-schema.sql columns exactly.

export interface Employee {
  id: string
  user_id: string | null
  employee_number: number
  first_name: string
  last_name: string
  middle_initial: string | null
  name: string // generated column — read-only, don't write it directly
  email: string
  role: Role
  employee_type: EmployeeType
  staff_category: StaffCategory
  is_super_admin: boolean
  /** Salary amounts, other people's timesheets and submit-on-behalf. Set only by a super admin (setPayrollAccess); see lib/constants/salary-access.ts. */
  has_payroll_access?: boolean
  /** Opens the Facility Safety Survey page. Set by a super admin or migration; see lib/facility-survey.ts. */
  has_facility_survey_access?: boolean
  facility_survey_opened_at?: string | null
  facility_survey_login_baseline?: number | null
  department: string | null
  job_title: string | null
  hire_date: string
  end_date: string | null
  address_line1: string | null
  address_line2: string | null
  city: string | null
  state: string | null
  postal_code: string | null
  avatar_url: string | null
  grant_id: string | null
  is_active: boolean
  is_test_account: boolean
  login_count: number
  force_password_change: boolean
  issues_seen_at: string | null
  pto_uncapped: boolean
  is_exempt: boolean
  is_director: boolean
  year_end_holiday: YearEndHoliday | null
  timesheet_reminder_dismissed_at: string | null
  created_at: string
}

export interface Grant {
  id: string
  name: string
  is_active: boolean
  created_at: string
}

export interface EmployeeSalary {
  id: string
  employee_id: string
  annual_salary: number
  effective_date: string
  note: string | null
  created_by: string | null
  created_at: string
}

export interface MileageRate {
  id: string
  year: number
  rate_per_mile: number
  updated_at: string
  updated_by: string | null
}

export type ExpenseEventAction = 'submitted' | 'submitted_on_behalf' | 'approved' | 'denied'

export interface ExpenseEvent {
  id: string
  expense_id: string
  action: ExpenseEventAction
  actor_id: string | null
  actor_name: string | null
  actor_role: string | null
  reason_code: string | null
  note: string | null
  backfilled: boolean
  created_at: string
}

export interface Expense {
  id: string
  employee_id: string
  category: ExpenseCategory
  expense_date: string
  description: string | null
  miles: number | null
  rate_per_mile: number | null
  amount: number
  receipt_url: string | null
  grant_id: string | null
  status: ExpenseStatus
  approver_id: string | null
  approved_at: string | null
  deny_reason: string | null
  /** Set when a named administrator entered this for the employee (an exception to the employee entering it). */
  submitted_by?: string | null
  submitted_by_name?: string | null
  on_behalf_reason_code?: string | null
  on_behalf_note?: string | null
  /** Audit trail, oldest first (present on results from the expense actions). */
  events?: ExpenseEvent[]
  created_at: string
}

export interface IssueReport {
  id: string
  ticket_no: number
  employee_id: string
  category: IssueCategory
  description: string
  page_url: string | null
  attachment_url: string | null
  status: IssueStatus
  reviewed_by: string | null
  reviewed_at: string | null
  fixed_by: string | null
  fixed_at: string | null
  fix_notes: string | null
  created_at: string
}

export interface LeaveBalance {
  id: string
  employee_id: string
  pto_hours: number
  sick_hours: number
  personal_hours: number
  flex_hours: number
  updated_at: string
}

export type LeaveEventAction = 'submitted' | 'submitted_on_behalf' | 'adjusted_on_behalf' | 'auto_approved' | 'approved' | 'denied' | 'cancelled'

export interface LeaveEvent {
  id: string
  request_id: string
  action: LeaveEventAction
  actor_id: string | null
  actor_name: string | null
  actor_role: string | null
  note: string | null
  backfilled: boolean
  created_at: string
  /** Present when the actor signed: the name signed, their employee number, and the wording they agreed to. */
  signature_name: string | null
  signer_employee_number: number | null
  attestation: string | null
  /** For submitted_on_behalf: why the admin completed it for the employee. */
  reason_code: string | null
}

export interface LeaveRequest {
  id: string
  employee_id: string
  leave_type: LeaveType
  start_date: string
  end_date: string
  hours: number
  note: string | null
  attachment_url: string | null
  deny_reason: string | null
  status: LeaveStatus
  approver_id: string | null
  approved_at: string | null
  employee_signed_at: string | null
  approver_signed_at: string | null
  balance_deducted_at?: string | null
  /** Audit trail, oldest first (present on results from the approvals actions). */
  events?: LeaveEvent[]
  /** Name of the manager who approved/denied it (present on results from the approvals actions). */
  approver_name?: string | null
  /** Set when an admin completed this for the employee (an exception to submitting directly). */
  submitted_by?: string | null
  submitted_by_name?: string | null
  on_behalf_reason_code?: string | null
  on_behalf_note?: string | null
  /** Day-by-day hours (present on results from the leave actions). */
  days?: { date: string; hours: number }[]
  created_at: string
}

export interface Timesheet {
  id: string
  employee_id: string
  period_start: string
  period_end: string
  status: TimesheetStatus
  employee_signed_at: string | null
  approver_id: string | null
  approved_at: string | null
  return_reason: string | null
  correction_requested_at: string | null
  correction_note: string | null
  submitted_by?: string | null
  on_behalf_reason_code?: string | null
  on_behalf_note?: string | null
  created_at: string
}

export interface TimesheetRow {
  id: string
  timesheet_id: string
  work_date: string
  description: string | null
  regular_hours: number
  leave_hours: number
  holiday_hours: number
  holiday_worked_hours: number
  tag_ids: string[]
  leave_type: LeaveType | null
}

export interface AccrualLogEntry {
  id: string
  employee_id: string
  accrual_type: 'pto' | 'sick'
  hours: number
  period_start: string
  created_at: string
}

export type NotificationKind = 'approval_needed' | 'approved' | 'denied' | 'returned' | 'cancelled' | 'on_behalf' | 'submitted' | 'message'

export interface PortalNotification {
  id: string
  employee_id: string
  kind: NotificationKind
  title: string
  body: string | null
  link: string | null
  created_at: string
  read_at: string | null
}

export type TimesheetEventAction = 'submitted' | 'submitted_on_behalf' | 'edited_on_behalf' | 'manual_edit' | 'approved' | 'returned' | 'reopened' | 'override_reopened' | 'correction_requested' | 'leave_reopened' | 'leave_held' | 'tags_changed'

export interface TimesheetEvent {
  id: string
  timesheet_id: string
  actor_id: string | null
  action: TimesheetEventAction
  reason_code: string | null
  note: string | null
  changes?: TimesheetChange[] | null
  created_at: string
}

/** One field changed by a manual edit, as stored on the audit event. `from`/`to` are display strings. */
export interface TimesheetChange { date: string; field: string; from: string; to: string }

/** Who signed a timesheet and what happened to it — for the signatures section at the bottom of a submitted timesheet. */
export interface TimesheetAudit {
  /** Name and role of the administrator who completed it for the employee (an exception); null when the employee submitted it. */
  submitted_by_name: string | null
  submitted_by_role: string | null
  approver_name: string | null
  approver_role: string | null
  events: { id: string; action: TimesheetEventAction; reason_code: string | null; note: string | null; changes?: TimesheetChange[] | null; created_at: string; actor_name: string | null; actor_role: string | null; signature_name: string | null; attestation: string | null }[]
}

/** A timesheet as shown to an approver: with its daily rows, audit history, and lock state. */
export interface TimesheetForReview extends Timesheet {
  employee_name: string
  /** Name of the admin who completed it for the employee (an exception), when it was not submitted by the employee. */
  submitted_by_name?: string | null
  employee_type: string
  year_end_holiday: YearEndHoliday | null
  timesheet_rows: { id: string; work_date: string; regular_hours: number; leave_hours: number; holiday_hours: number; tag_ids: string[]; leave_type: LeaveType | null; description: string | null }[]
  events: { id: string; action: TimesheetEventAction; reason_code: string | null; note: string | null; created_at: string; actor_name: string | null }[]
  /** 'closed' when accounting has closed the dates (reopening then needs the CEO override); null = open. */
  lock_reason: 'closed' | null
}

/** A hand-picked tag from the managed list (see timesheet_tags). */
export interface TimesheetTag {
  id: string
  name: string
  color: string
  description: string | null
  code: string | null
  is_active: boolean
}
