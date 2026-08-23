/**
 * state.js
 *
 * Attendee check-in state machine. Same file, same shape, used by both
 * the sync (Day 3) and async (Day 4+ pivot) servers - only WHO calls
 * these functions and WHEN changes across the pivot.
 *
 * States: NOT_CHECKED_IN -> PENDING (async only) -> CHECKED_IN
 * (the sync flow skips PENDING entirely - it doesn't return until printing
 * is already done).
 */
const attendees = {};

function get(attendeeId) {
  return attendees[attendeeId] || { status: 'NOT_CHECKED_IN', jobId: null };
}

function setPending(attendeeId, jobId) {
  attendees[attendeeId] = { status: 'PENDING', jobId };
}

function setCheckedIn(attendeeId) {
  attendees[attendeeId] = { ...get(attendeeId), status: 'CHECKED_IN' };
}

module.exports = { get, setPending, setCheckedIn };
