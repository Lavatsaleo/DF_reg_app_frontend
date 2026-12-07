import { useCallback, useEffect, useRef, useState } from "react";
import axios from "axios";
import { API_BASE_URL } from "../../config/api";
import ConfirmDialog from "../ConfirmDialog";
import "./CommitteeTables.css";

const POLL_MS = 3000;

function plural(count, one, many) {
  return `${count} ${count === 1 ? one : many}`;
}

/*
 * Sends a fresh Basic IT Skills Test link to everyone waiting for one that never reached them.
 * The server sends in the background, in batches, and stops on a sending limit; this card shows progress.
 */
function BulkTestLinkResend({ country = "", onFinished, onSessionExpired }) {
  const [status, setStatus] = useState(null);
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [starting, setStarting] = useState(false);
  const wasRunning = useRef(false);

  const [reloadKey, setReloadKey] = useState(0);
  const query = country ? `?country=${encodeURIComponent(country)}` : "";
  const reload = useCallback(() => setReloadKey((value) => value + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    axios
      .get(`${API_BASE_URL}/api/basic-skills-test/invitations/bulk-resend${query}`, { signal: controller.signal })
      .then((response) => {
        setStatus(response.data);
        setError("");
      })
      .catch((requestError) => {
        if (axios.isCancel(requestError)) return;
        if (requestError.response?.status === 401) {
          onSessionExpired?.();
          return;
        }
        setError(requestError.response?.data?.message || "Unable to check who is waiting for a test link.");
      });
    return () => controller.abort();
  }, [query, reloadKey, onSessionExpired]);

  const running = Boolean(status?.job?.running);

  // While a run is going, refresh every few seconds; when it ends, reload the invitations table.
  useEffect(() => {
    if (running) {
      wasRunning.current = true;
      const timer = window.setInterval(reload, POLL_MS);
      return () => window.clearInterval(timer);
    }
    if (wasRunning.current) {
      wasRunning.current = false;
      onFinished?.();
    }
    return undefined;
  }, [running, reload, onFinished]);

  async function start() {
    setStarting(true);
    setError("");
    try {
      await axios.post(`${API_BASE_URL}/api/basic-skills-test/invitations/bulk-resend${query}`);
      setConfirming(false);
      reload();
    } catch (requestError) {
      if (requestError.response?.status === 401) {
        onSessionExpired?.();
        return;
      }
      setError(requestError.response?.data?.message || "Unable to start sending test links.");
      setConfirming(false);
    } finally {
      setStarting(false);
    }
  }

  async function stop() {
    try {
      await axios.post(`${API_BASE_URL}/api/basic-skills-test/invitations/bulk-resend/stop`);
      reload();
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to stop sending.");
    }
  }

  if (!status && !error) return null;

  const waiting = status?.waitingCount || 0;
  const batch = Math.min(waiting, status?.batchSize || 100);
  const job = status?.job;
  const done = job && !job.running;

  return (
    <section className="committee-section-card ct-bulk-card" aria-labelledby="ct-bulk-title">
      <div className="ct-bulk-head">
        <span className="ct-bulk-icon" aria-hidden="true"><i className="bi bi-send-check" /></span>
        <div>
          <h2 id="ct-bulk-title">Send test links to everyone waiting</h2>
          <p>
            {waiting
              ? <><strong>{plural(waiting, "applicant is", "applicants are")}</strong> waiting for a Basic IT Skills Test link that never reached them or has expired.</>
              : "Nobody is waiting for a test link. Everyone has a working link, has started the test or has finished it."}
            {" "}Each gets a new link that works for 3 days. Anyone part-way through the test is left alone.
          </p>
        </div>
      </div>

      {status && !status.smtpConfigured && (
        <p className="ct-bulk-warning" role="alert">
          <i className="bi bi-exclamation-triangle" aria-hidden="true" /> Email is not set up on the server yet, so links cannot be sent. Ask the hosting team to add the SMTP settings.
        </p>
      )}

      {job && (
        <div className="ct-bulk-progress" role="status" aria-live="polite">
          {job.running ? (
            <>
              <div className="ct-bulk-bar" aria-hidden="true">
                <span style={{ width: `${job.totalInRun ? Math.round((job.processed / job.totalInRun) * 100) : 0}%` }} />
              </div>
              <p>
                Sending… {job.processed} of {job.totalInRun} done · <strong>{job.sent} sent</strong>
                {job.failed > 0 && <> · {job.failed} failed</>}
              </p>
            </>
          ) : (
            <p className={job.stoppedReason ? "is-stopped" : "is-done"}>
              <i className={`bi ${job.stoppedReason ? "bi-pause-circle" : "bi-check-circle"}`} aria-hidden="true" />{" "}
              Last run: <strong>{job.sent} sent</strong>
              {job.failed > 0 && <>, {job.failed} failed</>}
              {job.skipped > 0 && <>, {job.skipped} no longer needed a link</>}.
              {job.stoppedReason && <> {job.stoppedReason}</>}
            </p>
          )}
        </div>
      )}

      {status?.otherRunInProgress && (
        <p className="ct-bulk-warning" role="status">Links for another country are being sent. You can start yours when that finishes.</p>
      )}
      {error && <p className="ct-bulk-warning" role="alert">{error}</p>}

      <div className="ct-bulk-actions">
        {running ? (
          <button type="button" className="btn ss-btn-outline" onClick={stop}>
            <i className="bi bi-stop-circle" aria-hidden="true" /> Stop sending
          </button>
        ) : (
          <button
            type="button"
            className="btn ss-btn-primary"
            onClick={() => setConfirming(true)}
            disabled={!waiting || !status?.smtpConfigured || status?.otherRunInProgress}
          >
            <i className="bi bi-send" aria-hidden="true" />{" "}
            {waiting > batch ? `Send links to the next ${batch}` : `Send links to ${plural(waiting, "applicant", "applicants")}`}
          </button>
        )}
        {waiting > batch && !running && (
          <small>Links go out in groups of {status.batchSize} to stay under the mailbox's daily sending limit. {done ? "Send the next group when ready." : ""}</small>
        )}
      </div>

      <ConfirmDialog
        open={confirming}
        title={`Send test links to ${plural(batch, "applicant", "applicants")}?`}
        confirmLabel="Send the links"
        busy={starting}
        busyLabel="Starting…"
        onConfirm={start}
        onCancel={() => setConfirming(false)}
      >
        <p>Each applicant gets an email with a new Basic IT Skills Test link that works for 3 days, with a short apology that the email is late. Any older link they have stops working.</p>
        <p>The emails go out one by one over a few minutes. You can leave this page; sending carries on.</p>
        {waiting > batch && <p>{waiting - batch} more will still be waiting after this group.</p>}
      </ConfirmDialog>
    </section>
  );
}

export default BulkTestLinkResend;
