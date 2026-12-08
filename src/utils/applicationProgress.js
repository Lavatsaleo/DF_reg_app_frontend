/*
 * An application can be picked up again only after the consent and the jurat (who completed the
 * consent, and any assistance given) are both signed. Before that, leaving the page means starting
 * again from the beginning: progress is not kept, and the applicant returns to the home page.
 */
export function hasFinishedConsent(answers) {
  return answers?.ENTRY_STAGE === "application";
}

// Chosen before the consent starts and quick to choose again, so leaving does not lose real work.
const CHOSEN_BEFORE_CONSENT = ["COURSE_APPLIED_FOR", "APPLICATION_FORM_VERSION", "ENTRY_STAGE", "COUNTRY", "PREFERRED_COURSE"];

// Something typed or signed in the consent, so leaving would lose real work.
export function hasStartedBeforeConsent(answers) {
  if (!answers || hasFinishedConsent(answers)) return false;
  return Object.entries(answers).some(([code, value]) =>
    !CHOSEN_BEFORE_CONSENT.includes(code) &&
    value !== "" && value != null && !(Array.isArray(value) && value.length === 0)
  );
}
