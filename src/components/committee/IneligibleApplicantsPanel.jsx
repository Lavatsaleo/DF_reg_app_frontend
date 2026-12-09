import { useMemo, useState } from "react";
import axios from "axios";
import { API_BASE_URL } from "../../config/api";
import ConfirmDialog from "../ConfirmDialog";
import { formatPathwayLabel, formatStatusLabel } from "../../utils/displayLabels";
import { getReviewState } from "../../utils/eligibilityReview";
import "./CommitteeTables.css";

const EMAIL_LABELS = {
  SENT: "Reasons emailed",
  NOT_SENT: "Reasons not emailed yet",
  FAILED: "Email failed",
  NO_EMAIL: "No email address",
};

const TEST_PATHWAYS = ["PHYSICAL_ACADEMY", "VIRTUAL_ACADEMY"];
const MIN_NOTE_LENGTH = 10;

function formatDate(value) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function applicantLabel(applicant) {
  return applicant.isAnonymized ? applicant.applicationReference || applicant.anonymousLabel : applicant.fullName;
}

function DecisionSummary({ applicant, decision }) {
  if (decision === "CONTINUE") {
    return TEST_PATHWAYS.includes(applicant.pathway) ? (
      <>
        <p>The application reopens. The applicant is emailed that, after review, they are eligible and can continue, with their <strong>Basic IT Skills Test link</strong> (it works for 3 days).</p>
        <p>If they already completed the test, they go straight to committee review instead and the email says so.</p>
      </>
    ) : (
      <p>The application reopens and goes to <strong>committee review</strong>. The applicant is emailed that, after review, they are eligible and can continue.</p>
    );
  }
  if (applicant.needsCheck) {
    return <p>The application is closed as <strong>not eligible</strong>. The applicant has not been told anything yet, so they are emailed that, after checking their answers, the application cannot go forward.</p>;
  }
  return applicant.emailStatus === "SENT" ? (
    <p>The application stays closed. The applicant was already emailed the reasons, so no new email is sent.</p>
  ) : (
    <p>The application stays closed. The applicant has <strong>not yet been told</strong> why, so the reasons are emailed to them now.</p>
  );
}

/*
 * Applicants the system found not eligible, with every reason. Admins and country admins review each
 * one: continue the application (the applicant is emailed and can carry on) or terminate it.
 */
