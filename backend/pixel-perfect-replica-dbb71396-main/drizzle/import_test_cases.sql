-- ============================================================
-- STEP 1: Create test-dataset tables
-- ============================================================
create table if not exists test_cases (
  case_id text primary key, title text, description text,
  today date, uploaded_types text[]
);
create table if not exists ids (
  case_id text primary key references test_cases(case_id) on delete cascade,
  full_name text, birth_date date, id_type text, id_number text,
  id_expiry_date date, nationality text
);
create table if not exists payslips (
  case_id text primary key references test_cases(case_id) on delete cascade,
  full_name text, employer text, net_monthly_income numeric, gross_monthly_income numeric,
  pay_period_end date, contract_type text, employment_start_date date, bank_iban text
);
create table if not exists loan_applications (
  case_id text primary key references test_cases(case_id) on delete cascade,
  full_name text, employer text, declared_monthly_income numeric, contract_type text,
  loan_purpose text, existing_monthly_debts numeric, loan_amount numeric,
  loan_duration_months int, loan_start_date date
);
create table if not exists health_questionnaires (
  case_id text primary key references test_cases(case_id) on delete cascade,
  full_name text, birth_date date, height_cm numeric, weight_kg numeric, smoker boolean,
  has_chronic_condition boolean, has_hospitalization_5y boolean,
  has_dangerous_activity boolean, signature_present boolean, date_signed date
);
create table if not exists expected_results (
  case_id text primary key references test_cases(case_id) on delete cascade,
  overall text, age_at_application int, monthly_installment numeric, debt_ratio numeric,
  loan_to_annual_income numeric, income_gap numeric, bmi numeric, seniority_months int
);
create table if not exists expected_rules (
  id bigint generated always as identity primary key,
  case_id text references test_cases(case_id) on delete cascade,
  rule_id text, severity text
);

-- ============================================================
-- STEP 2: Insert test_cases
-- ============================================================
insert into test_cases (case_id, title, description, today, uploaded_types) values
('CASE_01','Clean standard','Permanent employee, small loan, all consistent. Expect GREEN.','2026-11-29','{id,payslip,loan_application,health_questionnaire}'),
('CASE_02','Clean self-employed young','Self-employed 28y, 4y seniority, small loan. Expect GREEN.','2026-11-29','{id,payslip,loan_application,health_questionnaire}'),
('CASE_03','Payslip missing','Bank-required document absent.','2026-11-29','{id,loan_application,health_questionnaire}'),
('CASE_04','Health questionnaire missing','Insurer-required document absent.','2026-11-29','{id,payslip,loan_application}'),
('CASE_05','Unsigned + future-dated questionnaire','Signature missing and date_signed after today.','2026-11-29','{id,payslip,loan_application,health_questionnaire}'),
('CASE_06','ID expiring soon','ID expires 21 days after loan start.','2026-11-29','{id,payslip,loan_application,health_questionnaire}'),
('CASE_07','ID type not accepted','Driver license used as ID.','2026-11-29','{id,payslip,loan_application,health_questionnaire}'),
('CASE_08','Loan far above annual income','230k loan on 36k annual net income (6.4x).','2026-11-29','{id,payslip,loan_application,health_questionnaire}'),
('CASE_09','Income below minimum','Net income 900 < 1000 minimum.','2026-11-29','{id,payslip,loan_application,health_questionnaire}'),
('CASE_10','Debt ratio high (orange)','Debt ratio between 35% and 45%.','2026-11-29','{id,payslip,loan_application,health_questionnaire}'),
('CASE_11','Debt ratio critical (red)','Existing debts push ratio above 45%.','2026-11-29','{id,payslip,loan_application,health_questionnaire}'),
('CASE_12','Contract type not accepted','Internship contract on both documents.','2026-11-29','{id,payslip,loan_application,health_questionnaire}'),
('CASE_13','Seniority too short','Permanent contract, 4 months seniority (min 6).','2026-11-29','{id,payslip,loan_application,health_questionnaire}'),
('CASE_14','Old payslip + odd net/gross','Payslip 121 days old, net/gross ratio 0.50.','2026-11-29','{id,payslip,loan_application,health_questionnaire}'),
('CASE_15','Employer and contract mismatch','Application differs from payslip on employer and contract type.','2026-11-29','{id,payslip,loan_application,health_questionnaire}'),
('CASE_16','Income mismatch minor','Declared 3300 vs payslip 3000 (~9%).','2026-11-29','{id,payslip,loan_application,health_questionnaire}'),
('CASE_17','Income mismatch major','Declared 4000 vs payslip 3000 (25%).','2026-11-29','{id,payslip,loan_application,health_questionnaire}'),
('CASE_18','Applicant too old','67 years old at subscription.','2026-11-29','{id,payslip,loan_application,health_questionnaire}'),
('CASE_19','BMI review + smoker + chronic condition','BMI ~32.9, smoker, chronic condition declared.','2026-11-29','{id,payslip,loan_application,health_questionnaire}'),
('CASE_20','BMI referral + big loan + stale date','BMI ~46.9, loan 180k, hospitalization, questionnaire 9 months old.','2026-11-29','{id,payslip,loan_application,health_questionnaire}')
on conflict (case_id) do nothing;

