import NextSteps from "../components/NextSteps";
import { useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import ConsentReadSection from "../components/ConsentReadSection";
import ElectronicSignature from "../components/ElectronicSignature";
import QuestionField from "../components/QuestionField";
import { API_BASE_URL } from "../config/api";
import RegistrationCodeGate from "../components/RegistrationCodeGate";
import { clearRegistrationSession, readRegistrationSession, writeRegistrationSession } from "../utils/deviceDraftStorage";
import { isQuestionVisible } from "../utils/formUtils";
import "./ParticipantRegistration.css";

const AUTOSAVE_DELAY_MS = 1000;
const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;
const DOCUMENT_MIME_TYPES = ["application/pdf", "image/jpeg", "image/png"];
const MODULE_STEP_LABELS = {
  1: "Documents",
  2: "Everyday tasks",
  3: "Household & income",
  4: "Aspirations & work",
  5: "Experiences",
};

function getModuleStepLabel(title) {
  const number = Number(String(title || "").match(/^Module (\d+)/)?.[1]);
  return MODULE_STEP_LABELS[number] || String(title || "").replace(/^Module \d+:\s*/, "");
}

function formatSavedTime(value) {
  if (!value) return "";
  const date = new Date(value);
  const sameDay = date.toDateString() === new Date().toDateString();
  return sameDay
    ? date.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })
    : date.toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

function formatLongDate(value) {
  return value
    ? new Date(value).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })
    : "";
}