function IneligibleApplicantsPanel({ applicants, referenceTerm, canOpenProfile, onOpenProfile, canDecide = false, onDecided, onSessionExpired }) {
  const [pathway, setPathway] = useState("");
  const [source, setSource] = useState("");
  const [reviewFilter, setReviewFilter] = useState(canDecide ? "PENDING" : "");
  const [dialog, setDialog] = useState(null);
  const [note, setNote] = useState("");
  const [dialogError, setDialogError] = useState("");
  const [saving, setSaving] = useState(false);

  const counts = useMemo(() => applicants.reduce((totals, applicant) => {
    totals[getReviewState(applicant)] += 1;
    return totals;
  }, { PENDING: 0, TERMINATED: 0, CONTINUED: 0 }), [applicants]);

  const shown = useMemo(() => {
    const term = String(referenceTerm || "").trim().toLowerCase();
    return applicants.filter((applicant) =>
      (!pathway || applicant.pathway === pathway) &&
      (!source || applicant.source === source) &&
      (!reviewFilter || getReviewState(applicant) === reviewFilter) &&
      (!term || [applicant.applicationReference, applicant.participantCode].some((value) => String(value || "").toLowerCase().includes(term)))
    );
  }, [applicants, pathway, source, reviewFilter, referenceTerm]);

  function openDecision(applicant, decision) {
    setDialog({ applicant, decision });
    setNote("");
    setDialogError("");
  }

  function closeDecision() {
    if (saving) return;
    setDialog(null);
  }

  async function confirmDecision() {
    if (note.trim().length < MIN_NOTE_LENGTH) {
      setDialogError(`Write why you made this decision (at least ${MIN_NOTE_LENGTH} characters).`);
      return;
    }
    setSaving(true);
    setDialogError("");
    try {
      const response = await axios.post(
        `${API_BASE_URL}/api/committee/ineligible/${encodeURIComponent(dialog.applicant.id)}/review`,
        { decision: dialog.decision, note: note.trim() }
      );
      setDialog(null);
      onDecided?.(response.data?.message || "Decision saved.");
    } catch (error) {
      if (error.response?.status === 401) {
        onSessionExpired?.();
        return;
      }
      setDialogError(error.response?.data?.message || "The decision could not be saved. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  const removedCount = applicants.filter((applicant) => applicant.source === "REMOVED_FROM_COMMITTEE" && getReviewState(applicant) === "PENDING").length;
  const checkCount = applicants.filter((applicant) => applicant.needsCheck).length;
  const continuing = dialog?.decision === "CONTINUE";

  return (
    <section className="committee-section-card ct-card">
      <div className="committee-section-header with-filters">
        <div>
          <span className="ss-small-label dark">Eligibility review</span>
          <h2>Applicants who are not eligible or need a check</h2>
          <p>
            The system screened these applicants out, or could not check some of their answers (for example no date of birth,
            or education “Other”). Every reason is listed; answers to check start with “To check”. Open the profile to look at
            the full application, then {canDecide ? "continue the application or terminate it" : "an admin decides whether to continue or terminate it"}.
            {removedCount > 0 && ` ${removedCount} ${removedCount === 1 ? "was" : "were"} found not eligible when their answers were checked again against the current rules.`}
            {checkCount > 0 && ` ${checkCount} ${checkCount === 1 ? "needs" : "need"} a check before they can go further.`}
          </p>
        </div>
        <div className="ct-header-actions">
          <label className="ct-inline-field">
            <span>Review</span>
            <select value={reviewFilter} onChange={(event) => setReviewFilter(event.target.value)}>
              <option value="PENDING">To review ({counts.PENDING})</option>
              <option value="CONTINUED">Continued ({counts.CONTINUED})</option>
              <option value="TERMINATED">Terminated ({counts.TERMINATED})</option>
              <option value="">All ({applicants.length})</option>
            </select>
          </label>
          <label className="ct-inline-field">
            <span>Pathway</span>
            <select value={pathway} onChange={(event) => setPathway(event.target.value)}>
              <option value="">All pathways</option>
              <option value="PHYSICAL_ACADEMY">Physical Academy</option>
              <option value="VIRTUAL_ACADEMY">Virtual Academy</option>
              <option value="DIGITAL_ENTREPRENEURSHIP">Digital Entrepreneurship</option>
            </select>
          </label>
          <label className="ct-inline-field">
            <span>When</span>
            <select value={source} onChange={(event) => setSource(event.target.value)}>
              <option value="">Any time</option>
              <option value="AT_APPLICATION">When they applied</option>
              <option value="REMOVED_FROM_COMMITTEE">Found when re-checked</option>
              <option value="NEEDS_CHECK">Needs a check</option>
            </select>
          </label>
        </div>
      </div>

      {!shown.length ? (
        <div className="committee-empty-state compact">
          <i className="bi bi-check2-circle" aria-hidden="true" />
          <h3>
            {!applicants.length
              ? "No applicants are marked not eligible"
              : reviewFilter === "PENDING" && !counts.PENDING
                ? "Every applicant has been reviewed"
                : "No applicant matches these filters"}
          </h3>
          <p>
            {!applicants.length
              ? "Applicants who do not meet a pathway requirement will be listed here with the reasons."
              : reviewFilter === "PENDING" && !counts.PENDING
                ? "Choose Continued or Terminated under Review to see the decisions."
                : "Change the filters or clear the reference search."}
          </p>
        </div>
      ) : (
        <ul className="ct-inel-list" aria-label="Applicants who are not eligible">
          {shown.map((applicant) => {
            const state = getReviewState(applicant);
            const label = applicantLabel(applicant);
            return (
              <li key={applicant.id} className={`ct-inel-card is-${state.toLowerCase()}`}>
                <div className="ct-inel-head">
                  <div>
                    <h3>{label}</h3>
                    <p className="ct-inel-meta">
                      {!applicant.isAnonymized && applicant.applicationReference && <span>{applicant.applicationReference}</span>}
                      <span>{formatPathwayLabel(applicant.pathway)}</span>
                      {applicant.country && <span>{applicant.country}</span>}
                    </p>
                  </div>
                  {canOpenProfile && onOpenProfile && (
                    <button type="button" className="btn ss-btn-outline btn-sm" onClick={() => onOpenProfile(applicant)}>
                      <i className="bi bi-person-lines-fill" aria-hidden="true" /> Open profile
                      <span className="visually-hidden"> of {label}</span>
                    </button>
                  )}
                </div>

                <div className="ct-inel-body">
                  <div className="ct-inel-reasons">
                    <p className="ct-inel-label">{applicant.reasons.length === 1 ? "Reason" : `Reasons (${applicant.reasons.length})`}</p>
                    <ul className="ct-reasons">
                      {applicant.reasons.map((reason) => <li key={reason}>{reason}</li>)}
                    </ul>
                    {applicant.educationOther !== null && applicant.educationOther !== undefined && (
                      <div className="ct-inel-other">
                        <span>Education: what they wrote for “Other”</span>
                        {applicant.educationOther
                          ? <p>“{applicant.educationOther}”</p>
                          : <p className="is-empty">Nothing written</p>}
                      </div>
                    )}
                  </div>

                  <dl className="ct-inel-facts">
                    <div>
                      <dt>How it was found</dt>
                      <dd>
                        {applicant.sourceLabel}
                        {applicant.decidedAt && <small>{formatDate(applicant.decidedAt)}</small>}
                      </dd>
                    </div>
                    <div>
                      <dt>Applicant told</dt>
                      <dd>
                        {state === "CONTINUED" ? (
                          <span className="ct-email ct-email-sent">Told they can continue</span>
                        ) : applicant.needsCheck ? (
                          <span className="ct-email ct-email-not_sent">Not told anything yet</span>
                        ) : (
                          <span className={`ct-email ct-email-${String(applicant.emailStatus || "none").toLowerCase()}`}>
                            {EMAIL_LABELS[applicant.emailStatus] || "Not recorded"}
                          </span>
                        )}
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className="ct-inel-foot">
                  {state !== "PENDING" && (
                    <div className="ct-decision-record">
                      <span className={`ct-decision-pill is-${state.toLowerCase()}`}>
                        <i className={`bi ${state === "CONTINUED" ? "bi-arrow-right-circle" : "bi-x-circle"}`} aria-hidden="true" />
                        {state === "CONTINUED" ? "Continued" : "Terminated"}
                      </span>
                      <small>
                        {[applicant.review?.reviewedByName, formatDate(applicant.review?.reviewedAt)].filter(Boolean).join(" · ")}
                        {state === "CONTINUED" && applicant.currentStatus && ` · Now: ${formatStatusLabel(applicant.currentStatus)}`}
                      </small>
                      {applicant.review?.note && <p className="ct-decision-note">“{applicant.review.note}”</p>}
                    </div>
                  )}
                  {canDecide && state === "PENDING" && (
                    <div className="ct-inel-actions">
                      <button type="button" className="btn ss-btn-primary btn-sm" onClick={() => openDecision(applicant, "CONTINUE")}>
                        <i className="bi bi-arrow-right-circle" aria-hidden="true" /> Continue application
                        <span className="visually-hidden"> for {label}</span>
                      </button>
                      <button type="button" className="btn ct-btn-terminate btn-sm" onClick={() => openDecision(applicant, "TERMINATE")}>
                        <i className="bi bi-x-circle" aria-hidden="true" /> Terminate application
                        <span className="visually-hidden"> for {label}</span>
                      </button>
                    </div>
                  )}
                  {canDecide && state === "TERMINATED" && (
                    <button type="button" className="ct-link" onClick={() => openDecision(applicant, "CONTINUE")}>
                      Continue instead<span className="visually-hidden"> for {label}</span>
                    </button>
                  )}
                  {!canDecide && state === "PENDING" && (
                    <span className="ct-decision-pill is-pending">Awaiting review</span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <ConfirmDialog
        open={Boolean(dialog)}
        title={continuing ? "Continue this application?" : "Terminate this application?"}
        confirmLabel={continuing ? "Continue and email the applicant" : "Terminate application"}
        busy={saving}
        busyLabel={continuing ? "Continuing…" : "Terminating…"}
        error={dialogError}
        focusCancel={!continuing}
        onConfirm={confirmDecision}
        onCancel={closeDecision}
      >
        {dialog && (
          <>
            <p>
              <strong>{applicantLabel(dialog.applicant)}</strong>
              {" · "}{formatPathwayLabel(dialog.applicant.pathway)}{dialog.applicant.country ? ` · ${dialog.applicant.country}` : ""}
            </p>
            <DecisionSummary applicant={dialog.applicant} decision={dialog.decision} />
            <label className="ct-decision-field" htmlFor="ct-decision-note">
              <span>Why? <small>(kept for staff, not sent to the applicant)</small></span>
              <textarea
                id="ct-decision-note"
                rows={3}
                maxLength={2000}
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder={continuing ? "e.g. Date of birth was typed wrongly; ID shows they are 31." : "e.g. Checked the application: the age is outside the range."}
                required
              />
            </label>
          </>
        )}
      </ConfirmDialog>
    </section>
  );
}

export default IneligibleApplicantsPanel;