-- ============================================================
-- STEP 3: Insert ids
-- ============================================================
insert into ids (case_id, full_name, birth_date, id_type, id_number, id_expiry_date, nationality) values
('CASE_01','Amine Ben Salah','1990-05-12','national_id','07123456','2031-03-01','TN'),
('CASE_02','Ines Trabelsi','1998-08-20','national_id','07123456','2031-03-01','TN'),
('CASE_03','Amine Ben Salah','1990-05-12','national_id','07123456','2031-03-01','TN'),
('CASE_04','Amine Ben Salah','1990-05-12','national_id','07123456','2031-03-01','TN'),
('CASE_05','Amine Ben Salah','1990-05-12','national_id','07123456','2031-03-01','TN'),
('CASE_06','Amine Ben Salah','1990-05-12','national_id','07123456','2027-01-05','TN'),
('CASE_07','Amine Ben Salah','1990-05-12','driver_license','07123456','2031-03-01','TN'),
('CASE_08','Amine Ben Salah','1990-05-12','national_id','07123456','2031-03-01','TN'),
('CASE_09','Amine Ben Salah','1990-05-12','national_id','07123456','2031-03-01','TN'),
('CASE_10','Amine Ben Salah','1990-05-12','national_id','07123456','2031-03-01','TN'),
('CASE_11','Amine Ben Salah','1990-05-12','national_id','07123456','2031-03-01','TN'),
('CASE_12','Amine Ben Salah','1990-05-12','national_id','07123456','2031-03-01','TN'),
('CASE_13','Amine Ben Salah','1990-05-12','national_id','07123456','2031-03-01','TN'),
('CASE_14','Amine Ben Salah','1990-05-12','national_id','07123456','2031-03-01','TN'),
('CASE_15','Amine Ben Salah','1990-05-12','national_id','07123456','2031-03-01','TN'),
('CASE_16','Amine Ben Salah','1990-05-12','national_id','07123456','2031-03-01','TN'),
('CASE_17','Amine Ben Salah','1990-05-12','national_id','07123456','2031-03-01','TN'),
('CASE_18','Mongi Gharbi','1959-03-10','national_id','07123456','2031-03-01','TN'),
('CASE_19','Amine Ben Salah','1990-05-12','national_id','07123456','2031-03-01','TN'),
('CASE_20','Amine Ben Salah','1990-05-12','national_id','07123456','2031-03-01','TN')
on conflict (case_id) do nothing;

