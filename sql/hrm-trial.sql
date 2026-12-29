CREATE TABLE IF NOT EXISTS hrm_trial_companies (id uuid PRIMARY KEY, access_code text NOT NULL UNIQUE, name text NOT NULL, password_hash text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL DEFAULT (now() + interval '30 days'));

CREATE TABLE IF NOT EXISTS hrm_trial_sessions (token_hash text PRIMARY KEY, company_id uuid NOT NULL REFERENCES hrm_trial_companies(id), expires_at timestamptz NOT NULL);

CREATE TABLE IF NOT EXISTS hrm_trial_branches (id uuid PRIMARY KEY, company_id uuid NOT NULL REFERENCES hrm_trial_companies(id), name text NOT NULL, UNIQUE(company_id,id));

CREATE TABLE IF NOT EXISTS hrm_trial_employees (id uuid PRIMARY KEY, company_id uuid NOT NULL REFERENCES hrm_trial_companies(id), branch_id uuid NOT NULL, name text NOT NULL, position text NOT NULL, UNIQUE(company_id,id), FOREIGN KEY(company_id,branch_id) REFERENCES hrm_trial_branches(company_id,id));

CREATE TABLE IF NOT EXISTS hrm_trial_attendance (company_id uuid NOT NULL, employee_id uuid NOT NULL, work_date date NOT NULL, checked_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(company_id,employee_id,work_date), FOREIGN KEY(company_id,employee_id) REFERENCES hrm_trial_employees(company_id,id));

CREATE TABLE IF NOT EXISTS hrm_trial_leaves (id uuid PRIMARY KEY, company_id uuid NOT NULL, employee_id uuid NOT NULL, leave_date date NOT NULL, reason text NOT NULL, status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')), FOREIGN KEY(company_id,employee_id) REFERENCES hrm_trial_employees(company_id,id));

CREATE TABLE IF NOT EXISTS hrm_trial_rate_limits (key text PRIMARY KEY, hits integer NOT NULL, expires_at timestamptz NOT NULL);

CREATE INDEX IF NOT EXISTS hrm_trial_sessions_company_idx ON hrm_trial_sessions(company_id);
