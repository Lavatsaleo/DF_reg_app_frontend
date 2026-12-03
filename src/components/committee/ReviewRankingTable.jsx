/* eslint-disable react-hooks/set-state-in-effect */
import { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { API_BASE_URL } from "../../config/api";
import { formatPathwayLabel } from "../../utils/displayLabels";
import "./CommitteeTables.css";

const PATHWAYS = ["PHYSICAL_ACADEMY", "VIRTUAL_ACADEMY", "DIGITAL_ENTREPRENEURSHIP"];
const STATUS_LABELS = { ASSIGNED: "Not started", IN_REVIEW: "In review", COMPLETED: "Decision recorded" };

function rankKey(row) {
  return row.rank === null || row.rank === undefined ? "" : String(row.rank);
}

/*
 * Review and ranking: the reviewer's assigned applicants as a spreadsheet, one row per applicant and
 * one column per application question, with the ranking in the last column. Identity is hidden.
 */
function ReviewRankingTable({ country, members, canFilterMembers, referenceTerm, refreshKey, onOpenAssignment, onApiError }) {
  const [pathway, setPathway] = useState("");
  const [memberId, setMemberId] = useState("");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  // Only the reviewer's unsaved edits, by assignment; a refresh of the table keeps them.
  const [edits, setEdits] = useState({});
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [wrap, setWrap] = useState(false);

  async function load(nextPathway = pathway) {
    setLoading(true);
    try {
      const query = new URLSearchParams();
      if (nextPathway) query.set("pathway", nextPathway);
      if (country) query.set("country", country);
      if (memberId) query.set("memberId", memberId);
      const response = await axios.get(`${API_BASE_URL}/api/committee/review-table?${query.toString()}`);
      const next = response.data;
      setData(next);
      setPathway(next.pathway);
    } catch (error) {
      onApiError?.(error, "Unable to load the review and ranking table.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [country, memberId, refreshKey]);

  const rows = useMemo(() => {
    const all = data?.rows || [];
    const term = String(referenceTerm || "").trim().toLowerCase();
    return term ? all.filter((row) => String(row.reference || "").toLowerCase().includes(term)) : all;
  }, [data, referenceTerm]);

  const rankableCount = (data?.rows || []).filter((row) => row.canRank).length;
  const ranks = useMemo(
    () => Object.fromEntries((data?.rows || []).map((row) => [row.assignmentId, edits[row.assignmentId] ?? rankKey(row)])),
    [data, edits]
  );
  const duplicateRanks = useMemo(() => {
    const counts = {};
    (data?.rows || []).forEach((row) => {
      const value = ranks[row.assignmentId];
      if (row.canRank && value) counts[value] = (counts[value] || 0) + 1;
    });
    return new Set(Object.keys(counts).filter((value) => counts[value] > 1));
  }, [data, ranks]);
  const outOfRange = (data?.rows || []).some((row) => {
    const value = ranks[row.assignmentId];
    return row.canRank && value && (Number(value) < 1 || Number(value) > rankableCount || !Number.isInteger(Number(value)));
  });
  const changedRows = (data?.rows || []).filter((row) => row.canRank && ranks[row.assignmentId] !== rankKey(row));
  const rankedCount = (data?.rows || []).filter((row) => row.canRank && ranks[row.assignmentId]).length;

  function changePathway(next) {
    if (next === pathway) return;
    if (changedRows.length && !window.confirm("You have ranking changes that are not saved. Switch pathway and discard them?")) return;
    setFeedback(null);
    setEdits({});
    load(next);
  }

  async function saveRanks() {
    setSaving(true);
    setFeedback(null);
    try {
      const response = await axios.put(`${API_BASE_URL}/api/committee/review-table/ranks`, {
        pathway,
        ranks: changedRows.map((row) => ({
          assignmentId: row.assignmentId,
          rank: ranks[row.assignmentId] ? Number(ranks[row.assignmentId]) : null,
        })),
      });
      setFeedback({ type: "success", text: response.data?.message || "Ranking saved." });
      setEdits({});
      await load(pathway);
    } catch (error) {
      setFeedback({ type: "error", text: error.response?.data?.message || "Unable to save the ranking." });
      if (error.response?.status === 401) onApiError?.(error, "");
    } finally {
      setSaving(false);
    }
  }

  const columns = data?.columns || [];
  const showReviewer = !data?.canRank && rows.some((row) => row.reviewer);
  const counts = data?.pathwayCounts || {};
  const shownPathways = PATHWAYS.filter((item) => counts[item] > 0 || item === pathway);

  return (
    <section className="committee-section-card ct-card">
      <div className="committee-section-header with-filters">
        <div>
          <span className="ss-small-label dark">Review and ranking</span>
          <h2>{data?.canRank ? "Rank your assigned applicants" : "Assigned applicants side by side"}</h2>
          <p>
            Each row is one applicant and each column is one application question. {data?.canRank
              ? "Give each applicant a ranking in the last column (1 = strongest), then save."
              : "Rankings are set by the committee member each applicant is assigned to."}
          </p>
        </div>
        <div className="ct-header-actions">
          {canFilterMembers && (
            <label className="ct-inline-field">
              <span>Committee member</span>
              <select value={memberId} onChange={(event) => setMemberId(event.target.value)}>
                <option value="">All members</option>
                {members.filter((member) => member.role !== "CHAIRPERSON").map((member) => (
                  <option key={member.id} value={member.id}>{member.fullName}</option>
                ))}
              </select>
            </label>
          )}
          <label className="ct-toggle">
            <input type="checkbox" checked={wrap} onChange={(event) => setWrap(event.target.checked)} />
            <span>Show full answers</span>
          </label>
        </div>
      </div>

      <div className="committee-report-note">
        <i className="bi bi-incognito" aria-hidden="true" />
        <span>{data?.note || "Names, contacts and ID numbers are hidden."} If an answer still identifies someone, do not use it and tell the chairperson.</span>
      </div>

      {shownPathways.length > 1 && (
        <div className="ct-pathway-tabs" role="tablist" aria-label="Pathway">
          {shownPathways.map((item) => (
            <button
              key={item}
              type="button"
              role="tab"
              aria-selected={item === pathway}
              className={`ct-pathway-tab ${item === pathway ? "active" : ""}`}
              onClick={() => changePathway(item)}
            >
              {formatPathwayLabel(item)} <span className="ct-count">{counts[item] || 0}</span>
            </button>
          ))}
        </div>
      )}

      {loading && !data ? (
        <p className="ct-loading" role="status">Loading applicants…</p>
      ) : !rows.length ? (
        <div className="committee-empty-state compact">
          <i className="bi bi-table" aria-hidden="true" />
          <h3>{referenceTerm ? "No applicant matches this reference" : "No assigned applicants yet"}</h3>
          <p>{referenceTerm ? "Clear the reference search to see everyone." : "Applicants appear here once they are assigned for review."}</p>
        </div>
      ) : (
        <>
          {data.canRank && (
            <div className="ct-rank-bar" aria-live="polite">
              <span>
                <strong>{rankedCount}</strong> of {rankableCount} ranked
                {changedRows.length > 0 && <span className="ct-unsaved"> · {changedRows.length} unsaved {changedRows.length === 1 ? "change" : "changes"}</span>}
              </span>
              {duplicateRanks.size > 0 && (
                <span className="ct-rank-error" role="alert">
                  Each ranking can be used once. Used more than once: {[...duplicateRanks].sort((a, b) => a - b).join(", ")}.
                </span>
              )}
              {outOfRange && <span className="ct-rank-error" role="alert">Rankings must be whole numbers from 1 to {rankableCount}.</span>}
              <button
                type="button"
                className="btn committee-primary-action"
                onClick={saveRanks}
                disabled={saving || !changedRows.length || duplicateRanks.size > 0 || outOfRange}
              >
                <i className="bi bi-save" aria-hidden="true" /> {saving ? "Saving…" : "Save ranking"}
              </button>
            </div>
          )}
          {feedback && (
            <div className={`alert ${feedback.type === "success" ? "alert-success" : "alert-error"} mb-2`} role={feedback.type === "success" ? "status" : "alert"}>
              {feedback.text}
            </div>
          )}

          <div className="ct-table-wrap" tabIndex={0} role="region" aria-label={`${formatPathwayLabel(pathway)} applicants. Scroll sideways to see every question.`}>
            <table className={`ct-table ${wrap ? "is-wrapped" : ""}`}>
              <thead>
                <tr>
                  <th scope="col" className="ct-sticky-start">Applicant</th>
                  <th scope="col">Skills test</th>
                  <th scope="col">Age</th>
                  {columns.map((column) => (
                    <th scope="col" key={column.code} className="ct-question-head">
                      {column.number && <span className="ct-qnum">Q{column.number}</span>}
                      <span className="ct-qtext">{column.label}</span>
                    </th>
                  ))}
                  <th scope="col">Review</th>
                  {showReviewer && <th scope="col">Reviewer</th>}
                  <th scope="col" className="ct-sticky-end">Ranking</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const value = ranks[row.assignmentId] ?? "";
                  const invalid = value && (duplicateRanks.has(value) || Number(value) < 1 || Number(value) > rankableCount);
                  return (
                    <tr key={row.assignmentId}>
                      <th scope="row" className="ct-sticky-start">
                        <strong>{row.reference}</strong>
                        {onOpenAssignment && (
                          <button type="button" className="ct-link" onClick={() => onOpenAssignment(row.assignmentId)}>
                            Open to decide
                          </button>
                        )}
                      </th>
                      <td>
                        {row.skillsTest
                          ? <><strong>{row.skillsTest.score}/{row.skillsTest.maxScore}</strong><small>{row.skillsTest.passed ? "Pass" : "Below pass mark"}</small></>
                          : <small>Not taken</small>}
                      </td>
                      <td>{row.ageAtApplication ?? "–"}</td>
                      {columns.map((column) => (
                        <td key={column.code} className="ct-answer">
                          <div className="ct-answer-text">{row.answers[column.code] || <span className="ct-empty">–</span>}</div>
                        </td>
                      ))}
                      <td>
                        <strong>{row.decisionLabel || STATUS_LABELS[row.status] || row.status}</strong>
                      </td>
                      {showReviewer && <td>{row.reviewer || "–"}</td>}
                      <td className="ct-sticky-end">
                        {row.canRank ? (
                          <input
                            type="number"
                            inputMode="numeric"
                            min={1}
                            max={rankableCount}
                            step={1}
                            className={`ct-rank-input ${invalid ? "is-invalid" : ""}`}
                            value={value}
                            aria-label={`Ranking for ${row.reference}, 1 to ${rankableCount}`}
                            aria-invalid={invalid ? "true" : undefined}
                            onChange={(event) => setEdits((current) => ({ ...current, [row.assignmentId]: event.target.value.replace(/[^\d]/g, "") }))}
                          />
                        ) : (
                          <strong>{row.rank ?? "–"}</strong>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}

export default ReviewRankingTable;
