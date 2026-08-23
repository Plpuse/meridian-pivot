# Form Answers Draft

## ASSIGNMENT 2 — Mid-Sprint Change Log & Refactored Deliverable

**Link to final deliverable:** [your repo URL once pushed]

**Final state of the prototype:** Working
*(sync flow tested end-to-end incl. duplicate scan; async flow's state
logic tested for first scan, duplicate-while-pending, out-of-order webhook
arrival across two attendees, stale duplicate callback, and duplicate scan
post-check-in — all passed. If you find a real bug once it's yours, mark
Partially Working instead and note it.)*

**Does the deliverable meet the NEW (post-pivot) spec end to end?**
Yes. `checkIn` no longer blocks on the vendor — it enqueues a print job and
returns `PENDING` immediately. The UI-facing status only becomes
`CHECKED_IN` once the vendor's webhook confirms the job, satisfying "UI can
no longer show Checked In the instant the button is pressed." Duplicate-scan
protection holds in three cases: scan while `PENDING` (no second job
enqueued), scan while `CHECKED_IN` (no reprint), and a stale/out-of-order
webhook callback for a job that no longer matches current state (ignored,
not applied).

**What was in the original spec that you cut, and why?**
The blocking `await fetch(vendor /print)` call and everything downstream of
it in `checkIn()` — there's no synchronous print response left to wait for
once the vendor deprecated that endpoint, so waiting for one isn't
optional-to-cut, it's structurally gone. Nothing else from the original
spec was cut; check-in-on-success and duplicate protection were both kept,
just re-implemented around the new state.

**What changed to fit the pivot: what it was → what it became → why?**
- `checkIn` mutation: *was* a blocking call that only returned after
  printing succeeded → *became* a fire-and-forget enqueue that returns
  `PENDING` immediately → because the vendor's new API is fire-and-forget
  by design; there's no response to wait on anymore.
- Confirmation path: *was* the HTTP response itself → *became* a separate
  inbound webhook (`POST /webhooks/print-complete`) → because completion is
  now reported asynchronously, out-of-band from the request that triggered it.
- State machine: *was* effectively two states (not checked in / checked in)
  → *became* three (`NOT_CHECKED_IN` / `PENDING` / `CHECKED_IN`) → because
  the UI now has a real in-between state to represent while it waits.

**What new work the pivot required that wasn't in the original spec?**
- A webhook endpoint the kiosk exposes for the vendor to call back into.
- A one-time registration step telling the vendor where to send callbacks.
- Idempotency/staleness checking on the webhook handler (job-id matching
  against current state) — the original sync flow never had to worry about
  a "confirmation" arriving that no longer applied, because it never
  returned before the confirmation existed.
- Reasoning about out-of-order delivery, which had no equivalent under sync
  (a blocking call can't "arrive out of order" — it just blocks).

**What from before the pivot still works exactly as it did?**
The GraphQL schema shape (`checkIn`, `checkInStatus`, `CheckInResult`) is
unchanged, and `state.js`'s state machine was already designed with a
`PENDING` status from the start, so it needed zero changes — only
`server.js`'s sync flow was skipping past `PENDING` entirely, not the state
model itself.

**Did the pivot break anything that was previously working? What did you
test to be sure?**
No breakage found. Verified: (1) a fresh attendee's first scan still
results in a correct terminal check-in once confirmed; (2) duplicate scans
at every stage (pending and checked-in) still refuse to trigger a second
print; (3) two attendees' jobs completing out of order both land in the
correct final state; (4) a duplicate/stale webhook callback for a job
that's no longer current is rejected rather than silently reapplied.

---

## ASSIGNMENT 1 — Independent Learning & Blocker Log
*(Fill in yourself — these need to be true and yours)*

- **Name / Email / Group No:** —
- **Tool or concept assigned:** GraphQL
- **Link to working mini-prototype:** [repo URL]
- **Conflict Escalation Path:** [per your Team Charter, if one exists —
  otherwise state how you'd escalate a blocker: instructor office hours,
  team lead, etc.]
- **Time-box you were given / Actual time spent:** — / —
- **Final state of the prototype:** Working / Partially Working / Blocked
- **Resources consulted, in order, with what you were trying to answer:**
  fill from your actual Day 1-2 session — see BLOCKER_JOURNAL.md if you
  used the earlier project's template as a starting structure.
- **What broke — exact error/symptom (≥4):** your real error messages.
- **What you tried first, and why it didn't work:** —
- **What actually fixed it:** —
- **Time lost to each blocker:** —
- **What would you do differently with more time?:** —

---

## ASSIGNMENT 3 — Self Reflection
*(Fill in yourself)*

- **Must-have, still to do:** e.g. real vendor auth on the webhook, retry/
  reconciliation for missed callbacks — anything genuinely unfinished.
- **Should-have:** —
- **Cut or deferred:** —
- **Did you stay functional when the spec changed, or did it derail your
  output/mood?** Answer honestly from your own Day 4 experience.
- **Did you let go of work that no longer fit, or keep defending/patching
  the obsolete approach?** —
- **What were the real trade-offs you named?** You can lift straight from
  the "Trade-offs" section you write into your own Scope Delta if it
  matches what you actually weighed — e.g. losing print-cadence control in
  exchange for losing the 5-min-style staleness window, or the new
  operational requirement of being a reachable webhook target.