-- ============================================================
-- STEP 4: Insert payslips
-- ============================================================
insert into payslips (case_id, full_name, employer, net_monthly_income, gross_monthly_income, pay_period_end, contract_type, employment_start_date, bank_iban) values
('CASE_01','Amine Ben Salah','Societe Tunisienne de Distribution',3000,3900,'2026-10-31','permanent','2019-02-01','TN5910006035183598478831'),
('CASE_02','Ines Trabelsi','Freelance Ines Trabelsi',2200,2600,'2026-10-31','self_employed','2022-01-01','TN5910006035183598478831'),
('CASE_04','Amine Ben Salah','Societe Tunisienne de Distribution',3000,3900,'2026-10-31','permanent','2019-02-01','TN5910006035183598478831'),
('CASE_05','Amine Ben Salah','Societe Tunisienne de Distribution',3000,3900,'2026-10-31','permanent','2019-02-01','TN5910006035183598478831'),
('CASE_06','Amine Ben Salah','Societe Tunisienne de Distribution',3000,3900,'2026-10-31','permanent','2019-02-01','TN5910006035183598478831'),
('CASE_07','Amine Ben Salah','Societe Tunisienne de Distribution',3000,3900,'2026-10-31','permanent','2019-02-01','TN5910006035183598478831'),
('CASE_08','Amine Ben Salah','Societe Tunisienne de Distribution',3000,3900,'2026-10-31','permanent','2019-02-01','TN5910006035183598478831'),
('CASE_09','Amine Ben Salah','Societe Tunisienne de Distribution',900,1200,'2026-10-31','permanent','2019-02-01','TN5910006035183598478831'),
('CASE_10','Amine Ben Salah','Societe Tunisienne de Distribution',2000,2600,'2026-10-31','permanent','2019-02-01','TN5910006035183598478831'),
('CASE_11','Amine Ben Salah','Societe Tunisienne de Distribution',2000,2600,'2026-10-31','permanent','2019-02-01','TN5910006035183598478831'),
('CASE_12','Amine Ben Salah','Societe Tunisienne de Distribution',3000,3900,'2026-10-31','internship','2026-04-01','TN5910006035183598478831'),
('CASE_13','Amine Ben Salah','Societe Tunisienne de Distribution',3000,3900,'2026-10-31','permanent','2026-07-01','TN5910006035183598478831'),
('CASE_14','Amine Ben Salah','Societe Tunisienne de Distribution',3000,6000,'2026-07-01','permanent','2019-02-01','TN5910006035183598478831'),
('CASE_15','Amine Ben Salah','Societe Tunisienne de Distribution',3000,3900,'2026-10-31','permanent','2019-02-01','TN5910006035183598478831'),
('CASE_16','Amine Ben Salah','Societe Tunisienne de Distribution',3000,3900,'2026-10-31','permanent','2019-02-01','TN5910006035183598478831'),
('CASE_17','Amine Ben Salah','Societe Tunisienne de Distribution',3000,3900,'2026-10-31','permanent','2019-02-01','TN5910006035183598478831'),
('CASE_18','Mongi Gharbi','Societe Tunisienne de Distribution',2200,2900,'2026-10-31','permanent','2005-05-01','TN5910006035183598478831'),
('CASE_19','Amine Ben Salah','Societe Tunisienne de Distribution',3000,3900,'2026-10-31','permanent','2019-02-01','TN5910006035183598478831'),
('CASE_20','Amine Ben Salah','Societe Tunisienne de Distribution',6000,7800,'2026-10-31','permanent','2019-02-01','TN5910006035183598478831')
on conflict (case_id) do nothing;

