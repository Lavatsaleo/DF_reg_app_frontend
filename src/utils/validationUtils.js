import { resolveQuestionText } from "./questionDisplay";
import { confirmationKey, emailsMatch, getEmailProblem, pendingEmailSuggestion } from "./emailCheck";

// Spaces only count as empty: a required answer of blank spaces is not an answer (the server agrees).
function isEmpty(value) {
  return (
    value === undefined ||
    value === null ||
    (typeof value === "string" && value.trim() === "") ||
    (Array.isArray(value) && value.length === 0)
  );
}

function normalizeQuestionText(question, answers) {
  return resolveQuestionText(question, answers);
}

// Only questions that ask for an address (not, say, "Can we contact you by email?").
function isLikelyEmailQuestion(question) {
  return question.responseType === "EMAIL" ||
    (["TEXT", undefined].includes(question.responseType) && /EMAIL/i.test(question.questionCode || ""));
}

function isLikelyPhoneQuestion(question) {
  const text = `${question.questionCode || ""} ${question.questionText || ""}`.toLowerCase();
  return question.responseType === "PHONE" || text.includes("phone") || text.includes("mobile") || text.includes("telephone");
}

function isPersonNameQuestion(question) {
  return question.validationType === "PERSON_NAME" ||
    ["FIRST_NAME", "MIDDLE_NAME", "LAST_NAME"].includes(question.questionCode);
}

