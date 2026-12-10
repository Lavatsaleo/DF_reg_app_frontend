import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import { API_BASE_URL } from "../config/api";
import "./Participants.css";
import "./IssueLog.css";

const COUNTRIES = ["Kenya", "Nigeria", "Ghana", "Zambia"];

// Set by the super admin, who fixes the issues.
const STATUS_META = {
  NOT_STARTED: { label: "Not started", tone: "orange", help: "Logged, not looked at yet." },
  IN_PROGRESS: { label: "In progress", tone: "blue", help: "Being worked on." },
  FIXED: { label: "Fixed", tone: "green", help: "Fixed. Add a comment if the problem comes back." },
};
const STATUS_ORDER = ["NOT_STARTED", "IN_PROGRESS", "FIXED"];
const DONE = ["FIXED"];

const PRIORITY_META = {
  CRITICAL: { label: "Critical", tone: "red", rank: 0, help: "Many people cannot do a key step (for example nobody can apply or open the test)." },
  HIGH: { label: "High", tone: "orange", rank: 1, help: "A key step fails for some people and there is no way round it." },
  MEDIUM: { label: "Medium", tone: "yellow", rank: 2, help: "Something is wrong, but there is a way round it." },
  LOW: { label: "Low", tone: "grey", rank: 3, help: "A small problem, wording, or a suggestion." },
};
const PRIORITY_ORDER = ["CRITICAL", "HIGH", "MEDIUM", "LOW"];

const CATEGORY_LABELS = {
  APPLICATION_FORM: "Application form",
  SKILLS_TEST: "Basic IT Skills Test",
  EMAIL: "Emails and codes",
  COMMITTEE_REVIEW: "Committee review",
  PARTICIPANTS: "Participants and profiles",
  LOGIN_ACCESS: "Sign-in and access",
  DATA: "Wrong or missing data",
  OTHER: "Other",
};

const FIELD_LABELS = { status: "Status", priority: "Priority", category: "Category" };
const EMPTY_NEW = { title: "", description: "", category: "OTHER", priority: "MEDIUM", applicationReference: "", country: "" };

function formatDate(value, withTime = false) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("en-GB", withTime
    ? { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }
    : { day: "numeric", month: "short", year: "numeric" });
}

function describeValue(field, value) {
  if (value === null || value === undefined || value === "") return "none";
  if (field === "status") return STATUS_META[value]?.label || value;
  if (field === "priority") return PRIORITY_META[value]?.label || value;
  if (field === "category") return CATEGORY_LABELS[value] || value;
  return String(value);
}

function describeChange(change) {
  return `${FIELD_LABELS[change.field] || change.field}: ${describeValue(change.field, change.from)} → ${describeValue(change.field, change.to)}`;
}

