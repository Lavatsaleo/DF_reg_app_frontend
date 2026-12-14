import { useEffect, useRef, useState } from "react";
import axios from "axios";
import { API_BASE_URL } from "../config/api";
import {
  PATHWAY_ICONS,
  formatDate,
  formatDateTime,
  formatPathwayLabel,
  formatRelative,
  getAvatarColour,
  getInitials,
  getStageMeta,
} from "../utils/participantDisplay";
import { CopyButton, EmptyPanel, FormsTab } from "./ParticipantProfilePage";
import "./Participants.css";

const HIDDEN_LABEL = "Only super admins see this";

// What happened to an application staff submitted for the person, by its new status.
const SUBMITTED_OUTCOMES = {
  ELIGIBLE_PENDING_SKILLS_TEST: "It passed the eligibility check. Their next step is the Basic IT Skills Test.",
  PENDING_REVIEW: "Some answers need an eligibility check by staff. It is in the not-eligible list for a decision.",
  INELIGIBLE: "It did not pass the eligibility check. It is in the not-eligible list for a decision, as when anyone submits.",
};

/*
 * An application someone started and has not submitted (a saved draft), opened from the Participants
 * directory: their contact details, the saved answers, whether pressing Submit failed and why, and
 * the answers Submit would refuse, so staff can talk them through it or email them the link.
 */
