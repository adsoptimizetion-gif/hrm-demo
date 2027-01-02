# GameWork HRM — Product & engineering roadmap (2 January 2027)

## Positioning
Target 10–50-person Thai SMEs with multiple locations or rotating staff. Lead with quick mobile check-in, transparent location/device exceptions, simple roster and manager review, and assisted setup. GPS is a market-standard feature, not by itself a moat. Shared device detection is a signal for review, not proof of fraud.

## Thai market comparison (vendor product pages; price/availability can change)

| Vendor | Relevant offering | Implication |
|---|---|---|
| [HumanSoft](https://www.humansoft.co.th/th/price/compare) · [pricing](https://www.humansoft.co.th/th/price) | GPS, shifts, leave, OT, payroll, imports, multiple locations. Basic for 1–10 employees advertises ฿590/month ex VAT; approval tier differs. | Cannot compete purely on GPS. Prioritize ease of use and accurate exception-to-payroll workflow. |
| [ByteHR](https://byte-hr.com/th/time-and-attendance) | GPS/QR/BLE/face, timesheets, shift-based OT and approval, leave-to-payroll | Close attendance workflow end to end; don't add biometrics without privacy review or evidence of need. |
| [TigerSoft](https://tigersoft.co.th/hr-features/time-attendance/) | Mobile check-in, shift management, manager approvals, reporting | Match operational essentials, not every hardware integration. |
| [Humanica Workplaze](https://www.humanica.com/th/hr-program/workplaze/hr-management/leave-time-attendance/) | Attendance, complex leave entitlements and enterprise HCM | Defer enterprise breadth. |
| [FlowAccount Payroll](https://flowaccount.com/payroll) | Payroll, leave, tax/social-security, payslips, accounting | Offer clean attendance/OT export first; don't claim compliance-grade payroll. |

## Current source audit (main 2c6dc9a967b789c5846bb91c122a5a15b8797ff0)
- Implemented in source: employee/manager/owner roles; GPS geofence, check-in/out, duplicate device audit logs, offsite approval, leave request/approval, OT request/approval and actual time export, daily shifts incl. overnight/day-off and roster presets, holidays, branch/department/position/profile masters, employment info, annual recorded absence/leave/late report.
- Partial: manager overview shows recorded statuses, not full roster exceptions. Monthly attendance counts are explicit rows only. Annual Excel and OT Excel exist, but payroll-ready attendance completeness/period locking and audit UI are missing. GPS accuracy and device identities aren't definitive evidence of employee location. The independent trial is company scoped and has basic check-in/leave; it does not yet mirror full GPS/OT/roster.
- Commercial blocker: main app currently scopes by roles and branches but has no company identifier on production HR tables. Do **not** onboard unrelated companies into the same main tenant yet. Trial tables use company scoping and separate session cookies. Review session revocation, company isolation, rate limiting, CSRF, privacy/retention and role enforcement. Production database was not inspected or changed.
- Verify rather than assume existing features work end-to-end in production before selling them.

## Phases / ownership
1. **Foundation and daily attendance (start now):** daily roster exception inbox, scoped export, no auto-absence, exact Bangkok/overnight shift checks. Engineering: implement/report tests. Product: Game validates definition of grace, early-out, overnight and exceptions with pilot users. Test against synthetic shift scenarios before merge.
2. **Pilot readiness:** employee correction request with manager approval and immutable audit UI; leave entitlement/remaining days (explicit policy); attendance period review+freeze; employee CSV imports with preview; notify approvers. Decide one company per isolated DB/project vs real company-level tenant design. Verify cross-company isolation, roles, expired sessions, duplicate/late requests, manager race conditions. Add trial version of real workflows without using live employee data. Pilot 2–3 SMEs; obtain feedback, not a promise.
3. **Payroll handoff:** validated report by employee/pay period, approved OT and exceptions; import format agreed with accountant and exported using sample data. No payroll/tax/SSO claims before accountant validates rules and parallel-run confirms totals.
4. **Expansion only after paid usage:** integrations, benefits, expense claims, payslips, payroll engines; defer recruiting, KPI/OKRs, biometrics and enterprise ERP features until demand is demonstrated.

## Initial PR acceptance checks
- Staff or unauthenticated requests cannot access review endpoint. Manager sees own branch; current database role and branch are rechecked. Branch-scoped employee names, IDs, time, statuses only; no location, salary, device identifiers or leave reasons are exported.
- Late grace inclusive through minute; daytime/overnight end boundaries; no checkout exception until shift ends; early checkout; pending approved leave/offsite separate; explicit day-off/holiday handled; no schedule or uncertain historical roster labeled for review; recorded absence clearly distinct. No changes to attendance or pay.
- Filters by permitted branch, date and exception; CSV mirrors visible rows and blocks spreadsheet formulas. Mobile cards and desktop table, manual refresh, clear loading/error/empty states.
- Historical report uses current active staff/current branch only and avoids inferring historical no-show without daily assignment. Not a complete payroll or historical branch-transfer report.
- Validate UI with synthetic records, check route auth and compile; a staging DB containing only fixtures is needed for integration testing SQL queries (no production test fixtures).
