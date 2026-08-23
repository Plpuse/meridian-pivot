# Solstice Kiosk Check-In — GraphQL (sync → async print pivot)

Client: Solstice Events Co. Multi-day tech conference check-in kiosk.
Unfamiliar tool: **GraphQL**.

## Structure

```
solstice-kiosk/
├── package.json
├── src/
│   ├── mockPrinterVendor.js  # stand-in for the badge-printer vendor (both modes)
│   ├── state.js              # attendee check-in state machine (untouched by pivot)
│   ├── schema.js              # GraphQL schema (untouched by pivot)
│   ├── server.js              # ORIGINAL SPEC (Day 3): sync REST call, waits for success
│   └── server-async.js        # PIVOTED SPEC (Day 4+): queue + webhook, out-of-order safe
```

## Original spec (Day 3) — sync

```bash
npm install
npm run mock-vendor     # terminal 1
npm start                # terminal 2
```

```bash
curl -s -X POST http://localhost:4001/graphql \
  -H "Content-Type: application/json" \
  -d '{"query":"mutation { checkIn(attendeeId: \"A001\") { status message } }"}'
```
Scanning the same attendee again returns `CHECKED_IN` with "Already checked
in - badge not reprinted." — no second print call is made.

## Pivoted spec (Day 4+) — async queue + webhook

```bash
npm run mock-vendor      # terminal 1
npm run start:async      # terminal 2
```

`checkIn` now returns immediately with `PENDING` and a `jobId`. The vendor
calls back `POST /webhooks/print-complete` later (simulated 1-4s delay, so
jobs queued in order can complete out of order). Poll status with:

```bash
curl -s -X POST http://localhost:4001/graphql \
  -H "Content-Type: application/json" \
  -d '{"query":"{ checkInStatus(attendeeId: \"A001\") { status } }"}'
```

### Duplicate-scan protection under the new model
- Scanning while `PENDING` returns the existing `jobId`/status — does **not**
  enqueue a second print job.
- Scanning while `CHECKED_IN` returns `CHECKED_IN` — no reprint.
- The webhook handler only applies a callback if the attendee is still
  `PENDING` **and** the incoming `jobId` matches the one on record — this is
  what makes it safe against callbacks arriving out of order or arriving
  twice (a stale/duplicate callback is logged and ignored rather than
  applied).

This logic was verified directly (state transitions for: first scan,
duplicate scan while pending, out-of-order webhook arrival across two
attendees, a stale duplicate callback, and a duplicate scan post-check-in)
before being wired into the HTTP/GraphQL layer.
