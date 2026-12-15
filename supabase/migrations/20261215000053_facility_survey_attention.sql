-- The sidebar's "Safety Survey" link pulses for a person's next 5 sign-ins until they open the page. These two columns drive that:
--   facility_survey_login_baseline: login_count when the link was switched on for them (null = never pulse)
--   facility_survey_opened_at: set the first time they open /facility-survey (stops the pulse for good)
-- APPLY BEFORE DEPLOYING the code: the portal layout selects both columns by name.
alter table employees add column if not exists facility_survey_login_baseline integer;
alter table employees add column if not exists facility_survey_opened_at timestamptz;

update employees
   set facility_survey_login_baseline = login_count
 where lower(email) = 'agoss@communityhousingmd.org' and has_facility_survey_access and facility_survey_login_baseline is null;
