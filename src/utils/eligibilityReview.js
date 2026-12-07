// Where a "not eligible" applicant is in the staff review.
// PENDING: waiting for a decision; TERMINATED: not eligible confirmed; CONTINUED: reopened after review.
export function getReviewState(applicant) {
  if (applicant?.review?.decision === "CONTINUE") return "CONTINUED";
  if (applicant?.review?.decision === "TERMINATE") return "TERMINATED";
  return "PENDING";
}
