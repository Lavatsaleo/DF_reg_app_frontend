import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import { API_BASE_URL } from "../config/api";
import { formatRelative } from "../utils/participantDisplay";
import "./Participants.css";
import "./IssueLog.css";

const COUNTRIES = ["Kenya", "Nigeria", "Ghana", "Zambia"];
const PAGE_SIZE = 20;

// Set by the super admin, who fixes the issues.
const STATUS_META = {
  NOT_STARTED: { label: "Not started", tone: "orange", icon: "bi-circle", help: "Logged, not looked at yet." },
  IN_PROGRESS: { label: "In progress", tone: "blue", icon: "bi-arrow-repeat", help: "Being worked on." },
  FIXED: { label: "Fixed", tone: "green", icon: "bi-check-circle-fill", help: "Fixed. Add a comment if the problem comes back." },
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

// The tabs: every issue, then one per status.
const TABS = [
  { key: "ALL", label: "All issues", icon: "bi-collection" },
  ...STATUS_ORDER.map((status) => ({ key: status, label: STATUS_META[status].label, icon: STATUS_META[status].icon, tone: STATUS_META[status].tone })),
];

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

function StatusPill({ status }) {
  const meta = STATUS_META[status];
  if (!meta) return null;
  return (
    <span className={`il-status is-${meta.tone}`}>
      <i className={`bi ${meta.icon}`} aria-hidden="true" /><span className="visually-hidden">Status: </span>{meta.label}
    </span>
  );
}

function PriorityMark({ priority }) {
  const meta = PRIORITY_META[priority];
  if (!meta) return null;
  return (
    <span className={`il-priority is-${meta.tone}`}>
      <span className="il-priority-bars" aria-hidden="true">
        {[3, 2, 1].map((level) => <span key={level} className={3 - meta.rank >= level ? "is-on" : ""} />)}
      </span>
      <span className="visually-hidden">Priority: </span>{meta.label}
    </span>
  );
}

/*
 * A panel that slides in from the right, over the list: one issue's details, or the new issue form.
 * Escape or the close button closes it, and focus goes back to where it was.
 */
function SidePanel({ title, labelledBy, onClose, children }) {
  const panelRef = useRef(null);
  useEffect(() => {
    const previous = document.activeElement;
    panelRef.current?.querySelector("[data-autofocus]")?.focus();
    function onKey(event) {
      if (event.key === "Escape") onClose();
      // Keep Tab inside the panel while it is open.
      if (event.key === "Tab" && panelRef.current) {
        const items = [...panelRef.current.querySelectorAll("button, [href], input, select, textarea, [tabindex]:not([tabindex='-1'])")]
          .filter((item) => !item.disabled);
        if (!items.length) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    }
    document.addEventListener("keydown", onKey);
    document.body.classList.add("il-panel-open");
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.classList.remove("il-panel-open");
      previous?.focus?.();
    };
  }, [onClose]);

  return (
    <div className="il-overlay">
      <button type="button" className="il-backdrop" aria-label="Close" tabIndex={-1} onClick={onClose} />
      <aside ref={panelRef} className="il-panel" role="dialog" aria-modal="true" aria-labelledby={labelledBy}>
        <div className="il-panel-bar">
          <span className="il-panel-kicker">{title}</span>
          <button type="button" className="il-close" onClick={onClose}>
            <i className="bi bi-x-lg" aria-hidden="true" /><span className="visually-hidden">Close</span>
          </button>
        </div>
        <div className="il-panel-body">{children}</div>
      </aside>
    </div>
  );
}

// One issue: what happened, the history, and the update form (status and priority for the super
// admin; a comment for everyone).
function IssueDetails({ issue, isSuperAdmin, onSaved, onSessionExpired }) {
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
    if (isSuperAdmin) {
      ["status", "priority"].forEach((field) => { if (form[field] !== issue[field]) body[field] = form[field]; });
    }
    if (Object.keys(body).length === 1 && !form.note.trim()) {
      setError(isSuperAdmin ? "Nothing to save: change the status or write a comment." : "Write a comment first.");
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
    <>
      <header className="il-issue-head">
        <p className="il-issue-ref">{issue.reference} · {issue.country}</p>
        <h2 id="il-panel-title" tabIndex={-1} data-autofocus>{issue.title}</h2>
        <div className="il-issue-tags">
          <StatusPill status={issue.status} />
          <PriorityMark priority={issue.priority} />
          <span className="il-tag">{CATEGORY_LABELS[issue.category] || issue.category}</span>
          {issue.applicationReference && <span className="il-tag is-mono">{issue.applicationReference}</span>}
        </div>
      </header>

      <section className="il-block">
        <h3 className="il-subhead">What happened</h3>
        <p className="il-description">{issue.description}</p>
      </section>

      <form className="il-update" onSubmit={save} noValidate>
        <h3 className="il-subhead">{isSuperAdmin ? "Update" : "Add a comment"}</h3>
        {isSuperAdmin ? (
          <>
            <fieldset className="il-segmented">
              <legend className="visually-hidden">Status</legend>
              {STATUS_ORDER.map((status) => (
                <label key={status} className={`is-${STATUS_META[status].tone} ${form.status === status ? "is-chosen" : ""}`}>
                  <input type="radio" name={`${idPrefix}-status`} value={status} checked={form.status === status} onChange={() => update("status", status)} />
                  <i className={`bi ${STATUS_META[status].icon}`} aria-hidden="true" /> {STATUS_META[status].label}
                </label>
              ))}
            </fieldset>
            <label htmlFor={`${idPrefix}-priority`} className="il-inline-field">
              <span>Priority</span>
              <select id={`${idPrefix}-priority`} className="form-select form-select-sm" value={form.priority} onChange={(event) => update("priority", event.target.value)}>
                {PRIORITY_ORDER.map((priority) => <option key={priority} value={priority}>{PRIORITY_META[priority].label}</option>)}
              </select>
            </label>
          </>
        ) : (
          <p className="il-hint">The programme team sets the status as they work on it. Add anything new, for example more applicants affected.</p>
        )}
        <label htmlFor={`${idPrefix}-note`} className="visually-hidden">Comment</label>
        <textarea
          id={`${idPrefix}-note`}
          className="form-control"
          rows={3}
          maxLength={5000}
          value={form.note}
          onChange={(event) => update("note", event.target.value)}
          placeholder={isSuperAdmin ? "Comment (optional): what was done, or what the country office should tell applicants." : "Write a comment…"}
        />
        {error && <p className="il-error" role="alert">{error}</p>}
        <button type="submit" className="btn ss-btn-primary" disabled={saving}>
          <i className="bi bi-check2" aria-hidden="true" /> {saving ? "Saving…" : isSuperAdmin ? "Save" : "Add comment"}
        </button>
      </form>

      <section className="il-block">
        <h3 className="il-subhead">History</h3>
        <ol className="il-timeline">
          {[...issue.updates].reverse().map((item) => {
            const statusChange = item.changes.find((change) => change.field === "status");
            return (
              <li key={item.id} className={statusChange ? `is-${STATUS_META[statusChange.to]?.tone || "grey"}` : ""}>
                <span className="il-timeline-head"><strong>{item.authorName}</strong> <span>{formatDate(item.createdAt, true)}</span></span>
                {item.changes.length > 0 && <span className="il-timeline-changes">{item.changes.map(describeChange).join(" · ")}</span>}
                {item.note && <span className="il-timeline-note">{item.note}</span>}
              </li>
            );
          })}
          <li className="is-start">
            <span className="il-timeline-head"><strong>{issue.reportedByName}</strong> <span>{formatDate(issue.createdAt, true)}</span></span>
            <span className="il-timeline-changes">Logged the issue</span>
          </li>
        </ol>
      </section>
    </>
  );
}

function NewIssueForm({ isSuperAdmin, onCreated, onSessionExpired }) {
  const [draft, setDraft] = useState(EMPTY_NEW);
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);

  function update(field, value) {
    setDraft((current) => ({ ...current, [field]: value }));
  }

  async function submit(event) {
    event.preventDefault();
    setError("");
    if (draft.title.trim().length < 5) return setError("Give the issue a short title (at least 5 characters).");
    if (draft.description.trim().length < 10) return setError("Describe the issue: what happened, where, and who it affects.");
    if (isSuperAdmin && !draft.country) return setError("Choose the country this issue is about.");
    setCreating(true);
    try {
      const response = await axios.post(`${API_BASE_URL}/api/issues`, draft);
      onCreated(response.data.issue, response.data.message);
    } catch (requestError) {
      if (requestError.response?.status === 401) {
        onSessionExpired?.();
        return undefined;
      }
      setError(requestError.response?.data?.message || "The issue could not be logged. Please try again.");
    } finally {
      setCreating(false);
    }
    return undefined;
  }

  return (
    <form className="il-new" onSubmit={submit} noValidate>
      <h2 id="il-panel-title">Log an issue</h2>
      <label htmlFor="il-new-title" className="il-field">
        <span>Short title</span>
        <input id="il-new-title" data-autofocus className="form-control" maxLength={200} value={draft.title} onChange={(event) => update("title", event.target.value)} placeholder="For example: Test link shows an error" />
      </label>
      <label htmlFor="il-new-description" className="il-field">
        <span>What happened?</span>
        <textarea id="il-new-description" className="form-control" rows={5} maxLength={5000} value={draft.description} onChange={(event) => update("description", event.target.value)} placeholder="What were you or the applicant trying to do, what went wrong, any error message, and how many people it affects." />
      </label>
      <div className="il-form-grid">
        {isSuperAdmin && (
          <label htmlFor="il-new-country" className="il-field">
            <span>Country</span>
            <select id="il-new-country" className="form-select" value={draft.country} onChange={(event) => update("country", event.target.value)}>
              <option value="">Choose…</option>
              {COUNTRIES.map((item) => <option key={item}>{item}</option>)}
            </select>
          </label>
        )}
        <label htmlFor="il-new-category" className="il-field">
          <span>Category</span>
          <select id="il-new-category" className="form-select" value={draft.category} onChange={(event) => update("category", event.target.value)}>
            {Object.entries(CATEGORY_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label htmlFor="il-new-reference" className="il-field">
          <span>Application reference <small>(optional)</small></span>
          <input id="il-new-reference" className="form-control" maxLength={60} value={draft.applicationReference} onChange={(event) => update("applicationReference", event.target.value)} placeholder="APP-DF-2026-…" />
        </label>
      </div>
      <fieldset className="il-priority-choice">
        <legend>How urgent is it?</legend>
        <div className="il-priority-options">
        {PRIORITY_ORDER.map((priority) => (
          <label key={priority} className={`is-${PRIORITY_META[priority].tone} ${draft.priority === priority ? "is-chosen" : ""}`}>
            <input type="radio" name="il-new-priority" value={priority} checked={draft.priority === priority} onChange={() => update("priority", priority)} />
            <span>
              <strong>{PRIORITY_META[priority].label}</strong>
              <small>{PRIORITY_META[priority].help}</small>
            </span>
          </label>
        ))}
        </div>
      </fieldset>
      <p className="il-hint"><i className="bi bi-shield-lock" aria-hidden="true" /> Do not include passwords. Use the application reference rather than an applicant&apos;s ID number.</p>
      {error && <p className="il-error" role="alert">{error}</p>}
      <button type="submit" className="btn ss-btn-primary" disabled={creating}>
        <i className="bi bi-send" aria-hidden="true" /> {creating ? "Logging…" : "Log the issue"}
      </button>
    </form>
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
  const [tab, setTab] = useState("ALL");
  const [priorityFilter, setPriorityFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("priority");
  const [page, setPage] = useState(1);
  const [panel, setPanel] = useState(null); // { kind: "issue", id } or { kind: "new" }
  const [notice, setNotice] = useState("");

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
    if (!notice) return undefined;
    const timer = window.setTimeout(() => setNotice(""), 5000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const all = useMemo(() => issues || [], [issues]);
  const counts = useMemo(() => {
    const totals = { ALL: all.length, ...Object.fromEntries(STATUS_ORDER.map((status) => [status, 0])) };
    all.forEach((issue) => { totals[issue.status] = (totals[issue.status] || 0) + 1; });
    return totals;
  }, [all]);
  const openCount = all.length - counts.FIXED;
  const urgentCount = all.filter((issue) => !DONE.includes(issue.status) && ["CRITICAL", "HIGH"].includes(issue.priority)).length;

  const shown = useMemo(() => {
    const term = search.trim().toLowerCase();
    const list = all.filter((issue) => {
      if (tab !== "ALL" && issue.status !== tab) return false;
      if (priorityFilter && issue.priority !== priorityFilter) return false;
      if (categoryFilter && issue.category !== categoryFilter) return false;
      if (!term) return true;
      return [issue.reference, issue.title, issue.description, issue.applicationReference, issue.reportedByName]
        .some((value) => String(value || "").toLowerCase().includes(term));
    });
    const byDate = (field) => (a, b) => new Date(b[field]) - new Date(a[field]);
    if (sort === "newest") return list.sort(byDate("createdAt"));
    if (sort === "updated") return list.sort(byDate("updatedAt"));
    // Open issues first, most urgent first, then newest.
    return list.sort((a, b) =>
      (DONE.includes(a.status) - DONE.includes(b.status)) ||
      (PRIORITY_META[a.priority].rank - PRIORITY_META[b.priority].rank) ||
      byDate("createdAt")(a, b));
  }, [all, tab, priorityFilter, categoryFilter, search, sort]);

  const totalPages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageRows = shown.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const filtered = Boolean(priorityFilter || categoryFilter || search.trim());
  const openIssue = panel?.kind === "issue" ? all.find((issue) => issue.id === panel.id) : null;
  const closePanel = useCallback(() => setPanel(null), []);

  function chooseTab(key) {
    setTab(key);
    setPage(1);
  }

  function handleCreated(created, message) {
    setIssues((current) => [created, ...(current || [])]);
    setPanel({ kind: "issue", id: created.id });
    setNotice(message || `${created.reference} logged.`);
  }

  function handleSaved(updated, message) {
    setIssues((current) => (current || []).map((issue) => (issue.id === updated.id ? updated : issue)));
    setNotice(message || `${updated.reference} updated.`);
  }

  function clearFilters() {
    setPriorityFilter("");
    setCategoryFilter("");
    setSearch("");
    setPage(1);
  }

  const scopeLabel = isSuperAdmin ? (country || "All countries") : `${staffUser?.country || "Your country"} only`;

  return (
    <main id="main-content" className="pt-page il-page">
      <div className="pt-shell">
        <header className="il-header">
          <div>
            <p className="pt-eyebrow"><i className="bi bi-clipboard2-pulse" aria-hidden="true" /> Live system support · {scopeLabel}</p>
            <h1>Issue log</h1>
            <p className="il-lead">Problems with the registration system, followed until they are fixed.</p>
          </div>
          <div className="il-header-actions">
            <button type="button" className="btn ss-btn-outline" onClick={() => downloadCsv(shown, country || (isSuperAdmin ? "" : staffUser?.country))} disabled={!shown.length}>
              <i className="bi bi-download" aria-hidden="true" /> Download
            </button>
            <button type="button" className="btn ss-btn-primary" onClick={() => setPanel({ kind: "new" })}>
              <i className="bi bi-plus-lg" aria-hidden="true" /> Log an issue
            </button>
          </div>
        </header>

        <dl className="il-summary">
          <div className="is-open"><dt>Open</dt><dd>{issues ? openCount : "—"}</dd></div>
          <div className="is-urgent"><dt>Critical or high, open</dt><dd>{issues ? urgentCount : "—"}</dd></div>
          <div className="is-progress"><dt>In progress</dt><dd>{issues ? counts.IN_PROGRESS : "—"}</dd></div>
          <div className="is-fixed"><dt>Fixed</dt><dd>{issues ? counts.FIXED : "—"}</dd></div>
        </dl>

        {notice && <p className="il-toast" role="status"><i className="bi bi-check-circle-fill" aria-hidden="true" /> {notice}</p>}

        <section className="il-board" aria-label="Issues">
          <div className="il-tabs" role="tablist" aria-label="Issues by status">
            {TABS.map((item) => (
              <button
                key={item.key}
                type="button"
                role="tab"
                aria-selected={tab === item.key}
                className={`${item.tone ? `is-${item.tone}` : ""} ${tab === item.key ? "is-active" : ""}`}
                onClick={() => chooseTab(item.key)}
              >
                <i className={`bi ${item.icon}`} aria-hidden="true" /> {item.label}
                <span className="il-tab-count">{issues ? counts[item.key] : "…"}</span>
              </button>
            ))}
          </div>

          <div className="il-toolbar">
            <label className="il-search">
              <span className="visually-hidden">Search issues</span>
              <i className="bi bi-search" aria-hidden="true" />
              <input type="search" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Search issues" autoComplete="off" />
            </label>
            {isSuperAdmin && (
              <label className="il-select">
                <span className="visually-hidden">Country</span>
                <select className="form-select form-select-sm" value={country} onChange={(event) => { setCountry(event.target.value); setPage(1); }}>
                  <option value="">All countries</option>
                  {COUNTRIES.map((item) => <option key={item}>{item}</option>)}
                </select>
              </label>
            )}
            <label className="il-select">
              <span className="visually-hidden">Priority</span>
              <select className="form-select form-select-sm" value={priorityFilter} onChange={(event) => { setPriorityFilter(event.target.value); setPage(1); }}>
                <option value="">Any priority</option>
                {PRIORITY_ORDER.map((priority) => <option key={priority} value={priority}>{PRIORITY_META[priority].label}</option>)}
              </select>
            </label>
            <label className="il-select">
              <span className="visually-hidden">Category</span>
              <select className="form-select form-select-sm" value={categoryFilter} onChange={(event) => { setCategoryFilter(event.target.value); setPage(1); }}>
                <option value="">Any category</option>
                {Object.entries(CATEGORY_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            <label className="il-select">
              <span className="visually-hidden">Sort by</span>
              <select className="form-select form-select-sm" value={sort} onChange={(event) => setSort(event.target.value)}>
                <option value="priority">Most urgent first</option>
                <option value="newest">Newest first</option>
                <option value="updated">Recently updated</option>
              </select>
            </label>
            {filtered && <button type="button" className="il-clear" onClick={clearFilters}>Clear</button>}
          </div>

          {loadError && <p className="il-error" role="alert">{loadError}</p>}

          {!issues && !loadError && <p className="il-loading" role="status">Loading issues…</p>}

          {issues && (shown.length === 0 ? (
            <div className="il-empty">
              <i className="bi bi-clipboard-check" aria-hidden="true" />
              <h2>{all.length === 0 ? "No issues logged yet" : filtered ? "No issue matches" : `No ${tab === "ALL" ? "" : STATUS_META[tab].label.toLowerCase()} issues`}</h2>
              <p>{all.length === 0 ? "When something in the system is not working, press Log an issue." : filtered ? "Change the search or clear the filters." : "Nothing here right now."}</p>
            </div>
          ) : (
            <>
              <table className="il-table">
                <caption className="visually-hidden">Issues. Select an issue to open it.</caption>
                <thead>
                  <tr>
                    <th scope="col">Issue</th>
                    {isSuperAdmin && <th scope="col">Country</th>}
                    <th scope="col">Priority</th>
                    <th scope="col">Status</th>
                    <th scope="col">Logged</th>
                    <th scope="col">Activity</th>
                  </tr>
                </thead>
                <tbody>
                  {pageRows.map((issue) => {
                    const done = DONE.includes(issue.status);
                    const comments = issue.updates.filter((update) => update.note).length;
                    return (
                      <tr key={issue.id} className={`is-${PRIORITY_META[issue.priority]?.tone || "grey"} ${done ? "is-done" : ""} ${openIssue?.id === issue.id ? "is-selected" : ""}`}>
                        <th scope="row">
                          <button type="button" className="il-row-open" onClick={() => setPanel({ kind: "issue", id: issue.id })}>
                            <span className="il-row-title">{issue.title}</span>
                            <span className="il-row-sub">{issue.reference} · {CATEGORY_LABELS[issue.category] || issue.category}</span>
                          </button>
                        </th>
                        {isSuperAdmin && <td data-label="Country">{issue.country}</td>}
                        <td data-label="Priority"><PriorityMark priority={issue.priority} /></td>
                        <td data-label="Status"><StatusPill status={issue.status} /></td>
                        <td data-label="Logged">
                          <span className="il-cell-main">{formatDate(issue.createdAt)}</span>
                          <span className="il-cell-sub">{issue.reportedByName}</span>
                        </td>
                        <td data-label="Activity">
                          <span className="il-cell-main">{done && issue.resolvedAt ? `Fixed ${formatRelative(issue.resolvedAt)}` : `Updated ${formatRelative(issue.updatedAt)}`}</span>
                          <span className="il-cell-sub">
                            <i className="bi bi-chat-left-text" aria-hidden="true" /> {comments} {comments === 1 ? "comment" : "comments"}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              <div className="il-footer">
                <p role="status">
                  {shown.length <= PAGE_SIZE
                    ? `${shown.length} ${shown.length === 1 ? "issue" : "issues"}`
                    : `${(currentPage - 1) * PAGE_SIZE + 1}–${Math.min(currentPage * PAGE_SIZE, shown.length)} of ${shown.length} issues`}
                </p>
                {totalPages > 1 && (
                  <nav className="il-pager" aria-label="Issue pages">
                    <button type="button" onClick={() => setPage(currentPage - 1)} disabled={currentPage <= 1}>
                      <i className="bi bi-chevron-left" aria-hidden="true" /><span className="visually-hidden">Previous page</span>
                    </button>
                    <span>Page {currentPage} of {totalPages}</span>
                    <button type="button" onClick={() => setPage(currentPage + 1)} disabled={currentPage >= totalPages}>
                      <i className="bi bi-chevron-right" aria-hidden="true" /><span className="visually-hidden">Next page</span>
                    </button>
                  </nav>
                )}
              </div>
            </>
          ))}
        </section>
      </div>

      {panel?.kind === "new" && (
        <SidePanel title="New issue" labelledBy="il-panel-title" onClose={closePanel}>
          <NewIssueForm isSuperAdmin={isSuperAdmin} onCreated={handleCreated} onSessionExpired={onSessionExpired} />
        </SidePanel>
      )}
      {openIssue && (
        <SidePanel title={isSuperAdmin ? "Issue · you can set the status" : "Issue"} labelledBy="il-panel-title" onClose={closePanel}>
          <IssueDetails key={openIssue.updatedAt} issue={openIssue} isSuperAdmin={isSuperAdmin} onSaved={handleSaved} onSessionExpired={onSessionExpired} />
        </SidePanel>
      )}
    </main>
  );
}

export default IssueLogPage;