function formatFileSize(bytes) {
  if (!bytes) return "";
  return bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function localDateString() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function containsOther(value) {
  if (Array.isArray(value)) {
    return value.some((item) => String(item || "").toLowerCase().startsWith("other"));
  }
  return String(value || "").toLowerCase().startsWith("other");
}

// Spaces only count as empty, as on the server (which would otherwise refuse the form at Submit).
function isEmpty(value) {
  return (
    value === undefined ||
    value === null ||
    (typeof value === "string" && value.trim() === "") ||
    (Array.isArray(value) && value.length === 0)
  );
}

function formatPathway(pathway) {
  if (pathway === "PHYSICAL_ACADEMY") return "Physical Academy";
  if (pathway === "VIRTUAL_ACADEMY") return "Virtual Academy";
  return pathway || "Digital Futures";
}

// Number limits come from the form definition; amounts and counts are never negative.
function getNumberProblem(question, value) {
  if (question.responseType !== "NUMBER" || isEmpty(value)) return "";
  const number = Number(value);
  const min = question.metadata?.min ?? 0;
  const max = question.metadata?.max;
  if (!Number.isFinite(number)) return "Enter a number.";
  if (number < min) return min === 0 ? "Enter 0 or more." : `Enter ${min} or more.`;
  if (max !== undefined && number > max) return `Enter ${max} or less.`;
  if (question.metadata?.integer && !Number.isInteger(number)) return "Enter a whole number.";
  return "";
}

function formatSummaryAnswer(value) {
  if (Array.isArray(value)) return value.join(", ");
  if (value === true) return "Yes";
  if (value === false) return "No";
  return String(value);
}

function pipeQuestionText(question, answers) {
  const periodMap = {
    Monthly: "month",
    Weekly: "week",
    Daily: "day",
  };
  const period = periodMap[answers.M3_7] || "pay period";
  return String(question.questionText || "").replaceAll("[period from M3.7]", period);
}

function ConsentOption({ name, question, options, value, onChange, isOptionLocked = () => false }) {
  return (
    <fieldset className="border-0 p-0 mb-4">
      <legend className="fs-6 fw-semibold mb-3">{question}</legend>
      <div className="d-grid gap-2">
        {(options || []).map((option, index) => {
          const id = `${name}-${index}`;
          const locked = isOptionLocked(option);
          return (
            <label key={option} htmlFor={id} className={`ss-option-pill ${value === option ? "selected" : ""} ${locked ? "is-locked" : ""}`}>
              <input
                id={id}
                type="radio"
                name={name}
                checked={value === option}
                disabled={locked}
                onChange={() => onChange(option)}
              />
              {locked && <i className="bi bi-lock" aria-hidden="true" />}
              <span>{option}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

function AssistanceMultiSelect({ options, value, onChange }) {
  const selected = Array.isArray(value) ? value : [];

  return (
    <div className="ss-checkbox-list" role="group">
      {(options || []).map((option, index) => {
        const id = `pr-assistance-${index}`;
        return (
          <label key={option} htmlFor={id} className="ss-checkbox-item">
            <input
              id={id}
              type="checkbox"
              checked={selected.includes(option)}
              onChange={() => {
                const next = selected.includes(option)
                  ? selected.filter((item) => item !== option)
                  : [...selected, option];
                onChange(next);
              }}
            />
            <span>{option}</span>
          </label>
        );
      })}
    </div>
  );
}

const MISSING_INVITATION_MESSAGE =
  "Please open the Participant Registration form using the secure link sent to your email address.";

function ParticipantRegistrationPage({ initialToken = "", onBackHome, onCheckStatus }) {
  const [loading, setLoading] = useState(Boolean(initialToken));
  const [loadError, setLoadError] = useState(() =>
    initialToken ? "" : MISSING_INVITATION_MESSAGE
  );
  const [formData, setFormData] = useState(null);
  // After the emailed code: the session this tab sends with every request (see RegistrationCodeGate).
  const [sessionToken, setSessionToken] = useState(() => readRegistrationSession(initialToken));
  const sessionTokenRef = useRef(sessionToken);
  const [codeGate, setCodeGate] = useState(null);
  const [applicant, setApplicant] = useState(null);
  const [invitation, setInvitation] = useState(null);
  const [alreadySubmitted, setAlreadySubmitted] = useState(false);
  const [stage, setStage] = useState("consent");
  const [activeModule, setActiveModule] = useState(0);
  // Furthest page reached, counting consent (0), each module (1..n) and review (n + 1).
  const [furthestStep, setFurthestStep] = useState(0);
  const [answers, setAnswers] = useState({});
  const [savedDocuments, setSavedDocuments] = useState({});
  const [uploading, setUploading] = useState({});
  const [errors, setErrors] = useState({});
  const [draftVersion, setDraftVersion] = useState(0);
  const [saveState, setSaveState] = useState({ status: "idle", savedAt: null });
  const [resumedAt, setResumedAt] = useState(null);
  const [savedForLater, setSavedForLater] = useState(false);
  const saveChainRef = useRef(Promise.resolve());
  const uploadChainRef = useRef(Promise.resolve());
  const [submitMessage, setSubmitMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submittedResult, setSubmittedResult] = useState(null);
  const [supportSubmitting, setSupportSubmitting] = useState(false);
  const [supportMessage, setSupportMessage] = useState("");
  const headingRef = useRef(null);
  const consentDecisionHeadingRef = useRef(null);
  // Consent comes before the registration pages: read and decide, then the assistance question.
  const [consentStep, setConsentStep] = useState("decide");
  const [consentSectionsRead, setConsentSectionsRead] = useState([]);
  const [openConsentSection, setOpenConsentSection] = useState("introduction");
  const [consentUnlockMessage, setConsentUnlockMessage] = useState("");

  const [consent, setConsent] = useState({
    decision: "",
    fullName: "",
    signedDate: localDateString(),
    signatureMethod: "DRAWN",
    signatureData: "",
    completedSelf: "",
    assistantName: "",
    assistantRelationship: "",
    assistantRelationshipOther: "",
    assistanceTypes: [],
    assistanceTypeOther: "",
    assistanceLanguage: "",
    assistantSignatureMethod: "DRAWN",
    assistantSignatureData: "",
    assistanceDate: localDateString(),
    supportName: "",
    supportPhone: "",
    supportAccommodation: "",
  });

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        setLoading(true);
        setLoadError("");

        const response = await axios.get(
          `${API_BASE_URL}/api/participant-registration/invite/${encodeURIComponent(initialToken)}`,
          { headers: sessionToken ? { "X-Registration-Session": sessionToken } : {} }
        );

        if (!active) return;

        const data = response.data || {};
        if (data.verificationRequired) {
          // No session, or it ended: the code screen comes first.
          if (sessionToken) clearRegistrationSession();
          setCodeGate((current) => ({ maskedEmail: data.maskedEmail, notice: current?.notice || "" }));
          return;
        }
        setCodeGate(null);
        setFormData(data.form || null);
        setApplicant(data.applicant || null);
        setInvitation(data.invitation || null);
        setAlreadySubmitted(Boolean(data.alreadySubmitted));

        const fullName = [data.applicant?.firstName, data.applicant?.lastName]
          .filter(Boolean)
          .join(" ")
          .trim();

        const draft = data.alreadySubmitted ? null : data.draft;

        setConsent((current) => ({
          ...current,
          ...(draft?.consent || {}),
          fullName: draft?.consent?.fullName || current.fullName || fullName,
        }));

        if (data.alreadySubmitted) {
          setStage("submitted");
        } else if (draft) {
          // Pick up where the participant stopped last time.
          setAnswers(draft.answers || {});
          setSavedDocuments(draft.documents || {});
          setActiveModule(draft.step || 0);
          setFurthestStep(draft.furthestStep || 0);
          setStage(["form", "review"].includes(draft.stage) ? draft.stage : "consent");
          setSaveState({ status: "saved", savedAt: draft.savedAt });
          setResumedAt(draft.savedAt);
        }
      } catch (error) {
        if (!active) return;
        setLoadError(
          error.response?.data?.message ||
            "Unable to load the participant registration form. Please check the invitation link and try again."
        );
      } finally {
        if (active) setLoading(false);
      }
    }

    if (!initialToken) {
      return () => {
        active = false;
      };
    }

    load();

    return () => {
      active = false;
    };
  }, [initialToken, sessionToken]);

  function sessionHeaders() {
    return { "X-Registration-Session": sessionTokenRef.current };
  }

  function handleVerified(newSessionToken) {
    writeRegistrationSession(initialToken, newSessionToken);
    sessionTokenRef.current = newSessionToken;
    setCodeGate(null);
    setSessionToken(newSessionToken);
  }

  // The session ended (no saving for a long time, or the code was entered on another device).
  function handleSessionLost(error) {
    if (error?.response?.status !== 401 || error.response.data?.reasonCode !== "REGISTRATION_CODE_REQUIRED") return false;
    clearRegistrationSession();
    sessionTokenRef.current = "";
    setSessionToken("");
    setCodeGate({
      maskedEmail: codeGate?.maskedEmail || "",
      notice: "For your security, your session ended. Your answers up to your last save are kept. Enter a new code to continue.",
    });
    return true;
  }

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      headingRef.current?.focus({ preventScroll: true });
      headingRef.current?.scrollIntoView({ block: "start" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [stage, activeModule, savedForLater, consentStep]);

  const draftPayload = useMemo(() => ({
    stage: ["form", "review"].includes(stage) ? stage : "consent",
    step: activeModule,
    furthestStep,
    answers,
    consent: {
      decision: consent.decision,
      fullName: consent.fullName,
      signedDate: consent.signedDate,
      signatureMethod: consent.signatureMethod,
      signatureData: consent.signatureData,
      completedSelf: consent.completedSelf,
      assistantName: consent.assistantName,
      assistantRelationship: consent.assistantRelationship,
      assistantRelationshipOther: consent.assistantRelationshipOther,
      assistanceTypes: consent.assistanceTypes,
      assistanceTypeOther: consent.assistanceTypeOther,
      assistanceLanguage: consent.assistanceLanguage,
      assistantSignatureMethod: consent.assistantSignatureMethod,
      assistantSignatureData: consent.assistantSignatureData,
      assistanceDate: consent.assistanceDate,
    },
  }), [stage, activeModule, furthestStep, answers, consent]);

  // Saves are queued so an older save can never land after a newer one.
  function saveDraft(payload) {
    setSaveState((current) => ({ ...current, status: "saving" }));
    const run = saveChainRef.current.then(async () => {
      try {
        const response = await axios.put(
          `${API_BASE_URL}/api/participant-registration/invite/${encodeURIComponent(initialToken)}/draft`,
          payload,
          { headers: sessionHeaders() }
        );
        setSaveState({ status: "saved", savedAt: response.data?.savedAt || new Date().toISOString() });
        return true;
      } catch (error) {
        handleSessionLost(error);
        setSaveState((current) => ({ ...current, status: "error" }));
        return false;
      }
    });
    saveChainRef.current = run;
    return run;
  }

  // Autosave shortly after the participant stops typing or moves between pages.
  useEffect(() => {
    if (draftVersion === 0 || stage === "submitted") return undefined;
    const timer = window.setTimeout(() => saveDraft(draftPayload), AUTOSAVE_DELAY_MS);
    return () => window.clearTimeout(timer);
    // saveDraft only reads refs and the token.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftVersion, draftPayload, stage]);

  const markChanged = () => setDraftVersion((value) => value + 1);

  function updateConsent(changes) {
    setConsent((current) => ({ ...current, ...changes }));
    markChanged();
  }

  async function saveAndFinishLater() {
    const saved = await saveDraft(draftPayload);
    if (saved) setSavedForLater(true);
  }

  const modules = useMemo(() => formData?.modules || [], [formData]);
  const questions = useMemo(() => formData?.questions || [], [formData]);
  const currentModule = modules[activeModule] || null;

  const currentQuestions = useMemo(() => {
    if (!currentModule) return [];
    return questions.filter(
      (question) =>
        question.section === currentModule.title &&
        isQuestionVisible(question, answers)
    );
  }, [questions, currentModule, answers]);

  function handleAnswerChange(question, value) {
    setAnswers((current) => ({
      ...current,
      [question.questionCode]: value,
    }));
    markChanged();
    clearError(question.questionCode);
  }

  function clearError(questionCode) {
    setErrors((current) => {
      if (!current[questionCode]) return current;
      const next = { ...current };
      delete next[questionCode];
      return next;
    });
  }

  function handleMultiSelectChange(question, option) {
    setAnswers((current) => {
      const existing = Array.isArray(current[question.questionCode])
        ? current[question.questionCode]
        : [];

      let next;
      if (question.metadata?.exclusiveOptions?.includes(option)) {
        next = existing.includes(option) ? [] : [option];
      } else {
        next = existing.includes(option)
          ? existing.filter((item) => item !== option)
          : [
              ...existing.filter(
                (item) => !question.metadata?.exclusiveOptions?.includes(item)
              ),
              option,
            ];
      }

      return {
        ...current,
        [question.questionCode]: next,
      };
    });
    markChanged();
    clearError(question.questionCode);
  }

  // Documents upload as soon as they are chosen, so they are kept if the participant stops part way.
  function handleFileChange(question, file) {
    if (!file) return;
    const field = question.documentField;

    if (!DOCUMENT_MIME_TYPES.includes(file.type)) {
      setErrors((current) => ({ ...current, [question.questionCode]: "Please choose a PDF, JPG or PNG file." }));
      return;
    }
    if (file.size > MAX_DOCUMENT_BYTES) {
      setErrors((current) => ({ ...current, [question.questionCode]: "This file is larger than 10 MB. Please choose a smaller file." }));
      return;
    }

    clearError(question.questionCode);
    setUploading((current) => ({ ...current, [field]: file.name }));

    const body = new FormData();
    body.append("file", file);
    uploadChainRef.current = uploadChainRef.current.then(async () => {
      try {
        const response = await axios.post(
          `${API_BASE_URL}/api/participant-registration/invite/${encodeURIComponent(initialToken)}/documents/${encodeURIComponent(field)}`,
          body,
          { headers: sessionHeaders() }
        );
        setSavedDocuments((current) => ({ ...current, [field]: response.data?.document }));
        setSaveState({ status: "saved", savedAt: response.data?.savedAt || new Date().toISOString() });
      } catch (error) {
        if (handleSessionLost(error)) return;
        setErrors((current) => ({
          ...current,
          [question.questionCode]: error.response?.data?.message || "The upload did not finish. Please choose the file again.",
        }));
      } finally {
        setUploading((current) => {
          const next = { ...current };
          delete next[field];
          return next;
        });
      }
    });
  }

  function validateConsentDecision() {
    const consentDefinition = formData?.consent;
    if (!consentDefinition) return "Consent information is unavailable.";

    if (consent.decision !== consentDefinition.consentGrantedOption) {
      return "Please provide consent before continuing to the registration questions.";
    }

    if (!consent.fullName.trim() || !consent.signatureData) {
      return "Please complete your full name and electronic signature.";
    }

    return "";
  }

  function validateConsent() {
    const decisionMessage = validateConsentDecision();
    if (decisionMessage) return decisionMessage;
    const consentDefinition = formData.consent;

    if (!consent.completedSelf) {
      return "Please indicate whether you completed the consent section yourself.";
    }

    if (consent.completedSelf === consentDefinition.assistanceRequiredOption) {
      if (
        !consent.assistantName.trim() ||
        !consent.assistantRelationship ||
        consent.assistanceTypes.length === 0 ||
        !consent.assistanceLanguage.trim() ||
        !consent.assistantSignatureData
      ) {
        return "Please complete all required details for the person who provided assistance.";
      }

      if (
        containsOther(consent.assistantRelationship) &&
        !consent.assistantRelationshipOther.trim()
      ) {
        return "Please specify the other relationship.";
      }

      if (
        containsOther(consent.assistanceTypes) &&
        !consent.assistanceTypeOther.trim()
      ) {
        return "Please specify the other type of assistance.";
      }
    }

    return "";
  }

  // Consent step 1: the decision and signature.
  function continueFromConsentDecision() {
    const message = validateConsentDecision();
    if (message) {
      setSubmitMessage(message);
      return;
    }
    setSubmitMessage("");
    setConsentStep("assistance");
    markChanged();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // Consent step 2: assistance. Only now do the registration pages start.
  function continueFromConsent() {
    const message = validateConsent();
    if (message) {
      setSubmitMessage(message);
      return;
    }

    goToStep(1);
  }

  function markConsentSectionRead(sectionKey, sectionKeys) {
    const nextRead = consentSectionsRead.includes(sectionKey) ? consentSectionsRead : [...consentSectionsRead, sectionKey];
    setConsentSectionsRead(nextRead);
    const nextUnread = sectionKeys.find((key) => !nextRead.includes(key));
    setOpenConsentSection(nextUnread || null);

    if (nextUnread) {
      // The confirm button disappears once clicked; keep keyboard and screen reader users at the next section.
      window.requestAnimationFrame(() => {
        const nextToggle = document.querySelector(`[aria-controls="df-consent-read-${nextUnread}"]`);
        nextToggle?.focus({ preventScroll: true });
        nextToggle?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      });
    } else {
      setConsentUnlockMessage("You have read all the consent information. You can now make your consent decision.");
      window.requestAnimationFrame(() => {
        consentDecisionHeadingRef.current?.focus({ preventScroll: true });
        consentDecisionHeadingRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    }
  }

  // Pages are numbered consent (0), each module (1..n), then review (n + 1).
  function goToStep(index) {
    const reviewIndex = modules.length + 1;
    const next = Math.max(0, Math.min(index, reviewIndex));
    setErrors({});
    setSubmitMessage("");
    if (next === 0) {
      // Going back from the first page returns to the last consent step.
      setStage("consent");
      setConsentStep("assistance");
    } else if (next === reviewIndex) {
      setStage("review");
    } else {
      setStage("form");
      setActiveModule(next - 1);
    }
    setFurthestStep((current) => Math.max(current, next));
    markChanged();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  /*
   * The progress bar. Going back is always allowed; going forward only when every page from this one
   * up to the chosen one passes the same checks as Continue, so no page with an error is skipped.
   */
  function openStepFromProgress(index) {
    if (index < 1 || index > furthestStep) return;
    const currentIndex = stage === "consent" ? 0 : stage === "review" ? modules.length + 1 : activeModule + 1;
    if (index > currentIndex) {
      if (stage === "consent") {
        const message = validateConsent();
        if (message) {
          setSubmitMessage(message);
          return;
        }
      }
      for (let step = Math.max(1, currentIndex); step < index && step <= modules.length; step += 1) {
        const pageErrors = findModuleErrors(getModuleQuestions(step - 1));
        if (Object.keys(pageErrors).length > 0) {
          if (step !== currentIndex) goToStep(step);
          setErrors(pageErrors);
          focusFirstError(pageErrors);
          return;
        }
      }
    }
    goToStep(index);
  }

  async function submitSupportRequest() {
    if (!consent.supportName.trim() || !consent.supportPhone.trim()) {
      setSupportMessage(
        "Please provide your full name and contact number so programme staff can contact you."
      );
      return;
    }

    try {
      setSupportSubmitting(true);
      setSupportMessage("");

      const response = await axios.post(
        `${API_BASE_URL}/api/participant-registration/invite/${encodeURIComponent(initialToken)}/support-request`,
        {
          fullName: consent.supportName,
          contactNumber: consent.supportPhone,
          accommodation: consent.supportAccommodation,
        }
      );

      setSupportMessage(
        response.data?.message ||
          "Your request has been recorded. Programme staff will contact you."
      );
    } catch (error) {
      setSupportMessage(
        error.response?.data?.message ||
          "Unable to save your support request. Please try again."
      );
    } finally {
      setSupportSubmitting(false);
    }
  }

  function getModuleQuestions(moduleIndex) {
    const pageModule = modules[moduleIndex];
    if (!pageModule) return [];
    return questions.filter((question) => question.section === pageModule.title && isQuestionVisible(question, answers));
  }

  function focusFirstError(pageErrors) {
    const firstCode = Object.keys(pageErrors)[0];
    // Two frames: the page with the error may be opening in this same click.
    window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
      const card = document.getElementById(`${firstCode}-registration-card`);
      card?.scrollIntoView({ behavior: "smooth", block: "center" });
      // Focus the first invalid control so its error (linked by aria-describedby) is read out.
      const control = card?.querySelector("input:not([type=hidden]), select, textarea, button");
      control?.focus({ preventScroll: true });
    }));
  }

  // What is wrong on one page: the same rules the server checks at Submit.
  function findModuleErrors(pageQuestions) {
    const nextErrors = {};

    for (const question of pageQuestions) {
      if (!question.required) continue;

      if (question.responseType === "FILE") {
        if (uploading[question.documentField]) {
          nextErrors[question.questionCode] = "Please wait for this document to finish uploading.";
        } else if (!savedDocuments[question.documentField]) {
          nextErrors[question.questionCode] = errors[question.questionCode] || "This document is required.";
        }
        continue;
      }

      const value = answers[question.questionCode];
      if (isEmpty(value)) {
        nextErrors[question.questionCode] = "This question is required.";
      }
    }

    // "None of the above" (or a question's other exclusive answer) cannot be combined with other choices.
    for (const question of pageQuestions) {
      const value = answers[question.questionCode];
      const numberProblem = getNumberProblem(question, value);
      if (numberProblem && !nextErrors[question.questionCode]) {
        nextErrors[question.questionCode] = numberProblem;
      }
      if (question.responseType === "DATE" && !isEmpty(value) && Number.isNaN(new Date(value).getTime()) && !nextErrors[question.questionCode]) {
        nextErrors[question.questionCode] = "Enter a valid date.";
      }
      if (question.exclusiveOption && Array.isArray(value) && value.includes(question.exclusiveOption) && value.length > 1) {
        nextErrors[question.questionCode] = `${question.exclusiveOption} cannot be selected together with another option.`;
      }
    }

    return nextErrors;
  }

  function validateModule() {
    const nextErrors = findModuleErrors(currentQuestions);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      focusFirstError(nextErrors);
      return false;
    }
    return true;
  }

  function continueModule() {
    if (!validateModule()) return;
    goToStep(activeModule + 2);
  }

  function previousModule() {
    goToStep(activeModule);
  }

  async function submitRegistration() {
    try {
      setSubmitting(true);
      setSubmitMessage("");
      // Make sure any document still uploading has finished first.
      await uploadChainRef.current;

      const payload = new FormData();
      payload.append("responses", JSON.stringify(answers));
      payload.append(
        "consent",
        JSON.stringify({
          decision: consent.decision,
          fullName: consent.fullName,
          signedDate: consent.signedDate,
          signatureMethod: consent.signatureMethod,
          signatureData: consent.signatureData,
          completedSelf: consent.completedSelf,
          assistantName: consent.assistantName,
          assistantRelationship: consent.assistantRelationship,
          assistantRelationshipOther: consent.assistantRelationshipOther,
          assistanceTypes: consent.assistanceTypes,
          assistanceTypeOther: consent.assistanceTypeOther,
          assistanceLanguage: consent.assistanceLanguage,
          assistantSignatureMethod: consent.assistantSignatureMethod,
          assistantSignatureData: consent.assistantSignatureData,
          assistanceDate: consent.assistanceDate,
        })
      );

      const response = await axios.post(
        `${API_BASE_URL}/api/participant-registration/invite/${encodeURIComponent(initialToken)}/submit`,
        payload,
        { headers: sessionHeaders() }
      );

      setSubmittedResult(response.data || {});
      setStage("submitted");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (error) {
      if (handleSessionLost(error)) return;
      const data = error.response?.data;
      const nextErrors = {};

      (data?.missingQuestions || []).forEach((item) => {
        const isDocument = questions.find((question) => question.questionCode === item.questionCode)?.responseType === "FILE";
        nextErrors[item.questionCode] = isDocument ? "This document is required." : "This question is required.";
      });
      (data?.invalidQuestions || []).forEach((item) => {
        nextErrors[item.questionCode] = item.message;
      });

      setErrors(nextErrors);
      setSubmitMessage(
        data?.message ||
          "Unable to submit the participant registration form. Please review the form and try again."
      );

      if (Object.keys(nextErrors).length > 0) {
        const firstCode = Object.keys(nextErrors)[0];
        const firstQuestion = questions.find(
          (question) => question.questionCode === firstCode
        );
        const moduleIndex = modules.findIndex(
          (module) => module.title === firstQuestion?.section
        );

        if (moduleIndex >= 0) {
          setActiveModule(moduleIndex);
          setStage("form");
        }
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <main id="main-content" tabIndex="-1" className="container py-5">
        <section className="ss-loading-card text-center" aria-live="polite">
          <div className="spinner-border" role="status" aria-hidden="true" />
          <h1>Loading participant registration...</h1>
          <p>Please wait while we verify your secure invitation.</p>
        </section>
      </main>
    );
  }

  if (codeGate && !loadError) {
    return (
      <RegistrationCodeGate
        linkToken={initialToken}
        maskedEmail={codeGate.maskedEmail}
        notice={codeGate.notice}
        onVerified={handleVerified}
        onBackHome={onBackHome}
      />
    );
  }

  if (loadError) {
    return (
      <main id="main-content" tabIndex="-1" className="container py-5">
        <section className="ss-section-card mx-auto" style={{ maxWidth: "780px" }}>
          <span className="ss-small-label dark">Participant Registration</span>
          <h1 tabIndex="-1" ref={headingRef}>Unable to open registration form</h1>
          <div className="alert ss-alert-error" role="alert">{loadError}</div>
          <button type="button" className="btn ss-btn-outline" onClick={onBackHome}>
            Back to home
          </button>
        </section>
      </main>
    );
  }

  if (stage === "submitted" || alreadySubmitted) {
    return (
      <main id="main-content" tabIndex="-1" className="ss-confirmation-page">
        <section className="ss-confirmation-hero">
          <div className="container py-5">
            <div className="ss-confirmation-card eligible mx-auto" style={{ maxWidth: "900px" }}>
              <div className="ss-confirmation-icon" aria-hidden="true">
                <i className="bi bi-check2-circle" />
              </div>
              <span className="ss-small-label dark">Participant registration submitted</span>
              <h1 tabIndex="-1" ref={headingRef}>Thank you. Your registration form has been received.</h1>
              <p className="ss-confirmation-lead">
                Your Participant Registration &amp; Baseline Survey is now pending verification by the programme team.
              </p>
              <div className="ss-confirmation-grid" role="list">
                <div className="ss-confirmation-detail" role="listitem">
                  <span>Participant</span>
                  <strong>{applicant?.firstName} {applicant?.lastName}</strong>
                </div>
                <div className="ss-confirmation-detail" role="listitem">
                  <span>Pathway</span>
                  <strong>{formatPathway(applicant?.pathway)}</strong>
                </div>
                <div className="ss-confirmation-detail" role="listitem">
                  <span>Application reference</span>
                  <strong>{applicant?.applicationReference || "Not available"}</strong>
                </div>
                <div className="ss-confirmation-detail" role="listitem">
                  <span>Status</span>
                  <strong>Registration completed - pending verification</strong>
                </div>
              </div>
              <NextSteps done="registration" pathway={applicant?.pathway} />
              {submittedResult?.documentsUploaded !== undefined && (
                <p className="mt-3 mb-0">
                  Documents uploaded: <strong>{submittedResult.documentsUploaded}</strong>
                </p>
              )}
              <div className="ss-confirmation-actions mt-4">
                <button type="button" className="btn ss-btn-primary" onClick={onCheckStatus}>
                  Check application status
                </button>
                <button type="button" className="btn ss-btn-outline" onClick={onBackHome}>
                  Return to home
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>
    );
  }

  const consentDefinition = formData?.consent;
  const supportRequested =
    consent.decision === consentDefinition?.supportRequestOption;
  const consentGranted =
    consent.decision === consentDefinition?.consentGrantedOption;
  const assistanceRequired =
    consent.completedSelf === consentDefinition?.assistanceRequiredOption;

  const linkExpiry = formatLongDate(invitation?.expiresAt);
  const reviewStep = modules.length + 1;
  const currentStep = stage === "consent" ? 0 : stage === "review" ? reviewStep : activeModule + 1;
  const progressSteps = [
    "Consent",
    ...modules.map((module) => getModuleStepLabel(module.title)),
    "Review",
  ];
  const pageCount = progressSteps.length - 1;
  const savedDocumentCount = Object.values(savedDocuments).filter(Boolean).length;

  if (savedForLater) {
    return (
      <main id="main-content" tabIndex="-1" className="container py-5">
        <section className="ss-section-card mx-auto pr-saved-card" style={{ maxWidth: "760px" }}>
          <div className="pr-saved-icon" aria-hidden="true">
            <i className="bi bi-bookmark-check" />
          </div>
          <span className="ss-small-label dark">Progress saved</span>
          <h1 tabIndex="-1" ref={headingRef}>You can finish your registration later</h1>
          <p>
            Your answers{savedDocumentCount ? " and uploaded documents" : ""} are saved. To carry on, open the
            registration link in your email again and you will return to <strong>{progressSteps[currentStep]}</strong>.
          </p>
          {linkExpiry && (
            <p>
              Please finish and submit before <strong>{linkExpiry}</strong>, when the link stops working.
            </p>
          )}
          <div className="d-flex flex-wrap gap-3 mt-4">
            <button type="button" className="btn ss-btn-primary" onClick={() => setSavedForLater(false)}>
              Continue now
            </button>
            <button type="button" className="btn ss-btn-outline" onClick={onBackHome}>
              Close and return to home
            </button>
          </div>
        </section>
      </main>
    );
  }

  const saveStatusText = {
    saving: "Saving…",
    error: "Not saved. Check your connection.",
    saved: `Progress saved${saveState.savedAt ? ` · ${formatSavedTime(saveState.savedAt)}` : ""}`,
    idle: "Your answers save automatically",
  }[saveState.status];

  const progressHeader = (
    <div className="pr-progress mx-auto">
      {resumedAt && (
        <div className="pr-resume-note" role="status">
          <i className="bi bi-arrow-counterclockwise" aria-hidden="true" />
          <span>
            Welcome back. We've kept the answers you saved on {formatLongDate(resumedAt)}, so you can carry on where you stopped.
          </span>
          <button type="button" className="pr-link-button" onClick={() => setResumedAt(null)}>
            Dismiss
          </button>
        </div>
      )}

      <div className="pr-toolbar">
        <div className={`pr-save-status ${saveState.status}`} aria-live="polite">
          <i
            className={`bi ${saveState.status === "error" ? "bi-exclamation-triangle" : saveState.status === "saving" ? "bi-cloud-arrow-up" : "bi-cloud-check"}`}
            aria-hidden="true"
          />
          <span>{saveStatusText}</span>
          {saveState.status === "error" && (
            <button type="button" className="pr-link-button" onClick={() => saveDraft(draftPayload)}>
              Try again
            </button>
          )}
        </div>
        <div className="pr-toolbar-actions">
          {linkExpiry && <span className="pr-expiry">Link works until {linkExpiry}</span>}
          <button
            type="button"
            className="btn ss-btn-outline pr-save-later"
            onClick={saveAndFinishLater}
            disabled={saveState.status === "saving"}
          >
            <i className="bi bi-bookmark" aria-hidden="true" /> Save and finish later
          </button>
        </div>
      </div>

      <nav className="ss-survey-stepper" aria-label="Registration pages">
        <ol style={{ "--df-step-count": pageCount }}>
          {progressSteps.map((label, index) => {
            if (index === 0) return null;
            const isCurrent = index === currentStep;
            const isComplete = index < furthestStep && !isCurrent;
            const canOpen = index <= furthestStep && !isCurrent;
            return (
              <li key={label} className={`${isComplete ? "complete" : ""} ${isCurrent ? "current" : ""}`}>
                <button
                  type="button"
                  onClick={() => canOpen && openStepFromProgress(index)}
                  disabled={!canOpen && !isCurrent}
                  aria-current={isCurrent ? "step" : undefined}
                >
                  <span className="ss-survey-step-dot" aria-hidden="true">
                    {isComplete ? <i className="bi bi-check2" /> : index}
                  </span>
                  <span>
                    {label}
                    <span className="visually-hidden">
                      {isCurrent ? " (current page)" : isComplete ? " (done)" : canOpen ? "" : " (not reached yet)"}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      <div className="ss-survey-mobile-progress">
        <span>Page {currentStep} of {pageCount}</span>
        <strong>{progressSteps[currentStep]}</strong>
      </div>
    </div>
  );

  if (stage === "consent") {
    const showAssistance = consentStep === "assistance";
    const consentSections = [
      {
        key: "introduction",
        title: consentDefinition?.introductionTitle,
        body: (consentDefinition?.introduction || []).map((paragraph) => <p key={paragraph}>{paragraph}</p>),
      },
      {
        key: "involves",
        title: consentDefinition?.whatThisFormInvolvesTitle,
        body: (consentDefinition?.whatThisFormInvolves || []).map((paragraph) => <p key={paragraph}>{paragraph}</p>),
      },
      {
        key: "protect",
        title: consentDefinition?.howWeProtectTitle,
        body: (
          <>
            {(consentDefinition?.howWeProtect || []).map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
            <p className="mb-1">For more detail, see:</p>
            <ul>
              {(consentDefinition?.dataProtectionLinks || []).map((item) => (
                <li key={item.url}>
                  <a href={item.url} target="_blank" rel="noreferrer">{item.label}</a>
                </li>
              ))}
            </ul>
          </>
        ),
      },
      {
        key: "rights",
        title: consentDefinition?.rightsTitle,
        body: (
          <>
            <ul>
              {(consentDefinition?.rights || []).map((item) => <li key={item}>{item}</li>)}
            </ul>
            <p>{consentDefinition?.rightsClosing}</p>
          </>
        ),
      },
      {
        key: "safety",
        title: consentDefinition?.safetyTitle,
        body: (
          <>
            {(consentDefinition?.safety || []).map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
            <p>
              <a href={consentDefinition?.speakUpUrl} target="_blank" rel="noreferrer">
                {consentDefinition?.speakUpUrl}
              </a>
            </p>
          </>
        ),
      },
      {
        key: "questions",
        title: consentDefinition?.questionsTitle,
        body: <p>{consentDefinition?.questions}</p>,
      },
    ];
    const consentSectionKeys = consentSections.map((section) => section.key);
    // Someone returning to a decision they already made is not sent back through the reading steps.
    // Asking for an explanation is not a decision, so it does not unlock Yes or No.
    const consentDecisionUnlocked =
      consentSectionKeys.every((key) => consentSectionsRead.includes(key)) ||
      Boolean(consent.decision && consent.decision !== consentDefinition?.supportRequestOption);

    return (
      <main id="main-content" tabIndex="-1">
        <section className="ss-form-hero">
          <div className="container">
            <span className="ss-small-label light">Digital Futures · Participant Registration</span>
            <h1 tabIndex="-1" ref={headingRef}>Participant Registration &amp; Baseline Survey</h1>
            <p>
              {applicant?.firstName ? `Hello ${applicant.firstName}. ` : ""}
              {showAssistance
                ? "Please confirm whether you completed the consent section yourself or received assistance."
                : `This secure form is linked to your approved ${formatPathway(applicant?.pathway)} application. Please read the consent information carefully before deciding.`}
            </p>
          </div>
        </section>

        <section className="container py-5">
          {resumedAt && (
            <div className="pr-resume-note mx-auto" role="status" style={{ maxWidth: "1100px" }}>
              <i className="bi bi-arrow-counterclockwise" aria-hidden="true" />
              <span>Welcome back. We've kept what you saved on {formatLongDate(resumedAt)}.</span>
              <button type="button" className="pr-link-button" onClick={() => setResumedAt(null)}>
                Dismiss
              </button>
            </div>
          )}

          <div className="row justify-content-center">
            <div className={showAssistance ? "col-12 col-xl-9" : "col-12"}>
              {showAssistance ? (
                <article className="ss-section-card">
                  <div className="d-flex flex-column flex-md-row justify-content-between align-items-md-start gap-3 mb-3">
                    <div>
                      <span className="ss-small-label dark">Consent · Step 2 of 2 · Assistance</span>
                      <h2 className="mt-2">Help with the consent section</h2>
                    </div>
                    <button
                      type="button"
                      className="btn btn-sm ss-btn-outline text-nowrap flex-shrink-0 align-self-start"
                      onClick={() => {
                        setSubmitMessage("");
                        setConsentStep("decide");
                      }}
                    >
                      Back to consent
                    </button>
                  </div>

                  <fieldset className="border-0 p-0 mb-4">
                    <legend className="fs-6 fw-semibold mb-3">{consentDefinition?.assistanceQuestion}</legend>
                    <div className="d-grid gap-2">
                      {(consentDefinition?.assistanceOptions || []).map((option, index) => {
                        const id = `pr-completed-self-${index}`;
                        return (
                          <label key={option} htmlFor={id} className={`ss-option-pill ${consent.completedSelf === option ? "selected" : ""}`}>
                            <input
                              id={id}
                              type="radio"
                              name="pr-completed-self"
                              checked={consent.completedSelf === option}
                              onChange={() => updateConsent({ completedSelf: option })}
                            />
                            {option}
                          </label>
                        );
                      })}
                    </div>
                  </fieldset>

                  {assistanceRequired && (
                    <div className="border rounded-4 p-4 mb-4 bg-light">
                      <h3 className="h5">{consentDefinition?.assistanceStepTitle}</h3>
                      <p>{consentDefinition?.assistanceIntro}</p>
                      <p className="fw-semibold">I confirm that:</p>
                      <ul>
                        {(consentDefinition?.assistanceConfirmationBullets || []).map((item) => (
                          <li key={item}>{item}</li>
                        ))}
                      </ul>

                      <div className="row g-3">
                        <div className="col-12">
                          <label className="form-label fw-semibold" htmlFor="pr-assistant-name">
                            Full name (required field)
                          </label>
                          <input
                            id="pr-assistant-name"
                            className="form-control"
                            value={consent.assistantName}
                            onChange={(event) => updateConsent({ assistantName: event.target.value })}
                          />
                        </div>
                        <div className="col-12">
                          <label className="form-label fw-semibold" htmlFor="pr-assistant-relationship">
                            Relationship to the applicant (required field)
                          </label>
                          <select
                            id="pr-assistant-relationship"
                            className="form-select"
                            value={consent.assistantRelationship}
                            onChange={(event) => updateConsent({ assistantRelationship: event.target.value })}
                          >
                            <option value="">Select one option</option>
                            {(consentDefinition?.relationshipOptions || []).map((option) => (
                              <option key={option} value={option}>{option}</option>
                            ))}
                          </select>
                        </div>
                        {containsOther(consent.assistantRelationship) && (
                          <div className="col-12">
                            <label className="form-label fw-semibold" htmlFor="pr-assistant-relationship-other">
                              Other relationship, please specify (required field)
                            </label>
                            <input
                              id="pr-assistant-relationship-other"
                              className="form-control"
                              value={consent.assistantRelationshipOther}
                              onChange={(event) => updateConsent({ assistantRelationshipOther: event.target.value })}
                            />
                          </div>
                        )}
                        <div className="col-12">
                          <fieldset>
                            <legend className="fs-6 fw-semibold">Type of assistance provided (select all that apply)</legend>
                            <AssistanceMultiSelect
                              options={consentDefinition?.assistanceTypeOptions}
                              value={consent.assistanceTypes}
                              onChange={(assistanceTypes) => updateConsent({ assistanceTypes })}
                            />
                          </fieldset>
                        </div>
                        {containsOther(consent.assistanceTypes) && (
                          <div className="col-12">
                            <label className="form-label fw-semibold" htmlFor="pr-assistance-other">
                              Other assistance, please specify (required field)
                            </label>
                            <input
                              id="pr-assistance-other"
                              className="form-control"
                              value={consent.assistanceTypeOther}
                              onChange={(event) => updateConsent({ assistanceTypeOther: event.target.value })}
                            />
                          </div>
                        )}
                        <div className="col-12">
                          <label className="form-label fw-semibold" htmlFor="pr-assistance-language">
                            Language/communication method e.g. Swahili, Hausa, Sign language etc (required field)
                          </label>
                          <input
                            id="pr-assistance-language"
                            className="form-control"
                            value={consent.assistanceLanguage}
                            onChange={(event) => updateConsent({ assistanceLanguage: event.target.value })}
                          />
                        </div>
                        <div className="col-12">
                          <ElectronicSignature
                            label="Signature"
                            method={consent.assistantSignatureMethod}
                            value={consent.assistantSignatureData}
                            onChange={(method, value) =>
                              updateConsent({ assistantSignatureMethod: method, assistantSignatureData: value })
                            }
                          />
                        </div>
                        <div className="col-12 col-md-6">
                          <label className="form-label fw-semibold" htmlFor="pr-assistance-date">
                            Date (automatically generated)
                          </label>
                          <input
                            id="pr-assistance-date"
                            className="form-control"
                            type="date"
                            value={consent.assistanceDate}
                            readOnly
                            aria-readonly="true"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {submitMessage && <div className="alert ss-alert-error" role="alert">{submitMessage}</div>}

                  <button type="button" className="btn ss-btn-primary" onClick={continueFromConsent}>
                    Continue to registration questions <i className="bi bi-arrow-right" aria-hidden="true" />
                  </button>
                </article>
              ) : (
                <div className="df-consent-layout">
                  <article className="ss-section-card df-consent-info">
                    <span className="ss-small-label dark">Consent · Step 1 of 2</span>
                    <h2 className="mt-2">Before you decide</h2>
                    <p className="df-consent-lead">
                      Here is a short summary. Then read the sections below and confirm each one to unlock your consent decision.
                    </p>

                    <ul className="df-consent-glance">
                      {(consentDefinition?.atAGlance || []).map((item) => (
                        <li key={item.text}>
                          <i className={`bi ${item.icon}`} aria-hidden="true" />
                          <span>{item.text}</span>
                        </li>
                      ))}
                    </ul>

                    {consentSections.map((section, index, all) => (
                      <ConsentReadSection
                        key={section.key}
                        sectionKey={section.key}
                        index={index}
                        title={section.title}
                        isOpen={openConsentSection === section.key}
                        isRead={consentSectionsRead.includes(section.key)}
                        isLast={index === all.length - 1}
                        onToggle={() =>
                          setOpenConsentSection((current) => (current === section.key ? null : section.key))
                        }
                        onMarkRead={() => markConsentSectionRead(section.key, consentSectionKeys)}
                      >
                        {section.body}
                      </ConsentReadSection>
                    ))}
                  </article>

                  <article className="ss-section-card df-consent-decision" aria-labelledby="pr-consent-decision-title">
                    <h2 id="pr-consent-decision-title" tabIndex="-1" ref={consentDecisionHeadingRef}>
                      {consentDefinition?.consentTitle}
                    </h2>
                    <p className="visually-hidden" role="status" aria-live="polite">{consentUnlockMessage}</p>
                    {!consentDecisionUnlocked && (
                      <div className="df-consent-lock" role="note">
                        <i className="bi bi-lock" aria-hidden="true" />
                        <div>
                          <strong>Read the consent information first</strong>
                          <p className="mb-2">
                            Read each section on this page and confirm it. Your consent choices unlock when all {consentSectionKeys.length} are done.
                          </p>
                          <div className="df-consent-progress" aria-hidden="true">
                            <span style={{ width: `${(consentSectionsRead.length / consentSectionKeys.length) * 100}%` }} />
                          </div>
                          <small>{consentSectionsRead.length} of {consentSectionKeys.length} sections read</small>
                        </div>
                      </div>
                    )}
                    <p>{consentDefinition?.consentIntro}</p>
                    <p className="fw-semibold">{consentDefinition?.consentLead}</p>
                    <ul className="df-consent-confirm-list">
                      {(consentDefinition?.consentBullets || []).map((item) => <li key={item}>{item}</li>)}
                    </ul>

                    <ConsentOption
                      name="participant-registration-consent"
                      question={consentDefinition?.consentQuestion}
                      options={consentDefinition?.consentOptions}
                      value={consent.decision}
                      isOptionLocked={(option) => !consentDecisionUnlocked && option !== consentDefinition?.supportRequestOption}
                      onChange={(decision) => {
                        updateConsent({ decision });
                        setSubmitMessage("");
                        setSupportMessage("");
                      }}
                    />

                    {consent.decision === consentDefinition?.consentDeniedOption && (
                      <div className="alert ss-alert-error" role="alert">
                        <h3 className="h5">Consent is required to continue</h3>
                        <p>If you do not consent, the participant registration form cannot proceed.</p>
                        <button type="button" className="btn ss-btn-outline" onClick={onBackHome}>
                          Back to home
                        </button>
                      </div>
                    )}

                    {supportRequested && (
                      <div className="border rounded-4 p-4 bg-light">
                        <h3 className="h5">Request an explanation before deciding</h3>
                        <p>{consentDefinition?.supportRequestInstruction}</p>
                        <div className="row g-3">
                          <div className="col-12">
                            <label className="form-label fw-semibold" htmlFor="pr-support-name">Full name (required field)</label>
                            <input
                              id="pr-support-name"
                              className="form-control"
                              aria-required="true"
                              value={consent.supportName}
                              onChange={(event) => updateConsent({ supportName: event.target.value })}
                            />
                          </div>
                          <div className="col-12 col-md-6">
                            <label className="form-label fw-semibold" htmlFor="pr-support-phone">Contact number (required field)</label>
                            <input
                              id="pr-support-phone"
                              className="form-control"
                              type="tel"
                              aria-required="true"
                              value={consent.supportPhone}
                              onChange={(event) => updateConsent({ supportPhone: event.target.value })}
                            />
                          </div>
                          <div className="col-12">
                            <label className="form-label fw-semibold" htmlFor="pr-support-accommodation">
                              Any reasonable accommodation requirements
                            </label>
                            <textarea
                              id="pr-support-accommodation"
                              className="form-control"
                              rows={3}
                              value={consent.supportAccommodation}
                              onChange={(event) => updateConsent({ supportAccommodation: event.target.value })}
                            />
                          </div>
                        </div>
                        {supportMessage && (
                          <div className="alert ss-alert-info mt-3 mb-0" role="status">{supportMessage}</div>
                        )}
                        <button
                          type="button"
                          className="btn ss-btn-primary mt-3"
                          disabled={supportSubmitting}
                          onClick={submitSupportRequest}
                        >
                          {supportSubmitting ? "Saving request..." : "Request programme support"}
                        </button>
                      </div>
                    )}

                    {consentGranted && (
                      <div className="border-top pt-4 mt-4">
                        <div className="row g-3 mb-3">
                          <div className="col-12">
                            <label className="form-label fw-semibold" htmlFor="pr-consent-name">
                              Full name (required field)
                            </label>
                            <input
                              id="pr-consent-name"
                              className="form-control"
                              value={consent.fullName}
                              onChange={(event) => updateConsent({ fullName: event.target.value })}
                            />
                          </div>
                          <div className="col-12 col-sm-6">
                            <label className="form-label fw-semibold" htmlFor="pr-consent-date">
                              Date (automatically generated)
                            </label>
                            <input
                              id="pr-consent-date"
                              className="form-control"
                              type="date"
                              value={consent.signedDate}
                              readOnly
                              aria-readonly="true"
                            />
                          </div>
                        </div>

                        <ElectronicSignature
                          label="Signature"
                          method={consent.signatureMethod}
                          value={consent.signatureData}
                          onChange={(method, value) =>
                            updateConsent({ signatureMethod: method, signatureData: value })
                          }
                        />

                        {submitMessage && (
                          <div className="alert ss-alert-error mt-3" role="alert">{submitMessage}</div>
                        )}

                        <button type="button" className="btn ss-btn-primary mt-4" onClick={continueFromConsentDecision}>
                          Next <i className="bi bi-arrow-right" aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </article>
                </div>
              )}
            </div>
          </div>
        </section>
      </main>
    );
  }

  if (stage === "review") {
    const documentQuestions = questions.filter(
      (question) => question.responseType === "FILE" && isQuestionVisible(question, answers)
    );
    return (
      <main id="main-content" tabIndex="-1">
        <section className="ss-form-hero">
          <div className="container">
            <span className="ss-small-label light">Final page</span>
            <h1 tabIndex="-1" ref={headingRef}>Review and submit</h1>
            <p>Check your details below. You can open any earlier page from the progress bar to change an answer.</p>
          </div>
        </section>
        <section className="container py-5">
          {progressHeader}
          <article className="ss-section-card mx-auto" style={{ maxWidth: "960px" }}>
            <h2>Participant registration summary</h2>
            <div className="ss-status-summary-grid mt-4" role="list">
              <div role="listitem">
                <span>Participant</span>
                <strong>{applicant?.firstName} {applicant?.lastName}</strong>
              </div>
              <div role="listitem">
                <span>Pathway</span>
                <strong>{formatPathway(applicant?.pathway)}</strong>
              </div>
              <div role="listitem">
                <span>Modules completed</span>
                <strong>{modules.length}</strong>
              </div>
              <div role="listitem">
                <span>Documents uploaded</span>
                <strong>{documentQuestions.filter((question) => savedDocuments[question.documentField]).length} of {documentQuestions.length}</strong>
              </div>
            </div>

            <h3 className="h5 mt-4">Your answers</h3>
            <div className="pr-answer-summary">
              {modules.map((module, moduleIndex) => {
                const moduleAnswers = questions.filter(
                  (question) =>
                    question.section === module.title &&
                    question.responseType !== "FILE" &&
                    isQuestionVisible(question, answers) &&
                    !isEmpty(answers[question.questionCode])
                );
                if (moduleAnswers.length === 0) return null;
                return (
                  <section key={module.title} className="pr-answer-module" aria-labelledby={`pr-summary-${moduleIndex}`}>
                    <div className="pr-answer-module-head">
                      <h4 id={`pr-summary-${moduleIndex}`}>{module.title}</h4>
                      <button type="button" className="pr-link-button" onClick={() => goToStep(moduleIndex + 1)}>
                        Change<span className="visually-hidden"> answers in {module.title}</span>
                      </button>
                    </div>
                    <dl>
                      {moduleAnswers.map((question) => (
                        <div key={question.questionCode}>
                          <dt>{pipeQuestionText(question, answers)}</dt>
                          <dd>{formatSummaryAnswer(answers[question.questionCode])}</dd>
                        </div>
                      ))}
                    </dl>
                  </section>
                );
              })}
            </div>

            <h3 className="h5 mt-4">Your documents</h3>
            <ul className="pr-document-list">
              {documentQuestions.map((question) => {
                const saved = savedDocuments[question.documentField];
                return (
                  <li key={question.questionCode} className={saved ? "ready" : "missing"}>
                    <i className={`bi ${saved ? "bi-file-earmark-check" : "bi-file-earmark-x"}`} aria-hidden="true" />
                    <span>
                      <strong>{question.questionText}</strong>
                      <small>{saved ? `${saved.name} · ${formatFileSize(saved.sizeBytes)}` : "Not uploaded yet"}</small>
                    </span>
                    {!saved && (
                      <button type="button" className="pr-link-button" onClick={() => goToStep(1)}>
                        Upload
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>

            <div className="alert alert-info mt-4" role="note">
              After submission, the programme team will verify your registration details and supporting documents. You will not be able to submit this form a second time using the same invitation.
            </div>

            {submitMessage && (
              <div className="alert ss-alert-error" role="alert">{submitMessage}</div>
            )}

            <div className="d-flex flex-wrap gap-3">
              <button type="button" className="btn ss-btn-outline" onClick={() => goToStep(reviewStep - 1)}>
                Previous page
              </button>
              <button
                type="button"
                className="btn ss-btn-primary"
                disabled={submitting}
                onClick={submitRegistration}
              >
                {submitting ? "Submitting..." : "Submit Participant Registration"}
              </button>
            </div>
          </article>
        </section>
      </main>
    );
  }

  return (
    <main id="main-content" tabIndex="-1">
      <section className="ss-form-hero">
        <div className="container">
          <span className="ss-small-label light">Participant Registration · Page {currentStep} of {pageCount}</span>
          <h1 tabIndex="-1" ref={headingRef}>{currentModule?.title}</h1>
          {currentModule?.intro && <p>{currentModule.intro}</p>}
        </div>
      </section>

      <section className="container py-5">
        {progressHeader}
        <section className="ss-section-card mx-auto" style={{ maxWidth: "1100px" }}>
          {currentModule?.note && (
            <div className="alert alert-info" role="note">{currentModule.note}</div>
          )}

          <div className="row g-4">
            {currentQuestions.map((question) => {
              const labelId = `${question.questionCode}-registration-label`;
              const helpId = question.helpText
                ? `${question.questionCode}-registration-help`
                : undefined;
              const errorId = `${question.questionCode}-registration-error`;
              const error = errors[question.questionCode];
              const questionText = pipeQuestionText(question, answers);
              const wide = ["MULTI_SELECT", "FILE"].includes(question.responseType) ||
                question.questionCode === "M3_15";
              const savedDocument = savedDocuments[question.documentField];
              const uploadingName = uploading[question.documentField];
              const fileStatusId = `${question.questionCode}-registration-file-status`;

              return (
                <div key={question.questionCode} className={wide ? "col-12" : "col-12 col-lg-6"}>
                  <div
                    id={`${question.questionCode}-registration-card`}
                    className={`ss-question-card h-100 ${wide ? "wide" : ""} ${error ? "has-error" : ""}`}
                  >
                    <label className="form-label" id={labelId} htmlFor={question.questionCode}>
                      <span>{questionText}</span>
                      {question.required ? (
                        <strong className="ss-required-chip">Required</strong>
                      ) : (
                        <em className="ss-optional-chip">Optional</em>
                      )}
                    </label>

                    {question.helpText && (
                      <p id={helpId} className="ss-question-help">{question.helpText}</p>
                    )}

                    {question.questionCode === "M3_15" && (
                      <div className="border rounded-3 p-3 mb-3 bg-light" aria-label="Step ladder from 1 poorest to 10 richest">
                        <div className="d-flex justify-content-between small">
                          <strong>1 · Poorest</strong>
                          <span>2</span><span>3</span><span>4</span><span>5</span>
                          <span>6</span><span>7</span><span>8</span><span>9</span>
                          <strong>10 · Richest</strong>
                        </div>
                      </div>
                    )}

                    {question.responseType === "FILE" ? (
                      <>
                        <div id={fileStatusId} className="pr-file-status" aria-live="polite">
                          {uploadingName ? (
                            <span className="uploading">
                              <span className="spinner-border spinner-border-sm" aria-hidden="true" /> Uploading {uploadingName}…
                            </span>
                          ) : savedDocument ? (
                            <span className="saved">
                              <i className="bi bi-file-earmark-check" aria-hidden="true" /> Uploaded: <strong>{savedDocument.name}</strong>
                              {savedDocument.sizeBytes ? ` (${formatFileSize(savedDocument.sizeBytes)})` : ""}
                            </span>
                          ) : null}
                        </div>
                        <input
                          id={question.questionCode}
                          className={`form-control ${error ? "is-invalid" : ""}`}
                          type="file"
                          accept=".pdf,.jpg,.jpeg,.png"
                          aria-labelledby={labelId}
                          aria-describedby={[helpId, fileStatusId, error ? errorId : null].filter(Boolean).join(" ")}
                          aria-invalid={error ? "true" : "false"}
                          aria-required={question.required && !savedDocument ? "true" : "false"}
                          disabled={Boolean(uploadingName)}
                          onChange={(event) => {
                            handleFileChange(question, event.target.files?.[0] || null);
                            event.target.value = "";
                          }}
                        />
                        <small className="d-block text-muted mt-2">
                          {savedDocument ? "Choose another file only if you want to replace it. " : ""}
                          One file only. PDF, JPG or PNG. Maximum 10 MB.
                        </small>
                      </>
                    ) : (
                      <QuestionField
                        question={{ ...question, questionText }}
                        value={answers[question.questionCode]}
                        answers={answers}
                        error={error}
                        labelId={labelId}
                        helpId={helpId}
                        errorId={errorId}
                        onAnswerChange={handleAnswerChange}
                        onMultiSelectChange={handleMultiSelectChange}
                      />
                    )}

                    {error && (
                      <div id={errorId} className="invalid-feedback d-block">
                        {error}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="d-flex flex-wrap justify-content-between gap-3 mt-4 pt-4 border-top">
            <button type="button" className="btn ss-btn-outline" onClick={previousModule}>
              {activeModule === 0 ? "Back to consent" : "Previous page"}
            </button>
            <button type="button" className="btn ss-btn-primary" onClick={continueModule}>
              {activeModule === modules.length - 1 ? "Save and review" : "Save and continue"}
            </button>
          </div>
        </section>
      </section>
    </main>
  );
}

export default ParticipantRegistrationPage;
