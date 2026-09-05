# Project TODO

- [x] Inspect the supplied RazorRecover dashboard structure and reference styling
- [x] Add `/app/revenue-cases` route inside the existing dashboard layout
- [x] Build the full Revenue Cases data model and display table with all requested columns
- [x] Add lifecycle status presentation for all requested statuses
- [x] Add usable filters for status, amount, probability, failure reason, date, and recommended action
- [x] Add row-level selection, select-all behavior, and bulk-action affordances
- [x] Integrate the supplied LaserFlow animation as a non-obstructive background treatment
- [x] Preserve readability, accessibility, responsive behavior, and existing product styling
- [x] Add/update Vitest coverage for Revenue Cases behavior
- [x] Run typecheck, tests, and visual verification at desktop and mobile widths
- [x] Save the completed project checkpoint

## History

- Revenue Cases module requested at `/app/revenue-cases` with full table, filters, statuses, bulk selection, and supplied LaserFlow animation.
- Existing dashboard styling and typography should remain the visual source of truth.
- User clarified that this should be integrated into the current dashboard experience.

- [x] Replace preview fallback with explicit loading, error, empty, and real backend states
- [x] Extend recovery schema and router to persist all 11 lifecycle statuses
- [x] Add persisted attempts and original-payment fields to the recovery case contract
- [x] Fix date filtering to use UTC timestamps and real range comparisons
- [x] Implement real backend-backed bulk status updates
- [x] Re-run all tests and visual verification after backend contract changes
- [x] Refactor date filtering to calculate explicit UTC day, week, and month boundaries
- [x] Add UTC boundary test coverage for records around midnight

- [x] Add Customers list route at `/app/customers` using backend-backed customer intelligence aggregates
- [x] Add Customer detail route at `/app/customers/:id` with profile, payment history, failed payments, revenue cases, recovery history, totals, risk, and timeline
- [x] Add independent Recovery Queue route at `/app/recovery-queue`
- [x] Categorize queue cases into High Priority, Standard, Manual Review, Waiting, and Stopped
- [x] Add queue row actions for View, Execute, Manual Review, and Stop
- [x] Reuse the established dashboard theme, typography, LaserFlow treatment, and responsive behavior
- [x] Add/update Vitest coverage for customer aggregates, queue categorization, and operational actions
- [x] Run typecheck, tests, build, and desktop/mobile visual verification
- [x] Save a final checkpoint for the Customers and Recovery Queue extensions

- [x] Expand `/app/intelligence` with failure intelligence breakdowns by reason, method, amount range, customer, time, and frequency
- [x] Add recovery intelligence for intent segments, opportunities, risk signals, and probability distribution
- [x] Add decision-engine flow and explainable recommendations from payment to recovery
- [x] Build `/app/audit-logs` with complete compliance columns and case/actor/action/date filters
- [x] Add audit metadata inspection and a unique themed audit motion treatment
- [x] Reuse the Payments animation treatment for the Intelligence workspace
- [x] Add/update Vitest coverage for intelligence analytics, decision explanations, and audit filters
- [x] Run typecheck, tests, production build, and desktop/mobile visual verification
- [ ] Save a final checkpoint for the Intelligence and Audit Logs extensions

- [ ] Persist the actual audit actor identity instead of injecting the current viewer into every row
- [ ] Persist and surface a real audit reason/justification using action notes or explicit reason data
- [ ] Add audit filter tests for case, actor, and action plus actor/reason mapping correctness
- [ ] Make Intelligence animation reuse explicit through the same shared Payments/LaserFlow component configuration
