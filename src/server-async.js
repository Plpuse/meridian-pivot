/**
 * server-async.js -- PIVOTED SPEC (Day 4+)
 *
 * Vendor killed the synchronous print API. New model: publish a print
 * request onto the vendor's queue, expose a webhook to receive the
 * completion callback. UI can no longer say "Checked In" the instant the
 * button is pressed - it reflects PENDING until the webhook confirms.
 * Duplicate-scan protection has to hold even though confirmations can now
 * arrive out of order.
 *
 * DEPRECATED / REMOVED vs server.js:
 *   - the blocking `await fetch(VENDOR_URL /print)` call is gone. checkIn()
 *     no longer waits for a print result at all.
 *
 * ADDED:
 *   - POST /webhooks/print-complete: inbound callback from the vendor.
 *   - jobId tracking per attendee so a stale/duplicate callback can be
 *     told apart from the one that actually matters.
 *
 * UNCHANGED:
 *   - state.js's shape (NOT_CHECKED_IN / PENDING / CHECKED_IN) was already
 *     designed with PENDING as a first-class state, so no state.js changes
 *     were needed here either - only server.js used to skip straight past it.
 *   - schema.js: identical GraphQL contract. checkIn still returns a
 *     CheckInResult; it just returns PENDING now instead of blocking.
 */
const express = require('express');
const bodyParser = require('body-parser');
const { graphqlHTTP } = require('express-graphql');
const fetch = require('node-fetch');
const state = require('./state');
const { schema } = require('./schema');

const VENDOR_BASE = process.env.VENDOR_BASE || 'http://localhost:5000';
const PORT = process.env.PORT || 4001;
const SELF_URL = process.env.SELF_URL || `http://localhost:${PORT}`;

const root = {
  checkIn: async ({ attendeeId }) => {
    const current = state.get(attendeeId);

    // Duplicate-scan protection: covers BOTH "already fully checked in"
    // AND "already has a print job in flight" - a second scan while
    // PENDING must not enqueue a second print job.
    if (current.status === 'CHECKED_IN') {
      return {
        attendeeId,
        status: 'CHECKED_IN',
        jobId: current.jobId,
        message: 'Already checked in - badge not reprinted.',
      };
    }
    if (current.status === 'PENDING') {
      return {
        attendeeId,
        status: 'PENDING',
        jobId: current.jobId,
        message: 'Print already in progress - please wait.',
      };
    }

    // First scan for this attendee: enqueue and return immediately.
    const res = await fetch(`${VENDOR_BASE}/print/enqueue`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ attendeeId }),
    });
    const { jobId } = await res.json();
    state.setPending(attendeeId, jobId);

    return {
      attendeeId,
      status: 'PENDING',
      jobId,
      message: 'Print job queued - check-in pending.',
    };
  },
  checkInStatus: ({ attendeeId }) => {
    const s = state.get(attendeeId);
    return { attendeeId, status: s.status, jobId: s.jobId, message: null };
  },
};

const app = express();
app.use(bodyParser.json());

// Inbound webhook from the vendor. Must be safe against:
//   - duplicate deliveries of the same jobId
//   - out-of-order deliveries across different attendees
//   - a callback for a jobId that no longer matches current state
//     (e.g. arrived very late after something else already happened)
app.post('/webhooks/print-complete', (req, res) => {
  const { jobId, attendeeId, success } = req.body;
  const current = state.get(attendeeId);

  if (current.status !== 'PENDING' || current.jobId !== jobId) {
    // Stale, duplicate, or out-of-order-and-superseded callback. Ignore
    // rather than blindly applying it - this is what keeps duplicate-scan
    // protection correct under out-of-order delivery.
    console.log(`[kiosk] ignoring stale/mismatched callback for ${attendeeId} (job ${jobId})`);
    return res.json({ ok: true, applied: false });
  }

  if (success) {
    state.setCheckedIn(attendeeId);
    console.log(`[kiosk] ${attendeeId} confirmed CHECKED_IN via ${jobId}`);
  }
  res.json({ ok: true, applied: true });
});

app.use('/graphql', graphqlHTTP({ schema, rootValue: root, graphiql: true }));
app.get('/health', (req, res) => res.json({ ok: true, mode: 'async' }));

async function registerWithVendor() {
  try {
    await fetch(`${VENDOR_BASE}/webhooks/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: `${SELF_URL}/webhooks/print-complete` }),
    });
    console.log(`[kiosk] registered callback URL with vendor`);
  } catch (err) {
    console.error('[kiosk] failed to register with vendor:', err.message);
  }
}

app.listen(PORT, async () => {
  console.log(`[kiosk] ASYNC mode listening on :${PORT}/graphql`);
  await registerWithVendor();
});
