import AccessibleDateOfBirthPicker from "./AccessibleDateOfBirthPicker";

const COUNTRY_DIAL_CODES = {
  Kenya: "+254",
  Nigeria: "+234",
  Ghana: "+233",
  Zambia: "+260",
};

const MIN_ELIGIBLE_AGE = 18;
const MAX_ELIGIBLE_AGE = 33;

function getInputMode(question) {
  if (question.responseType === "NUMBER") return "numeric";
  if (question.responseType === "PHONE") return "numeric";
  if (question.responseType === "EMAIL") return "email";
  return undefined;
}

function getAutocomplete(question) {
  const text = `${question.questionCode || ""} ${question.questionText || ""}`.toLowerCase();

  // Someone else's number: the browser must not offer the applicant's own phone.
  if (question.questionCode === "ALTERNATIVE_CONTACT_NUMBER") return "off";
  if (question.responseType === "EMAIL" || text.includes("email")) return "email";
  if (question.responseType === "PHONE" || text.includes("phone") || text.includes("mobile")) return "tel";
  if (text.includes("first name") || text.includes("given name")) return "given-name";
  if (text.includes("last name") || text.includes("surname") || text.includes("family name")) return "family-name";
  if (text.includes("name")) return "name";
  if (text.includes("county") || text.includes("location") || text.includes("address")) return "address-level2";

  return undefined;
}

function isPersonNameQuestion(question) {
  return question.validationType === "PERSON_NAME" ||
    ["FIRST_NAME", "LAST_NAME", "NEXT_OF_KIN_NAME"].includes(question.questionCode);
}

function sanitizePhoneValue(value) {
  return String(value || "").replace(/\D/g, "");
}