-- ============================================================
-- STEP 5: Insert loan_applications
-- ============================================================
insert into loan_applications (case_id, full_name, employer, declared_monthly_income, contract_type, loan_purpose, existing_monthly_debts, loan_amount, loan_duration_months, loan_start_date) values
('CASE_01','Amine Ben Salah','Societe Tunisienne de Distribution',3000,'permanent','car',0,20000,60,'2026-12-15'),
('CASE_02','Ines Trabelsi','Freelance Ines Trabelsi',2200,'self_employed','car',0,16000,72,'2026-12-15'),
('CASE_03','Amine Ben Salah','Societe Tunisienne de Distribution',3000,'permanent','car',0,20000,60,'2026-12-15'),
('CASE_04','Amine Ben Salah','Societe Tunisienne de Distribution',3000,'permanent','car',0,20000,60,'2026-12-15'),
('CASE_05','Amine Ben Salah','Societe Tunisienne de Distribution',3000,'permanent','car',0,20000,60,'2026-12-15'),
('CASE_06','Amine Ben Salah','Societe Tunisienne de Distribution',3000,'permanent','car',0,20000,60,'2027-01-15'),
('CASE_07','Amine Ben Salah','Societe Tunisienne de Distribution',3000,'permanent','car',0,20000,60,'2026-12-15'),
('CASE_08','Amine Ben Salah','Societe Tunisienne de Distribution',3000,'permanent','real_estate',0,230000,180,'2026-12-15'),
('CASE_09','Amine Ben Salah','Societe Tunisienne de Distribution',900,'permanent','car',0,10000,72,'2026-12-15'),
('CASE_10','Amine Ben Salah','Societe Tunisienne de Distribution',2000,'permanent','car',0,40000,60,'2026-12-15'),
('CASE_11','Amine Ben Salah','Societe Tunisienne de Distribution',2000,'permanent','car',300,40000,60,'2026-12-15'),
('CASE_12','Amine Ben Salah','Societe Tunisienne de Distribution',3000,'internship','car',0,20000,60,'2026-12-15'),
('CASE_13','Amine Ben Salah','Societe Tunisienne de Distribution',3000,'permanent','car',0,20000,60,'2026-12-15'),
('CASE_14','Amine Ben Salah','Societe Tunisienne de Distribution',3000,'permanent','car',0,20000,60,'2026-12-15'),
('CASE_15','Amine Ben Salah','Tunisie Telecom Services',3000,'fixed_term','car',0,20000,60,'2026-12-15'),
('CASE_16','Amine Ben Salah','Societe Tunisienne de Distribution',3300,'permanent','car',0,20000,60,'2026-12-15'),
('CASE_17','Amine Ben Salah','Societe Tunisienne de Distribution',4000,'permanent','car',0,20000,60,'2026-12-15'),
('CASE_18','Mongi Gharbi','Societe Tunisienne de Distribution',2200,'permanent','car',0,15000,48,'2026-12-15'),
('CASE_19','Amine Ben Salah','Societe Tunisienne de Distribution',3000,'permanent','car',0,20000,60,'2026-12-15'),
('CASE_20','Amine Ben Salah','Societe Tunisienne de Distribution',6000,'permanent','real_estate',0,180000,180,'2026-12-15')
on conflict (case_id) do nothing;

-- ============================================================
-- STEP 6: Insert health_questionnaires
-- ============================================================
insert into health_questionnaires (case_id, full_name, birth_date, height_cm, weight_kg, smoker, has_chronic_condition, has_hospitalization_5y, has_dangerous_activity, signature_present, date_signed) values
('CASE_01','Amine Ben Salah','1990-05-12',175,70,false,false,false,false,true,'2026-11-20'),
('CASE_02','Ines Trabelsi','1998-08-20',180,72,false,false,false,false,true,'2026-11-20'),
('CASE_03','Amine Ben Salah','1990-05-12',175,70,false,false,false,false,true,'2026-11-20'),
('CASE_05','Amine Ben Salah','1990-05-12',175,70,false,false,false,false,false,'2026-12-20'),
('CASE_06','Amine Ben Salah','1990-05-12',175,70,false,false,false,false,true,'2026-11-20'),
('CASE_07','Amine Ben Salah','1990-05-12',175,70,false,false,false,false,true,'2026-11-20'),
('CASE_08','Amine Ben Salah','1990-05-12',175,70,false,false,false,false,true,'2026-11-20'),
('CASE_09','Amine Ben Salah','1990-05-12',175,70,false,false,false,false,true,'2026-11-20'),
('CASE_10','Amine Ben Salah','1990-05-12',175,70,false,false,false,false,true,'2026-11-20'),
('CASE_11','Amine Ben Salah','1990-05-12',175,70,false,false,false,false,true,'2026-11-20'),
('CASE_12','Amine Ben Salah','1990-05-12',175,70,false,false,false,false,true,'2026-11-20'),
('CASE_13','Amine Ben Salah','1990-05-12',175,70,false,false,false,false,true,'2026-11-20'),
('CASE_14','Amine Ben Salah','1990-05-12',175,70,false,false,false,false,true,'2026-11-20'),
('CASE_15','Amine Ben Salah','1990-05-12',175,70,false,false,false,false,true,'2026-11-20'),
('CASE_16','Amine Ben Salah','1990-05-12',175,70,false,false,false,false,true,'2026-11-20'),
('CASE_17','Amine Ben Salah','1990-05-12',175,70,false,false,false,false,true,'2026-11-20'),
('CASE_18','Mongi Gharbi','1959-03-10',175,70,false,false,false,false,true,'2026-11-20'),
('CASE_19','Amine Ben Salah','1990-05-12',170,95,true,true,false,false,true,'2026-11-20'),
('CASE_20','Amine Ben Salah','1990-05-12',160,120,false,false,true,false,true,'2026-03-01')
on conflict (case_id) do nothing;