function isValidPersonName(value) {
  return /^(?=.*\p{L})[\p{L}\p{M}\s'.-]+$/u.test(String(value || "").trim());
}

/*
 * What is wrong with an email answer: not a real address, a likely misspelling of a common provider
 * the applicant has not answered yet, or a second entry ("type it again") that does not match.
 */
function getEmailAnswerProblem(question, value, answers) {
  const problem = getEmailProblem(value);
  if (problem) return problem;
  const suggestion = pendingEmailSuggestion(value);
  if (suggestion) return `Check your email address: did you mean ${suggestion}? Choose an answer below the box.`;
  if (question.responseType === "EMAIL") {
    const again = answers[confirmationKey(question.questionCode)];
    if (!String(again || "").trim()) return "Type your email address again in the second box, to check it.";
    if (!emailsMatch(value, again)) return "The two email addresses do not match. Check both boxes.";
  }
  return "";
}

function digitsOnly(value) {
  return String(value || "").replace(/\D/g, "");
}

function isValidCountryPhone(value, country) {
  const digits = digitsOnly(value);
  const rules = {
    Kenya: [/^(?:01|07)\d{8}$/, /^(?:1|7)\d{8}$/, /^254(?:1|7)\d{8}$/],
    Nigeria: [/^(?:070|080|081|090|091)\d{8}$/, /^(?:70|80|81|90|91)\d{8}$/, /^234(?:70|80|81|90|91)\d{8}$/],
    // Zambian mobiles start 09 or 07 (Airtel 097/077, MTN 096/076, Zamtel 095/075).
    Zambia: [/^0[79]\d{8}$/, /^[79]\d{8}$/, /^260[79]\d{8}$/],
    Ghana: [/^(?:02|03|05)\d{8}$/, /^(?:2|3|5)\d{8}$/, /^233(?:2|3|5)\d{8}$/],
  };
  const patterns = rules[country];
  if (!patterns) return /^\d{7,15}$/.test(digits);
  return patterns.some((pattern) => pattern.test(digits));
}

function isValidIdentification(value) {
  const clean = String(value || "").trim();
  return clean.length >= 3 && /^[\p{L}\p{N}\s/_.()+#&-]+$/u.test(clean);
}

function isValidNationalId(value, answers) {
  const clean = String(value || "").trim();
  if (answers.COUNTRY === "Nigeria") return /^\d{11}$/.test(clean);
  if (answers.COUNTRY === "Ghana") return /^GHA-[A-Za-z0-9-]{11}$/.test(clean);
  // Kenya ID, Zambia NRC and passports all have at least 6 digits; this refuses "NONE", "N/A" or "0000".
  if (answers.COUNTRY === "Kenya" || answers.COUNTRY === "Zambia") {
    return isValidIdentification(clean) && clean.replace(/\D/g, "").length >= 6;
  }
  return isValidIdentification(clean);
}

function isValidCardIdentification(value, answers) {
  const clean = String(value || "").trim();
  const country = answers.COUNTRY;
  const idType = String(answers.NATIONAL_ID_TYPE || "");

  if (country === "Ghana" && idType.startsWith("Ghana Card")) {
    return /^GHA-[A-Za-z0-9-]{11}$/.test(clean) && clean.length === 15;
  }

  if (country === "Nigeria" && idType.includes("National Identification Number")) {
    return /^\d{11}$/.test(clean);
  }

  return isValidIdentification(clean);
}

function countWords(value) {
  return String(value || "").trim().split(/\s+/).filter(Boolean).length;
}

// Open-text answers with a word range (metadata.minWords / maxWords). The server checks the same.
export function getWordCountProblem(question, value) {
  const text = String(value ?? "").trim();
  if (!text) return "";
  const words = countWords(text);
  const minWords = Number(question.metadata?.minWords) || 0;
  const maxWords = Number(question.metadata?.maxWords) || 0;
  if (minWords && words < minWords) {
    return `Write at least ${minWords} words. You have written ${words}, so add ${minWords - words} more.`;
  }
  if (maxWords && words > maxWords) {
    return `Write no more than ${maxWords} words. You have written ${words}, so remove ${words - maxWords}.`;
  }
  return "";
}

function validateExclusiveOptions(question, value, errors) {
  const exclusiveOptions = question.metadata?.exclusiveOptions;
  if (!Array.isArray(value) || !Array.isArray(exclusiveOptions) || value.length <= 1) return;

  const selectedExclusive = value.find((item) => exclusiveOptions.includes(item));
  if (selectedExclusive) {
    errors[question.questionCode] = `${selectedExclusive} cannot be selected together with another option.`;
  }
}

export function validateAnswers({ questions, answers, isQuestionVisible }) {
  const errors = {};
  const visibleQuestions = questions.filter((question) => isQuestionVisible(question, answers));

  for (const question of visibleQuestions) {
    const value = answers[question.questionCode];
    const label = normalizeQuestionText(question, answers);

    if (question.required && isEmpty(value)) {
      errors[question.questionCode] = `${label} is required.`;
      continue;
    }

    if (isEmpty(value)) continue;

    validateExclusiveOptions(question, value, errors);
    if (errors[question.questionCode]) continue;

    if (isPersonNameQuestion(question) && !isValidPersonName(value)) {
      errors[question.questionCode] = "Use letters only. Numbers are not allowed in a name.";
      continue;
    }

    if (question.validationType === "IDENTIFICATION" && !isValidIdentification(value)) {
      errors[question.questionCode] = "Enter a valid identification number using letters, numbers or the punctuation used on the identification document.";
      continue;
    }

    if (question.validationType === "NATIONAL_ID" && !isValidNationalId(value, answers)) {
      errors[question.questionCode] = {
        Nigeria: "Your NIN must be exactly 11 digits, numbers only.",
        Ghana: "Your Ghana Card number must be 15 characters and begin with GHA-.",
        Kenya: "Enter your ID or passport number exactly as printed. It must include at least 6 digits.",
        Zambia: "Enter your ID or passport number exactly as printed. It must include at least 6 digits.",
      }[answers.COUNTRY] || "Enter a valid identification number using letters, numbers or the punctuation used on the identification document.";
      continue;
    }

    if (question.validationType === "CARD_IDENTIFICATION" && !isValidCardIdentification(value, answers)) {
      errors[question.questionCode] = "Enter the identification number in the format stated for the selected country and identification type.";
      continue;
    }

    if (isLikelyEmailQuestion(question)) {
      const emailProblem = getEmailAnswerProblem(question, value, answers);
      if (emailProblem) {
        errors[question.questionCode] = emailProblem;
        continue;
      }
    }

    if (isLikelyPhoneQuestion(question) && !isValidCountryPhone(value, answers.COUNTRY)) {
      errors[question.questionCode] =
        `Enter a phone number in the format stated for ${answers.COUNTRY || "the selected country"}.`;
      continue;
    }

    if (question.responseType === "DATE") {
      const dateValue = new Date(value);
      if (Number.isNaN(dateValue.getTime())) {
        errors[question.questionCode] = "Enter a valid date.";
        continue;
      }

      if (question.questionCode === "DATE_OF_BIRTH" && dateValue > new Date()) {
        errors[question.questionCode] = "Date of birth cannot be in the future.";
        continue;
      }
    }

    const wordProblem = getWordCountProblem(question, value);
    if (wordProblem) errors[question.questionCode] = wordProblem;
  }

  return errors;
}

export function calculateFormProgress({ groupedQuestions, answers }) {
  const visibleQuestions = Object.values(groupedQuestions).flat();
  const requiredQuestions = visibleQuestions.filter((question) => question.required);

  const completedRequired = requiredQuestions.filter((question) => {
    const value = answers[question.questionCode];
    return !isEmpty(value);
  }).length;

  const totalRequired = requiredQuestions.length;
  const percentage = totalRequired === 0 ? 100 : Math.round((completedRequired / totalRequired) * 100);

  return {
    visibleQuestions: visibleQuestions.length,
    totalRequired,
    completedRequired,
    percentage,
  };
}
