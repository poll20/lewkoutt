// Order statuses written by the credit jobs (server/credits.js).
// `status` is a free-form String in the order schema (other code writes many
// values), so these are constants rather than a schema enum.
module.exports = {
  DELIVERED: "delivered",                  // set by admin when delivered
  POINTS_PROCESSING: "points-processing",  // claimed by the points job
  POINTS_DONE: "Delivered",                // existing final status of the points job
  REFUND_APPROVED: "Refund Approved",
  REFUND_PROCESSING: "refund-processing",  // claimed by the refund job
  REFUND_DONE: "cashback-processed",       // existing final status of the refund job
};