-- ============================================================
-- STEP 7: Insert expected_results
-- ============================================================
insert into expected_results (case_id, overall, age_at_application, monthly_installment, debt_ratio, loan_to_annual_income, income_gap, bmi, seniority_months) values
('CASE_01','green',36,372.86,0.1243,0.56,0.0,22.9,94),
('CASE_02','green',28,237.98,0.1082,0.3,0.0,22.2,59),
('CASE_03','red',36,372.86,null,null,null,22.9,null),
('CASE_04','red',36,372.86,0.1243,0.56,0.0,null,94),
('CASE_05','red',36,372.86,0.1243,0.56,0.0,22.9,94),
('CASE_06','orange',36,372.86,0.1243,0.56,0.0,22.9,94),
('CASE_07','orange',36,372.86,0.1243,0.56,0.0,22.9,94),
('CASE_08','orange',36,1278.41,0.4261,6.39,0.0,22.9,94),
('CASE_09','red',36,148.73,0.1653,0.46,0.0,22.9,94),
('CASE_10','orange',36,745.72,0.3729,1.67,0.0,22.9,94),
('CASE_11','red',36,745.72,0.5229,1.67,0.0,22.9,94),
('CASE_12','red',36,372.86,0.1243,0.56,0.0,22.9,11),
('CASE_13','orange',36,372.86,0.1243,0.56,0.0,22.9,4),
('CASE_14','orange',36,372.86,0.1243,0.56,0.0,22.9,94),
('CASE_15','orange',36,372.86,0.1243,0.56,0.0,22.9,94),
('CASE_16','orange',36,372.86,0.1243,0.56,0.0909,22.9,94),
('CASE_17','red',36,372.86,0.1243,0.56,0.25,22.9,94),
('CASE_18','red',67,342.05,0.1555,0.57,0.0,22.9,255),
('CASE_19','orange',36,372.86,0.1243,0.56,0.0,32.9,94),
('CASE_20','red',36,1376.99,0.2295,2.5,0.0,46.9,94)
on conflict (case_id) do nothing;

-- ============================================================
-- STEP 8: Insert expected_rules
-- ============================================================
insert into expected_rules (case_id, rule_id, severity) values
('CASE_03','BANK_DOC_MISSING','red'),
('CASE_04','INSURER_DOC_MISSING','red'),
('CASE_05','SIGNATURE_MISSING_HEALTH','red'),
('CASE_05','QUESTIONNAIRE_DATE_INCONSISTENT','orange'),
('CASE_06','ID_EXPIRING_SOON','orange'),
('CASE_07','ID_TYPE_NOT_ACCEPTED','orange'),
('CASE_08','LOAN_TO_INCOME_HIGH','orange'),
('CASE_08','DEBT_RATIO_HIGH','orange'),
('CASE_08','MEDICAL_EXAM_REQUIRED','orange'),
('CASE_09','INCOME_TOO_LOW','red'),
('CASE_10','DEBT_RATIO_HIGH','orange'),
('CASE_11','DEBT_RATIO_CRITICAL','red'),
('CASE_12','CONTRACT_NOT_ACCEPTED','red'),
('CASE_13','SENIORITY_TOO_SHORT','orange'),
('CASE_14','PAYSLIP_TOO_OLD','orange'),
('CASE_14','PAYSLIP_NET_GROSS_ODD','orange'),
('CASE_15','EMPLOYER_MISMATCH','orange'),
('CASE_15','CONTRACT_TYPE_MISMATCH','orange'),
('CASE_16','INCOME_MISMATCH_MINOR','orange'),
('CASE_17','INCOME_MISMATCH_MAJOR','red'),
('CASE_18','AGE_ABOVE_MAX_AT_SUBSCRIPTION','red'),
('CASE_18','MEDICAL_EXAM_REQUIRED','orange'),
('CASE_19','BMI_REVIEW','orange'),
('CASE_19','MEDICAL_DECLARATION','orange'),
('CASE_20','BMI_REFER','red'),
('CASE_20','MEDICAL_DECLARATION','orange'),
('CASE_20','MEDICAL_EXAM_REQUIRED','orange'),
('CASE_20','QUESTIONNAIRE_DATE_INCONSISTENT','orange');