function sanitizeAnswerValue(question, value) {
  if (question.responseType === "PHONE" || question.validationType === "PHONE_DIGITS") {
    return sanitizePhoneValue(value);
  }

  if (!isPersonNameQuestion(question)) return value;

  // Keep letters from all languages and normal name punctuation, but remove numbers.
  return String(value || "").replace(/[^\p{L}\p{M}\s'.-]/gu, "");
}

function getSafeValue(value) {
  if (value === true) return "Yes";
  if (value === false) return "No";
  return value ?? "";
}

function countWords(value) {
  return String(value || "").trim().split(/\s+/).filter(Boolean).length;
}

function getCountryDialCode(answers) {
  return COUNTRY_DIAL_CODES[answers?.COUNTRY] || "";
}

// The name shown for an option in the applicant's country (the stored answer does not change).
function getOptionLabel(question, option, answers) {
  return question.metadata?.optionLabelsByCountry?.[answers?.COUNTRY]?.[option] || option;
}

// Long answers cannot wrap inside a dropdown (phones cut them off), so they are shown as a list.
const LONG_OPTION_LENGTH = 60;

// "Idea stage: I have identified..." -> the part before the colon is shown in bold.
function renderOptionText(text) {
  const split = text.indexOf(": ");
  if (split > 0 && split <= 45) {
    return <><strong>{text.slice(0, split)}:</strong> {text.slice(split + 2)}</>;
  }
  return text;
}

function getQuestionOptions(question, answers) {
  const metadata = question.metadata || {};
  const country = answers?.COUNTRY;

  // List only the education levels that qualify for this pathway in the applicant's country, plus
  // "Other" for qualifications the programme team checks by hand. A saved answer always stays listed.
  const educationRules = question.questionCode === "EDUCATION_LEVEL" && metadata.eligibilityByCountry
    ? metadata.eligibilityByCountry[country] || metadata.eligibilityByCountry.default
    : null;
  if (educationRules?.education && Array.isArray(question.options)) {
    return question.options.filter((option) =>
      educationRules.education.includes(option) || option === "Other" || option === answers?.EDUCATION_LEVEL
    );
  }

  if (metadata.optionsByCountry && country) {
    const countryOptions = metadata.optionsByCountry[country];
    if (Array.isArray(countryOptions)) return countryOptions;
  }

  if (metadata.optionsByCountryAndParent && country) {
    const countryConfig = metadata.optionsByCountryAndParent[country];
    const parentQuestionCode = countryConfig?.parentQuestionCode;
    const parentAnswer = parentQuestionCode ? answers?.[parentQuestionCode] : null;
    const parentOptions = countryConfig?.optionsByParent?.[parentAnswer];

    if (Array.isArray(parentOptions)) return parentOptions;
    return [];
  }

  if (metadata.optionsByParent) {
    const parentQuestionCode = metadata.parentQuestionCode;
    const parentAnswer = parentQuestionCode ? answers?.[parentQuestionCode] : null;
    const parentOptions = metadata.optionsByParent[parentAnswer];

    if (Array.isArray(parentOptions)) return parentOptions;
    return [];
  }

  return Array.isArray(question.options) ? question.options : [];
}

function getSelectPlaceholder(question, options, answers) {
  if (options.length > 0) return "Select one option";

  const metadata = question.metadata || {};

  const country = answers?.COUNTRY;

  if (country && metadata.emptyOptionLabelByCountry?.[country]) {
    return metadata.emptyOptionLabelByCountry[country];
  }

  if (metadata.emptyOptionLabel) return metadata.emptyOptionLabel;
  if (metadata.optionsByCountry && !country) return "Select country first";
  if (metadata.optionsByParent || metadata.optionsByCountryAndParent) return "Select the previous option first";

  return "Select one option";
}

function getEstimatedAgeFromYear(value) {
  const year = Number(value);

  if (!Number.isInteger(year)) return null;

  return new Date().getFullYear() - year;
}

function renderYearOfBirthNote(question, safeValue) {
  if (question.questionCode !== "YEAR_OF_BIRTH") return null;

  const age = getEstimatedAgeFromYear(safeValue);

  if (age === null) return null;

  const isOutsideEligibleRange = age < MIN_ELIGIBLE_AGE || age > MAX_ELIGIBLE_AGE;

  return (
    <p className={`ss-derived-age-note ${isOutsideEligibleRange ? "warning" : ""}`} aria-live="polite">
      Estimated age: <strong>{age}</strong> years. {isOutsideEligibleRange ? `Applicants must be ${MIN_ELIGIBLE_AGE} to ${MAX_ELIGIBLE_AGE} years old at the time of application for this pathway.` : ""}
    </p>
  );
}

function QuestionField({
  question,
  value,
  answers,
  error,
  labelId,
  helpId,
  errorId,
  onAnswerChange,
  onMultiSelectChange,
}) {
  const safeValue = getSafeValue(value);
  const invalidClass = error ? "is-invalid" : "";
  const describedBy = [helpId, error ? errorId : null].filter(Boolean).join(" ") || undefined;

  const commonInputProps = {
    id: question.questionCode,
    "aria-labelledby": labelId,
    "aria-invalid": error ? "true" : "false",
    "aria-required": question.required ? "true" : "false",
    "aria-describedby": describedBy,
  };

  // Disabled until the voice feature has passed cross-browser and accessibility testing.
  const voiceButton = null;

  if (question.responseType === "LONG_TEXT") {
    const maxWords = Number(question.metadata?.maxWords);
    const wordCount = countWords(safeValue);
    const hasWordLimit = Number.isFinite(maxWords) && maxWords > 0;

    return (
      <>
        <textarea
          {...commonInputProps}
          className={`form-control ${invalidClass}`}
          value={safeValue}
          onChange={(event) => onAnswerChange(question, event.target.value)}
          placeholder="Type your response here"
          rows={5}
          autoComplete={getAutocomplete(question)}
        />
        {hasWordLimit && (
          <p
            className={`ss-question-help mb-0 mt-2 ${wordCount > maxWords ? "text-danger" : ""}`}
            aria-live="polite"
          >
            {wordCount} of {maxWords} words
          </p>
        )}
        {voiceButton}
      </>
    );
  }

  if (question.responseType === "NUMBER") {
    return (
      <>
        <input
          {...commonInputProps}
          className={`form-control ${invalidClass}`}
          type="number"
          min={question.metadata?.min ?? 0}
          max={question.metadata?.max}
          step={question.metadata?.integer ? 1 : "any"}
          inputMode={getInputMode(question)}
          value={safeValue}
          onChange={(event) => onAnswerChange(question, event.target.value)}
          placeholder="Enter number"
          autoComplete={getAutocomplete(question)}
        />
        {voiceButton}
      </>
    );
  }

  if (question.responseType === "DATE") {
    const isDateOfBirth = question.questionCode === "DATE_OF_BIRTH";

    if (isDateOfBirth) {
      return (
        <AccessibleDateOfBirthPicker
          id={question.questionCode}
          value={safeValue}
          error={error}
          labelId={labelId}
          helpId={helpId}
          errorId={errorId}
          required={question.required}
          onChange={(nextValue) => onAnswerChange(question, nextValue)}
        />
      );
    }

    return (
      <input
        {...commonInputProps}
        className={`form-control ${invalidClass}`}
        type="date"
        value={safeValue}
        onChange={(event) => onAnswerChange(question, event.target.value)}
      />
    );
  }

  if (question.responseType === "EMAIL") {
    return (
      <>
        <input
          {...commonInputProps}
          className={`form-control ${invalidClass}`}
          type="email"
          inputMode={getInputMode(question)}
          value={safeValue}
          onChange={(event) => onAnswerChange(question, event.target.value)}
          placeholder="name@example.com"
          autoComplete={getAutocomplete(question)}
        />
        {voiceButton}
      </>
    );
  }

  if (question.responseType === "PHONE") {
    const dialCode = getCountryDialCode(answers);

    return (
      <>
        <div className="input-group ss-phone-input-group">
          {dialCode && (
            <span className="input-group-text ss-phone-prefix" aria-label={`Country code ${dialCode}`}>
              {dialCode}
            </span>
          )}
          <input
            {...commonInputProps}
            className={`form-control ${invalidClass}`}
            type="tel"
            inputMode={getInputMode(question)}
            pattern="[0-9]*"
            value={safeValue}
            onChange={(event) => onAnswerChange(question, sanitizePhoneValue(event.target.value))}
            placeholder={dialCode ? "712345678" : "Enter numbers only"}
            autoComplete={getAutocomplete(question)}
          />
        </div>
        {voiceButton}
      </>
    );
  }

  if (question.responseType === "BOOLEAN") {
    return (
      <div
        className={`ss-option-grid ${error ? "has-error" : ""}`}
        role="radiogroup"
        aria-labelledby={labelId}
        aria-describedby={describedBy}
        aria-invalid={error ? "true" : "false"}
        aria-required={question.required ? "true" : "false"}
      >
        {(question.options || ["Yes", "No"]).map((option, index) => {
          const optionId = `${question.questionCode}-${index}`;

          return (
            <label
              key={option}
              htmlFor={optionId}
              className={`ss-option-pill ${safeValue === option ? "selected" : ""}`}
            >
              <input
                id={optionId}
                type="radio"
                name={question.questionCode}
                value={option}
                checked={safeValue === option}
                onChange={(event) => onAnswerChange(question, event.target.value)}
              />
              {option}
            </label>
          );
        })}
      </div>
    );
  }

  if (question.responseType === "SINGLE_SELECT") {
    const options = getQuestionOptions(question, answers);

    if (options.some((option) => String(option).length > LONG_OPTION_LENGTH)) {
      return (
        <div
          className={`ss-checkbox-list ss-radio-list ${error ? "has-error" : ""}`}
          role="radiogroup"
          aria-labelledby={labelId}
          aria-describedby={describedBy}
          aria-invalid={error ? "true" : "false"}
          aria-required={question.required ? "true" : "false"}
        >
          {options.map((option, index) => {
            const optionId = `${question.questionCode}-${index}`;
            return (
              <label key={option} htmlFor={optionId} className={`ss-checkbox-item ${safeValue === option ? "selected" : ""}`}>
                <input
                  id={optionId}
                  type="radio"
                  name={question.questionCode}
                  value={option}
                  checked={safeValue === option}
                  onChange={(event) => onAnswerChange(question, event.target.value)}
                />
                <span>{renderOptionText(getOptionLabel(question, option, answers))}</span>
              </label>
            );
          })}
        </div>
      );
    }

    return (
      <>
        <select
          {...commonInputProps}
          className={`form-select ${invalidClass}`}
          value={safeValue}
          onChange={(event) => onAnswerChange(question, event.target.value)}
        >
          <option value="">{getSelectPlaceholder(question, options, answers)}</option>
          {options.map((option) => (
            <option key={option} value={option}>
              {getOptionLabel(question, option, answers)}
            </option>
          ))}
        </select>
        {renderYearOfBirthNote(question, safeValue)}
      </>
    );
  }

  if (question.responseType === "MULTI_SELECT") {
    const selectedValues = Array.isArray(value) ? value : [];

    return (
      <div
        className={`ss-checkbox-list ${error ? "has-error" : ""}`}
        role="group"
        aria-labelledby={labelId}
        aria-describedby={describedBy}
        aria-invalid={error ? "true" : "false"}
        aria-required={question.required ? "true" : "false"}
      >
        {(question.options || []).map((option, index) => {
          const optionId = `${question.questionCode}-${index}`;

          return (
            <label key={option} htmlFor={optionId} className="ss-checkbox-item">
              <input
                id={optionId}
                type="checkbox"
                checked={selectedValues.includes(option)}
                onChange={() => onMultiSelectChange(question, option)}
              />
              <span>{option}</span>
            </label>
          );
        })}
      </div>
    );
  }

  return (
    <>
      <input
        {...commonInputProps}
        className={`form-control ${invalidClass}`}
        type="text"
        inputMode={getInputMode(question)}
        value={safeValue}
        onChange={(event) =>
          onAnswerChange(question, sanitizeAnswerValue(question, event.target.value))
        }
        placeholder="Type your response here"
        autoComplete={getAutocomplete(question)}
        pattern={isPersonNameQuestion(question) ? "[A-Za-zÀ-ÖØ-öø-ÿĀ-ž' .-]+" : undefined}
        title={isPersonNameQuestion(question) ? "Use letters only. Numbers are not allowed." : undefined}
      />
      {voiceButton}
    </>
  );
}

export default QuestionField;
