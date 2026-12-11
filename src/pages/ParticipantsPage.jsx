import { useEffect, useRef, useState } from "react";
import axios from "axios";
import { API_BASE_URL } from "../config/api";
import {
  PATHWAY_ICONS,
  formatDate,
  formatPathwayLabel,
  formatRelative,
  formatStatusLabel,
  getAvatarColour,
  getDisplayName,
  getInitials,
  getStageMeta,
} from "../utils/participantDisplay";
import "./Participants.css";

const COUNTRIES = ["Kenya", "Nigeria", "Ghana", "Zambia"];
const PATHWAYS = ["PHYSICAL_ACADEMY", "VIRTUAL_ACADEMY", "DIGITAL_ENTREPRENEURSHIP"];
const EMPTY_FILTERS = { search: "", stage: "", country: "", pathway: "", course: "", sex: "", disability: "", sort: "newest" };
const PAGE_SIZE = 24;
const VIEW_KEY = "df-participants-view";

function readSavedView() {
  try { return window.localStorage.getItem(VIEW_KEY) === "table" ? "table" : "cards"; } catch { return "cards"; }
}

function Avatar({ person, size = "md" }) {
  if (person.identityHidden) {
    return <span className={`pt-avatar is-${size} is-hidden`} aria-hidden="true"><i className="bi bi-person-lock" /></span>;
  }
  return (
    <span className={`pt-avatar is-${size}`} style={{ "--pt-avatar": getAvatarColour(person.name) }} aria-hidden="true">
      {getInitials(person.name)}
    </span>
  );
}

function StagePill({ stage, status }) {
  const meta = getStageMeta(stage);
  return (
    <span className={`pt-stage is-${meta.tone}`} title={formatStatusLabel(status)}>
      <i className={`bi ${meta.icon}`} aria-hidden="true" /> {meta.label}
    </span>
  );
}

// Not eligible: whether staff still have to decide to terminate or continue the application.
function DecisionTag({ decision }) {
  if (decision === "decision-needed") {
    return <span className="pt-tag is-decision"><i className="bi bi-hourglass-split" aria-hidden="true" /> Decision needed</span>;
  }
  if (decision === "terminated") {
    return <span className="pt-tag is-terminated"><i className="bi bi-x-octagon" aria-hidden="true" /> Terminated</span>;
  }
  return null;
}

function ParticipantCard({ participant, onOpen }) {
  const meta = getStageMeta(participant.stage);
  const test = participant.skillsTest;
  return (
    <li className={`pt-card is-${meta.tone}`}>
      <button type="button" className="pt-card-button" onClick={() => onOpen(participant.id)}>
        <span className="pt-card-top">
          <Avatar person={participant} />
          <span className="pt-card-identity">
            <span className="pt-card-name">{getDisplayName(participant)}</span>
            {participant.identityHidden
              ? <span className="pt-card-hidden"><i className="bi bi-lock" aria-hidden="true" /> Name hidden until selected</span>
              : <span className="pt-card-code">{participant.participantCode || participant.applicationReference || "No reference yet"}</span>}
          </span>
        </span>
        <StagePill stage={participant.stage} status={participant.status} />
        <span className="pt-card-facts">
          <span><i className={`bi ${PATHWAY_ICONS[participant.pathway] || "bi-signpost"}`} aria-hidden="true" /> {formatPathwayLabel(participant.pathway, "Pathway not recorded")}</span>
          {participant.preferredCourse && <span><i className="bi bi-mortarboard" aria-hidden="true" /> {participant.preferredCourse}</span>}
          <span><i className="bi bi-geo-alt" aria-hidden="true" /> {[participant.region, participant.country].filter(Boolean).join(", ") || "Location not recorded"}</span>
          <span><i className="bi bi-person" aria-hidden="true" /> {[participant.sex, participant.age ? `${participant.age} years` : null].filter(Boolean).join(" · ") || "Not recorded"}</span>
        </span>
        <span className="pt-card-tags">
          <DecisionTag decision={participant.eligibilityDecision} />
          {participant.hasDisability && <span className="pt-tag is-teal"><i className="bi bi-universal-access" aria-hidden="true" /> Disability reported</span>}
          {test && test.status !== "IN_PROGRESS" && (
            <span className={`pt-tag ${test.passed ? "is-green" : "is-red"}`}>Test {Math.round(test.percentage)}%</span>
          )}
        </span>
        <span className="pt-card-footer">
          <span>Applied {formatDate(participant.createdAt)}</span>
          <span className="pt-card-open">View profile <i className="bi bi-arrow-right" aria-hidden="true" /></span>
        </span>
      </button>
    </li>
  );
}

