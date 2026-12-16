-- CHA Employee Portal — Migration 054: cause tags and discovery source on funders
-- Tag names match the Zeffy Grant Finder cause categories. The assignments below are CHA's own, made from each funder's fit notes; they are not Zeffy data.
alter table funding_pipeline add column if not exists tags text[] not null default '{}';
alter table funding_pipeline add column if not exists found_via text not null default 'research' check (found_via in ('research','zeffy','ai_search','referral'));

update funding_pipeline set tags = array['Affordable Housing Initiatives','Homeless Shelters'] where funder like 'Baltimore Community Foundation + Weinberg%' and tags = '{}';
update funding_pipeline set tags = array['Affordable Housing Initiatives'] where funder like 'Harry and Jeanette Weinberg%' and tags = '{}';
update funding_pipeline set tags = array['Affordable Housing Initiatives','Human Services'] where funder like 'Abell Foundation%' and tags = '{}';
update funding_pipeline set tags = array['Affordable Housing Initiatives','Human Services'] where funder like 'France-Merrick%' and tags = '{}';
update funding_pipeline set tags = array['Affordable Housing Initiatives'] where funder like 'Goldseker%' and tags = '{}';
update funding_pipeline set tags = array['Affordable Housing Initiatives'] where funder like 'Corporation for Supportive Housing%' and tags = '{}';
update funding_pipeline set tags = array['Affordable Housing Initiatives','Mental Health Organizations'] where funder like 'Hospital system partnership%' and tags = '{}';
update funding_pipeline set tags = array['Affordable Housing Initiatives'] where funder like 'Annie E. Casey%' and tags = '{}';
update funding_pipeline set tags = array['Mental Health Organizations'] where funder like 'Hoffberger%' and tags = '{}';
update funding_pipeline set tags = array['Affordable Housing Initiatives','Homeless Shelters'] where funder like 'Conrad N. Hilton%' and tags = '{}';
update funding_pipeline set tags = array['Human Services'] where funder like 'M&T Charitable%' and tags = '{}';
update funding_pipeline set tags = array['Affordable Housing Initiatives','Human Services'] where funder like 'Maryland Community Investment%' and tags = '{}';
update funding_pipeline set tags = array['Mental Health Organizations'] where funder like 'CareFirst%' and tags = '{}';
update funding_pipeline set tags = array['Affordable Housing Initiatives'] where funder like 'Bank of America%' and tags = '{}';
update funding_pipeline set tags = array['Mental Health Organizations','Social Services'] where funder like 'UnitedHealthcare%' and tags = '{}';
update funding_pipeline set tags = array['Mental Health Organizations'] where funder like 'Maryland Community Health Resources%' and tags = '{}';
update funding_pipeline set tags = array['Mental Health Organizations','Affordable Housing Initiatives'] where funder like 'Maryland Behavioral Health%' and tags = '{}';
update funding_pipeline set tags = array['Affordable Housing Initiatives'] where funder like 'HUD Section 811%' and tags = '{}';
update funding_pipeline set tags = array['Homeless Shelters','Mental Health Organizations','Substance Abuse Treatment Programs'] where funder like 'SAMHSA%' and tags = '{}';
update funding_pipeline set tags = array['Affordable Housing Initiatives'] where funder like 'Wells Fargo%' and tags = '{}';
update funding_pipeline set tags = array['Mental Health Organizations','Addiction Recovery Programs','Substance Abuse Treatment Programs'] where funder like 'Elevance%' and tags = '{}';
update funding_pipeline set tags = array['Affordable Housing Initiatives'] where funder like 'PNC%' and tags = '{}';
update funding_pipeline set tags = array['Mental Health Organizations'] where funder like 'Peg%' and tags = '{}';
update funding_pipeline set tags = array['Affordable Housing Initiatives'] where funder like 'Morris and Gwendolyn%' and tags = '{}';
update funding_pipeline set tags = array['Affordable Housing Initiatives','Homeless Shelters'] where funder like 'Melville%' and tags = '{}';
update funding_pipeline set tags = array['Affordable Housing Initiatives'] where funder like 'Capital One%' and tags = '{}';
update funding_pipeline set tags = array['Affordable Housing Initiatives'] where funder like 'Home Depot%' and tags = '{}';