function csvValue(value) {
  let text = value === null || value === undefined ? "" : String(value);
  // Text starting with = + - @ would run as a formula in Excel; prefix it so it stays text.
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

function downloadCsv(issues, scope) {
  const headers = [
    "Reference", "Country", "Title", "Description", "Category", "Priority", "Status", "Application reference",
    "Logged by", "Logged on", "Last updated", "Fixed on", "Comments and changes",
  ];
  const rows = issues.map((issue) => [
    issue.reference,
    issue.country,
    issue.title,
    issue.description,
    CATEGORY_LABELS[issue.category] || issue.category,
    PRIORITY_META[issue.priority]?.label || issue.priority,
    STATUS_META[issue.status]?.label || issue.status,
    issue.applicationReference || "",
    issue.reportedByName,
    formatDate(issue.createdAt, true),
    formatDate(issue.updatedAt, true),
    formatDate(issue.resolvedAt, true),
    issue.updates.map((update) => [
      `${formatDate(update.createdAt, true)} ${update.authorName}:`,
      ...update.changes.map(describeChange),
      update.note || "",
    ].filter(Boolean).join(" ")).join("\n"),
  ]);
  // The byte-order mark makes Excel read the file as UTF-8.
  const csv = String.fromCharCode(0xfeff) + `${[headers, ...rows].map((row) => row.map(csvValue).join(",")).join("\r\n")}`;
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  const stamp = new Date().toISOString().slice(0, 10);
  link.download = `digital-futures-issue-log-${String(scope || "all-countries").toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${stamp}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function Badge({ meta, prefix }) {
  if (!meta) return null;
  return <span className={`il-badge is-${meta.tone}`}>{prefix && <span className="visually-hidden">{prefix}: </span>}{meta.label}</span>;
}

// The history of an opened issue, and the form below it: the super admin sets the status and priority
// and comments; country admins add comments.
function IssueDetails({ issue, canSetStatus, onSaved, onSessionExpired }) {
  const [form, setForm] = useState({ status: issue.status, priority: issue.priority, note: "" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function save(event) {
    event.preventDefault();
    setError("");
    const body = { note: form.note };
    if (canSetStatus) {
      ["status", "priority"].forEach((field) => { if (form[field] !== issue[field]) body[field] = form[field]; });
    }
    if (Object.keys(body).length === 1 && !form.note.trim()) {
      setError(canSetStatus ? "Nothing to save: change the status or write a comment." : "Write a comment first.");
      return;
    }
    setSaving(true);
    try {
      const response = await axios.patch(`${API_BASE_URL}/api/issues/${encodeURIComponent(issue.id)}`, body);
      setForm((current) => ({ ...current, note: "" }));
      onSaved(response.data.issue, response.data.message);
    } catch (requestError) {
      if (requestError.response?.status === 401) {
        onSessionExpired?.();
        return;
      }
      setError(requestError.response?.data?.message || "The update could not be saved. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  const idPrefix = `il-${issue.id}`;
  return (
    <div className="il-details">
      <div className="il-details-main">
        <h3 className="il-subhead">What happened</h3>
        <p className="il-description">{issue.description}</p>

        <h3 className="il-subhead">Comments and changes</h3>
        <ol className="il-history">
          <li>
            <span className="il-history-when">{formatDate(issue.createdAt, true)}</span>
            <span><strong>{issue.reportedByName}</strong> logged the issue.</span>
          </li>
          {issue.updates.map((item) => (
            <li key={item.id}>
              <span className="il-history-when">{formatDate(item.createdAt, true)}</span>
              <span>
                <strong>{item.authorName}</strong>
                {item.changes.length > 0 && <span className="il-history-changes">{item.changes.map(describeChange).join(" · ")}</span>}
                {item.note && <span className="il-history-note">{item.note}</span>}
              </span>
            </li>
          ))}
        </ol>
      </div>

      <form className="il-update" onSubmit={save} noValidate>
        <h3 className="il-subhead">{canSetStatus ? "Update this issue" : "Add a comment"}</h3>
        {canSetStatus ? (
          <>
            <fieldset className="il-status-choice">
              <legend>Status</legend>
              {STATUS_ORDER.map((status) => (
                <label key={status} className={`il-status-option is-${STATUS_META[status].tone} ${form.status === status ? "is-chosen" : ""}`}>
                  <input type="radio" name={`${idPrefix}-status`} value={status} checked={form.status === status} onChange={() => update("status", status)} />
                  <span>{STATUS_META[status].label}</span>
                </label>
              ))}
            </fieldset>
            <label htmlFor={`${idPrefix}-priority`} className="il-field il-priority-field">
              <span>Priority</span>
              <select id={`${idPrefix}-priority`} className="form-select" value={form.priority} onChange={(event) => update("priority", event.target.value)}>
                {PRIORITY_ORDER.map((priority) => <option key={priority} value={priority}>{PRIORITY_META[priority].label}</option>)}
              </select>
            </label>
          </>
        ) : (
          <p className="il-hint">The programme team sets the status when they work on it. Add anything new here, for example more applicants affected.</p>
        )}
        <label htmlFor={`${idPrefix}-note`} className="il-field">
          <span>Comment {canSetStatus && <small>(optional)</small>}</span>
          <textarea
            id={`${idPrefix}-note`}
            className="form-control"
            rows={3}
            maxLength={5000}
            value={form.note}
            onChange={(event) => update("note", event.target.value)}
            placeholder={canSetStatus ? "For example: fixed the upload limit; ask the applicant to try again." : "For example: two more applicants called about this today."}
          />
        </label>
        {error && <p className="il-error" role="alert">{error}</p>}
        <button type="submit" className="btn ss-btn-primary" disabled={saving}>
          <i className="bi bi-check2" aria-hidden="true" /> {saving ? "Saving…" : canSetStatus ? "Save" : "Add comment"}
        </button>
      </form>
    </div>
  );
}

/*
 * The issue log: country offices log problems with the live system and follow them to a fix.
 * Country admins see their own country; super admins see every country.
 */
function IssueLogPage({ staffUser, onSessionExpired }) {
  const isSuperAdmin = staffUser?.role === "ADMIN";
  const [issues, setIssues] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [country, setCountry] = useState("");
  const [statusFilter, setStatusFilter] = useState("ACTIVE");
  const [priorityFilter, setPriorityFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("priority");
  const [openId, setOpenId] = useState("");
  const [notice, setNotice] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [draft, setDraft] = useState(EMPTY_NEW);
  const [formError, setFormError] = useState("");
  const [creating, setCreating] = useState(false);
  const titleRef = useRef(null);

  const load = useCallback((signal) => axios
    .get(`${API_BASE_URL}/api/issues${country ? `?country=${encodeURIComponent(country)}` : ""}`, { signal })
    .then((response) => {
      setIssues(response.data.issues || []);
      setLoadError("");
    })
    .catch((error) => {
      if (axios.isCancel(error)) return;
      if (error.response?.status === 401) {
        onSessionExpired?.();
        return;
      }
      setLoadError(error.response?.data?.message || "Unable to load the issue log.");
    }), [country, onSessionExpired]);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  useEffect(() => {
    if (showForm) window.requestAnimationFrame(() => titleRef.current?.focus());
  }, [showForm]);

  const all = useMemo(() => issues || [], [issues]);
  const counts = useMemo(() => {
    const totals = Object.fromEntries(STATUS_ORDER.map((status) => [status, 0]));
    all.forEach((issue) => { totals[issue.status] = (totals[issue.status] || 0) + 1; });
    return totals;
  }, [all]);
  const activeCount = all.filter((issue) => !DONE.includes(issue.status)).length;
  const urgentCount = all.filter((issue) => !DONE.includes(issue.status) && ["CRITICAL", "HIGH"].includes(issue.priority)).length;

  const shown = useMemo(() => {
    const term = search.trim().toLowerCase();
    const list = all.filter((issue) => {
      if (statusFilter === "ACTIVE" && DONE.includes(issue.status)) return false;
      if (statusFilter && statusFilter !== "ACTIVE" && issue.status !== statusFilter) return false;
      if (priorityFilter && issue.priority !== priorityFilter) return false;
      if (categoryFilter && issue.category !== categoryFilter) return false;
      if (!term) return true;
      return [issue.reference, issue.title, issue.description, issue.applicationReference, issue.reportedByName]
        .some((value) => String(value || "").toLowerCase().includes(term));
    });
    const byDate = (field) => (a, b) => new Date(b[field]) - new Date(a[field]);
    if (sort === "newest") return list.sort(byDate("createdAt"));
    if (sort === "updated") return list.sort(byDate("updatedAt"));
    return list.sort((a, b) =>
      (DONE.includes(a.status) - DONE.includes(b.status)) ||
      (PRIORITY_META[a.priority].rank - PRIORITY_META[b.priority].rank) ||
      byDate("createdAt")(a, b));
  }, [all, statusFilter, priorityFilter, categoryFilter, search, sort]);

  function updateDraft(field, value) {
    setDraft((current) => ({ ...current, [field]: value }));
  }

  async function createIssue(event) {
    event.preventDefault();
    setFormError("");
    if (draft.title.trim().length < 5) return setFormError("Give the issue a short title (at least 5 characters).");
    if (draft.description.trim().length < 10) return setFormError("Describe the issue: what happened, where, and who it affects.");
    if (isSuperAdmin && !draft.country) return setFormError("Choose the country this issue is about.");
    setCreating(true);
    try {
      const response = await axios.post(`${API_BASE_URL}/api/issues`, draft);
      const created = response.data.issue;
      setIssues((current) => [created, ...(current || [])]);
      setDraft(EMPTY_NEW);
      setShowForm(false);
      setStatusFilter("ACTIVE");
      setOpenId(created.id);
      setNotice(response.data.message || "Issue logged.");
    } catch (error) {
      if (error.response?.status === 401) {
        onSessionExpired?.();
        return undefined;
      }
      setFormError(error.response?.data?.message || "The issue could not be logged. Please try again.");
    } finally {
      setCreating(false);
    }
    return undefined;
  }

  function handleSaved(updated, message) {
    setIssues((current) => (current || []).map((issue) => (issue.id === updated.id ? updated : issue)));
    setNotice(message || "Issue updated.");
  }

  const scopeLabel = isSuperAdmin ? (country || "All countries") : `${staffUser?.country || "Your country"} only`;

  return (
    <main id="main-content" className="pt-page il-page">
      <div className="pt-shell">
        <header className="pt-hero">
          <div className="pt-hero-text">
            <p className="pt-eyebrow"><i className="bi bi-clipboard2-pulse" aria-hidden="true" /> Live system support</p>
            <h1>Issue log</h1>
            <p className="pt-hero-lead">Log problems with the registration system, such as a page not working, emails not arriving or wrong data, and follow each one until it is fixed.</p>
            <p className="pt-scope"><i className="bi bi-globe-africa" aria-hidden="true" /> {scopeLabel}</p>
          </div>
          <dl className="pt-hero-stats">
            <div><dt>Not yet fixed</dt><dd>{issues ? activeCount : "—"}</dd></div>
            <div><dt>Critical or high</dt><dd>{issues ? urgentCount : "—"}</dd></div>
            <div><dt>In progress</dt><dd>{issues ? counts.IN_PROGRESS : "—"}</dd></div>
            <div><dt>Fixed</dt><dd>{issues ? counts.FIXED : "—"}</dd></div>
          </dl>
        </header>

        <div className="il-actions">
          <button type="button" className="btn ss-btn-primary" onClick={() => { setShowForm((value) => !value); setFormError(""); }} aria-expanded={showForm} aria-controls="il-new">
            <i className={`bi ${showForm ? "bi-x-lg" : "bi-plus-lg"}`} aria-hidden="true" /> {showForm ? "Cancel" : "Log an issue"}
          </button>
          <button type="button" className="btn ss-btn-outline" onClick={() => downloadCsv(shown, country || (isSuperAdmin ? "" : staffUser?.country))} disabled={!shown.length}>
            <i className="bi bi-download" aria-hidden="true" /> Download {shown.length === all.length ? "the log" : `these ${shown.length}`} (CSV)
          </button>
        </div>

        {notice && <p className="il-notice" role="status"><i className="bi bi-check-circle" aria-hidden="true" /> {notice}</p>}

        {showForm && (
          <form id="il-new" className="il-new" onSubmit={createIssue} noValidate>
            <h2>Log an issue</h2>
            <div className="il-form-grid">
              <label htmlFor="il-new-title" className="il-span-2">
                <span>Short title</span>
                <input id="il-new-title" ref={titleRef} className="form-control" maxLength={200} value={draft.title} onChange={(event) => updateDraft("title", event.target.value)} placeholder="For example: Test link shows an error" />
              </label>
              {isSuperAdmin && (
                <label htmlFor="il-new-country">
                  <span>Country</span>
                  <select id="il-new-country" className="form-select" value={draft.country} onChange={(event) => updateDraft("country", event.target.value)}>
                    <option value="">Choose…</option>
                    {COUNTRIES.map((item) => <option key={item}>{item}</option>)}
                  </select>
                </label>
              )}
              <label htmlFor="il-new-category">
                <span>Category</span>
                <select id="il-new-category" className="form-select" value={draft.category} onChange={(event) => updateDraft("category", event.target.value)}>
                  {Object.entries(CATEGORY_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>
              <label htmlFor="il-new-priority">
                <span>Priority</span>
                <select id="il-new-priority" className="form-select" value={draft.priority} onChange={(event) => updateDraft("priority", event.target.value)} aria-describedby="il-new-priority-help">
                  {PRIORITY_ORDER.map((priority) => <option key={priority} value={priority}>{PRIORITY_META[priority].label}</option>)}
                </select>
              </label>
              <label htmlFor="il-new-reference">
                <span>Application reference <small>(optional)</small></span>
                <input id="il-new-reference" className="form-control" maxLength={60} value={draft.applicationReference} onChange={(event) => updateDraft("applicationReference", event.target.value)} placeholder="APP-DF-2026-…" />
              </label>
            </div>
            <p id="il-new-priority-help" className="il-hint"><strong>{PRIORITY_META[draft.priority].label}:</strong> {PRIORITY_META[draft.priority].help}</p>
            <label htmlFor="il-new-description" className="il-field">
              <span>What happened?</span>
              <textarea id="il-new-description" className="form-control" rows={5} maxLength={5000} value={draft.description} onChange={(event) => updateDraft("description", event.target.value)} placeholder="What were you or the applicant trying to do, what went wrong, any error message, and how many people it affects." />
            </label>
            <p className="il-hint">Do not include passwords. Use the application reference rather than an applicant&apos;s ID number.</p>
            {formError && <p className="il-error" role="alert">{formError}</p>}
            <button type="submit" className="btn ss-btn-primary" disabled={creating}>
              <i className="bi bi-send" aria-hidden="true" /> {creating ? "Logging…" : "Log the issue"}
            </button>
          </form>
        )}

        <div className="pt-stage-bar" role="group" aria-label="Filter by status">
          <button type="button" aria-pressed={statusFilter === "ACTIVE"} className={statusFilter === "ACTIVE" ? "is-active" : ""} onClick={() => setStatusFilter("ACTIVE")}>
            Not yet fixed <span className="pt-count">{issues ? activeCount : "…"}</span>
          </button>
          {STATUS_ORDER.map((status) => {
            const active = statusFilter === status;
            return (
              <button key={status} type="button" aria-pressed={active} className={`is-${STATUS_META[status].tone} ${active ? "is-active" : ""}`} onClick={() => setStatusFilter(active ? "ACTIVE" : status)}>
                <span className="pt-dot" aria-hidden="true" /> {STATUS_META[status].label} <span className="pt-count">{counts[status]}</span>
              </button>
            );
          })}
          <button type="button" aria-pressed={statusFilter === ""} className={statusFilter === "" ? "is-active" : ""} onClick={() => setStatusFilter("")}>
            All <span className="pt-count">{issues ? all.length : "…"}</span>
          </button>
        </div>

        <section className="pt-toolbar" aria-label="Search and filters">
          <label className="pt-search">
            <span className="visually-hidden">Search issues</span>
            <i className="bi bi-search" aria-hidden="true" />
            <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search by issue number, title, description or application reference" autoComplete="off" />
          </label>
          <div className="pt-filters">
            {isSuperAdmin && (
              <label><span>Country</span>
                <select className="form-select" value={country} onChange={(event) => setCountry(event.target.value)}>
                  <option value="">All countries</option>
                  {COUNTRIES.map((item) => <option key={item}>{item}</option>)}
                </select>
              </label>
            )}
            <label><span>Priority</span>
              <select className="form-select" value={priorityFilter} onChange={(event) => setPriorityFilter(event.target.value)}>
                <option value="">All priorities</option>
                {PRIORITY_ORDER.map((priority) => <option key={priority} value={priority}>{PRIORITY_META[priority].label}</option>)}
              </select>
            </label>
            <label><span>Category</span>
              <select className="form-select" value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}>
                <option value="">All categories</option>
                {Object.entries(CATEGORY_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            <label><span>Sort by</span>
              <select className="form-select" value={sort} onChange={(event) => setSort(event.target.value)}>
                <option value="priority">Priority, then newest</option>
                <option value="newest">Newest first</option>
                <option value="updated">Recently updated</option>
              </select>
            </label>
          </div>
        </section>

        {loadError && <p className="il-error" role="alert">{loadError}</p>}

        {issues && (shown.length === 0 ? (
          <div className="il-empty">
            <i className="bi bi-clipboard-check" aria-hidden="true" />
            <h2>{all.length ? "No issue matches these filters" : "No issues logged yet"}</h2>
            <p>{all.length ? "Change the filters or the search." : "When something in the system is not working, press Log an issue."}</p>
          </div>
        ) : (
          <ul className="il-list" aria-label="Issues">
            {shown.map((issue) => {
              const open = openId === issue.id;
              return (
                <li key={issue.id} className={`il-card is-${PRIORITY_META[issue.priority]?.tone || "grey"} ${DONE.includes(issue.status) ? "is-done" : ""}`}>
                  <button type="button" className="il-card-head" aria-expanded={open} aria-controls={`il-body-${issue.id}`} onClick={() => setOpenId(open ? "" : issue.id)}>
                    <span className="il-card-top">
                      <span className="il-ref">{issue.reference}</span>
                      <Badge meta={PRIORITY_META[issue.priority]} prefix="Priority" />
                      <Badge meta={STATUS_META[issue.status]} prefix="Status" />
                      {isSuperAdmin && <span className="il-country"><i className="bi bi-geo-alt" aria-hidden="true" /> {issue.country}</span>}
                    </span>
                    <span className="il-title">{issue.title}</span>
                    <span className="il-meta">
                      <span>{CATEGORY_LABELS[issue.category] || issue.category}</span>
                      <span>Logged by {issue.reportedByName}, {formatDate(issue.createdAt)}</span>
                      {issue.resolvedAt && issue.status === "FIXED" && <span>Fixed {formatDate(issue.resolvedAt)}</span>}
                      {issue.applicationReference && <span>{issue.applicationReference}</span>}
                      {issue.updates.length > 0 && <span>{issue.updates.length} {issue.updates.length === 1 ? "update" : "updates"}, last {formatDate(issue.updatedAt)}</span>}
                    </span>
                    <span className="il-toggle" aria-hidden="true"><i className={`bi ${open ? "bi-chevron-up" : "bi-chevron-down"}`} /></span>
                  </button>
                  {open && (
                    <div id={`il-body-${issue.id}`}>
                      <IssueDetails key={issue.updatedAt} issue={issue} canSetStatus={isSuperAdmin} onSaved={handleSaved} onSessionExpired={onSessionExpired} />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        ))}
      </div>
    </main>
  );
}

export default IssueLogPage;
