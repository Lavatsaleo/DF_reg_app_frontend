import { useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import { API_BASE_URL } from "../../config/api";
import ConfirmDialog from "../ConfirmDialog";
import { formatPathwayLabel } from "../../utils/displayLabels";
import BulkTestLinkResend from "./BulkTestLinkResend";
import IncompleteApplicationsList from "./IncompleteApplicationsList";
import WaitingListCard from "./WaitingListCard";
import { confirmEmailAsTyped, getEmailProblem, pendingEmailSuggestion } from "../../utils/emailCheck";
import "./CommitteeTables.css";

// Where each applicant's test link stands, in the order staff should deal with them.
const GROUPS = [
  {
    id: "failed",
    label: "Email failed",
    statuses: ["EMAIL_FAILED", "NOT_CREATED", "PENDING"],
    tone: "is-failed",
    help: "The email could not be sent, or was never sent. Check the address, call the applicant if needed, then resend.",
  },
  {
    id: "expired",
    label: "Link expired",
    statuses: ["EXPIRED", "CANCELLED"],
    tone: "is-expired",
    help: "The link was sent but ran out before the applicant took the test. Send a new one.",
  },
  {
    id: "sent",
    label: "Sent, not opened yet",
    statuses: ["SENT"],
    tone: "is-sent",
    help: "The email left our mailbox. If the applicant cannot find it, ask them to check spam or junk, or check the address.",
  },
  {
    id: "opened",
    label: "Opened, test not finished",
    statuses: ["OPENED"],
    tone: "is-opened",
    help: "The applicant opened the link but has not submitted the test yet.",
  },
];
const GROUP_BY_STATUS = Object.fromEntries(GROUPS.flatMap((group) => group.statuses.map((status) => [status, group])));

function formatDate(value) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function plural(count, one, many) {
  return `${count} ${count === 1 ? one : many}`;
}

function telHref(number) {
  return `tel:${String(number || "").replace(/[^\d+]/g, "")}`;
}

function rowLabel(row) {
  return row.participantCode || row.applicationReference || "this applicant";
}

/*
 * The Test invitations and reminders area of the committee workspace, in two tabs:
 *  - Test invitations: everyone waiting to take the Basic IT Skills Test, grouped by where their link
 *    stands. Failed emails come first, with the phone number to call, a way to correct a misspelled
 *    email address and resend, and a link to the profile.
 *  - Reminders: unfinished applications (with a link to send each person, or everyone due a
 *    reminder) and the waiting list for countries not open yet.
 */
function TestInvitationsSection({
  delivery,
  country,
  referenceTerm = "",
  canOpenProfile = false,
  canEditEmail = false,
  onOpenProfile,
  onChanged,
  onSessionExpired,
}) {
  const [tab, setTab] = useState("invitations");
  // null until staff choose: then the first group with someone in it is shown.
  const [chosenGroup, setGroup] = useState(null);
  const [notice, setNotice] = useState(null);
  const [sendingId, setSendingId] = useState("");
  const [editing, setEditing] = useState(null);
  const [emailValue, setEmailValue] = useState("");
  const [resendAfterSave, setResendAfterSave] = useState(true);
  const [dialogError, setDialogError] = useState("");
  const [saving, setSaving] = useState(false);
  const emailInputRef = useRef(null);
  const tabRefs = useRef({});

  const records = useMemo(
    () => (delivery?.records || []).filter((row) => row.status !== "TEST_COMPLETED"),
    [delivery]
  );
  const counts = useMemo(() => {
    const totals = Object.fromEntries(GROUPS.map((item) => [item.id, 0]));
    records.forEach((row) => {
      const found = GROUP_BY_STATUS[row.status];
      if (found) totals[found.id] += 1;
    });
    return totals;
  }, [records]);

  const group = chosenGroup ?? (GROUPS.find((item) => counts[item.id] > 0) || GROUPS[0]).id;
  const searching = Boolean(referenceTerm);
  const activeGroup = GROUPS.find((item) => item.id === group) || GROUPS[0];
  const shown = searching ? records : records.filter((row) => GROUP_BY_STATUS[row.status]?.id === activeGroup.id);

  useEffect(() => {
    if (editing) window.requestAnimationFrame(() => emailInputRef.current?.focus());
  }, [editing]);

  function handleError(error, fallback) {
    if (error.response?.status === 401) {
      onSessionExpired?.();
      return "";
    }
    return error.response?.data?.message || fallback;
  }

  async function resend(row) {
    const response = await axios.post(
      `${API_BASE_URL}/api/basic-skills-test/invitations/${encodeURIComponent(row.applicationReference)}/send`
    );
    // The server answers 201 even when the email did not go out; say so plainly.
    return Boolean(response.data?.emailResult?.sent);
  }

  async function handleResend(row) {
    if (!row.applicationReference) return;
    setSendingId(row.applicantId);
    setNotice(null);
    try {
      const sent = await resend(row);
      setNotice(sent
        ? { tone: "success", text: `A new test link was emailed to ${row.currentEmail || row.emailTo} (${rowLabel(row)}).` }
        : { tone: "error", text: `The email to ${rowLabel(row)} failed again. Check the address, or call the applicant.` });
      onChanged?.();
    } catch (error) {
      const text = handleError(error, "Unable to resend the test link.");
      if (text) setNotice({ tone: "error", text });
    } finally {
      setSendingId("");
    }
  }

  function openEdit(row) {
    setEditing(row);
    setEmailValue(row.currentEmail || row.emailTo || "");
    setResendAfterSave(true);
    setDialogError("");
  }

  function closeEdit() {
    if (!saving) setEditing(null);
  }

  async function saveEmail() {
    const email = emailValue.trim();
    const problem = getEmailProblem(email);
    const suggestion = pendingEmailSuggestion(email);
    if (problem || suggestion) {
      setDialogError(problem || `Did you mean ${suggestion}? Correct it, or press Save again to keep ${email}.`);
      if (suggestion) confirmEmailAsTyped(email);
      emailInputRef.current?.focus();
      return;
    }
    setSaving(true);
    setDialogError("");
    try {
      await axios.patch(`${API_BASE_URL}/api/participants/${encodeURIComponent(editing.applicantId)}/email`, { email });
      let text = `Email address for ${rowLabel(editing)} changed to ${email}.`;
      let tone = "success";
      if (resendAfterSave) {
        try {
          const sent = await resend(editing);
          text += sent ? " A new test link was emailed to the new address." : " The test link could not be sent; try Resend again shortly.";
          if (!sent) tone = "error";
        } catch (sendError) {
          text += ` ${handleError(sendError, "The test link could not be sent.")}`;
          tone = "error";
        }
      }
      setEditing(null);
      setNotice({ tone, text });
      onChanged?.();
    } catch (error) {
      const text = handleError(error, "The email address could not be changed. Please try again.");
      if (text) setDialogError(text);
    } finally {
      setSaving(false);
    }
  }

  function onTabKeyDown(event) {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const order = ["invitations", "reminders"];
    const index = order.indexOf(tab);
    const next = event.key === "Home" ? order[0]
      : event.key === "End" ? order[order.length - 1]
        : order[(index + (event.key === "ArrowRight" ? 1 : order.length - 1)) % order.length];
    setTab(next);
    tabRefs.current[next]?.focus();
  }

  const attention = counts.failed + counts.expired;

  return (
    <div className="ct-invites">
      <div className="ct-invite-tabs" role="tablist" aria-label="Test invitations and reminders" onKeyDown={onTabKeyDown}>
        <button
          ref={(node) => { tabRefs.current.invitations = node; }}
          type="button"
          role="tab"
          id="ct-tab-invitations"
          aria-controls="ct-panel-invitations"
          aria-selected={tab === "invitations"}
          tabIndex={tab === "invitations" ? 0 : -1}
          className={`ct-invite-tab ${tab === "invitations" ? "active" : ""}`}
          onClick={() => setTab("invitations")}
        >
          <i className="bi bi-envelope-paper" aria-hidden="true" /> Test invitations
          {attention > 0 && <span className="ct-count is-alert">{attention}</span>}
        </button>
        <button
          ref={(node) => { tabRefs.current.reminders = node; }}
          type="button"
          role="tab"
          id="ct-tab-reminders"
          aria-controls="ct-panel-reminders"
          aria-selected={tab === "reminders"}
          tabIndex={tab === "reminders" ? 0 : -1}
          className={`ct-invite-tab ${tab === "reminders" ? "active" : ""}`}
          onClick={() => setTab("reminders")}
        >
          <i className="bi bi-bell" aria-hidden="true" /> Reminders and waiting list
        </button>
      </div>

      {notice && (
        <p className={`ct-invite-notice is-${notice.tone}`} role={notice.tone === "error" ? "alert" : "status"}>
          <i className={`bi ${notice.tone === "error" ? "bi-exclamation-triangle" : "bi-check-circle"}`} aria-hidden="true" /> {notice.text}
        </p>
      )}

      <div id="ct-panel-invitations" role="tabpanel" aria-labelledby="ct-tab-invitations" hidden={tab !== "invitations"}>
        {!searching && (
          <>
            <BulkTestLinkResend country={country} onFinished={onChanged} onSessionExpired={onSessionExpired} />
            <BulkTestLinkResend group="unopened" country={country} onFinished={onChanged} onSessionExpired={onSessionExpired} />
          </>
        )}

        <section className="committee-section-card ct-card">
          <div className="committee-section-header">
            <div>
              <span className="ss-small-label dark">Basic IT Skills Test</span>
              <h2>Applicants waiting to take the test</h2>
              <p>
                {records.length
                  ? <>{plural(records.length, "eligible applicant has", "eligible applicants have")} not taken the test yet. Each one is listed under where their test link stands.</>
                  : "Nobody is waiting to take the test. Applicants appear here once they are found eligible, and leave once they finish the test."}
              </p>
            </div>
          </div>

          {!searching && records.length > 0 && (
            <div className="ct-invite-groups" role="group" aria-label="Show applicants whose link is">
              {GROUPS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={group === item.id}
                  className={`ct-invite-group ${item.tone} ${group === item.id ? "active" : ""}`}
                  onClick={() => setGroup(item.id)}
                >
                  <span className="ct-invite-group-count">{counts[item.id]}</span>
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
          )}

          {!searching && records.length > 0 && <p className="ct-invite-help">{activeGroup.help}</p>}

          {records.length > 0 && (shown.length === 0 ? (
            <p className="committee-empty-text">
              {searching ? "No applicant waiting for the test matches this reference." : `Nobody is in “${activeGroup.label}”.`}
            </p>
          ) : (
            <div className="ct-table-wrap" tabIndex={0} role="region" aria-label={searching ? "Matching applicants" : activeGroup.label}>
              <table className="ct-table is-wrapped ct-invite-table">
                <thead>
                  <tr>
                    <th scope="col">Applicant</th>
                    <th scope="col">Email</th>
                    <th scope="col">Phone</th>
                    <th scope="col">Link</th>
                    <th scope="col" className="ct-decision-head">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((row) => {
                    const rowGroup = GROUP_BY_STATUS[row.status];
                    const sentTo = row.emailTo && row.currentEmail && row.emailTo.toLowerCase() !== row.currentEmail.toLowerCase() ? row.emailTo : "";
                    return (
                      <tr key={row.applicantId}>
                        <th scope="row">
                          <strong>{row.participantCode || row.applicationReference}</strong>
                          {row.participantCode && <small>{row.applicationReference}</small>}
                          <small>{formatPathwayLabel(row.pathway)}{row.country ? ` · ${row.country}` : ""}</small>
                        </th>
                        <td data-label="Email">
                          <span className="ct-invite-email">{row.currentEmail || "No email address"}</span>
                          {sentTo && <small>Last link went to {sentTo}</small>}
                        </td>
                        <td data-label="Phone">
                          {row.contactNumber ? (
                            <a className="ct-invite-phone" href={telHref(row.contactNumber)}>
                              <i className="bi bi-telephone" aria-hidden="true" /> {row.contactNumber}
                              <span className="visually-hidden"> (call {rowLabel(row)})</span>
                            </a>
                          ) : <span>No phone number</span>}
                          {row.alternativeContactNumber && (
                            <a className="ct-invite-phone is-alt" href={telHref(row.alternativeContactNumber)}>
                              {row.alternativeContactNumber}<span className="visually-hidden"> (other number for {rowLabel(row)})</span>
                            </a>
                          )}
                        </td>
                        <td data-label="Link">
                          <span className={`ct-invite-status ${rowGroup?.tone || ""}`}>{rowGroup?.label || row.status}</span>
                          {row.emailError && <small className="ct-invite-error">{row.emailError}</small>}
                          <small>
                            {row.sentAt ? `Sent ${formatDate(row.sentAt)}` : "Not sent"}
                            {row.expiresAt && row.status !== "EXPIRED" ? ` · works until ${formatDate(row.expiresAt)}` : ""}
                          </small>
                        </td>
                        <td className="ct-decision-cell">
                          <div className="ct-decision-actions">
                            {row.status !== "OPENED" && (
                              <button
                                type="button"
                                className="btn ss-btn-primary btn-sm"
                                onClick={() => handleResend(row)}
                                disabled={!row.currentEmail || sendingId === row.applicantId}
                              >
                                <i className="bi bi-envelope-arrow-up" aria-hidden="true" />
                                {sendingId === row.applicantId ? " Sending…" : " Resend link"}
                                <span className="visually-hidden"> to {rowLabel(row)}</span>
                              </button>
                            )}
                            {canEditEmail && (
                              <button type="button" className="btn ss-btn-outline btn-sm" onClick={() => openEdit(row)}>
                                <i className="bi bi-pencil" aria-hidden="true" /> Fix email
                                <span className="visually-hidden"> for {rowLabel(row)}</span>
                              </button>
                            )}
                            {canOpenProfile && onOpenProfile && (
                              <button type="button" className="ct-link" onClick={() => onOpenProfile(row)}>
                                Open profile<span className="visually-hidden"> of {rowLabel(row)}</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ))}

          <p className="committee-delivery-help">
            “Sent” means our mailbox accepted the email. It can still land in spam, or bounce if the address is misspelled.
            If an applicant says nothing arrived, check the address with them, fix it here and resend.
          </p>
        </section>
      </div>

      <div id="ct-panel-reminders" role="tabpanel" aria-labelledby="ct-tab-reminders" hidden={tab !== "reminders"}>
        {tab === "reminders" && (
          <>
            <IncompleteApplicationsList country={country} onSessionExpired={onSessionExpired} />
            <WaitingListCard country={country} onSessionExpired={onSessionExpired} />
          </>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(editing)}
        title="Fix the email address"
        confirmLabel={resendAfterSave ? "Save and resend the link" : "Save the email address"}
        busy={saving}
        busyLabel="Saving…"
        error={dialogError}
        onConfirm={saveEmail}
        onCancel={closeEdit}
      >
        {editing && (
          <>
            <p>
              <strong>{rowLabel(editing)}</strong>
              {editing.contactNumber ? <> · <a href={telHref(editing.contactNumber)}>{editing.contactNumber}</a></> : null}
            </p>
            <p>Only the email address changes. Confirm the right address with the applicant first, for example by phone.</p>
            <label className="ct-decision-field" htmlFor="ct-fix-email">
              <span>Email address</span>
              <input
                ref={emailInputRef}
                id="ct-fix-email"
                className="ct-text-input"
                type="email"
                autoComplete="off"
                maxLength={254}
                value={emailValue}
                onChange={(event) => setEmailValue(event.target.value)}
                onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); saveEmail(); } }}
              />
            </label>
            <label className="ct-toggle mt-2">
              <input type="checkbox" checked={resendAfterSave} onChange={(event) => setResendAfterSave(event.target.checked)} />
              <span>Send a new test link to this address straight away</span>
            </label>
          </>
        )}
      </ConfirmDialog>
    </div>
  );
}

export default TestInvitationsSection;
