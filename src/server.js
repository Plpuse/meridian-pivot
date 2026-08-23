/**
 * server.js -- ORIGINAL SPEC
 *
 * Staff scans QR -> app calls the vendor's /print synchronously and WAITS
 * for the response -> "Checked In" only shown once printing succeeded ->
 * duplicate scans of an already-checked-in attendee must not print again.
 */
const express = require('express');
const { graphqlHTTP } = require('express-graphql');
const fetch = require('node-fetch');
const state = require('./state');
const { schema } = require('./schema');

const VENDOR_URL = process.env.VENDOR_URL || 'http://localhost:5000/print';
const PORT = process.env.PORT || 4001;

const root = {
  checkIn: async ({ attendeeId }) => {
    const current = state.get(attendeeId);

    // Duplicate-scan protection: already checked in -> no reprint.
    if (current.status === 'CHECKED_IN') {
      return {
        attendeeId,
        status: 'CHECKED_IN',
        jobId: null,
        message: 'Already checked in - badge not reprinted.',
      };
    }

    // Blocks here until the vendor's synchronous response comes back.
    const res = await fetch(VENDOR_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ attendeeId }),
    });
    const data = await res.json();

    if (data.success) {
      state.setCheckedIn(attendeeId);
      return { attendeeId, status: 'CHECKED_IN', jobId: null, message: 'Badge printed.' };
    }
    return { attendeeId, status: 'NOT_CHECKED_IN', jobId: null, message: 'Print failed.' };
  },
  checkInStatus: ({ attendeeId }) => {
    const s = state.get(attendeeId);
    return { attendeeId, status: s.status, jobId: s.jobId, message: null };
  },
};

const app = express();
app.use('/graphql', graphqlHTTP({ schema, rootValue: root, graphiql: true }));
app.get('/health', (req, res) => res.json({ ok: true, mode: 'sync' }));

app.listen(PORT, () => {
  console.log(`[kiosk] SYNC mode listening on :${PORT}/graphql`);
});
