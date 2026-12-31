import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import { API_BASE_URL } from "../config/api";
import { groupQuestionsBySection, isQuestionVisible } from "../utils/formUtils";
import { calculateFormProgress, validateAnswers } from "../utils/validationUtils";
import { isValidEmailAddress } from "../utils/emailCheck";
import { useLocalDraft } from "./useLocalDraft";
import { clearAllDeviceDrafts, writeDeviceDraft } from "../utils/deviceDraftStorage";
import { hasFinishedConsent } from "../utils/applicationProgress";
import { resolveQuestionText } from "../utils/questionDisplay";

function createLocalReference(pathwayId) {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const randomPart = Math.random().toString(36).slice(2, 7).toUpperCase();
  const pathwayPart = String(pathwayId || "DF").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4) || "DF";

  return `SS-${pathwayPart}-${datePart}-${randomPart}`;
}

function normalizeSubmissionResult(apiResult, selectedPathway, contactNumber) {
  const rawResult = apiResult || {};
  const nestedData = rawResult.data && typeof rawResult.data === "object" ? rawResult.data : {};
  const result = { ...rawResult, ...nestedData };
  const existingReference =
    result.applicationReference ||
    result.referenceNumber ||
    result.registrationReference ||
    result.registrationId ||
    result.id;
  const hideApplicationReference =
    result.hideApplicationReference === true ||
    result.screeningStatus === "NOT_ELIGIBLE" ||
    result.status === "INELIGIBLE";

  return {
    ...result,
    hideApplicationReference,
    allowStatusCheck: result.allowStatusCheck !== false && !hideApplicationReference,
    applicationReference: hideApplicationReference
      ? null
      : existingReference || createLocalReference(selectedPathway?.id),
    pathway: result.pathway || selectedPathway?.id,
    registrationMode: result.registrationMode || selectedPathway?.mode,
    status: result.status || "Submitted",
    message: result.message || "Your Application has been submitted successfully.",
    contactNumber: result.contactNumber || contactNumber || null,
    submittedAt: result.submittedAt || new Date().toISOString(),
  };
}

function shouldIncludeQuestionInApplicantView(question, answers) {
  if (question.questionCode === "COUNTRY") return false;
  if (question.hiddenFromApplicant) return false;
  if (question.section === "Jurat / Interpreter") return false;
  return isQuestionVisible(question, answers);
}

function shouldIncludeQuestionInSubmission(question, answers) {
  if (question.hiddenFromApplicant) {
    return answers[question.questionCode] !== undefined && answers[question.questionCode] !== null && answers[question.questionCode] !== "";
  }

  return isQuestionVisible(question, answers);
}

function getDigitsOnly(value) {
  return String(value || "").replace(/\D/g, "");
}

// A portal draft is reopened later with a code sent to its email, so it needs a mobile number and an email.
function hasEnoughInformationForPortalDraft({ answers }) {
  return getDigitsOnly(answers?.CONTACT_NUMBER).length >= 7 && isValidEmailAddress(answers?.EMAIL);
}

export { DRAFT_STORAGE_PREFIX } from "../utils/deviceDraftStorage";

const WAITING_FOR_CONTACT_MESSAGE =
  "Your answers are kept only in this browser tab. Enter your mobile number and email address to save them to the portal, so you can continue later with a code we email you.";

const LOCATION_DEPENDENT_QUESTIONS = {
  COUNTRY: ["COUNTY", "SUB_COUNTY", "STATE", "REGION", "DISTRICT"],
  COUNTY: ["SUB_COUNTY"],
  STATE: ["DISTRICT"],
  REGION: ["DISTRICT"],
};

