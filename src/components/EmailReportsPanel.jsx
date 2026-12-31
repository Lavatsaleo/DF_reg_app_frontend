import { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { API_BASE_URL } from '../config/api';
import './AccessManagement.css';
import './EmailReportsPanel.css';

// Super admins: who gets the automatic applications report, on which days and at what time.
const COUNTRIES = ['Kenya', 'Nigeria', 'Ghana', 'Zambia'];
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];
const PRESETS = [
  { label: 'Wed & Thu', days: [3, 4] },
  { label: 'Weekdays', days: [1, 2, 3, 4, 5] },
  { label: 'Every day', days: [0, 1, 2, 3, 4, 5, 6] },
];
// Hours behind East Africa Time, for the local-time hint under the send time.
const LOCAL_TIMES = [{ country: 'Zambia', behind: 1 }, { country: 'Nigeria', behind: 2 }, { country: 'Ghana', behind: 3 }];
const EMPTY = { fullName: '', email: '', country: 'ALL', days: [3, 4] };

const sameDays = (a, b) => a.length === b.length && a.every(day => b.includes(day));
function describeDays(days) {
  if (days.length === 7) return 'Every day';
  if (sameDays(days, [1, 2, 3, 4, 5])) return 'Weekdays';
  return WEEK_ORDER.filter(day => days.includes(day)).map(day => DAY_NAMES[day].slice(0, 3)).join(', ') || 'No days';
}
function formatWhen(value) {
  if (!value) return '—';
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Nairobi', weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(value)) + ' EAT';
}
function shiftTime(time, hours) {
  const [h, m] = String(time || '08:00').split(':').map(Number);
  const total = (h * 60 + m - hours * 60 + 24 * 60) % (24 * 60);
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}
const initials = name => (name || '?').split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase();

function DayPicker({ days, onChange, idPrefix }) {
  const toggle = day => onChange(days.includes(day) ? days.filter(d => d !== day) : [...days, day]);
  return <fieldset className="er-days">
    <legend>Days it is sent</legend>
    <div className="er-presets" role="group" aria-label="Quick choices">
      {PRESETS.map(p => <button key={p.label} type="button" className={`btn btn-sm ${sameDays(days, p.days) ? 'btn-dark' : 'btn-outline-dark'}`} aria-pressed={sameDays(days, p.days)} onClick={() => onChange(p.days)}>{p.label}</button>)}
    </div>
    <div className="er-day-boxes">
      {WEEK_ORDER.map(day => <label key={day} htmlFor={`${idPrefix}-day-${day}`} className={days.includes(day) ? 'is-on' : ''}>
        <input id={`${idPrefix}-day-${day}`} type="checkbox" checked={days.includes(day)} onChange={() => toggle(day)} />
        <span aria-hidden="true">{DAY_NAMES[day].slice(0, 3)}</span><span className="visually-hidden">{DAY_NAMES[day]}</span>
      </label>)}
    </div>
  </fieldset>;
}

function RecipientFields({ form, setForm, idPrefix }) {
  return <div className="am-fields">
    <label className="am-field"><span>Full name</span><input className="form-control" value={form.fullName} onChange={e => setForm({ ...form, fullName: e.target.value })} autoComplete="off" maxLength={120} /></label>
    <label className="am-field"><span>Email address</span><input className="form-control" type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} autoComplete="off" maxLength={254} /></label>
    <label className="am-field am-field-wide"><span>Report they receive</span>
      <select className="form-select" value={form.country} onChange={e => setForm({ ...form, country: e.target.value })}>
        <option value="ALL">All countries (overview plus every country)</option>
        {COUNTRIES.map(c => <option key={c} value={c}>{c} only</option>)}
      </select>
      <small>A country report shows only that country's figures.</small>
    </label>
    <div className="am-field-wide"><DayPicker days={form.days} onChange={days => setForm({ ...form, days })} idPrefix={idPrefix} /></div>
  </div>;
}