function ParticipantTable({ participants, onOpen }) {
  return (
    <div className="pt-table-wrap">
      <table className="pt-table">
        <caption className="visually-hidden">Participants matching the filters</caption>
        <thead>
          <tr>
            <th scope="col">Participant</th>
            <th scope="col">Stage</th>
            <th scope="col">Pathway and course</th>
            <th scope="col">Location</th>
            <th scope="col">Gender · age</th>
            <th scope="col">Applied</th>
          </tr>
        </thead>
        <tbody>
          {participants.map((p) => (
            <tr key={p.id}>
              <th scope="row">
                <button type="button" className="pt-table-person" onClick={() => onOpen(p.id)}>
                  <Avatar person={p} size="sm" />
                  <span>
                    <span className="pt-table-name">{getDisplayName(p)}</span>
                    <span className="pt-table-code">{p.identityHidden ? "Name hidden until selected" : p.participantCode || p.applicationReference || "—"}</span>
                  </span>
                </button>
              </th>
              <td><StagePill stage={p.stage} status={p.status} />{p.eligibilityDecision && <span className="pt-table-sub"><DecisionTag decision={p.eligibilityDecision} /></span>}</td>
              <td>{formatPathwayLabel(p.pathway, "—")}{p.preferredCourse && <span className="pt-table-sub">{p.preferredCourse}</span>}</td>
              <td>{[p.region, p.country].filter(Boolean).join(", ") || "—"}</td>
              <td>{[p.sex, p.age].filter(Boolean).join(" · ") || "—"}</td>
              <td><span className="pt-table-date">{formatDate(p.createdAt)}</span><span className="pt-table-sub">{formatRelative(p.createdAt)}</span></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// Someone who started an application and has not submitted it (a saved draft).
function UnfinishedCard({ draft, onOpen }) {
  const name = `${draft.firstName} ${draft.lastName}`.trim();
  const failure = draft.submitFailure;
  return (
    <li className="pt-card is-orange">
      <button type="button" className="pt-card-button" onClick={() => onOpen(draft.draftReference)}>
        <span className="pt-card-top">
          <span className="pt-avatar is-md" style={{ "--pt-avatar": getAvatarColour(name || draft.draftReference) }} aria-hidden="true">
            {name ? getInitials(name) : <i className="bi bi-pencil-square" />}
          </span>
          <span className="pt-card-identity">
            <span className="pt-card-name">{name || "Name not given yet"}</span>
            <span className="pt-card-code">{draft.draftReference}</span>
          </span>
        </span>
        <span className="pt-stage is-orange"><i className="bi bi-pencil-square" aria-hidden="true" /> Unfinished · {draft.completionPercent}% done</span>
        <span className="pt-card-facts">
          <span><i className={`bi ${PATHWAY_ICONS[draft.pathway] || "bi-signpost"}`} aria-hidden="true" /> {formatPathwayLabel(draft.pathway, "Pathway not chosen")}</span>
          <span><i className="bi bi-geo-alt" aria-hidden="true" /> {draft.country || "Country not given yet"}</span>
          <span><i className="bi bi-envelope" aria-hidden="true" /> {draft.email || "No email address"}</span>
        </span>
        <span className="pt-card-tags">
          {failure && (
            <span className="pt-tag is-failed">
              <i className="bi bi-exclamation-octagon" aria-hidden="true" /> Submit failed{failure.count > 1 ? ` ${failure.count} times` : ""}
            </span>
          )}
        </span>
        <span className="pt-card-footer">
          <span>Last saved {formatRelative(draft.lastSavedAt)}</span>
          <span className="pt-card-open">Open <i className="bi bi-arrow-right" aria-hidden="true" /></span>
        </span>
      </button>
    </li>
  );
}

const UNFINISHED_PAGE = 48;

/*
 * The unfinished applications in scope, from the saved applications (they have no participant record
 * yet). Filtered here by the search, pathway and "Submit failed" choice.
 */
function UnfinishedList({ token, country, pathway, search, onOpen, onSessionExpired }) {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");
  const [failedOnly, setFailedOnly] = useState(false);
  const [shownCount, setShownCount] = useState(UNFINISHED_PAGE);

  useEffect(() => {
    const controller = new AbortController();
    axios
      .get(`${API_BASE_URL}/api/registrations/drafts/incomplete`, {
        params: country ? { country } : {},
        signal: controller.signal,
        headers: { Authorization: `Bearer ${token}` },
      })
      .then((response) => { setRows(response.data.rows || []); setError(""); })
      .catch((requestError) => {
        if (axios.isCancel(requestError)) return;
        if (requestError.response?.status === 401) { onSessionExpired(); return; }
        setError(requestError.response?.data?.message || "We could not load the unfinished applications.");
      });
    return () => controller.abort();
  }, [token, country, onSessionExpired]);

  const term = search.trim().toLowerCase();
  const matching = (rows || []).filter((row) => {
    if (pathway && row.pathway !== pathway) return false;
    if (failedOnly && !row.submitFailure) return false;
    if (!term) return true;
    return [`${row.firstName} ${row.lastName}`, row.email, row.contactNumber, row.draftReference]
      .some((value) => String(value || "").toLowerCase().includes(term));
  });
  const failedCount = (rows || []).filter((row) => row.submitFailure).length;

  if (error) return <div className="pt-alert" role="alert"><i className="bi bi-exclamation-triangle-fill" aria-hidden="true" /> {error}</div>;
  if (!rows) return <p role="status">Loading unfinished applications…</p>;

  return (
    <>
      <p className="pt-unfinished-note">
        People who started an application and have not submitted it. They are not participants yet. Open one to see their saved answers,
        why pressing Submit failed, and to email them the link to finish.
      </p>
      <div className="pt-results-bar">
        <p role="status" aria-live="polite">
          {matching.length ? <>Showing <strong>{Math.min(shownCount, matching.length)}</strong> of <strong>{matching.length.toLocaleString()}</strong></> : "No unfinished applications match"}
        </p>
        {failedCount > 0 && (
          <label className="form-check">
            <input type="checkbox" className="form-check-input" checked={failedOnly} onChange={(event) => { setFailedOnly(event.target.checked); setShownCount(UNFINISHED_PAGE); }} />
            <span className="form-check-label">Only the {failedCount} whose Submit failed</span>
          </label>
        )}
      </div>
      {matching.length > 0 && (
        <ul className="pt-grid">
          {matching.slice(0, shownCount).map((row) => <UnfinishedCard key={row.draftReference} draft={row} onOpen={onOpen} />)}
        </ul>
      )}
      {matching.length > shownCount && (
        <p className="pt-pagination">
          <button type="button" className="pt-button" onClick={() => setShownCount((count) => count + UNFINISHED_PAGE)}>Show more</button>
        </p>
      )}
    </>
  );
}

function Pagination({ page, totalPages, onPage }) {
  if (totalPages <= 1) return null;
  const pages = [];
  for (let n = Math.max(1, page - 2); n <= Math.min(totalPages, page + 2); n += 1) pages.push(n);
  return (
    <nav className="pt-pagination" aria-label="Participant pages">
      <button type="button" onClick={() => onPage(page - 1)} disabled={page <= 1}><i className="bi bi-chevron-left" aria-hidden="true" /> Previous</button>
      <ol>
        {pages[0] > 1 && <li><button type="button" onClick={() => onPage(1)}>1</button></li>}
        {pages[0] > 2 && <li aria-hidden="true" className="pt-ellipsis">…</li>}
        {pages.map((n) => (
          <li key={n}>
            <button type="button" className={n === page ? "is-current" : ""} aria-current={n === page ? "page" : undefined} onClick={() => onPage(n)}>
              <span className="visually-hidden">Page </span>{n}
            </button>
          </li>
        ))}
        {pages[pages.length - 1] < totalPages - 1 && <li aria-hidden="true" className="pt-ellipsis">…</li>}
        {pages[pages.length - 1] < totalPages && <li><button type="button" onClick={() => onPage(totalPages)}>{totalPages}</button></li>}
      </ol>
      <button type="button" onClick={() => onPage(page + 1)} disabled={page >= totalPages}>Next <i className="bi bi-chevron-right" aria-hidden="true" /></button>
    </nav>
  );
}

function ParticipantsPage({ token, staffUser, onOpenParticipant, onSessionExpired }) {
  const isSuperAdmin = staffUser?.role === "ADMIN";
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [searchInput, setSearchInput] = useState("");
  const [page, setPage] = useState(1);
  const [view, setView] = useState(readSavedView);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const resultsRef = useRef(null);

  // Wait until typing pauses before searching.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setFilters((current) => (current.search === searchInput.trim() ? current : { ...current, search: searchInput.trim() }));
      setPage(1);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      setError("");
      const params = { page, pageSize: PAGE_SIZE };
      Object.entries(filters).forEach(([key, value]) => { if (value) params[key] = value; });
      try {
        const response = await axios.get(`${API_BASE_URL}/api/participants`, { params, signal: controller.signal, headers: { Authorization: `Bearer ${token}` } });
        setData(response.data);
        setLoading(false);
      } catch (requestError) {
        if (axios.isCancel(requestError)) return;
        if (requestError.response?.status === 401) { onSessionExpired(); return; }
        setError(requestError.response?.data?.message || "We could not load participants. Please try again.");
        setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [filters, page, token, onSessionExpired]);

  function updateFilter(key, value) {
    setFilters((current) => ({ ...current, [key]: value }));
    setPage(1);
  }

  function changeView(next) {
    setView(next);
    try { window.localStorage.setItem(VIEW_KEY, next); } catch { /* storage unavailable */ }
  }

  function goToPage(next) {
    setPage(next);
    resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function clearFilters() {
    setSearchInput("");
    setFilters(EMPTY_FILTERS);
    setPage(1);
  }

  const participants = data?.participants || [];
  const hasFilters = Object.entries(filters).some(([key, value]) => key !== "sort" && value);
  const firstShown = data && data.total ? (data.page - 1) * data.pageSize + 1 : 0;
  const lastShown = data ? Math.min(data.total, data.page * data.pageSize) : 0;
  const stageCount = (key) => data?.stages?.find((stage) => stage.key === key)?.count ?? 0;
  const showUnfinished = filters.stage === "unfinished";
  const unfinishedMeta = getStageMeta("unfinished");

  return (
    <main id="main-content" className="pt-page">
      <div className="pt-shell">
        <header className="pt-hero">
          <div className="pt-hero-text">
            <p className="pt-eyebrow"><i className="bi bi-people-fill" aria-hidden="true" /> Programme participants</p>
            <h1>Participants</h1>
            <p className="pt-hero-lead">Everyone who has applied to Digital Futures. Open a profile to see their details, every form they completed, test results, committee decisions and documents.</p>
            <p className="pt-scope"><i className="bi bi-globe-africa" aria-hidden="true" /> {isSuperAdmin ? "All four countries" : `${staffUser?.country || "Your country"} only`}</p>
          </div>
          <dl className="pt-hero-stats">
            <div><dt>All participants</dt><dd>{data ? data.allCount.toLocaleString() : "—"}</dd></div>
            <div><dt>Awaiting review</dt><dd>{data ? stageCount("review").toLocaleString() : "—"}</dd></div>
            <div><dt>Selected</dt><dd>{data ? (stageCount("selected") + stageCount("verification")).toLocaleString() : "—"}</dd></div>
            <div><dt>Enrolled</dt><dd>{data ? stageCount("enrolled").toLocaleString() : "—"}</dd></div>
          </dl>
        </header>

        <div className="pt-stage-bar" role="group" aria-label="Filter by stage">
          <button type="button" aria-pressed={!filters.stage} className={!filters.stage ? "is-active" : ""} onClick={() => updateFilter("stage", "")}>
            All <span className="pt-count">{data ? data.allCount : "…"}</span>
          </button>
          {(data?.stages || []).map((stage) => {
            const meta = getStageMeta(stage.key);
            const active = filters.stage === stage.key;
            return (
              <button key={stage.key} type="button" aria-pressed={active} className={`is-${meta.tone} ${active ? "is-active" : ""}`} onClick={() => updateFilter("stage", active ? "" : stage.key)}>
                <span className="pt-dot" aria-hidden="true" /> {meta.label} <span className="pt-count">{stage.count}</span>
              </button>
            );
          })}
          <button type="button" aria-pressed={showUnfinished} className={`is-${unfinishedMeta.tone} ${showUnfinished ? "is-active" : ""}`} onClick={() => updateFilter("stage", showUnfinished ? "" : "unfinished")}>
            <span className="pt-dot" aria-hidden="true" /> {unfinishedMeta.label} <span className="pt-count">{data ? data.unfinishedCount ?? 0 : "…"}</span>
          </button>
        </div>

        <section className="pt-toolbar" aria-label="Search and filters">
          <label className="pt-search">
            <span className="visually-hidden">Search participants</span>
            <i className="bi bi-search" aria-hidden="true" />
            <input type="search" value={searchInput} onChange={(event) => setSearchInput(event.target.value)} placeholder={isSuperAdmin || showUnfinished ? "Search by name, phone, email or reference" : "Search by participant code, or by name once selected"} autoComplete="off" />
          </label>
          {!isSuperAdmin && (
            <p className="pt-privacy-note">
              <i className="bi bi-shield-lock" aria-hidden="true" />
              <span>Names, contact details and documents are hidden until the selection committee selects a person. Until then, people are shown by participant code.</span>
            </p>
          )}
          <div className="pt-filters">
            {isSuperAdmin && (
              <label><span>Country</span>
                <select className="form-select" value={filters.country} onChange={(event) => updateFilter("country", event.target.value)}>
                  <option value="">All countries</option>
                  {COUNTRIES.map((country) => <option key={country}>{country}</option>)}
                </select>
              </label>
            )}
            <label><span>Pathway</span>
              <select className="form-select" value={filters.pathway} onChange={(event) => updateFilter("pathway", event.target.value)}>
                <option value="">All pathways</option>
                {PATHWAYS.map((pathway) => <option key={pathway} value={pathway}>{formatPathwayLabel(pathway)}</option>)}
              </select>
            </label>
            {!showUnfinished && (data?.courses?.length > 0 || filters.course) && (
              <label className="pt-filter-wide"><span>Course and training centre</span>
                <select className="form-select" value={filters.course} onChange={(event) => updateFilter("course", event.target.value)}>
                  <option value="">All courses</option>
                  {(data?.courses || []).map((course) => <option key={course.value} value={course.value}>{course.value} ({course.count})</option>)}
                  <option value="none">No course recorded</option>
                </select>
              </label>
            )}
            {!showUnfinished && <>
            <label><span>Gender</span>
              <select className="form-select" value={filters.sex} onChange={(event) => updateFilter("sex", event.target.value)}>
                <option value="">All genders</option>
                <option>Female</option>
                <option>Male</option>
                <option>Prefer not to say</option>
              </select>
            </label>
            <label><span>Disability</span>
              <select className="form-select" value={filters.disability} onChange={(event) => updateFilter("disability", event.target.value)}>
                <option value="">Everyone</option>
                <option value="yes">Reported a disability</option>
                <option value="no">No disability reported</option>
              </select>
            </label>
            <label><span>Sort by</span>
              <select className="form-select" value={filters.sort} onChange={(event) => updateFilter("sort", event.target.value)}>
                <option value="newest">Newest first</option>
                <option value="oldest">Oldest first</option>
                <option value="updated">Recently updated</option>
                <option value="name">{isSuperAdmin ? "Name A–Z" : "Participant code"}</option>
              </select>
            </label>
            </>}
          </div>
        </section>

        {showUnfinished ? (
          <UnfinishedList
            token={token}
            country={isSuperAdmin ? filters.country : ""}
            pathway={filters.pathway}
            search={filters.search}
            onOpen={onOpenParticipant}
            onSessionExpired={onSessionExpired}
          />
        ) : <>
        <div className="pt-results-bar" ref={resultsRef}>
          <p role="status" aria-live="polite">
            {loading ? "Loading participants…" : data?.total ? <>Showing <strong>{firstShown}–{lastShown}</strong> of <strong>{data.total.toLocaleString()}</strong></> : "No participants match"}
            {hasFilters && !loading && <button type="button" className="pt-clear" onClick={clearFilters}>Clear filters</button>}
          </p>
          <div className="pt-view-toggle" role="group" aria-label="Layout">
            <button type="button" aria-pressed={view === "cards"} onClick={() => changeView("cards")}><i className="bi bi-grid-3x2-gap" aria-hidden="true" /> Cards</button>
            <button type="button" aria-pressed={view === "table"} onClick={() => changeView("table")}><i className="bi bi-list-ul" aria-hidden="true" /> Table</button>
          </div>
        </div>

        {error && <div className="pt-alert" role="alert"><i className="bi bi-exclamation-triangle-fill" aria-hidden="true" /> {error}</div>}

        {loading && !data ? (
          <ul className="pt-grid" aria-hidden="true">
            {Array.from({ length: 8 }, (_, index) => <li key={index} className="pt-card is-skeleton"><span /><span /><span /></li>)}
          </ul>
        ) : participants.length === 0 && !error ? (
          <div className="pt-empty">
            <span className="pt-empty-icon" aria-hidden="true"><i className="bi bi-search-heart" /></span>
            <h2>No participants found</h2>
            <p>{hasFilters ? "Try a different search, or clear the filters to see everyone." : "Applications appear here as soon as they are submitted."}</p>
            {hasFilters && <button type="button" className="pt-button is-primary" onClick={clearFilters}>Clear filters</button>}
          </div>
        ) : view === "table" ? (
          <ParticipantTable participants={participants} onOpen={onOpenParticipant} />
        ) : (
          <ul className={`pt-grid ${loading ? "is-loading" : ""}`}>
            {participants.map((participant) => <ParticipantCard key={participant.id} participant={participant} onOpen={onOpenParticipant} />)}
          </ul>
        )}

        {data && <Pagination page={data.page} totalPages={data.totalPages} onPage={goToPage} />}
        </>}
      </div>
    </main>
  );
}

export default ParticipantsPage;
