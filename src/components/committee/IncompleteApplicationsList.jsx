import { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import { API_BASE_URL } from "../../config/api";
import { formatPathwayLabel } from "../../utils/displayLabels";
import DraftReminderSend from "./DraftReminderSend";
import "./CommitteeTables.css";

// How each reminder state is shown. "ready" ones go out with the next "Remind" run above.
const STATE_TONES = {
  ready: "is-sent",
  "saved-recently": "is-opened",
  "reminded-recently": "is-opened",
  "no-email": "is-failed",
  "already-applied": "is-expired",
  "country-closed": "is-expired",
};

const FILTERS = [
  { id: "all", label: "All" },
  { id: "submit-failed", label: "Tried to submit, but it failed" },
  { id: "can-remind", label: "Can be sent the link" },
  { id: "ready", label: "In the next reminder run" },
  { id: "reminded-recently", label: "Reminded in the last 24 hours" },
  { id: "no-email", label: "No email address" },
  { id: "already-applied", label: "Already applied" },
];

function formatDate(value) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function formatDateTime(value) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

function plural(count, one, many) {
  return `${count} ${count === 1 ? one : many}`;
}

function telHref(number) {
  return `tel:${String(number || "").replace(/[^\d+]/g, "")}`;
}

function fullName(row) {
  return `${row.firstName} ${row.lastName}`.trim();
}

/*
 * Everyone who started an application and has not submitted it, with their contact details, so staff
 * can call them or email them the link to finish ("Send link"). The card above sends the same email
 * to everyone due a reminder at once.
 */
function IncompleteApplicationsList({ country, onSessionExpired }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [sendingRef, setSendingRef] = useState("");
  const [notice, setNotice] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const reload = useCallback(() => setReloadKey((value) => value + 1), []);
  const query = country ? `?country=${encodeURIComponent(country)}` : "";

  useEffect(() => {
    const controller = new AbortController();
    axios
      .get(`${API_BASE_URL}/api/registrations/drafts/incomplete${query}`, { signal: controller.signal })
      .then((response) => {
        setData(response.data);
        setError("");
      })
      .catch((requestError) => {
        if (axios.isCancel(requestError)) return;
        if (requestError.response?.status === 401) {
          onSessionExpired?.();
          return;
        }
        setError(requestError.response?.data?.message || "Unable to load the unfinished applications.");
      });
    return () => controller.abort();
  }, [query, reloadKey, onSessionExpired]);

  const rows = useMemo(() => data?.rows || [], [data]);
  const failedCount = rows.filter((row) => row.submitFailure).length;
  const shown = useMemo(() => {
    const term = search.trim().toLowerCase();
    return rows.filter((row) => {
      if (filter === "can-remind" && !row.canRemind) return false;
      if (filter === "submit-failed" && !row.submitFailure) return false;
      if (!["all", "can-remind", "submit-failed"].includes(filter) && row.reminderState !== filter) return false;
      if (!term) return true;
      return [fullName(row), row.email, row.contactNumber, row.draftReference]
        .some((value) => String(value || "").toLowerCase().includes(term));
    });
  }, [rows, search, filter]);

  async function sendLink(row) {
    setSendingRef(row.draftReference);
    setNotice(null);
    try {
      const response = await axios.post(
        `${API_BASE_URL}/api/registrations/drafts/${encodeURIComponent(row.draftReference)}/remind`
      );
      setNotice({ tone: "success", text: response.data?.message || `The link was emailed to ${row.email}.` });
      reload();
    } catch (requestError) {
      if (requestError.response?.status === 401) {
        onSessionExpired?.();
        return;
      }
      setNotice({ tone: "error", text: requestError.response?.data?.message || "Unable to send the link." });
      reload();
    } finally {
      setSendingRef("");
    }
  }

  return (
    <>
      <DraftReminderSend country={country} onFinished={reload} onSessionExpired={onSessionExpired} />

      <section className="committee-section-card ct-card" aria-labelledby="ct-incomplete-title">
        <div className="committee-section-header">
          <div>
            <span className="ss-small-label dark">Registration</span>
            <h2 id="ct-incomplete-title">Unfinished applications</h2>
            <p>
              {data
                ? rows.length
                  ? <>
                    {plural(data.total, "person has", "people have")} started an application and not submitted it. Call them, or email them the link to finish.
                    {failedCount > 0 && <> <strong>{plural(failedCount, "person", "people")} tried to submit and it failed</strong>: choose &ldquo;Tried to submit, but it failed&rdquo; under Show to see why.</>}
                  </>
                  : "Nobody has an unfinished application."
                : ""}
            </p>
          </div>
        </div>

        {error && <p className="ct-invite-notice is-error" role="alert">{error}</p>}
        {notice && (
          <p className={`ct-invite-notice is-${notice.tone}`} role={notice.tone === "error" ? "alert" : "status"}>
            <i className={`bi ${notice.tone === "error" ? "bi-exclamation-triangle" : "bi-check-circle"}`} aria-hidden="true" /> {notice.text}
          </p>
        )}

        {rows.length > 0 && (
          <div className="ct-incomplete-tools">
            <label>
              <span>Search</span>
              <input
                type="search"
                className="form-control"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Name, email, phone or reference"
              />
            </label>
            <label>
              <span>Show</span>
              <select className="form-select" value={filter} onChange={(event) => setFilter(event.target.value)}>
                {FILTERS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
              </select>
            </label>
            <p className="ct-incomplete-count" role="status">
              Showing {shown.length} of {rows.length}
              {data.total > rows.length && <> (the {data.limit} most recently saved of {data.total})</>}
            </p>
          </div>
        )}

        {rows.length > 0 && (shown.length === 0 ? (
          <p className="committee-empty-text">Nobody matches this search.</p>
        ) : (
          <div className="ct-table-wrap" tabIndex={0} role="region" aria-label="Unfinished applications">
            <table className="ct-table is-wrapped ct-invite-table">
              <thead>
                <tr>
                  <th scope="col">Person</th>
                  <th scope="col">Email</th>
                  <th scope="col">Phone</th>
                  <th scope="col">Progress</th>
                  <th scope="col">Reminder</th>
                  <th scope="col" className="ct-decision-head">Actions</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((row) => {
                  const label = fullName(row) || row.draftReference;
                  return (
                    <tr key={row.draftReference}>
                      <th scope="row">
                        <strong>{fullName(row) || "Name not given yet"}</strong>
                        <small>{row.draftReference}</small>
                        <small>{formatPathwayLabel(row.pathway)}{row.country ? ` · ${row.country}` : ""}</small>
                      </th>
                      <td data-label="Email">
                        <span className="ct-invite-email">{row.email || "No email address"}</span>
                      </td>
                      <td data-label="Phone">
                        {row.contactNumber ? (
                          <a className="ct-invite-phone" href={telHref(row.contactNumber)}>
                            <i className="bi bi-telephone" aria-hidden="true" /> {row.contactNumber}
                            <span className="visually-hidden"> (call {label})</span>
                          </a>
                        ) : <span>No phone number</span>}
                      </td>
                      <td data-label="Progress">
                        <span>{row.completionPercent}% done</span>
                        <small>Last saved {formatDate(row.lastSavedAt)}</small>
                        {row.submitFailure && (
                          <span className="ct-submit-failed">
                            <strong>
                              <i className="bi bi-exclamation-octagon" aria-hidden="true" /> Submitting failed
                              {row.submitFailure.count > 1 ? ` ${row.submitFailure.count} times` : ""}, last {formatDateTime(row.submitFailure.at)}
                            </strong>
                            {row.submitFailure.reason}
                          </span>
                        )}
                      </td>
                      <td data-label="Reminder">
                        <span className={`ct-invite-status ${STATE_TONES[row.reminderState] || ""}`}>{row.reminderStateLabel}</span>
                        <small>{row.reminderSentAt ? `Last reminded ${formatDate(row.reminderSentAt)}` : "Never reminded"}</small>
                      </td>
                      <td className="ct-decision-cell">
                        <div className="ct-decision-actions">
                          {row.canRemind ? (
                            <button
                              type="button"
                              className="btn ss-btn-primary btn-sm"
                              onClick={() => sendLink(row)}
                              disabled={sendingRef === row.draftReference}
                            >
                              <i className="bi bi-envelope-arrow-up" aria-hidden="true" />
                              {sendingRef === row.draftReference ? " Sending…" : row.reminderSentAt ? " Resend link" : " Send link"}
                              <span className="visually-hidden"> to {label}</span>
                            </button>
                          ) : (
                            <small>{row.reminderState === "no-email" ? "Call instead" : "Nothing to send"}</small>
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
          The email links to Continue my application with the person&apos;s saved reference filled in. They ask for a 6-digit code there,
          which goes to the same email address, so check the address with them if nothing arrives.
        </p>
      </section>
    </>
  );
}

export default IncompleteApplicationsList;
