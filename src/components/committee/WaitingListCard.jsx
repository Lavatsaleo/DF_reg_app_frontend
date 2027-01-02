import { useEffect, useState } from "react";
import axios from "axios";
import { API_BASE_URL } from "../../config/api";
import { formatPathwayLabel } from "../../utils/displayLabels";
import "./CommitteeTables.css";

function csvValue(value) {
  let text = value === null || value === undefined ? "" : String(value);
  // Text starting with = + - @ would run as a formula in Excel; prefix it so it stays text.
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

function downloadCsv(rows, scope) {
  const headers = ["Country", "Name", "Email", "Phone", "Pathway of interest", "Left details on"];
  const lines = rows.map((row) => [
    row.country,
    row.fullName || "",
    row.email || "",
    row.phone || "",
    row.pathway ? formatPathwayLabel(row.pathway) : "",
    new Date(row.createdAt).toLocaleDateString("en-GB"),
  ]);
  const csv = [headers, ...lines].map((line) => line.map(csvValue).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `digital-futures-${String(scope || "all-countries").toLowerCase().replace(/[^a-z0-9]+/g, "-")}-waiting-list.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/*
 * People who left an email or phone number because applications in their country were not open yet
 * (for example Zambia until early 2027). Download the list to tell them when applications open.
 * Only super admins and the Zambia team see it: for anyone else the server refuses and the card is hidden.
 */
function WaitingListCard({ country = "", onSessionExpired }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    axios
      .get(`${API_BASE_URL}/api/registrations/interest${country ? `?country=${encodeURIComponent(country)}` : ""}`, { signal: controller.signal })
      .then((response) => { setData(response.data); setError(""); })
      .catch((requestError) => {
        if (axios.isCancel(requestError)) return;
        if (requestError.response?.status === 401) { onSessionExpired?.(); return; }
        if (requestError.response?.status === 403) { setHidden(true); return; }
        setError(requestError.response?.data?.message || "Unable to load the waiting list.");
      });
    return () => controller.abort();
  }, [country, onSessionExpired]);

  if (hidden) return null;
  if (error) return <section className="committee-section-card ct-bulk-card"><p className="ct-bulk-warning" role="alert">{error}</p></section>;
  if (!data) return null;

  const closed = data.closedCountries || [];
  // Nothing to show for a country that is open and has nobody waiting.
  if (!data.count && !closed.length) return null;

  const counts = data.rows.reduce((acc, row) => ({ ...acc, [row.country]: (acc[row.country] || 0) + 1 }), {});

  return (
    <section className="committee-section-card ct-bulk-card" aria-labelledby="ct-waiting-title">
      <div className="ct-bulk-head">
        <span className="ct-bulk-icon" aria-hidden="true"><i className="bi bi-bell" /></span>
        <div>
          <h2 id="ct-waiting-title">People waiting for applications to open</h2>
          <p>
            {closed.length
              ? <>Applications are not open yet in {closed.map((item) => `${item.country} (expected ${item.opensText})`).join(", ")}. </>
              : null}
            People who chose a country that is not open could leave an email address or phone number to be told when it opens.
          </p>
        </div>
      </div>

      <ul className="ct-waiting-counts">
        {Object.entries(counts).map(([name, count]) => (
          <li key={name}><strong>{count}</strong> waiting in {name}</li>
        ))}
        {!data.count && <li>Nobody has left their details yet.</li>}
      </ul>

      <div className="ct-bulk-actions">
        <button type="button" className="btn ss-btn-primary" onClick={() => downloadCsv(data.rows, country)} disabled={!data.count}>
          <i className="bi bi-download" aria-hidden="true" /> Download the list (CSV)
        </button>
        <small>The list has contact details. Use it only to tell these people that applications have opened, and do not share it further.</small>
      </div>
    </section>
  );
}

export default WaitingListCard;
