/**
 * mockPrinterVendor.js
 *
 * Stands in for Solstice's real badge-printer vendor.
 *
 * ORIGINAL (sync) mode:
 *   POST /print  -> blocks for ~1-2s (simulated print time), then responds
 *                   { success: true } directly in the HTTP response.
 *
 * PIVOTED (async) mode:
 *   POST /print/enqueue -> accepts a job immediately, responds with
 *                          { jobId }, then LATER (random 1-4s delay, so
 *                          jobs can complete out of order) POSTs a
 *                          callback to whatever webhook URL was registered.
 *   POST /webhooks/register -> register the kiosk's callback URL.
 */
const express = require('express');
const fetch = require('node-fetch');

const app = express();
app.use(express.json());
const PORT = process.env.VENDOR_PORT || 5000;

let subscriberUrl = null;
let jobCounter = 0;

// ---- Original sync endpoint ----
app.post('/print', (req, res) => {
  const { attendeeId } = req.body;
  console.log(`[vendor:sync] printing badge for ${attendeeId}...`);
  setTimeout(() => {
    console.log(`[vendor:sync] print complete for ${attendeeId}`);
    res.json({ success: true, attendeeId });
  }, 1000 + Math.random() * 1000);
});

// ---- Pivoted async endpoints ----
app.post('/webhooks/register', (req, res) => {
  subscriberUrl = req.body.url;
  console.log(`[vendor:async] kiosk callback registered: ${subscriberUrl}`);
  res.json({ ok: true });
});

app.post('/print/enqueue', (req, res) => {
  const { attendeeId } = req.body;
  const jobId = `job-${++jobCounter}`;
  console.log(`[vendor:async] queued ${jobId} for ${attendeeId}`);
  res.json({ jobId });

  // Simulate the print actually happening later, with a random delay so
  // that jobs queued in order can complete OUT of order.
  const delay = 1000 + Math.random() * 3000;
  setTimeout(async () => {
    console.log(`[vendor:async] ${jobId} (${attendeeId}) completed after ${Math.round(delay)}ms`);
    if (!subscriberUrl) return;
    try {
      await fetch(subscriberUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jobId, attendeeId, success: true }),
      });
    } catch (err) {
      console.error(`[vendor:async] callback delivery failed for ${jobId}:`, err.message);
    }
  }, delay);
});

app.listen(PORT, () => {
  console.log(`[vendor] mock Solstice badge-printer vendor listening on :${PORT}`);
});
