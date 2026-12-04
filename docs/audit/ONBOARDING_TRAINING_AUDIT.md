# Onboarding and training audit

## Engines
Role, permission and entitlement conditions hide steps; prerequisites lock them; required steps cannot be skipped; completion by manual, event, action or route; pause, resume and restart; learn-by-doing steps cannot be clicked past; quiz answers never reach the browser. Covered by `engines.test.ts` and `platform.test.ts`, including progress surviving a new session.

## Fixed
- WF-01: plans with duplicate ids, unknown prerequisites or cycles are rejected; lesson step and question ids must be unique.
- ONB-02: the sample app now reports `project.created` from its server, so asking the assistant completes the step. **Integrators need the same:** an action only completes a step if the step uses `completion: action`, or the host reports the event.

## Browser run
Verified: route step ticked on visiting a page; progress kept across page loads; step ticked after an assistant action; first walkthrough step highlighted the real sidebar control.
Not run in a browser: remaining walkthrough steps, learn-by-doing, assessments, missing or late elements, modals, mobile navigation, signing out and back in.

## Gaps
- ONB-01: browser events can complete event steps; no "server-confirmed only" option.
- Published plans and lessons are edited in place. There is no version history, so existing progress is matched by step id after an edit.
- The console has step editors; preview, rollback, branching beyond conditions, and target validation against the manifest were not found or not assessed.
- Implementation and configuration help is expressed through onboarding plans and answers. There is no separate configuration engine that inspects the host's settings to find what is incomplete; the host must report events.
- Certificates are an identifier on the training session, not a document.