const SUPPLEMENTAL_CONSENT_RESPONSES = [
  { questionCode: "CONSENT_VERSION", questionText: "Consent version", section: "Consent", responseType: "TEXT" },
  { questionCode: "CONSENT_NAME_ID_CODE", questionText: "Applicant full name", section: "Consent", responseType: "TEXT" },
  { questionCode: "CONSENT_SIGNED_DATE", questionText: "Consent date", section: "Consent", responseType: "DATE" },
  { questionCode: "CONSENT_SIGNATURE_METHOD", questionText: "Applicant signature method", section: "Consent", responseType: "TEXT" },
  { questionCode: "CONSENT_SIGNATURE_DATA", questionText: "Applicant electronic signature", section: "Consent", responseType: "LONG_TEXT" },
  { questionCode: "CONSENT_CONTACT_CONTEXT", questionText: "Consent contact context", section: "Consent", responseType: "TEXT" },
  { questionCode: "CONSENT_CONTACTS_AT_SIGNING", questionText: "Contacts displayed at consent", section: "Consent", responseType: "LONG_TEXT" },
  { questionCode: "CONSENT_SUPPORT_REQUEST_NAME", questionText: "Name for consent explanation request", section: "Consent", responseType: "TEXT" },
  { questionCode: "CONSENT_SUPPORT_REQUEST_PHONE", questionText: "Contact number for consent explanation request", section: "Consent", responseType: "PHONE" },
  { questionCode: "CONSENT_SUPPORT_REQUEST_ACCOMMODATION", questionText: "Reasonable accommodation required for consent explanation", section: "Consent", responseType: "LONG_TEXT" },
  { questionCode: "CONSENT_COMPLETED_SELF", questionText: "Did you complete this consent section yourself?", section: "Consent assistance", responseType: "SINGLE_SELECT" },
  { questionCode: "CONSENT_ASSISTANT_NAME", questionText: "Full name of person who provided assistance", section: "Consent assistance", responseType: "TEXT" },
  { questionCode: "CONSENT_ASSISTANT_RELATIONSHIP", questionText: "Relationship to applicant", section: "Consent assistance", responseType: "SINGLE_SELECT" },
  { questionCode: "CONSENT_ASSISTANT_RELATIONSHIP_OTHER", questionText: "Other relationship, please specify", section: "Consent assistance", responseType: "TEXT" },
  { questionCode: "CONSENT_ASSISTANCE_TYPES", questionText: "Type of assistance provided", section: "Consent assistance", responseType: "MULTI_SELECT" },
  { questionCode: "CONSENT_ASSISTANCE_TYPE_OTHER", questionText: "Other assistance, please specify", section: "Consent assistance", responseType: "TEXT" },
  { questionCode: "CONSENT_ASSISTANCE_LANGUAGE", questionText: "Language or communication method used", section: "Consent assistance", responseType: "TEXT" },
  { questionCode: "CONSENT_ASSISTANT_SIGNATURE_METHOD", questionText: "Assistant signature method", section: "Consent assistance", responseType: "TEXT" },
  { questionCode: "CONSENT_ASSISTANT_SIGNATURE_DATA", questionText: "Assistant electronic signature", section: "Consent assistance", responseType: "LONG_TEXT" },
  { questionCode: "CONSENT_ASSISTANCE_DATE", questionText: "Date assistance was provided", section: "Consent assistance", responseType: "DATE" },
];

function clearDependentLocationAnswers(questionCode, nextAnswers) {
  const dependentQuestionCodes = LOCATION_DEPENDENT_QUESTIONS[questionCode] || [];

  dependentQuestionCodes.forEach((dependentQuestionCode) => {
    delete nextAnswers[dependentQuestionCode];
  });

  return dependentQuestionCodes;
}

