# Verity — Phase 2 roadmap

Source: VERITY Phase 2 brief. Done items stay out; this is the open list.

## Done in increment 1
- MVP migrated to this project (schema, demo cases, sign-in, storage)
- Six roles; bank/insurance admins manage their org members and reviewer roles
- Teams, assignment history, status/priority/escalation history, deadlines, SLA (overdue derived)
- Supervision page (awaiting assignment, overdue, high priority, awaiting docs, needs decision, workload, teams)
- AI Agent Management page (per-agent stats, states incl. Needs Retry, run inspection, retry history)
- Investigation processing timeline, management controls, duplicate file detection
- Rules admin: create/edit/disable, category, severity, conditions, method, effective date, versions + history; engine applies only active, in-effect rules and records versions used
- In-app notifications (assignment, ready for review, completed, agent failure)

## Open
- [ ] 4. Document replacement flow in UI (table exists), version compare, extraction change history view, metadata analysis
- [ ] 2. Agent enhancements (similarity, altered regions, version-aware compliance, contradiction analysis, completeness)
- [ ] 6. Policy & regulatory library (upload, versions, approval, search, citations)
- [ ] 7. Cross-investigation analysis beyond identical files
- [ ] 8. Internal comments vs notes split, document requests workflow
- [ ] 9. Analytics dashboard with filters
- [ ] 10. Report types, PDF export, report history/versions
- [ ] 11. Notification preferences per org/user; email (needs a verified email domain)
- [ ] 1. Field-level and fine-grained document permissions; org-admin user screen in Settings
- [ ] 12/13. Rate limiting, audit integrity, broader role/isolation tests, end-to-end tests
- [ ] Existing users from the old project: need a user export to migrate accounts
