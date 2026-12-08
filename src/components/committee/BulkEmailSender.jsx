import { useCallback, useEffect, useRef, useState } from "react";
import axios from "axios";
import ConfirmDialog from "../ConfirmDialog";
import "./CommitteeTables.css";

const POLL_MS = 3000;

function plural(count, one, many) {
  return `${count} ${count === 1 ? one : many}`;
}

/*
 * A card that sends one email to everyone on a waiting list, in the background and in groups.
 * The server sends one email at a time, stops on a sending limit, and runs one bulk send at a time.
 *
 * endpoint: GET for status, POST to start, POST {endpoint}/stop to stop.
 * text: the wording for this kind of email (see BulkTestLinkResend and DraftReminderSend).
 */
function BulkEmailSender({ endpoint, country = "", text, onFinished, onSessionExpired }) {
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
      .get(`${endpoint}${query}`, { signal: controller.signal })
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
        setError(requestError.response?.data?.message || text.loadError);
      });
    return () => controller.abort();
  }, [endpoint, query, reloadKey, onSessionExpired, text.loadError]);

  const running = Boolean(status?.job?.running);

  // While a run is going, refresh every few seconds; when it ends, let the page reload its lists.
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
      await axios.post(`${endpoint}${query}`);
      setConfirming(false);
      reload();
    } catch (requestError) {
      if (requestError.response?.status === 401) {
        onSessionExpired?.();
        return;
      }
      setError(requestError.response?.data?.message || text.startError);
      setConfirming(false);
    } finally {
      setStarting(false);
    }
  }

  async function stop() {
    try {
      await axios.post(`${endpoint}/stop`);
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
  const titleId = `ct-bulk-title-${text.id}`;

  return (
    <section className="committee-section-card ct-bulk-card" aria-labelledby={titleId}>
      <div className="ct-bulk-head">
        <span className="ct-bulk-icon" aria-hidden="true"><i className={`bi ${text.icon}`} /></span>
        <div>
          <h2 id={titleId}>{text.title}</h2>
          <p>
            {waiting ? text.describeWaiting(waiting) : text.nobodyWaiting}
            {" "}{text.explainer}
          </p>
        </div>
      </div>

      {status && !status.smtpConfigured && (
        <p className="ct-bulk-warning" role="alert">
          <i className="bi bi-exclamation-triangle" aria-hidden="true" /> Email is not set up on the server yet, so nothing can be sent. Ask the hosting team to add the SMTP settings.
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
              {job.skipped > 0 && <>, {job.skipped} {text.skippedLabel}</>}.
              {job.stoppedReason && <> {job.stoppedReason}</>}
            </p>
          )}
        </div>
      )}

      {status?.otherRunInProgress && (
        <p className="ct-bulk-warning" role="status">Other emails are being sent right now. You can start this when they finish.</p>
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
            {!waiting
              ? "Nobody to email"
              : waiting > batch ? `${text.sendVerb} the next ${batch}` : `${text.sendVerb} ${plural(waiting, text.personOne, text.personMany)}`}
          </button>
        )}
        {waiting > batch && !running && (
          <small>Emails go out in groups of {status.batchSize} to stay under the mailbox's daily sending limit. {done ? "Send the next group when ready." : ""}</small>
        )}
      </div>

      <ConfirmDialog
        open={confirming}
        title={text.confirmTitle(batch)}
        confirmLabel={text.confirmLabel}
        busy={starting}
        busyLabel="Starting…"
        onConfirm={start}
        onCancel={() => setConfirming(false)}
      >
        {text.confirmBody}
        <p>The emails go out one by one over a few minutes. You can leave this page; sending carries on.</p>
        {waiting > batch && <p>{waiting - batch} more will still be waiting after this group.</p>}
      </ConfirmDialog>
    </section>
  );
}

export default BulkEmailSender;