function UnfinishedApplicationPage({ draftReference, token, staffUser, onBack, onOpenParticipant, onSessionExpired }) {
  const isSuperAdmin = staffUser?.role === "ADMIN";
  const [draft, setDraft] = useState(null);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [confirmed, setConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [submitted, setSubmitted] = useState(null);
  const headingRef = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    axios
      .get(`${API_BASE_URL}/api/participants/drafts/${encodeURIComponent(draftReference)}`, {
        signal: controller.signal,
        headers: { Authorization: `Bearer ${token}` },
      })
      .then((response) => {
        setDraft(response.data.draft);
        setError("");
      })
      .catch((requestError) => {
        if (axios.isCancel(requestError)) return;
        if (requestError.response?.status === 401) { onSessionExpired(); return; }
        setError(requestError.response?.data?.message || "We could not load this unfinished application. Please try again.");
      });
    return () => controller.abort();
  }, [draftReference, token, reloadKey, onSessionExpired]);

  const loaded = Boolean(draft);
  useEffect(() => {
    if (loaded) headingRef.current?.focus();
  }, [loaded, submitted]);

  async function sendLink() {
    setSending(true);
    setNotice(null);
    try {
      const response = await axios.post(
        `${API_BASE_URL}/api/registrations/drafts/${encodeURIComponent(draftReference)}/remind`,
        {},
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setNotice({ tone: "success", text: response.data?.message || "The link was emailed." });
    } catch (requestError) {
      if (requestError.response?.status === 401) { onSessionExpired(); return; }
      setNotice({ tone: "error", text: requestError.response?.data?.message || "Unable to send the link." });
    } finally {
      setSending(false);
      setReloadKey((value) => value + 1);
    }
  }

  // Submits the saved answers for the person (their own Submit keeps failing). The server runs the
  // same checks, screening and emails as when they press Submit.
  async function submitForApplicant() {
    setSubmitting(true);
    setSubmitError("");
    try {
      const response = await axios.post(
        `${API_BASE_URL}/api/participants/drafts/${encodeURIComponent(draftReference)}/submit`,
        {},
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setSubmitted(response.data);
    } catch (requestError) {
      if (requestError.response?.status === 401) { onSessionExpired(); return; }
      setSubmitError(requestError.response?.data?.message || "The application could not be submitted. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  const back = (
    <button type="button" className="pp-back" onClick={onBack}>
      <i className="bi bi-arrow-left" aria-hidden="true" /> All participants
    </button>
  );

  if (error) {
    return (
      <main id="main-content" className="pt-page">
        <div className="pt-shell">
          {back}
          <EmptyPanel icon="bi-file-earmark-x" title="Unfinished application not available" text={error} />
        </div>
      </main>
    );
  }

  if (!draft) {
    return (
      <main id="main-content" className="pt-page">
        <div className="pt-shell">
          {back}
          <div className="pp-hero is-skeleton" role="status"><span className="visually-hidden">Loading the unfinished application…</span></div>
        </div>
      </main>
    );
  }

  if (submitted) {
    const outcome = submitted.toCommittee
      ? "It passed the eligibility check and went to the selection committee for review."
      : SUBMITTED_OUTCOMES[submitted.status] || "The application was submitted.";
    const email = submitted.confirmationEmail || {};
    return (
      <main id="main-content" className="pt-page">
        <div className="pt-shell">
          {back}
          <section className="pp-card ua-submitted" aria-labelledby="ua-submitted-title">
            <h1 id="ua-submitted-title" ref={headingRef} tabIndex="-1">
              <i className="bi bi-check-circle" aria-hidden="true" /> Application submitted for {draft.name || "the applicant"}
            </h1>
            {submitted.applicationReference && (
              <p className="pp-id"><span>Application reference</span><strong>{submitted.applicationReference}</strong><CopyButton value={submitted.applicationReference} label="application reference" /></p>
            )}
            <p>{outcome}</p>
            <ul className="ua-submitted-emails">
              {submitted.status === "ELIGIBLE_PENDING_SKILLS_TEST" && (
                <li>{submitted.testInvitationEmailSent ? "The Basic IT Skills Test link was emailed to them." : "The Basic IT Skills Test link could not be emailed. Resend it from their profile."}</li>
              )}
              {submitted.status === "INELIGIBLE" ? (
                <li>They were emailed the eligibility result, as when anyone submits.</li>
              ) : email.sent ? (
                <li>They were emailed that their application has been submitted, with the reference and the next step.</li>
              ) : (
                <li>The email telling them it was submitted could not be sent{email.reason ? ` (${email.reason})` : ""}. Contact them by phone.</li>
              )}
            </ul>
            {submitted.applicantId && onOpenParticipant && (
              <button type="button" className="pt-button is-primary" onClick={() => onOpenParticipant(submitted.applicantId)}>
                <i className="bi bi-person-vcard" aria-hidden="true" /> Open their application
              </button>
            )}
          </section>
        </div>
      </main>
    );
  }

  const stage = getStageMeta("unfinished");
  const failure = draft.submitFailure;
  const problems = draft.submitCheck?.problems || [];
  const answerCount = draft.sections.reduce((sum, section) => sum + section.answers.length, 0);
  const forms = [{
    key: "draft",
    title: "Saved answers",
    note: `${answerCount} ${answerCount === 1 ? "answer" : "answers"} saved · last saved ${formatDateTime(draft.lastSavedAt)}. Documents are only sent when the person presses Submit, so none are shown here.`,
    emptyText: "Nothing has been saved yet beyond the first step.",
    sections: draft.sections.map((section) => ({
      ...section,
      answers: section.answers.map((answer) => ({ ...answer, hiddenLabel: HIDDEN_LABEL })),
    })),
  }];

  return (
    <main id="main-content" className="pt-page">
      <div className="pt-shell">
        {back}

        <header className={`pp-hero is-${stage.tone}`}>
          <div className="pp-hero-main">
            <span className="pt-avatar is-xl" style={{ "--pt-avatar": getAvatarColour(draft.name || draft.draftReference) }} aria-hidden="true">
              {draft.name ? getInitials(draft.name) : <i className="bi bi-pencil-square" />}
            </span>
            <div className="pp-hero-identity">
              <p className="pt-eyebrow">Unfinished application</p>
              <h1 ref={headingRef} tabIndex="-1">{draft.name || "Name not given yet"}</h1>
              <div className="pp-ids">
                <span className="pp-id"><span>Saved application reference</span><strong>{draft.draftReference}</strong><CopyButton value={draft.draftReference} label="saved application reference" /></span>
              </div>
              <div className="pp-hero-tags">
                <span className={`pt-stage is-${stage.tone}`}><i className={`bi ${stage.icon}`} aria-hidden="true" /> {draft.completionPercent}% done</span>
                <span className="pp-hero-tag"><i className={`bi ${PATHWAY_ICONS[draft.pathway] || "bi-signpost"}`} aria-hidden="true" /> {formatPathwayLabel(draft.pathway, "Pathway not chosen")}</span>
                <span className="pp-hero-tag"><i className="bi bi-geo-alt" aria-hidden="true" /> {draft.country || "Country not given yet"}</span>
              </div>
            </div>
          </div>
          <div className="pp-hero-side">
            <p className="pp-status-line"><span>Status</span>Not submitted</p>
            <div className="pp-contact-actions">
              {draft.contactNumber && <a className="pt-button" href={`tel:${draft.contactNumber}`}><i className="bi bi-telephone" aria-hidden="true" /> Call</a>}
              {draft.email && <a className="pt-button" href={`mailto:${draft.email}`}><i className="bi bi-envelope" aria-hidden="true" /> Email</a>}
            </div>
            <dl className="pp-hero-facts">
              <div><dt>Started</dt><dd>{formatDate(draft.startedAt)}</dd></div>
              <div><dt>Last saved</dt><dd>{formatRelative(draft.lastSavedAt)}</dd></div>
            </dl>
          </div>
        </header>

        <div className="ua-grid">
          <section className={`pp-card ${failure ? "is-fail" : ""}`} aria-labelledby="ua-submit-title">
            <h3 id="ua-submit-title">
              <span className="pp-card-icon" aria-hidden="true"><i className={`bi ${failure ? "bi-exclamation-octagon" : "bi-send"}`} /></span>
              Submitting
            </h3>
            {failure ? (
              <div className="ua-failure">
                <p><strong>Pressing Submit failed {failure.count === 1 ? "once" : `${failure.count} times`}</strong>, most recently {formatDateTime(failure.at)}.</p>
                <p className="ua-reason"><span>Why it failed</span>{failure.reason || "No reason was recorded."}</p>
              </div>
            ) : (
              <p className="ua-muted">No failed attempt to submit has been recorded. The person may still be filling in the form, or tried before failures were recorded (10 December 2026).</p>
            )}

            <h4 className="ua-subhead">Checking the saved answers the way Submit does</h4>
            {!draft.submitCheck?.countryOpen && (
              <p className="ua-problem-line"><i className="bi bi-x-circle" aria-hidden="true" /> Applications for {draft.country || "this country"} are not open yet, so Submit is refused.</p>
            )}
            {problems.length === 0 ? (
              draft.submitCheck?.countryOpen && (
                <p className="ua-ok"><i className="bi bi-check-circle" aria-hidden="true" /> The saved answers pass every check. If Submit still fails, the cause is most likely the documents (too large, or not a PDF, JPG or PNG) or the internet connection.</p>
              )
            ) : (
              <>
                <p>Submit would refuse {problems.length === 1 ? "this answer" : `these ${problems.length} answers`}. Ask the person to go back to the question, correct it, and press Submit again:</p>
                <ul className="ua-problems">
                  {problems.map((problem) => (
                    <li key={`${problem.code}-${problem.message}`}>
                      <strong>{problem.question}</strong>
                      <span>{problem.message}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {draft.completionPercent === 100 && problems.length > 0 && (
              <p className="ua-muted">&ldquo;100% done&rdquo; counts the questions that have an answer. It does not check that each answer is in the right format, which is why it can show 100% while Submit is refused.</p>
            )}

            {draft.canSubmitForApplicant && (
              <div className="ua-staff-submit">
                <h4 className="ua-subhead">Submit it for them</h4>
                <p>
                  If their own Submit keeps failing, you can send these saved answers for them. They go through the same checks as
                  when they press Submit: eligibility, the skills test link, and the duplicate check. They are then emailed that the
                  application was submitted, with the next step. No documents are attached; those are collected at participant registration.
                </p>
                <label className="ua-confirm">
                  <input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} />
                  <span>I have checked with {draft.name || "the person"} that they want this application submitted as it is.</span>
                </label>
                {submitError && (
                  <p className="ua-notice is-error" role="alert"><i className="bi bi-exclamation-triangle" aria-hidden="true" /> {submitError}</p>
                )}
                <button type="button" className="pt-button is-primary" onClick={submitForApplicant} disabled={!confirmed || submitting}>
                  <i className="bi bi-send-check" aria-hidden="true" /> {submitting ? "Submitting…" : "Submit the application for them"}
                </button>
              </div>
            )}
          </section>

          <section className="pp-card" aria-labelledby="ua-contact-title">
            <h3 id="ua-contact-title">
              <span className="pp-card-icon" aria-hidden="true"><i className="bi bi-envelope-arrow-up" /></span>
              Follow up
            </h3>
            <dl className="pp-fields">
              <div className="pp-field is-wide"><dt>Email address</dt><dd className={draft.email ? "" : "is-empty"}>{draft.email || "Not given yet"}</dd></div>
              <div className="pp-field is-wide"><dt>Phone number</dt><dd className={draft.contactNumber ? "" : "is-empty"}>{draft.contactNumber || "Not given yet"}</dd></div>
              <div className="pp-field is-wide">
                <dt>Reminder</dt>
                <dd>{draft.reminderStateLabel}{draft.reminderSentAt ? ` · last emailed ${formatDate(draft.reminderSentAt)}` : " · never emailed"}</dd>
              </div>
            </dl>
            {notice && (
              <p className={`ua-notice is-${notice.tone}`} role={notice.tone === "error" ? "alert" : "status"}>
                <i className={`bi ${notice.tone === "error" ? "bi-exclamation-triangle" : "bi-check-circle"}`} aria-hidden="true" /> {notice.text}
              </p>
            )}
            {draft.canRemind ? (
              <button type="button" className="pt-button is-primary" onClick={sendLink} disabled={sending}>
                <i className="bi bi-envelope-arrow-up" aria-hidden="true" /> {sending ? "Sending…" : draft.reminderSentAt ? "Resend the link to finish" : "Email the link to finish"}
              </button>
            ) : (
              <p className="ua-muted">
                {draft.alreadyApplied
                  ? "This person has already submitted an application another way (same email, phone or ID number), so no link is needed."
                  : draft.reminderState === "no-email" ? "There is no email address to send the link to. Call them instead." : "The link cannot be sent for this application."}
              </p>
            )}
            <p className="ua-muted">
              The email links to Continue my application with this reference filled in. They ask for a 6-digit code there, which goes to the same email address.
            </p>
          </section>
        </div>

        {!isSuperAdmin && (
          <p className="pp-privacy-banner" role="note">
            <i className="bi bi-shield-lock" aria-hidden="true" />
            <span>Identity numbers and signatures in the saved answers are shown to super admins only.</span>
          </p>
        )}

        <div className="pp-panel ua-answers">
          <FormsTab forms={forms} />
        </div>
      </div>
    </main>
  );
}

export default UnfinishedApplicationPage;