export function useRegistrationForm() {
  const [selectedPathway, setSelectedPathway] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [answers, setAnswers] = useState({});
  const [documents, setDocuments] = useState([]);
  const [documentType, setDocumentType] = useState("DISABILITY_DOCUMENT");
  const [loadingQuestions, setLoadingQuestions] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitResult, setSubmitResult] = useState(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [pathwayMessage, setPathwayMessage] = useState("");
  const [serverDraftReference, setServerDraftReference] = useState("");
  // Private token that lets this tab, and only this tab, keep changing the portal draft.
  const [serverDraftToken, setServerDraftToken] = useState("");
  const [portalDraftLastSavedAt, setPortalDraftLastSavedAt] = useState(null);
  const [draftSaveStatus, setDraftSaveStatus] = useState("waiting_for_mobile");
  const [draftSaveMessage, setDraftSaveMessage] = useState(
    WAITING_FOR_CONTACT_MESSAGE
  );
  const [currentStep, setCurrentStep] = useState(0);
  // The autosave reads the latest status from a ref, so a status change never re-runs the save by itself.
  // (It used to: a duplicate result re-posted every ~1.2s until the duplicate-notice rate limit answered
  // with a plain 429, which was treated as an ordinary save error and lifted the duplicate block.)
  const draftSaveStatusRef = useRef(draftSaveStatus);
  useEffect(() => {
    draftSaveStatusRef.current = draftSaveStatus;
  }, [draftSaveStatus]);
  // The identity details (country, mobile, email, national ID) that matched an existing application.
  // Saving stays paused until the applicant changes one of them.
  const duplicateIdentityRef = useRef("");
  /*
   * Portal saves run one at a time. Before, a save started while the first one was still on its way
   * went out without the new draft's reference, and the server answered "you have already started an
   * application" about the applicant's own draft (or kept two copies). Each save now waits for the
   * one before it and uses the latest reference and token, which are kept here as soon as the server
   * returns them, even if the answers changed in the meantime.
   */
  const draftIdsRef = useRef({ reference: "", token: "" });
  const saveChainRef = useRef(Promise.resolve());
  // Bumped whenever this tab starts again (new pathway, answers deleted, exit, submitted), so a save
  // still on its way from before cannot attach the old draft to the new start.
  const draftGenerationRef = useRef(0);
  const submittingRef = useRef(false);
  // A save that failed for a passing reason (connection, server busy) is tried again by itself.
  const [saveRetryTick, setSaveRetryTick] = useState(0);
  const saveRetryRef = useRef({ attempts: 0, timer: 0 });
  useEffect(() => {
    draftIdsRef.current = { reference: serverDraftReference, token: serverDraftToken };
  }, [serverDraftReference, serverDraftToken]);
  useEffect(() => () => window.clearTimeout(saveRetryRef.current.timer), []);

  function startNewDraftGeneration() {
    draftGenerationRef.current += 1;
    draftIdsRef.current = { reference: "", token: "" };
    window.clearTimeout(saveRetryRef.current.timer);
    saveRetryRef.current = { attempts: 0, timer: 0 };
  }

  // Waits for a portal save already on its way, for at most a few seconds.
  function waitForPendingSave(maxMs = 8000) {
    return Promise.race([
      saveChainRef.current.catch(() => {}),
      new Promise((resolve) => window.setTimeout(resolve, maxMs)),
    ]);
  }

  const restoreDraft = useCallback((draft) => {
    if (draft.answers && Object.keys(draft.answers).length > 0) {
      setAnswers({
        ...draft.answers,
        ...(selectedPathway ? { COURSE_APPLIED_FOR: selectedPathway.title } : {}),
      });
    }

    if (draft.documentType) setDocumentType(draft.documentType);

    if (draft.draftReference && draft.draftToken) {
      // Set at once too: if the reference is the one already held, the state does not change.
      draftIdsRef.current = { reference: draft.draftReference, token: draft.draftToken };
      setServerDraftReference(draft.draftReference);
      setServerDraftToken(draft.draftToken);
      setDraftSaveStatus("saved");
      setDraftSaveMessage("Draft saved to the portal.");
    }

    if (Number.isFinite(Number(draft.currentStep))) {
      setCurrentStep(Math.max(0, Number(draft.currentStep)));
    }
  }, [selectedPathway]);

  const { lastSavedAt: draftLastSavedAt, clearDraft } = useLocalDraft({
    pathwayId: selectedPathway?.id || "",
    enabled: Boolean(selectedPathway),
    answers,
    documentType,
    draftReference: serverDraftReference,
    draftToken: serverDraftToken,
    currentStep,
    onRestoreDraft: restoreDraft,
    canRestore: (draft) => hasFinishedConsent(draft.answers),
  });

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (!selectedPathway) return;

    const hasAnswers = Object.values(answers).some((value) => {
      if (Array.isArray(value)) return value.length > 0;
      return value !== undefined && value !== null && value !== "";
    });

    if (!hasAnswers) {
      setDraftSaveStatus("waiting_for_mobile");
      setDraftSaveMessage(WAITING_FOR_CONTACT_MESSAGE);
      return;
    }

    // A portal draft this tab may no longer change (continued on another device, or closed).
    if (draftSaveStatusRef.current === "locked") return;

    // Already told this person they have an application: do not ask again until the details change.
    const identityKey = [answers.COUNTRY, answers.CONTACT_NUMBER, answers.EMAIL, answers.NATIONAL_ID_NUMBER]
      .map((value) => String(value ?? "").trim().toLowerCase())
      .join("|");
    const isDuplicate = ["existing_application", "existing_draft"].includes(draftSaveStatusRef.current);
    if (isDuplicate && duplicateIdentityRef.current === identityKey) return;

    if (!hasEnoughInformationForPortalDraft({ answers })) {
      setDraftSaveStatus("waiting_for_mobile");
      setDraftSaveMessage(WAITING_FOR_CONTACT_MESSAGE);
      return;
    }

    let isCurrentSave = true;
    const generation = draftGenerationRef.current;

    async function saveToPortal() {
      // Newer answers have arrived while this save waited its turn: the newer save sends them.
      if (!isCurrentSave || submittingRef.current || generation !== draftGenerationRef.current) return;
      try {
        // While changed details are rechecked, keep the duplicate block in place until the server clears it.
        if (!isDuplicate) {
          setDraftSaveStatus("saving");
          setDraftSaveMessage("Saving draft to the portal...");
        }

        const ids = draftIdsRef.current;
        const response = await axios.post(`${API_BASE_URL}/api/registrations/drafts`, {
          draftReference: ids.reference || undefined,
          draftToken: ids.token || undefined,
          pathway: selectedPathway.id,
          documentType,
          currentStep,
          answers: {
            ...answers,
            COURSE_APPLIED_FOR: selectedPathway.title,
          },
        }, { timeout: 30000 });

        const savedDraft = response.data?.data || {};
        // This tab started again while the save was on its way: delete the copy it created.
        if (generation !== draftGenerationRef.current) {
          if (savedDraft.draftToken && savedDraft.draftReference) {
            axios.post(`${API_BASE_URL}/api/registrations/drafts/discard`, {
              draftReference: savedDraft.draftReference,
              draftToken: savedDraft.draftToken,
            }).catch(() => {});
          }
          return;
        }
        // Kept even if the answers changed meanwhile, so the next save updates this draft.
        if (savedDraft.draftReference) {
          const token = savedDraft.draftToken || ids.token;
          draftIdsRef.current = { reference: savedDraft.draftReference, token };
          setServerDraftReference(savedDraft.draftReference);
          if (savedDraft.draftToken) setServerDraftToken(savedDraft.draftToken);
        }
        window.clearTimeout(saveRetryRef.current.timer);
        saveRetryRef.current = { attempts: 0, timer: 0 };
        if (!isCurrentSave) return;

        setPortalDraftLastSavedAt(savedDraft.lastSavedAt || savedDraft.savedAt || new Date().toISOString());
        duplicateIdentityRef.current = "";
        setDraftSaveStatus("saved");
        setDraftSaveMessage("Draft saved to the portal.");
      } catch (error) {
        if (!isCurrentSave || generation !== draftGenerationRef.current) return;
        const apiMessage = error.response?.data?.message;
        // Tell the applicant straight away, before they fill in the rest of the form.
        const reasonCode = error.response?.data?.reasonCode;
        if (reasonCode === "APPLICATION_EXISTS" || reasonCode === "DRAFT_EXISTS") {
          duplicateIdentityRef.current = identityKey;
          setDraftSaveStatus(reasonCode === "DRAFT_EXISTS" ? "existing_draft" : "existing_application");
          setDraftSaveMessage(apiMessage);
          return;
        }
        if (reasonCode === "DRAFT_LOCKED" || reasonCode === "DRAFT_CLOSED") {
          setDraftSaveStatus("locked");
          setDraftSaveMessage(apiMessage);
          return;
        }
        // No connection, a time-out, a busy server or too many requests: try again by itself, waiting
        // longer each time, so the draft is saved without the applicant having to change an answer.
        const status = error.response?.status || 0;
        const passing = !error.response || status === 408 || status === 429 || status >= 500;
        if (passing && saveRetryRef.current.attempts < 6) {
          const attempts = saveRetryRef.current.attempts + 1;
          const delay = Math.min(120000, 10000 * 2 ** (attempts - 1));
          window.clearTimeout(saveRetryRef.current.timer);
          saveRetryRef.current = {
            attempts,
            timer: window.setTimeout(() => setSaveRetryTick((tick) => tick + 1), delay),
          };
        }
        // A failed recheck (network error, rate limit) must not lift an existing duplicate block.
        if (isDuplicate) return;
        setDraftSaveStatus("error");
        setDraftSaveMessage(apiMessage || "Draft is still saved on this device, but it could not be saved to the portal.");
      }
    }

    const saveTimeout = window.setTimeout(() => {
      saveChainRef.current = saveChainRef.current.then(saveToPortal, saveToPortal);
    }, 1200);

    return () => {
      isCurrentSave = false;
      window.clearTimeout(saveTimeout);
    };
    // The draft reference and token are read from draftIdsRef, so receiving them does not save again.
  }, [answers, currentStep, documentType, selectedPathway, saveRetryTick]);
  /* eslint-enable react-hooks/set-state-in-effect */

  useEffect(() => {
    if (!selectedPathway) return;

    async function fetchQuestions() {
      try {
        setLoadingQuestions(true);
        setErrorMessage("");
        setFieldErrors({});

        const response = await axios.get(`${API_BASE_URL}/api/registrations/form/questions`, {
          params: { pathway: selectedPathway.id },
        });
        setQuestions(response.data.questions || []);
        setAnswers((previousAnswers) => ({
          ...previousAnswers,
          COURSE_APPLIED_FOR: selectedPathway.title,
          APPLICATION_FORM_VERSION: response.data.formVersion || "",
        }));
      } catch (error) {
        console.error(error);
        setErrorMessage("Unable to load the Application form. Please try again.");
      } finally {
        setLoadingQuestions(false);
      }
    }

    fetchQuestions();
  }, [selectedPathway]);

  const groupedQuestions = useMemo(() => {
    const visibleQuestions = questions.filter((question) => shouldIncludeQuestionInApplicantView(question, answers));
    return groupQuestionsBySection(visibleQuestions);
  }, [questions, answers]);

  const formProgress = useMemo(
    () => calculateFormProgress({ groupedQuestions, answers }),
    [groupedQuestions, answers]
  );

  // Opens a draft saved on the portal (found on the status page after an email code) on this device.
  function resumeSavedDraft(pathway, draft) {
    const payload = {
      // A portal draft is saved only after consent, from the application form itself.
      answers: { ...(draft.answers || {}), ENTRY_STAGE: draft.answers?.ENTRY_STAGE || "application" },
      documentType: draft.documentType,
      draftReference: draft.draftReference,
      draftToken: draft.draftToken,
      currentStep: draft.currentStep || 0,
    };
    // Storage can be unavailable (private mode); the draft is still restored below for this visit.
    writeDeviceDraft(pathway.id, payload);
    startNewDraftGeneration();

    setPathwayMessage("");
    setSubmitResult(null);
    setErrorMessage("");
    setFieldErrors({});
    setDocuments([]);

    if (selectedPathway?.id === pathway.id) {
      restoreDraft(payload);
      return;
    }
    // A new pathway key makes useLocalDraft restore the payload written above.
    setServerDraftReference("");
    setServerDraftToken("");
    setCurrentStep(0);
    setAnswers({ COURSE_APPLIED_FOR: pathway.title });
    setSelectedPathway(pathway);
  }

  function handlePathwaySelect(pathway) {
    // Navigating back to the same pathway resumes the in-progress draft.
    if (selectedPathway?.id === pathway.id && !submitResult && pathway.status === "open") {
      setPathwayMessage("");
      return;
    }

    startNewDraftGeneration();
    setPathwayMessage("");
    setSubmitResult(null);
    setErrorMessage("");
    setFieldErrors({});
    setServerDraftReference("");
    setServerDraftToken("");
    setPortalDraftLastSavedAt(null);
    setDraftSaveStatus("waiting_for_mobile");
    setDraftSaveMessage(WAITING_FOR_CONTACT_MESSAGE);
    setCurrentStep(0);

    if (pathway.status !== "open") {
      setPathwayMessage(`${pathway.title} is not yet open for applications.`);
      return;
    }

    setSelectedPathway(pathway);
    setAnswers((previousAnswers) => ({
      ...(selectedPathway?.id === pathway.id ? previousAnswers : {}),
      COURSE_APPLIED_FOR: pathway.title,
    }));
    if (selectedPathway?.id !== pathway.id) setDocuments([]);
  }

  function handleBackToPathways() {
    clearAllDeviceDrafts();
    startNewDraftGeneration();
    duplicateIdentityRef.current = "";
    setSelectedPathway(null);
    setAnswers({});
    setDocuments([]);
    setSubmitResult(null);
    setErrorMessage("");
    setFieldErrors({});
    setPathwayMessage("");
    setServerDraftReference("");
    setServerDraftToken("");
    setPortalDraftLastSavedAt(null);
    setDraftSaveStatus("waiting_for_mobile");
    setDraftSaveMessage(WAITING_FOR_CONTACT_MESSAGE);
    setCurrentStep(0);
  }

  function handleAnswerChange(question, value) {
    const dependentQuestionCodes = LOCATION_DEPENDENT_QUESTIONS[question.questionCode] || [];

    setAnswers((previousAnswers) => {
      const nextAnswers = {
        ...previousAnswers,
        [question.questionCode]: value,
      };

      clearDependentLocationAnswers(question.questionCode, nextAnswers);
      return nextAnswers;
    });

    setFieldErrors((previousErrors) => {
      const updatedErrors = { ...previousErrors };
      delete updatedErrors[question.questionCode];
      dependentQuestionCodes.forEach((questionCode) => delete updatedErrors[questionCode]);
      return updatedErrors;
    });

    if (errorMessage) setErrorMessage("");
  }

  function handleMultiSelectChange(question, option) {
    const currentValues = Array.isArray(answers[question.questionCode]) ? answers[question.questionCode] : [];
    const exclusive = question.metadata?.exclusiveOptions || [];
    // Choosing "None of the above" clears the other choices, and choosing another clears it.
    const updatedValues = currentValues.includes(option)
      ? currentValues.filter((item) => item !== option)
      : exclusive.includes(option)
        ? [option]
        : [...currentValues.filter((item) => !exclusive.includes(item)), option];

    handleAnswerChange(question, updatedValues);
  }

  function buildResponsesPayload() {
    const formResponses = questions
      .filter((question) => shouldIncludeQuestionInSubmission(question, answers))
      .map((question) => ({
        questionCode: question.questionCode,
        questionNumber: question.questionNumber,
        questionText: resolveQuestionText(question, answers),
        section: question.section,
        responseType: question.responseType,
        answer: answers[question.questionCode] === undefined ? null : answers[question.questionCode],
      }));

    const supplementalConsentResponses = SUPPLEMENTAL_CONSENT_RESPONSES
      .filter((question) => answers[question.questionCode] !== undefined && answers[question.questionCode] !== null && answers[question.questionCode] !== "")
      .map((question) => ({
        ...question,
        questionNumber: null,
        answer: answers[question.questionCode],
      }));

    return [...formResponses, ...supplementalConsentResponses];
  }

  function scrollToFormErrors() {
    window.requestAnimationFrame(() => {
      const errorElement = document.querySelector(".ss-error-summary, .ss-question-card.has-error");
      errorElement?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  }

  function handleValidateQuestions(questionList) {
    const validationErrors = validateAnswers({ questions: questionList, answers, isQuestionVisible });

    setFieldErrors((previousErrors) => {
      const updatedErrors = { ...previousErrors };
      questionList.forEach((question) => delete updatedErrors[question.questionCode]);
      return { ...updatedErrors, ...validationErrors };
    });

    const hasErrors = Object.keys(validationErrors).length > 0;
    if (hasErrors) {
      setErrorMessage("Please complete the highlighted questions in this section before continuing.");
      return false;
    }

    setErrorMessage("");
    return true;
  }

  // What went wrong when submitting, in words the applicant can act on. Their answers stay saved.
  function describeSubmitFailureKind(error) {
    const status = error.response?.status || 0;
    if (!error.response) return "network";
    if (status === 413) return "too-large";
    if (status === 429) return "rate-limited";
    if (status === 400 && !error.response?.data?.failureRecorded) return "upload-rejected";
    if (status >= 500) return "server";
    return "other";
  }

  function buildSubmitFailureMessage(error, responseData, draftReference) {
    const saved = "Your answers are saved, so you do not need to fill in the form again.";
    const contact = draftReference
      ? ` If it keeps happening, contact the programme team in your country and give them your saved application reference ${draftReference}.`
      : " If it keeps happening, contact the programme team in your country.";
    // Answers the server refused: name each one, because on the review step the fields are not on screen.
    const refused = [
      ...(Array.isArray(responseData.missingRequiredQuestions) ? responseData.missingRequiredQuestions.map((item) => `${item.questionText || item.questionCode}: not answered`) : []),
      ...(Array.isArray(responseData.invalidQuestions) ? responseData.invalidQuestions.map((item) => item.message || `${item.questionText || item.questionCode}: not valid`) : []),
    ];
    if (refused.length) {
      const lines = refused.slice(0, 5).map((line) => `• ${line.length > 220 ? `${line.slice(0, 217)}…` : line}`);
      if (refused.length > 5) lines.push(`• and ${refused.length - 5} more`);
      const intro = `Your application was not sent because ${refused.length === 1 ? "one answer needs" : `${refused.length} answers need`} correcting. Go back to the step with the highlighted question, correct it, then press Submit again. ${saved}`;
      return [intro, ...lines].join("\n");
    }
    const kind = describeSubmitFailureKind(error);
    if (kind === "network") {
      return `We could not reach our server, so your application was not sent. Check your internet connection and press Submit again. If you attached large photos, try smaller ones. ${saved}${contact}`;
    }
    if (kind === "too-large") {
      return `Your documents are too large to send together. Each document must be under 10 MB, and all of them together under 25 MB. Take a smaller photo or use a PDF, then press Submit again. ${saved}`;
    }
    if (kind === "rate-limited") {
      const minutes = Math.ceil(Number(error.response?.headers?.["retry-after"] || 0) / 60);
      return `${responseData.message || "Too many applications have been sent from this internet connection."}${minutes ? ` You can try again in about ${minutes} minute${minutes === 1 ? "" : "s"}.` : ""}`;
    }
    if (kind === "server") {
      return `Something went wrong on our side and your application was not submitted. Please press Submit again in a few minutes. ${saved}${contact}`;
    }
    return responseData.message || responseData.error || `Your application was not submitted. Please press Submit again. ${saved}${contact}`;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    // A second press (double click, slow connection) while the first is on its way does nothing:
    // it would otherwise come back as "you already have an application" over the real result.
    if (submittingRef.current) return;
    setSubmitResult(null);
    setErrorMessage("");

    const validationErrors = validateAnswers({
      questions: questions.filter((question) => shouldIncludeQuestionInApplicantView(question, answers)),
      answers,
      isQuestionVisible,
    });

    if (Object.keys(validationErrors).length > 0) {
      setFieldErrors(validationErrors);
      setErrorMessage("Please correct the highlighted fields before submitting.");
      scrollToFormErrors();
      return;
    }

    setFieldErrors({});
    submittingRef.current = true;
    setSubmitting(true);
    // Lets a save already on its way finish first, so the submission names the saved draft.
    await waitForPendingSave();
    const draftIds = draftIdsRef.current;

    try {
      const formData = new FormData();

      formData.append("pathway", selectedPathway.id);
      formData.append("registrationMode", selectedPathway.mode);
      formData.append("documentType", documentType);
      if (draftIds.reference) formData.append("draftReference", draftIds.reference);
      if (draftIds.token) formData.append("draftToken", draftIds.token);
      formData.append("responses", JSON.stringify(buildResponsesPayload()));

      for (const file of documents) formData.append("documents", file);

      const response = await axios.post(`${API_BASE_URL}/api/registrations`, formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      const normalizedResult = normalizeSubmissionResult(response.data, selectedPathway, answers.CONTACT_NUMBER);
      startNewDraftGeneration();
      setSubmitResult(normalizedResult);
      setAnswers({});
      setDocuments([]);
      setFieldErrors({});
      clearDraft();
      setServerDraftReference("");
      setServerDraftToken("");
      setPortalDraftLastSavedAt(null);
      setDraftSaveStatus("submitted");
      setDraftSaveMessage("Application submitted. Draft closed.");
      setCurrentStep(0);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (error) {
      console.error(error);
      const responseData = error.response?.data || {};

      if (error.response?.status === 409 && responseData.duplicate) {
        const duplicateResult = normalizeSubmissionResult({ ...responseData, duplicate: true }, selectedPathway, answers.CONTACT_NUMBER);
        startNewDraftGeneration();
        setSubmitResult(duplicateResult);
        setAnswers({});
        setDocuments([]);
        setFieldErrors({});
        clearDraft();
        setServerDraftReference("");
        setServerDraftToken("");
        setPortalDraftLastSavedAt(null);
        setDraftSaveStatus("submitted");
        setDraftSaveMessage("Application submitted. Draft closed.");
        setCurrentStep(0);
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }

      const serverFieldErrors = {};
      if (Array.isArray(responseData.missingRequiredQuestions)) {
        const missingErrors = responseData.missingRequiredQuestions.reduce((accumulator, item) => {
          const question = questions.find((entry) => entry.questionCode === item.questionCode) || item;
          accumulator[item.questionCode] = `${resolveQuestionText(question, answers)} is required.`;
          return accumulator;
        }, {});
        Object.assign(serverFieldErrors, missingErrors);
      }

      if (Array.isArray(responseData.invalidQuestions)) {
        const formatErrors = responseData.invalidQuestions.reduce((accumulator, item) => {
          const question = questions.find((entry) => entry.questionCode === item.questionCode) || item;
          accumulator[item.questionCode] = item.message || `${resolveQuestionText(question, answers)} is not valid.`;
          return accumulator;
        }, {});
        Object.assign(serverFieldErrors, formatErrors);
      }
      // Both kinds are shown together; one used to replace the other.
      if (Object.keys(serverFieldErrors).length) setFieldErrors(serverFieldErrors);

      const status = error.response?.status || 0;
      const kind = describeSubmitFailureKind(error);
      // Failures the server did not record (no connection, too large, too many) are reported, so
      // staff can see the person is stuck at the last step.
      if (!responseData.failureRecorded && draftIds.reference && draftIds.token) {
        axios.post(`${API_BASE_URL}/api/registrations/drafts/submit-failed`, {
          draftReference: draftIds.reference,
          draftToken: draftIds.token,
          kind,
          status,
        }).catch(() => {});
      }
      // Saves wait while submitting: save again so nothing changed meanwhile is lost.
      setSaveRetryTick((tick) => tick + 1);
      setErrorMessage(buildSubmitFailureMessage(error, responseData, draftIds.reference));
      scrollToFormErrors();
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  // Deletes the portal copy too, so the mobile number, email and ID are free for a new application.
  async function discardPortalDraft() {
    await waitForPendingSave();
    const { reference, token } = draftIdsRef.current;
    if (!reference || !token) return true;
    try {
      await axios.post(`${API_BASE_URL}/api/registrations/drafts/discard`, {
        draftReference: reference,
        draftToken: token,
      });
      return true;
    } catch {
      return false;
    }
  }

  async function handleClearDraft() {
    const deleted = await discardPortalDraft();
    startNewDraftGeneration();
    clearDraft();
    // Starting again keeps the course chosen on the country page.
    setAnswers((previous) => ({
      ...(selectedPathway ? { COURSE_APPLIED_FOR: selectedPathway.title } : {}),
      ...(previous.PREFERRED_COURSE ? { PREFERRED_COURSE: previous.PREFERRED_COURSE } : {}),
    }));
    setDocuments([]);
    setDocumentType("DISABILITY_DOCUMENT");
    setServerDraftReference("");
    setServerDraftToken("");
    setPortalDraftLastSavedAt(null);
    setDraftSaveStatus("waiting_for_mobile");
    setDraftSaveMessage(
      deleted
        ? "Your answers were deleted from this browser and from the portal."
        : "Your answers were deleted from this browser. We could not reach the portal to delete the saved copy; it will be deleted automatically if you do not continue it."
    );
    setCurrentStep(0);
    setFieldErrors({});
    setErrorMessage("");
    return deleted;
  }

  // Switching pathway: one application at a time, so the current one is deleted everywhere.
  async function discardForPathwaySwitch() {
    await discardPortalDraft();
    clearAllDeviceDrafts();
  }

  /*
    Leaves the application and removes it from this browser (Exit button, or no activity on a
    shared computer). Returns whether the answers are saved on the portal, so the applicant can
    be told how to continue.
  */
  function exitAndClearDevice() {
    const savedOnPortal = Boolean(serverDraftReference) && draftSaveStatus === "saved";
    clearAllDeviceDrafts();
    startNewDraftGeneration();
    setSelectedPathway(null);
    setQuestions([]);
    setAnswers({});
    setDocuments([]);
    setDocumentType("DISABILITY_DOCUMENT");
    setSubmitResult(null);
    setServerDraftReference("");
    setServerDraftToken("");
    setPortalDraftLastSavedAt(null);
    setDraftSaveStatus("waiting_for_mobile");
    setDraftSaveMessage(WAITING_FOR_CONTACT_MESSAGE);
    setCurrentStep(0);
    setFieldErrors({});
    setErrorMessage("");
    setPathwayMessage("");
    return { savedOnPortal };
  }

  return {
    selectedPathway,
    groupedQuestions,
    answers,
    documents,
    documentType,
    loadingQuestions,
    submitting,
    submitResult,
    errorMessage,
    fieldErrors,
    pathwayMessage,
    formProgress,
    draftLastSavedAt: portalDraftLastSavedAt || draftLastSavedAt,
    localDraftLastSavedAt: draftLastSavedAt,
    portalDraftLastSavedAt,
    draftReference: serverDraftReference,
    resumeSavedDraft,
    draftSaveStatus,
    draftSaveMessage,
    currentStep,
    handlePathwaySelect,
    handleBackToPathways,
    handleAnswerChange,
    handleMultiSelectChange,
    handleSubmit,
    handleValidateQuestions,
    handleClearDraft,
    discardForPathwaySwitch,
    exitAndClearDevice,
    handleCurrentStepChange: setCurrentStep,
    setDocuments,
    setDocumentType,
  };
}
