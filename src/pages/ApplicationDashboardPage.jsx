import { useEffect, useState } from 'react';
import axios from 'axios';
import { API_BASE_URL } from '../config/api';
import ApplicationRegionMap from '../components/ApplicationRegionMap';
import ApplicationTrendChart from '../components/ApplicationTrendChart';
import DashboardAccessPanel from '../components/DashboardAccessPanel';
import ApiAccessPanel from '../components/ApiAccessPanel';
import EmailReportsPanel from '../components/EmailReportsPanel';
import './ApplicationDashboard.css';
const COUNTRIES = ['Kenya', 'Nigeria', 'Ghana', 'Zambia'];
const PATHWAY_NAMES = { PHYSICAL_ACADEMY: 'Physical Academy', VIRTUAL_ACADEMY: 'Virtual Academy', DIGITAL_ENTREPRENEURSHIP: 'Digital Entrepreneurship', UNKNOWN: 'Not recorded' };
const number = n => Number(n || 0).toLocaleString();
const monthLabel = m => new Intl.DateTimeFormat('en', { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(m + '-01T00:00:00Z'));
const SEXES = ['Female', 'Male', 'Not stated'];
const SEX_CLASS = { Female: 'female', Male: 'male', 'Not stated': 'unrecorded' };
const share = (part, whole) => whole ? Math.round(part / whole * 100) : 0;
const sexSummary = bySex => SEXES.filter(sex => bySex?.[sex]).map(sex => `${sex} ${number(bySex[sex])}`).join(' · ') || 'No applications';
function GenderLegend() {
  return <ul className="df-gender-legend" aria-label="Gender colours">{SEXES.map(sex => <li key={sex}><span className={`df-sex-key ${SEX_CLASS[sex]}`} aria-hidden="true" />{sex}</li>)}</ul>;
}
// One fill per sex, sized by its share of the item; empty segments are dropped so gaps stay even.
function SexSegments({ bySex, count }) {
  return SEXES.filter(sex => bySex?.[sex]).map(sex => <span key={sex} className={`df-sex-segment ${SEX_CLASS[sex]}`} style={{ flexGrow: bySex[sex] / count }} />);
}
function hoverProps(tooltip, title, bySex) {
  const show = event => {
    const box = event.currentTarget.getBoundingClientRect();
    tooltip.show({ title, bySex, x: event.clientX ?? box.left + box.width / 2, y: event.clientY ?? box.top });
  };
  return { tabIndex: 0, onPointerMove: show, onFocus: show, onPointerLeave: tooltip.hide, onBlur: tooltip.hide };
}
function Bars({ items, total, palette = 'teal', split, tooltip }) {
  const max = Math.max(1, ...items.map(item => item.count));
  return <ul className={`df-chart-bars ${palette}`}>{items.map(item => <li key={item.name} {...(split && item.count ? hoverProps(tooltip, item.name, item.bySex) : {})}><div><span>{item.name}</span><strong>{number(item.count)} <small>{share(item.count, total)}%</small></strong></div><div className={`df-bar-track${split ? ' split' : ''}`} aria-hidden="true"><span style={{ width: `${item.count / max * 100}%` }}>{split && <SexSegments bySex={item.bySex} count={item.count} />}</span></div>{split && item.count > 0 && <small className="df-sex-breakdown">{sexSummary(item.bySex)}</small>}</li>)}</ul>;
}
// "of female applicants", "of male applicants", "of applicants with no gender recorded".
const ofGroup = sex => sex === 'Not stated' ? 'of applicants with no gender recorded' : `of ${sex.toLowerCase()} applicants`;
const eligibleStage = data => data.genderFunnel.find(stage => stage.name === 'Initially eligible') || { count: 0, bySex: {} };
function GenderCard({ data, tooltip }) {
  const total = data.totals.applications;
  const applied = data.genderFunnel[0]?.count || 0;
  const eligible = eligibleStage(data);
  return <section className="df-dashboard-card df-gender-card"><div className="df-card-heading"><div><span>Gender disaggregation</span><h2>Who is applying and progressing</h2><p>How many women and men applied, and their share at each stage of selection.</p></div><GenderLegend /></div>
    <h3 className="df-gender-subhead">All applicants by gender</h3>
    <div className="df-gender-split">{data.genders.map(g => <div key={g.name} className="df-gender-stat"><span><i className={`df-sex-key ${SEX_CLASS[g.name]}`} aria-hidden="true" />{g.name}</span><strong>{number(g.count)}</strong><small>{share(g.count, total)}% of applicants</small></div>)}</div>
    <h3 className="df-gender-subhead">Initially eligible by gender</h3>
    <div className="df-gender-split">{data.genders.map(g => { const count = eligible.bySex[g.name] || 0; return <div key={g.name} className="df-gender-stat df-gender-stat-eligible"><span><i className={`df-sex-key ${SEX_CLASS[g.name]}`} aria-hidden="true" />{g.name}</span><strong>{number(count)}</strong><small>{share(count, eligible.count)}% of eligible people</small><small>{g.count ? `${share(count, g.count)}% ${ofGroup(g.name)} are eligible` : `No ${g.name === 'Not stated' ? 'applicants without a recorded gender' : g.name.toLowerCase() + ' applicants'} in this view`}</small></div>; })}</div>
    <h3 className="df-gender-subhead">Gender at each stage</h3>
    <ul className="df-gender-funnel">{data.genderFunnel.map(stage => <li key={stage.name} {...(stage.count ? hoverProps(tooltip, stage.name, stage.bySex) : {})}><div><span>{stage.name}</span><strong>{number(stage.count)} <small>{share(stage.count, applied)}% of applicants</small></strong></div><div className="df-stack-track" aria-hidden="true">{stage.count ? <SexSegments bySex={stage.bySex} count={stage.count} /> : <span className="df-sex-segment empty" />}</div><small className="df-sex-breakdown">{stage.count ? SEXES.filter(sex => stage.bySex[sex]).map(sex => `${sex} ${share(stage.bySex[sex], stage.count)}%`).join(' · ') : 'Nobody at this stage yet'}</small></li>)}</ul>
    <details className="df-region-table"><summary>View gender table</summary><div className="table-responsive"><table className="table"><caption>Applicants by gender at each stage for the selected filters</caption><thead><tr><th scope="col">Stage</th>{SEXES.map(sex => <th scope="col" key={sex}>{sex}</th>)}<th scope="col">Total</th><th scope="col">Female share</th></tr></thead><tbody>{data.genderFunnel.map(stage => <tr key={stage.name}><td>{stage.name}</td>{SEXES.map(sex => <td key={sex}>{number(stage.bySex[sex])}</td>)}<td>{number(stage.count)}</td><td>{share(stage.bySex.Female, stage.count)}%</td></tr>)}</tbody></table></div></details>
  </section>;
}
function ChartTooltip({ tip }) {
  if (!tip) return null;
  const count = SEXES.reduce((n, sex) => n + (tip.bySex?.[sex] || 0), 0);
  const left = Math.min(tip.x + 14, window.innerWidth - 220);
  return <div className="df-chart-tooltip" role="presentation" style={{ left, top: tip.y + 14 }}><p>{tip.title}</p>{SEXES.map(sex => <div key={sex}><i className={`df-sex-key line ${SEX_CLASS[sex]}`} /><strong>{number(tip.bySex?.[sex])}</strong><span>{sex} · {share(tip.bySex?.[sex], count)}%</span></div>)}</div>;
}
// Academy applicants by the course and training centre they chose, one list per country.
function CoursesCard({ courses = [], split, tooltip }) {
  const byCountry = courses.reduce((groups, item) => ({ ...groups, [item.country]: [...(groups[item.country] || []), item] }), {});
  const countries = Object.keys(byCountry);
  return <section className="df-dashboard-card df-courses-card"><div className="df-card-heading"><div><span>Course demand</span><h2>Course and training centre choices</h2><p>Physical and Virtual Academy applicants by the course and training centre they chose. Digital Entrepreneurship has one curriculum, so it is not listed.</p></div><i className="bi bi-mortarboard" aria-hidden="true" /></div>
    {countries.length ? countries.map(name => {
      const items = byCountry[name];
      const subtotal = items.reduce((n, item) => n + item.count, 0);
      return <div key={name} className="df-courses-country">{countries.length > 1 && <h3 className="df-gender-subhead">{name} <small>{number(subtotal)} academy applicants</small></h3>}<Bars items={items} total={subtotal} palette="teal" split={split} tooltip={tooltip} /></div>;
    }) : <p className="df-chart-note">No Physical or Virtual Academy applications in this view.</p>}
    <p className="df-chart-note">Percentages are of academy applicants in each country. "Course not recorded" means the person applied before the course buttons were added.</p>
  </section>;
}
function Metric({ label, value, note, detail, icon, tone }) {
  return <article className={`df-metric ${tone}`}><div className="df-metric-top"><span>{label}</span><i className={`bi ${icon}`} aria-hidden="true" /></div><strong>{value}</strong><p>{note}</p>{detail && <p className="df-metric-detail">{detail}</p>}</article>;
}
const TABS = ['insights', 'access', 'reports'];
function tabFromHash() {
  const hash = window.location.hash.replace('#', '');
  return TABS.includes(hash) ? hash : 'insights';
}
export default function ApplicationDashboardPage({ staffUser, token, onStaffLogout, onSessionExpired, onShowCommittee }) {
  // Country admins and country viewers are locked to one country; the API enforces the same rule.
  const fixedCountry = ['VIEWER', 'COUNTRY_ADMIN'].includes(staffUser?.role) ? staffUser.country || '' : '';
  const [country, setCountry] = useState(fixedCountry);
  const [month, setMonth] = useState('');
  const [sex, setSex] = useState('');
  const [splitByGender, setSplitByGender] = useState(false);
  const [trendView, setTrendView] = useState('monthly');
  const [tip, setTip] = useState(null);
  const tooltip = { show: setTip, hide: () => setTip(null) };
  const [refresh, setRefresh] = useState(0);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const isAdmin = staffUser?.role === 'ADMIN';
  // Super admins also get Access management (#access) and Email reports (#reports).
  const [tab, setTab] = useState(() => (isAdmin ? tabFromHash() : 'insights'));
  function chooseTab(next) {
    setTab(next);
    window.history.replaceState(window.history.state, '', next === 'insights' ? window.location.pathname + window.location.search : `#${next}`);
  }
  useEffect(() => {
    if (!isAdmin) return undefined;
    const onHashChange = () => setTab(tabFromHash());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [isAdmin]);
  function onTabKeyDown(event) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const at = TABS.indexOf(tab);
    const next = event.key === 'Home' ? TABS[0] : event.key === 'End' ? TABS[TABS.length - 1] : TABS[(at + (event.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length];
    chooseTab(next);
    document.getElementById(`df-tab-${next}`)?.focus();
  }
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true); setError('');
      try {
        const r = await axios.get(`${API_BASE_URL}/api/dashboard`, { params: { country, month, sex }, signal: controller.signal, headers: { Authorization: `Bearer ${token}` } });
        if (!controller.signal.aborted) setData(r.data);
      } catch (e) {
        if (controller.signal.aborted) return;
        setData(null);
        if (e.response?.status === 401) onSessionExpired();
        else setError(e.response?.data?.message || 'Unable to load the dashboard. Please try again.');
      } finally { if (!controller.signal.aborted) setLoading(false); }
    }
    void load();
    return () => controller.abort();
  }, [country, month, sex, refresh, token, onSessionExpired]);
  const scopeCountries = fixedCountry ? [fixedCountry] : COUNTRIES;
  const visibleCountries = country ? [country] : scopeCountries;
  const total = data?.totals.applications || 0;
  // A single-gender view has nothing to split.
  const split = splitByGender && !sex;
  return <main id="main-content" className="df-dashboard-page">
    <div className="df-dashboard-shell">
      <header className="df-dashboard-header"><div><span className="df-dashboard-eyebrow">Digital Futures / programme insights</span><h1>Application dashboard<span>.</span></h1><p>Understand who is applying, where they live and how reach is growing.</p></div><div className="df-dashboard-user"><span>{staffUser?.fullName}</span><small>{staffUser?.role === 'ADMIN' ? 'Super Admin' : staffUser?.role === 'COUNTRY_ADMIN' ? 'Country admin' : 'Dashboard user'} · {fixedCountry || 'All countries'}</small><div>{['ADMIN', 'COUNTRY_ADMIN'].includes(staffUser?.role) && <button type="button" className="btn ss-btn-outline" onClick={onShowCommittee}>Committee workspace</button>}<button type="button" className="btn ss-btn-outline" onClick={onStaffLogout}>Sign out</button></div></div></header>
      {isAdmin && <div className="df-dashboard-tabs" role="tablist" aria-label="Dashboard sections" onKeyDown={onTabKeyDown}>
        <button type="button" role="tab" id="df-tab-insights" aria-controls="df-panel-insights" aria-selected={tab === 'insights'} tabIndex={tab === 'insights' ? 0 : -1} onClick={() => chooseTab('insights')}><i className="bi bi-bar-chart-line" aria-hidden="true" /> Programme insights</button>
        <button type="button" role="tab" id="df-tab-access" aria-controls="df-panel-access" aria-selected={tab === 'access'} tabIndex={tab === 'access' ? 0 : -1} onClick={() => chooseTab('access')}><i className="bi bi-shield-lock" aria-hidden="true" /> Access management</button>
        <button type="button" role="tab" id="df-tab-reports" aria-controls="df-panel-reports" aria-selected={tab === 'reports'} tabIndex={tab === 'reports' ? 0 : -1} onClick={() => chooseTab('reports')}><i className="bi bi-envelope-paper" aria-hidden="true" /> Email reports</button>
      </div>}
      {tab === 'insights' && <div id="df-panel-insights" {...(isAdmin ? { role: 'tabpanel', 'aria-labelledby': 'df-tab-insights' } : {})}>
      <section className="df-dashboard-filters" aria-label="Dashboard filters">
        <label><span>Country</span><select className="form-select" value={country} disabled={Boolean(fixedCountry)} onChange={e => { setCountry(e.target.value); setMonth(''); }}>{!fixedCountry && <option value="">All countries</option>}{scopeCountries.map(c => <option key={c}>{c}</option>)}</select></label>
        <label><span>Application month</span><select className="form-select" value={month} onChange={e => setMonth(e.target.value)}><option value="">All months</option>{month && !data?.availableMonths.includes(month) && <option value={month}>{monthLabel(month)}</option>}{(data?.availableMonths || []).map(m => <option key={m} value={m}>{monthLabel(m)}</option>)}</select></label>
        <label><span>Gender</span><select className="form-select" value={sex} onChange={e => setSex(e.target.value)}><option value="">All genders</option>{SEXES.map(s => <option key={s}>{s}</option>)}</select></label>
        <button type="button" className="btn ss-btn-outline df-split-toggle" aria-pressed={split} disabled={Boolean(sex)} onClick={() => setSplitByGender(v => !v)}><i className={`bi ${split ? 'bi-check-circle-fill' : 'bi-gender-ambiguous'}`} aria-hidden="true" /> Split by gender{split && <span className="df-split-state">: on</span>}</button>
        <button type="button" className="btn ss-btn-outline" onClick={() => setRefresh(n => n + 1)} disabled={loading}><i className="bi bi-arrow-clockwise" aria-hidden="true" /> Refresh</button>
      </section>
      {error && <div className="alert ss-alert-error" role="alert">{error}</div>}
      {loading ? <div className="df-dashboard-loading" role="status"><span className="spinner-border" aria-hidden="true" /><p>Loading application insights…</p></div> : data && <>
        <div className="df-dashboard-context"><span>{country || 'All programme countries'} · {month ? monthLabel(month) : 'All application months'} · {sex ? `${sex} applicants` : 'All genders'}</span><small>Live application records · Updated {new Date(data.generatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</small></div>
        <section className="df-metric-grid" aria-label="Application indicators">
          <Metric label="People applied" value={number(total)} note="Submitted application records; excludes drafts" icon="bi-people" tone="yellow" />
          <Metric label="Initially eligible" value={number(data.totals.eligible)} note={`${total ? Math.round(data.totals.eligible / total * 100) : 0}% of applications in this view`} detail={!sex && data.totals.eligible ? sexSummary(eligibleStage(data).bySex) : null} icon="bi-person-check" tone="teal" />
          <Metric label="ICT tests completed" value={number(data.totals.skillsTestCompleted)} note={data.totals.averageTestScore === null ? 'No submitted test results yet' : `${data.totals.averageTestScore}% average test score`} icon="bi-laptop" tone="green" />
          <Metric label="Shortlisted / enrolled" value={number(data.totals.shortlisted)} note="Approved for enrolment or enrolled" icon="bi-award" tone="orange" />
        </section>
        {total === 0 && <div className="df-empty-state"><h2>No applications in this view</h2><p>Change the country, month or gender to see other applications.</p></div>}
        <GenderCard data={data} tooltip={tooltip} />
        {split && <div className="df-split-notice"><GenderLegend /><small>Charts below are split by gender (the map shows totals). Hover or focus a bar for exact counts.</small></div>}
        <section className="df-dashboard-card df-trend-card"><div className="df-card-heading"><div><span>Application momentum</span><h2>Applications over time</h2><p>Monthly submissions{split ? ', one line per gender' : ''}. Switch to the running total to see overall growth.</p></div><i className="bi bi-graph-up" aria-hidden="true" /></div>{data.monthly.length ? <ApplicationTrendChart monthly={data.monthly} split={split} view={trendView} onViewChange={setTrendView} /> : <p className="df-chart-note">No monthly activity to display.</p>}<p className="df-chart-note">Submission month (UTC). Months with no applications are shown as zero.{month ? ' Clear the month filter to see the full trend.' : ''}</p></section>
        <div className="df-dashboard-chart-grid">
          <section className="df-dashboard-card"><div className="df-card-heading"><div><span>Programme reach</span><h2>Applications by country</h2></div><span className="df-count-pill">{data.totals.countries} {data.totals.countries === 1 ? 'country' : 'countries'}</span></div><Bars items={data.countries} total={total} palette="orange" split={split} tooltip={tooltip} /></section>
          <section className="df-dashboard-card"><div className="df-card-heading"><div><span>Learning pathways</span><h2>Pathway choices</h2></div><i className="bi bi-signpost-split" aria-hidden="true" /></div><Bars items={data.pathways.map(p => ({ ...p, name: PATHWAY_NAMES[p.name] || p.name }))} total={total} palette="green" split={split} tooltip={tooltip} /></section>
        </div>
        <CoursesCard courses={data.courses} split={split} tooltip={tooltip} />
        <div className="df-dashboard-chart-grid three">
          <section className="df-dashboard-card"><div className="df-card-heading"><div><span>Who is applying</span><h2>Age at application</h2></div><i className="bi bi-person-lines-fill" aria-hidden="true" /></div><Bars items={data.ages} total={total} split={split} tooltip={tooltip} /><p className="df-chart-note">Age recorded when the application was submitted. Missing ages are shown separately.</p></section>
          <section className="df-dashboard-card"><div className="df-card-heading"><div><span>Disability inclusion</span><h2>Disability types reported</h2></div><i className="bi bi-universal-access" aria-hidden="true" /></div>
            <div className="df-disability-total"><strong>{number(data.disability.count)}</strong><span>{share(data.disability.count, total)}% of applicants reported a disability</span>{split && data.disability.count > 0 && <small className="df-sex-breakdown">{sexSummary(data.disability.bySex)}</small>}</div>
            {data.disability.count ? <Bars items={data.disability.types} total={data.disability.count} palette="teal" split={split} tooltip={tooltip} /> : <p className="df-chart-note">No applicants in this view reported a disability.</p>}
            <p className="df-chart-note">Percentages are of applicants who reported a disability. One person can report more than one type, so the bars can add up to more than 100%.</p></section>
          <section className="df-dashboard-card"><div className="df-card-heading"><div><span>Mobilisation</span><h2>How applicants heard about Digital Futures</h2></div><i className="bi bi-megaphone" aria-hidden="true" /></div><Bars items={data.sources} total={total} palette="orange" split={split} tooltip={tooltip} /><p className="df-chart-note">From the application question "How did you hear about the project?". Each applicant chooses one answer.</p></section>
        </div>
        <section className="df-dashboard-card df-geography-card"><div className="df-card-heading"><div><span>Where applications come from</span><h2>Geographic concentration</h2><p>Each region is shaded by how many applications came from it: counties in Kenya, states in Nigeria, regions in Ghana and provinces in Zambia.</p></div><i className="bi bi-globe-africa" aria-hidden="true" /></div><ApplicationRegionMap regions={data.regions} countries={visibleCountries} months={data.monthly.map(m => m.name)} onCountryChange={setCountry} canShowAll={!fixedCountry} />
          <details className="df-region-table"><summary>View all regional counts ({data.regions.length})</summary><div className="table-responsive"><table className="table"><caption>Regional totals for the selected country and month filters</caption><thead><tr><th scope="col">Country</th><th scope="col">Administrative region</th><th scope="col">Applications</th><th scope="col">Share of this view</th></tr></thead><tbody>{data.regions.map(r => <tr key={`${r.country}|${r.name}`}><td>{r.country}</td><td>{r.name}</td><td>{number(r.count)}</td><td>{total ? (r.count / total * 100).toFixed(1) : 0}%</td></tr>)}</tbody></table></div></details>
        </section>
        <ChartTooltip tip={tip} />
      </>}
      </div>}
      {isAdmin && tab === 'access' && <div id="df-panel-access" role="tabpanel" aria-labelledby="df-tab-access" className="df-access-panels">
        <p className="df-access-intro">Decide who can see this dashboard and who can pull data into R. Only super admins see this tab.</p>
        <DashboardAccessPanel token={token} onSessionExpired={onSessionExpired} />
        <ApiAccessPanel token={token} onSessionExpired={onSessionExpired} />
      </div>}
      {isAdmin && tab === 'reports' && <div id="df-panel-reports" role="tabpanel" aria-labelledby="df-tab-reports" className="df-access-panels">
        <p className="df-access-intro">Automatic applications reports by email for country directors and programme leads. Only super admins see this tab.</p>
        <EmailReportsPanel token={token} onSessionExpired={onSessionExpired} />
      </div>}
      <footer className="df-dashboard-footnote">Digital Futures · Summary statistics only · Dashboard access does not grant access to individual applications.</footer>
    </div>
  </main>;
}
