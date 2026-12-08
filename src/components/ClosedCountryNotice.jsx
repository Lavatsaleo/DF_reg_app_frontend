import { useState } from "react";
import axios from "axios";
import { API_BASE_URL } from "../config/api";
import { confirmEmailAsTyped, getEmailProblem, pendingEmailSuggestion } from "../utils/emailCheck";
import "./ClosedCountryNotice.css";

/*
 * Shown instead of the application when the chosen country is not open yet (e.g. Zambia until early
 * 2027). The person can leave an email address or phone number to be told when applications open.
 */
function ClosedCountryNotice({ country, opensText, pathway, onChangeCountry, onBackToPathways }) {
  const [form, setForm] = useState({ fullName: "", email: "", phone: "", consent: false });
  const [errors, setErrors] = useState({});
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState("");
  const [serverError, setServerError] = useState("");

  function update(key, value) {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: "", contact: "" }));
  }

  function validate() {
    const next = {};
    const email = form.email.trim();
    const phone = form.phone.trim();
    if (!email && !phone) next.contact = "Enter an email address or a phone number, or both.";
    const suggestion = email ? pendingEmailSuggestion(email) : null;
    if (email && getEmailProblem(email)) next.email = getEmailProblem(email);
    else if (suggestion) {
      next.email = `Did you mean ${suggestion}? Correct it, or press Notify me again to keep ${email}.`;
      confirmEmailAsTyped(email);
    }
    const digits = phone.replace(/\D/g, "");
    if (phone && (digits.length < 9 || digits.length > 15)) next.phone = "Enter a valid phone number, for example 0971234567 or +260971234567.";
    if (!form.consent) next.consent = "Tick the box to agree that we may contact you.";
    return next;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setServerError("");
    const next = validate();
    setErrors(next);
    if (Object.keys(next).length) {
      const firstField = next.contact || next.email ? "closed-email" : next.phone ? "closed-phone" : "closed-consent";
      document.getElementById(firstField)?.focus();
      return;
    }
    setSending(true);
    try {
      const response = await axios.post(`${API_BASE_URL}/api/registrations/interest`, {
        country,
        pathway: pathway?.id,
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        consentToContact: true,
      });
      setDone(response.data?.message || "Thank you. We will contact you when applications open.");
    } catch (requestError) {
      setServerError(
        requestError.response?.data?.message ||
          "We could not save your details. Check your internet connection and try again."
      );
    } finally {
      setSending(false);
    }
  }

  const describedBy = (id) => [errors[id] && `closed-${id}-error`, errors.contact && "closed-contact-error"].filter(Boolean).join(" ") || undefined;

  return (
    <main id="main-content" tabIndex="-1" className="df-closed-country">
      <section className="ss-form-hero df-entry-hero">
        <div className="container">
          <a
            href="/"
            className="df-back-link d-inline-flex align-items-center gap-2 mb-4"
            onClick={(event) => {
              event.preventDefault();
              onBackToPathways();
            }}
          >
            <i className="bi bi-arrow-left" aria-hidden="true" /> Back to pathways
          </a>
          <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
            <span className="ss-small-label light">Digital Futures</span>
            <button type="button" className="btn btn-sm ss-country-context-button" onClick={onChangeCountry}>
              <i className="bi bi-geo-alt" aria-hidden="true" /> {country} · Change
            </button>
          </div>
          <h1 id="df-country-info-title" tabIndex="-1">Applications in {country} open in {opensText}</h1>
          <p>
            Digital Futures is coming to {country}, but you cannot apply yet. Applications are expected to open in {opensText}.
          </p>
        </div>
      </section>

      <section className="container py-4 py-lg-5">
        <div className="row justify-content-center">
          <div className="col-12 col-lg-9 col-xl-7">
            <div className="df-closed-card">
              {done ? (
                <div className="df-closed-done" role="status">
                  <i className="bi bi-check-circle-fill" aria-hidden="true" />
                  <div>
                    <h2>Your details are saved</h2>
                    <p>{done}</p>
                    <p>You do not need to do anything else for now.</p>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmit} noValidate>
                  <h2>Tell me when applications open</h2>
                  <p>
                    Leave your email address, phone number or both, and we will contact you when applications in {country} open.
                    This is optional.
                  </p>

                  {errors.contact && (
                    <p id="closed-contact-error" className="df-closed-error" role="alert">
                      <i className="bi bi-exclamation-circle" aria-hidden="true" /> {errors.contact}
                    </p>
                  )}

                  <div className="mb-3">
                    <label className="form-label" htmlFor="closed-name">Your name <span className="df-closed-optional">(optional)</span></label>
                    <input id="closed-name" className="form-control" type="text" autoComplete="name" maxLength={120}
                      value={form.fullName} onChange={(event) => update("fullName", event.target.value)} />
                  </div>

                  <div className="mb-3">
                    <label className="form-label" htmlFor="closed-email">Email address</label>
                    <input id="closed-email" className={`form-control ${errors.email ? "is-invalid" : ""}`} type="email" autoComplete="email" maxLength={254}
                      value={form.email} onChange={(event) => update("email", event.target.value)}
                      aria-invalid={Boolean(errors.email || errors.contact)} aria-describedby={describedBy("email")} />
                    {errors.email && <div id="closed-email-error" className="invalid-feedback d-block">{errors.email}</div>}
                  </div>

                  <div className="mb-3">
                    <label className="form-label" htmlFor="closed-phone">Phone number</label>
                    <input id="closed-phone" className={`form-control ${errors.phone ? "is-invalid" : ""}`} type="tel" autoComplete="tel" maxLength={30}
                      value={form.phone} onChange={(event) => update("phone", event.target.value)}
                      aria-invalid={Boolean(errors.phone || errors.contact)} aria-describedby={describedBy("phone")} />
                    {errors.phone && <div id="closed-phone-error" className="invalid-feedback d-block">{errors.phone}</div>}
                  </div>

                  <div className="form-check mb-3">
                    <input id="closed-consent" className={`form-check-input ${errors.consent ? "is-invalid" : ""}`} type="checkbox"
                      checked={form.consent} onChange={(event) => update("consent", event.target.checked)}
                      aria-invalid={Boolean(errors.consent)} aria-describedby={errors.consent ? "closed-consent-error" : undefined} />
                    <label className="form-check-label" htmlFor="closed-consent">
                      I agree that Sightsavers may contact me about Digital Futures applications in {country}.
                      My details will be used only for this.
                    </label>
                    {errors.consent && <div id="closed-consent-error" className="invalid-feedback d-block">{errors.consent}</div>}
                  </div>

                  {serverError && <div className="alert ss-alert-error" role="alert">{serverError}</div>}

                  <button type="submit" className="btn ss-btn-primary" disabled={sending}>
                    {sending ? "Saving…" : <>Notify me <i className="bi bi-bell" aria-hidden="true" /></>}
                  </button>
                </form>
              )}

              <div className="df-closed-actions">
                <p>Do you live in another programme country?</p>
                <div className="d-flex flex-wrap gap-2">
                  <button type="button" className="btn ss-btn-outline" onClick={onChangeCountry}>
                    <i className="bi bi-geo-alt" aria-hidden="true" /> Choose a different country
                  </button>
                  <button type="button" className="btn ss-btn-outline" onClick={onBackToPathways}>
                    <i className="bi bi-arrow-left" aria-hidden="true" /> Back to pathways
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}

export default ClosedCountryNotice;