export default function EmailReportsPanel({ token, onSessionExpired }) {
  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [settingsForm, setSettingsForm] = useState(null);
  const [settingsFeedback, setSettingsFeedback] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [formFeedback, setFormFeedback] = useState(null);
  const [busy, setBusy] = useState('');
  const [editing, setEditing] = useState(null);
  const [confirmRemove, setConfirmRemove] = useState('');
  const [rowFeedback, setRowFeedback] = useState({});
  const [previewScope, setPreviewScope] = useState('ALL');
  const [preview, setPreview] = useState(null);
  const [previewFeedback, setPreviewFeedback] = useState(null);

  const auth = { headers: { Authorization: `Bearer ${token}` } };
  const reload = () => setReloadKey(k => k + 1);
  const failed = useCallback((e, fallback) => {
    if (e.response?.status === 401) { onSessionExpired(); return null; }
    return { tone: 'bad', text: e.response?.data?.message || fallback };
  }, [onSessionExpired]);

  useEffect(() => {
    const controller = new AbortController();
    axios.get(`${API_BASE_URL}/api/reports`, { signal: controller.signal, headers: { Authorization: `Bearer ${token}` } })
      .then(r => { setData(r.data); setSettingsForm(current => current || { enabled: r.data.settings.enabled, sendTime: r.data.settings.sendTime }); setLoadError(''); })
      .catch(e => { if (!axios.isCancel(e)) setLoadError(failed(e, 'Unable to load the email reports.')?.text || ''); });
    return () => controller.abort();
  }, [token, reloadKey, failed]);

  async function saveSettings(event) {
    event.preventDefault(); setSettingsFeedback(null); setBusy('settings');
    try {
      await axios.put(`${API_BASE_URL}/api/reports/settings`, settingsForm, auth);
      setSettingsFeedback({ tone: 'ok', text: settingsForm.enabled ? `Saved. Reports go out at ${settingsForm.sendTime} East Africa Time on each person's days.` : 'Saved. Automatic reports are switched off; "Send now" still works.' });
      reload();
    } catch (e) { setSettingsFeedback(failed(e, 'Unable to save the settings.')); }
    finally { setBusy(''); }
  }

  async function addRecipient(event) {
    event.preventDefault(); setFormFeedback(null);
    if (!form.fullName.trim() || !form.email.trim()) { setFormFeedback({ tone: 'bad', text: 'Enter the name and email address.' }); return; }
    if (!form.days.length) { setFormFeedback({ tone: 'bad', text: 'Choose at least one day.' }); return; }
    setBusy('add');
    try {
      await axios.post(`${API_BASE_URL}/api/reports/recipients`, form, auth);
      setFormFeedback({ tone: 'ok', text: `${form.fullName.trim()} will receive the ${form.country === 'ALL' ? 'all-countries' : form.country} report (${describeDays(form.days)}).` });
      setForm(EMPTY); reload();
    } catch (e) { setFormFeedback(failed(e, 'Unable to add this person.')); }
    finally { setBusy(''); }
  }

  const setRow = (id, value) => setRowFeedback(current => ({ ...current, [id]: value }));

  async function patchRecipient(recipient, changes, okText) {
    setBusy(recipient.id); setRow(recipient.id, null);
    try {
      await axios.patch(`${API_BASE_URL}/api/reports/recipients/${recipient.id}`, changes, auth);
      setRow(recipient.id, { tone: 'ok', text: okText }); setEditing(null); reload();
    } catch (e) { setRow(recipient.id, failed(e, 'Unable to save the changes.')); }
    finally { setBusy(''); }
  }

  async function removeRecipient(recipient) {
    setBusy(recipient.id);
    try {
      await axios.delete(`${API_BASE_URL}/api/reports/recipients/${recipient.id}`, auth);
      setConfirmRemove(''); reload();
    } catch (e) { setRow(recipient.id, failed(e, 'Unable to remove this person.')); }
    finally { setBusy(''); }
  }

  async function sendNow(recipient) {
    setBusy(recipient.id); setRow(recipient.id, { tone: 'info', text: 'Building and sending the report…' });
    try {
      await axios.post(`${API_BASE_URL}/api/reports/recipients/${recipient.id}/send`, {}, auth);
      setRow(recipient.id, { tone: 'ok', text: `Report sent to ${recipient.email}.` }); reload();
    } catch (e) { setRow(recipient.id, failed(e, 'The report could not be sent.')); reload(); }
    finally { setBusy(''); }
  }

  async function showPreview() {
    setPreviewFeedback(null); setBusy('preview');
    try {
      const r = await axios.get(`${API_BASE_URL}/api/reports/preview`, { ...auth, params: { scope: previewScope } });
      setPreview({ subject: r.data.subject, html: r.data.html, scope: previewScope });
    } catch (e) { setPreviewFeedback(failed(e, 'Unable to build the preview.')); }
    finally { setBusy(''); }
  }

  async function downloadExcel() {
    setPreviewFeedback(null); setBusy('excel');
    try {
      const r = await axios.get(`${API_BASE_URL}/api/reports/preview.xlsx`, { ...auth, params: { scope: previewScope }, responseType: 'blob' });
      const name = /filename="([^"]+)"/.exec(r.headers['content-disposition'] || '')?.[1] || 'Digital Futures report.xlsx';
      const url = URL.createObjectURL(r.data);
      const link = Object.assign(document.createElement('a'), { href: url, download: name });
      document.body.appendChild(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) { setPreviewFeedback(failed(e, 'Unable to build the Excel file.')); }
    finally { setBusy(''); }
  }

  if (!data) return <section className="am-section"><p className="am-empty">{loadError ? <><i className="bi bi-exclamation-circle" aria-hidden="true" /> {loadError}</> : 'Loading email reports…'}</p></section>;

  const recipients = data.recipients || [];
  const activeCount = recipients.filter(r => r.active).length;
  const settingsChanged = settingsForm && (settingsForm.enabled !== data.settings.enabled || settingsForm.sendTime !== data.settings.sendTime);

  return <>
    {!data.emailConfigured && <p className="am-feedback is-bad" role="alert"><i className="bi bi-exclamation-triangle-fill" aria-hidden="true" /> Email is not set up on this server, so no reports can be sent. Ask the system administrator to configure the mailbox.</p>}

    <section className="am-section" aria-labelledby="er-schedule-title">
      <header className="am-section-header">
        <span className="am-section-icon" aria-hidden="true"><i className="bi bi-clock" /></span>
        <div>
          <h2 id="er-schedule-title">Sending schedule</h2>
          <p>Every report goes out at the same time. Each person gets it on the days chosen for them below. The report shows totals to date and the last 7 days, by gender, pathway and administrative region, with an Excel copy attached.</p>
        </div>
        <span className={`am-tag ${data.settings.enabled ? 'is-ok' : 'is-muted'}`}>{data.settings.enabled ? 'On' : 'Off'}</span>
      </header>
      <form className="am-card er-settings" onSubmit={saveSettings}>
        <div className={`am-choice ${settingsForm.enabled ? 'is-on' : ''}`}>
          <label htmlFor="er-enabled"><input id="er-enabled" type="checkbox" checked={settingsForm.enabled} onChange={e => setSettingsForm({ ...settingsForm, enabled: e.target.checked })} /> Send reports automatically</label>
          <small>Switch off to pause every automatic report at once. "Send now" still works.</small>
        </div>
        <label className="am-field er-time"><span>Send time (East Africa Time)</span>
          <input className="form-control" type="time" step={900} required value={settingsForm.sendTime} onChange={e => setSettingsForm({ ...settingsForm, sendTime: e.target.value })} />
          <small>{LOCAL_TIMES.map(t => `${shiftTime(settingsForm.sendTime, t.behind)} in ${t.country}`).join(' · ')}</small>
        </label>
        {settingsFeedback && <p className={`am-feedback is-${settingsFeedback.tone}`} role="status">{settingsFeedback.text}</p>}
        <div className="er-settings-actions">
          <button type="submit" className="btn ss-btn-primary am-submit" disabled={busy === 'settings' || !settingsChanged}><i className="bi bi-check2" aria-hidden="true" /> {busy === 'settings' ? 'Saving…' : 'Save schedule'}</button>
          {data.settings.updatedByName && <small className="am-muted">Last changed by {data.settings.updatedByName}, {formatWhen(data.settings.updatedAt)}</small>}
        </div>
      </form>
    </section>

    <section className="am-section" aria-labelledby="er-recipients-title">
      <header className="am-section-header">
        <span className="am-section-icon" aria-hidden="true"><i className="bi bi-envelope-paper" /></span>
        <div>
          <h2 id="er-recipients-title">Who receives the report</h2>
          <p>Country directors and programme staff. Give each person one country, or all countries for the overview. The report contains summary figures only, never names or contact details.</p>
        </div>
        <span className="am-count">{activeCount} active</span>
      </header>
      <div className="am-split">
        <div className="am-card am-form-card">
          <h3>Add a recipient</h3>
          <form onSubmit={addRecipient} noValidate>
            <RecipientFields form={form} setForm={setForm} idPrefix="er-new" />
            {formFeedback && <p className={`am-feedback is-${formFeedback.tone}`} role={formFeedback.tone === 'bad' ? 'alert' : 'status'}>{formFeedback.text}</p>}
            <button type="submit" className="btn ss-btn-primary am-submit" disabled={busy === 'add'}><i className="bi bi-person-plus" aria-hidden="true" /> {busy === 'add' ? 'Adding…' : 'Add recipient'}</button>
          </form>
        </div>

        <div className="am-card am-list-card">
          <h3>Recipients <span className="am-muted">({recipients.length})</span></h3>
          {recipients.length === 0 ? <p className="am-empty"><i className="bi bi-envelope-dash" aria-hidden="true" /> Nobody receives the report yet. People you add appear here.</p> : <ul className="am-list">{recipients.map(r => <li key={r.id} className={r.active ? '' : 'is-inactive'}>
            {editing?.id === r.id ? <form onSubmit={e => { e.preventDefault(); void patchRecipient(r, { fullName: editing.fullName, email: editing.email, country: editing.country, days: editing.days }, 'Changes saved.'); }} noValidate>
              <RecipientFields form={editing} setForm={setEditing} idPrefix={`er-edit-${r.id}`} />
              <div className="am-row-actions">
                <button type="submit" className="btn btn-dark btn-sm" disabled={busy === r.id || !editing.days.length}><i className="bi bi-check2" aria-hidden="true" /> Save changes</button>
                <button type="button" className="btn btn-outline-dark btn-sm" onClick={() => setEditing(null)}>Cancel</button>
              </div>
            </form> : <>
              <div className="am-row-main">
                <span className="am-avatar" aria-hidden="true">{initials(r.fullName)}</span>
                <div className="am-row-text">
                  <strong>{r.fullName}</strong>
                  <span className="am-row-email">{r.email}</span>
                  <span className="am-tags">
                    <span className="am-tag">{r.country || 'All countries'}</span>
                    <span className="am-tag">{describeDays(r.days)}</span>
                    <span className={`am-tag ${r.active ? 'is-ok' : 'is-muted'}`}>{r.active ? 'Active' : 'Paused'}</span>
                    {r.lastStatus === 'FAILED' && <span className="am-tag is-warn">Last send failed</span>}
                  </span>
                  <dl className="am-meta">
                    <div><dt>Last sent</dt><dd>{formatWhen(r.lastSentAt)}</dd></div>
                    <div><dt>Next</dt><dd>{r.nextSendAt ? formatWhen(r.nextSendAt) : r.active ? 'Not scheduled' : 'Paused'}</dd></div>
                  </dl>
                  {r.lastStatus === 'FAILED' && r.lastError && <small className="er-error">{r.lastError}</small>}
                </div>
              </div>
              <div className="am-row-actions">
                <button type="button" className="btn btn-dark btn-sm" disabled={busy === r.id || !data.emailConfigured} onClick={() => sendNow(r)}><i className="bi bi-send" aria-hidden="true" /> Send now<span className="visually-hidden"> to {r.fullName}</span></button>
                <button type="button" className="btn btn-outline-dark btn-sm" disabled={busy === r.id} onClick={() => { setEditing({ id: r.id, fullName: r.fullName, email: r.email, country: r.country || 'ALL', days: r.days }); setRow(r.id, null); }}><i className="bi bi-pencil" aria-hidden="true" /> Edit<span className="visually-hidden"> {r.fullName}</span></button>
                <button type="button" className="btn btn-outline-dark btn-sm" disabled={busy === r.id} onClick={() => patchRecipient(r, { active: !r.active }, r.active ? 'Paused. No reports until you resume.' : 'Resumed.')}><i className={`bi ${r.active ? 'bi-pause' : 'bi-play'}`} aria-hidden="true" /> {r.active ? 'Pause' : 'Resume'}<span className="visually-hidden"> {r.fullName}</span></button>
                {confirmRemove === r.id ? <>
                  <span className="am-confirm-text">Remove {r.fullName}? They will stop receiving the report.</span>
                  <button type="button" className="btn btn-danger btn-sm" disabled={busy === r.id} onClick={() => removeRecipient(r)}>Yes, remove</button>
                  <button type="button" className="btn btn-outline-dark btn-sm" onClick={() => setConfirmRemove('')}>Keep</button>
                </> : <button type="button" className="btn btn-outline-danger btn-sm" onClick={() => setConfirmRemove(r.id)}><i className="bi bi-trash" aria-hidden="true" /> Remove<span className="visually-hidden"> {r.fullName}</span></button>}
              </div>
            </>}
            {rowFeedback[r.id] && <p className={`am-feedback is-${rowFeedback[r.id].tone}`} role="status">{rowFeedback[r.id].text}</p>}
          </li>)}</ul>}
        </div>
      </div>
    </section>

    <section className="am-section" aria-labelledby="er-preview-title">
      <header className="am-section-header">
        <span className="am-section-icon" aria-hidden="true"><i className="bi bi-eye" /></span>
        <div>
          <h2 id="er-preview-title">Preview the report</h2>
          <p>See exactly what a recipient gets today, built from the live figures. Nothing is sent.</p>
        </div>
      </header>
      <div className="am-card">
        <div className="er-preview-bar">
          <label className="am-field"><span>Report</span>
            <select className="form-select" value={previewScope} onChange={e => setPreviewScope(e.target.value)}>
              <option value="ALL">All countries</option>
              {COUNTRIES.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
          <button type="button" className="btn ss-btn-primary" disabled={busy === 'preview'} onClick={showPreview}><i className="bi bi-eye" aria-hidden="true" /> {busy === 'preview' ? 'Building…' : 'Show email'}</button>
          <button type="button" className="btn btn-outline-dark" disabled={busy === 'excel'} onClick={downloadExcel}><i className="bi bi-file-earmark-excel" aria-hidden="true" /> {busy === 'excel' ? 'Building…' : 'Download Excel'}</button>
        </div>
        {previewFeedback && <p className={`am-feedback is-${previewFeedback.tone}`} role="alert">{previewFeedback.text}</p>}
        {preview && <div className="er-preview">
          <p className="er-subject"><span>Subject</span> {preview.subject}</p>
          <iframe title={`Email preview: ${preview.scope === 'ALL' ? 'all countries' : preview.scope}`} srcDoc={preview.html} sandbox="" />
        </div>}
      </div>
    </section>

    <section className="am-section" aria-labelledby="er-history-title">
      <header className="am-section-header">
        <span className="am-section-icon" aria-hidden="true"><i className="bi bi-list-check" /></span>
        <div>
          <h2 id="er-history-title">Recent sends</h2>
          <p>The last 30 reports, automatic and sent by hand.</p>
        </div>
      </header>
      <div className="am-card">
        {data.deliveries.length === 0 ? <p className="am-empty">No reports have been sent yet.</p> : <div className="table-responsive"><table className="table er-history">
          <caption className="visually-hidden">Recent report sends</caption>
          <thead><tr><th scope="col">When</th><th scope="col">To</th><th scope="col">Report</th><th scope="col">How</th><th scope="col">Result</th></tr></thead>
          <tbody>{data.deliveries.map(d => <tr key={d.id}>
            <td>{formatWhen(d.sentAt || d.createdAt)}</td>
            <td>{d.recipientName ? <>{d.recipientName}<br /><small>{d.recipientEmail}</small></> : <em>Removed recipient</em>}</td>
            <td>{d.recipientName ? d.country || 'All countries' : '—'}</td>
            <td>{d.kind === 'MANUAL' ? `Sent now${d.sentByName ? ` by ${d.sentByName}` : ''}` : 'Automatic'}</td>
            <td>{d.status === 'SENT' ? <span className="am-tag is-ok">Sent</span> : d.status === 'FAILED' ? <><span className="am-tag is-warn">Failed</span>{d.error && <><br /><small className="er-error">{d.error}</small></>}</> : <span className="am-tag">Sending</span>}</td>
          </tr>)}</tbody>
        </table></div>}
      </div>
    </section>
  </>;
}
