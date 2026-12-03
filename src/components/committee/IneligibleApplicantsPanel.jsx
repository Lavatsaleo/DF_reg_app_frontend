import { useMemo, useState } from "react";
import { formatPathwayLabel } from "../../utils/displayLabels";
import "./CommitteeTables.css";

const EMAIL_LABELS = {
  SENT: "Reasons emailed",
  NOT_SENT: "Reasons not emailed yet",
  FAILED: "Email failed",
  NO_EMAIL: "No email address",
};

function formatDate(value) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

/*
 * Applicants who are not eligible, kept out of committee review, with every reason in point form.
 */
function IneligibleApplicantsPanel({ applicants, referenceTerm, canOpenProfile, onOpenProfile }) {
  const [pathway, setPathway] = useState("");
  const [source, setSource] = useState("");

  const shown = useMemo(() => {
    const term = String(referenceTerm || "").trim().toLowerCase();
    return applicants.filter((applicant) =>
      (!pathway || applicant.pathway === pathway) &&
      (!source || applicant.source === source) &&
      (!term || [applicant.applicationReference, applicant.participantCode].some((value) => String(value || "").toLowerCase().includes(term)))
    );
  }, [applicants, pathway, source, referenceTerm]);

  const removedCount = applicants.filter((applicant) => applicant.source === "REMOVED_FROM_COMMITTEE").length;

  return (
    <section className="committee-section-card ct-card">
      <div className="committee-section-header with-filters">
        <div>
          <span className="ss-small-label dark">Eligibility</span>
          <h2>Applicants who are not eligible</h2>
          <p>
            These applicants do not meet the pathway requirements and are kept out of committee review. Every reason is listed.
            {removedCount > 0 && ` ${removedCount} ${removedCount === 1 ? "was" : "were"} taken out of committee review when their answers were checked against the current rules.`}
          </p>
        </div>
        <div className="ct-header-actions">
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
              <option value="REMOVED_FROM_COMMITTEE">Taken out of committee review</option>
            </select>
          </label>
        </div>
      </div>

      {!shown.length ? (
        <div className="committee-empty-state compact">
          <i className="bi bi-check2-circle" aria-hidden="true" />
          <h3>{applicants.length ? "No applicant matches these filters" : "No applicants are marked not eligible"}</h3>
          <p>{applicants.length ? "Change the filters or clear the reference search." : "Applicants who do not meet a pathway requirement will be listed here with the reasons."}</p>
        </div>
      ) : (
        <div className="ct-table-wrap" tabIndex={0} role="region" aria-label="Applicants who are not eligible">
          <table className="ct-table is-wrapped ct-ineligible-table">
            <thead>
              <tr>
                <th scope="col">Applicant</th>
                <th scope="col">Pathway</th>
                <th scope="col">Country</th>
                <th scope="col" className="ct-reasons-head">Reasons not eligible</th>
                <th scope="col">How it was found</th>
                <th scope="col">Applicant told</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((applicant) => (
                <tr key={applicant.id}>
                  <th scope="row">
                    <strong>{applicant.isAnonymized ? applicant.applicationReference || applicant.anonymousLabel : applicant.fullName}</strong>
                    {!applicant.isAnonymized && <small>{applicant.applicationReference}</small>}
                    {canOpenProfile && onOpenProfile && (
                      <button type="button" className="ct-link" onClick={() => onOpenProfile(applicant)}>Open profile</button>
                    )}
                  </th>
                  <td>{formatPathwayLabel(applicant.pathway)}</td>
                  <td>{applicant.country || "–"}</td>
                  <td>
                    <ul className="ct-reasons">
                      {applicant.reasons.map((reason) => <li key={reason}>{reason}</li>)}
                    </ul>
                  </td>
                  <td>
                    <strong>{applicant.sourceLabel}</strong>
                    <small>{formatDate(applicant.decidedAt)}</small>
                  </td>
                  <td>
                    <span className={`ct-email ct-email-${String(applicant.emailStatus || "none").toLowerCase()}`}>
                      {EMAIL_LABELS[applicant.emailStatus] || "Not recorded"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export default IneligibleApplicantsPanel;
