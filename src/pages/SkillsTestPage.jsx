import NextSteps from "../components/NextSteps";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import { API_BASE_URL } from "../config/api";

function formatDate(value) {
  if (!value) return "Not available";

  try {
    return new Intl.DateTimeFormat(undefined, {
      year: "numeric",
      month: "short",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(value));
  } catch {
    return "Not available";
  }
}

function formatInvitationStatus(status) {
  const value = String(status || "").replace(/_/g, " ").toLowerCase();
  return value ? value.charAt(0).toUpperCase() + value.slice(1) : "Not available";
}

function cleanToken(value) {
  return String(value || "").trim();
}

function ResultPanel({ attempt, applicant, onCheckStatus }) {
  const headingRef = useRef(null);

  // The result replaces the questions; move focus so screen readers announce it.
  useEffect(() => {
    headingRef.current?.focus();
  }, [attempt?.id]);

  if (!attempt) return null;

  const passedLabel = attempt.passed
    ? "Reached the pass mark"
    : "Below the pass mark";

  return (
    <section className="ss-skills-result-card" aria-labelledby="skills-result-title">
      <span className="ss-small-label dark">Basic IT skills test submitted</span>
      <h2 id="skills-result-title" tabIndex="-1" ref={headingRef}>Your test result has been saved</h2>
      <p>
        {attempt.timedOut
          ? "Your 45 minutes ran out, so your test was submitted with the answers you had given. Questions you did not answer score 0. "
          : ""}
        The selection committee will review this result together with your application.
      </p>

      <div className="ss-skills-score-card" aria-label={`Score ${attempt.score} out of ${attempt.maxScore}`}>
        <span>Score</span>
        <strong>{attempt.score}/{attempt.maxScore}</strong>
        <small>{attempt.percentage}% · {passedLabel}</small>
      </div>

      <div className="ss-status-summary-grid mt-4" role="list">
        <div role="listitem">
          <span>Application reference</span>
          <strong>{applicant?.applicationReference || "Not available"}</strong>
        </div>
        <div role="listitem">
          <span>Unique participant ID</span>
          <strong>{applicant?.participantCode || "Not available"}</strong>
        </div>
        <div role="listitem">
          <span>Submitted</span>
          <strong>{formatDate(attempt.submittedAt)}</strong>
        </div>
        <div role="listitem">
          <span>Pass mark</span>
          <strong>
            {attempt.passMark != null ? `${attempt.passMark}/${attempt.maxScore}` : `${attempt.passingPercentage}%`}
          </strong>
        </div>
      </div>

      <div className="ss-confirmation-actions mt-4">
        <button type="button" className="btn ss-btn-primary" onClick={onCheckStatus}>
          <i className="bi bi-search" aria-hidden="true" /> Check application status
        </button>
      </div>
      <NextSteps done="skills-test" pathway={applicant?.pathway} />
    </section>
  );
}

// What the person is told when they come back after their device lost contact during the test.
function describeInterruption({ awaySeconds = 0, notCountedSeconds = 0, paused = true } = {}) {
  const away = describeMinutes(awaySeconds);
  const notCounted = describeMinutes(notCountedSeconds);
  const stopped = notCountedSeconds + 120 >= awaySeconds
    ? "so we stopped your timer while you were away"
    : `so we stopped your timer for ${notCounted} of that time (the most we can allow)`;
  return `We lost contact with your device for about ${away}, ${stopped}. Your answers are saved.${paused ? " Press Continue when you are ready." : ""}`;
}

function formatClock(totalSeconds) {
  const seconds = Math.max(0, Math.ceil(totalSeconds));
  const minutes = Math.floor(seconds / 60);
  return `${String(minutes).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}

function describeMinutes(totalSeconds) {
  const minutes = Math.max(0, Math.ceil(totalSeconds / 60));
  return `${minutes} ${minutes === 1 ? "minute" : "minutes"}`;
}

// Spoken once each, so screen reader users know how much time is left without a constant countdown.
const TIME_WARNINGS = [10 * 60, 5 * 60, 60];

function SkillsTestQuestion({ question, value, onChange, headingRef }) {
  return (
    <fieldset className="ss-skills-question">
      <legend ref={headingRef} tabIndex="-1">
        <span>Question {question.questionNumber}</span>
        {question.questionText}
      </legend>
      <div className="ss-skills-option-list">
        {question.options.map((option) => {
          const optionId = `${question.questionCode}-${option.value}`;
          return (
            <label key={option.value} className="ss-skills-option" htmlFor={optionId}>
              <input
                id={optionId}
                type="radio"
                name={question.questionCode}
                value={option.value}
                checked={value === option.value}
                onChange={() => onChange(question.questionCode, option.value)}
              />
              <span>{option.label}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

function TimerBar({ remainingSeconds, currentPart, partCount, questionNumber, totalQuestions }) {
  const low = remainingSeconds <= 5 * 60;
  return (
    <div className={`ss-skills-timer ${low ? "is-low" : ""}`}>
      <div>
        <span>Time left</span>
        {/* role="timer" is not announced on every tick; spoken warnings come from a separate live region. */}
        <strong role="timer" aria-label={`Time left: ${describeMinutes(remainingSeconds)}`}>
          {formatClock(remainingSeconds)}
        </strong>
      </div>
      <div>
        <span>Part</span>
        <strong>{currentPart} of {partCount}</strong>
      </div>
      {questionNumber ? (
        <div>
          <span>Question</span>
          <strong>{questionNumber} of {totalQuestions}</strong>
        </div>
      ) : null}
    </div>
  );
}

function SkillsTestPage({ initialToken = "", onBackHome, onCheckStatus }) {
  const [token, setToken] = useState(initialToken);
  const [applicant, setApplicant] = useState(null);
  const [invitation, setInvitation] = useState(null);
  const [test, setTest] = useState(null);
  const [testSession, setTestSession] = useState(null);
  const [attempt, setAttempt] = useState(null);
  const [answers, setAnswers] = useState({});
  const [currentIndex, setCurrentIndex] = useState(0);
  const [showPartBreak, setShowPartBreak] = useState(false);
  const [message, setMessage] = useState("");
  const [questionError, setQuestionError] = useState("");
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [remainingSeconds, setRemainingSeconds] = useState(null);
  const [timeAnnouncement, setTimeAnnouncement] = useState("");
  const [canRequestNewLink, setCanRequestNewLink] = useState(false);

  const deadlineRef = useRef(null);
  const warnedRef = useRef(new Set());
  const pendingAnswersRef = useRef({});
  const saveChainRef = useRef(Promise.resolve());
  const timeUpRef = useRef(false);
  const questionHeadingRef = useRef(null);
  const partHeadingRef = useRef(null);

  const hasInvitationToken = Boolean(cleanToken(token));
  const tokenPath = cleanToken(token) ? `${API_BASE_URL}/api/basic-skills-test/invite/${encodeURIComponent(cleanToken(token))}` : null;

  const questions = useMemo(
    () => [...(testSession?.questions || [])].sort((a, b) => a.questionNumber - b.questionNumber),
    [testSession]
  );
  const running = testSession?.state === "RUNNING" && !attempt;
  const currentQuestion = questions[currentIndex] || null;
  const totalQuestions = test?.totalQuestions || 0;
  // While the timer runs, every answered question is in a part already shown, so this is the full count.
  const answeredCount = Object.values(answers).filter(Boolean).length;
  const progressPercent = totalQuestions > 0 ? Math.round((answeredCount / totalQuestions) * 100) : 0;

  // Applies a server reply: the result if the test is over, otherwise the timer and the questions shown so far.
  const applyResponse = useCallback((data = {}) => {
    if (data.applicant) setApplicant(data.applicant);
    if (data.interruption) setMessage(describeInterruption(data.interruption));
    if (data.invitation) setInvitation(data.invitation);
    if (data.test) setTest(data.test);

    if (data.alreadySubmitted) {
      setAttempt(data.attempt || null);
      setTestSession(null);
      deadlineRef.current = null;
      setRemainingSeconds(null);
      if (data.message) setMessage(data.message);
      return null;
    }

    const nextSession = data.session || null;
    setTestSession(nextSession);
    if (nextSession) {
      // Answers still on their way to the server win over the copy the server just sent.
      setAnswers({ ...(nextSession.answers || {}), ...pendingAnswersRef.current });
      deadlineRef.current = nextSession.state === "RUNNING" ? Date.now() + nextSession.remainingSeconds * 1000 : null;
      setRemainingSeconds(nextSession.remainingSeconds);
    }
    return nextSession;
  }, []);

  // Where to carry on: the first unanswered question shown, or the end-of-part screen if the part is done.
  function placeAtFirstUnanswered(nextSession) {
    const list = [...(nextSession?.questions || [])].sort((a, b) => a.questionNumber - b.questionNumber);
    const saved = { ...(nextSession?.answers || {}), ...pendingAnswersRef.current };
    const firstOpen = list.findIndex((question) => !saved[question.questionCode]);
    if (firstOpen === -1) {
      setCurrentIndex(Math.max(0, list.length - 1));
      setShowPartBreak(Boolean(list.length) && !nextSession.allAnswered);
    } else {
      setCurrentIndex(firstOpen);
      setShowPartBreak(false);
    }
  }

  async function loadTest(tokenToLoad) {
    const clean = cleanToken(tokenToLoad);
    setMessage("");
    setCanRequestNewLink(false);
    setAttempt(null);
    setTestSession(null);
    setAnswers({});
    pendingAnswersRef.current = {};

    if (!clean) {
      setMessage("Please open the Basic IT Skills Test using the secure invitation link sent to your email address. If you cannot find the email, check your spam or junk folder or contact the programme team.");
      return;
    }

    try {
      setLoading(true);
      const response = await axios.get(`${API_BASE_URL}/api/basic-skills-test/invite/${encodeURIComponent(clean)}/questions`);
      const nextSession = applyResponse(response.data);
      if (nextSession?.state === "RUNNING") placeAtFirstUnanswered(nextSession);
      if (response.data?.alreadySubmitted && !response.data?.message) {
        setMessage("A Basic IT skills test has already been submitted for this application.");
      }
    } catch (error) {
      setMessage(error.response?.data?.message || "Unable to load the Basic IT skills test. Please check the invitation link and try again.");
      setCanRequestNewLink(Boolean(error.response?.data?.canRequestNewLink));
    } finally {
      setLoading(false);
    }
  }

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    const cleanInitialToken = cleanToken(initialToken);
    setToken(cleanInitialToken);
    loadTest(cleanInitialToken);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialToken]);
  /* eslint-enable react-hooks/set-state-in-effect */

  async function callSession(method, path, body) {
    const response = await axios({ method, url: `${tokenPath}/${path}`, data: body });
    return applyResponse(response.data);
  }

  // While the timer runs the page checks in, so the server can stop the timer if the phone goes quiet.
  // Failures are ignored: the next check-in, answer or Continue tries again.
  const checkIn = useCallback(async () => {
    if (!tokenPath) return;
    try {
      const response = await axios.post(`${tokenPath}/heartbeat`, {});
      applyResponse(response.data);
    } catch (error) {
      const data = error.response?.data;
      if (data?.session) applyResponse({ session: data.session });
    }
  }, [applyResponse, tokenPath]);

  const submitTest = useCallback(async ({ auto = false } = {}) => {
    if (!tokenPath) return;
    try {
      setBusy(true);
      setMessage(auto ? "Your time is up. Submitting your answers…" : "");
      await saveChainRef.current;
      const response = await axios.post(`${tokenPath}/submit`, {});
      applyResponse(response.data);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (error) {
      const data = error.response?.data;
      if (data?.session) applyResponse({ session: data.session });
      // The countdown on this device reached zero but the server's timer did not (it stopped while
      // contact was lost): carry on with the time the server gives.
      if (auto && data?.session) {
        setMessage("");
        setTimeAnnouncement("");
      } else {
        setMessage(data?.message || "Unable to submit the Basic IT skills test. Please check your connection and try again.");
      }
      timeUpRef.current = false;
    } finally {
      setBusy(false);
    }
  }, [applyResponse, tokenPath]);

  // The countdown shown on screen. The server keeps the real time; this follows its deadline.
  useEffect(() => {
    if (!running) return undefined;
    const tick = () => {
      if (!deadlineRef.current) return;
      const left = Math.max(0, (deadlineRef.current - Date.now()) / 1000);
      setRemainingSeconds(left);
      const warning = TIME_WARNINGS.find((limit) => left <= limit && !warnedRef.current.has(limit));
      if (warning && left > 0) {
        TIME_WARNINGS.filter((limit) => limit >= warning).forEach((limit) => warnedRef.current.add(limit));
        setTimeAnnouncement(`${describeMinutes(left)} left.`);
      }
      if (left <= 0 && !timeUpRef.current) {
        timeUpRef.current = true;
        setTimeAnnouncement("Your time is up. Your answers are being submitted.");
        submitTest({ auto: true });
      }
    };
    tick();
    const interval = window.setInterval(tick, 1000);
    return () => window.clearInterval(interval);
  }, [running, submitTest]);

  // Check in every heartbeatSeconds while the timer runs, and at once when the page is shown again or
  // the connection comes back (the phone may have been off: the server may have paused the test).
  const heartbeatSeconds = testSession?.heartbeatSeconds || 30;
  useEffect(() => {
    if (!running) return undefined;
    const interval = window.setInterval(checkIn, heartbeatSeconds * 1000);
    const onVisible = () => { if (document.visibilityState === "visible") checkIn(); };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", checkIn);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", checkIn);
    };
  }, [running, checkIn, heartbeatSeconds]);

  // Leaving the page does not stop the timer at once, so warn before closing it mid-test.
  useEffect(() => {
    if (!running) return undefined;
    const warn = (event) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [running]);

  // Move focus to the new question, or to the end-of-part screen, so screen readers announce it.
  useEffect(() => {
    if (!running) return;
    if (showPartBreak) partHeadingRef.current?.focus();
    else questionHeadingRef.current?.focus();
  }, [currentIndex, showPartBreak, running]);

  // Answers are saved one at a time, in order. One that fails stays pending and is sent again with the next.
  function queueSave() {
    saveChainRef.current = saveChainRef.current.then(async () => {
      const pending = Object.entries(pendingAnswersRef.current);
      for (const [questionCode, answer] of pending) {
        try {
          const response = await axios.put(`${tokenPath}/answers`, { questionCode, answer });
          if (pendingAnswersRef.current[questionCode] === answer) delete pendingAnswersRef.current[questionCode];
          applyResponse(response.data);
          setQuestionError("");
        } catch (error) {
          const data = error.response?.data;
          if (data?.session) {
            delete pendingAnswersRef.current[questionCode];
            applyResponse({ session: data.session });
          }
          setQuestionError(data?.message || "Your answer could not be saved. Please check your internet connection; it will be sent again when you continue.");
          return;
        }
      }
    });
    return saveChainRef.current;
  }

  function handleAnswerChange(questionCode, answer) {
    pendingAnswersRef.current = { ...pendingAnswersRef.current, [questionCode]: answer };
    setAnswers((previous) => ({ ...previous, [questionCode]: answer }));
    setQuestionError("");
    queueSave();
  }

  async function goNext() {
    if (!currentQuestion) return;
    if (!answers[currentQuestion.questionCode]) {
      setQuestionError("Choose an answer to continue.");
      return;
    }
    setBusy(true);
    await queueSave();
    setBusy(false);
    if (Object.keys(pendingAnswersRef.current).length) return;

    const nextQuestion = questions[currentIndex + 1];
    // The next question is in another part (or not released yet): this part is finished.
    if (!nextQuestion || nextQuestion.category !== currentQuestion.category) {
      setShowPartBreak(true);
      return;
    }
    setCurrentIndex(currentIndex + 1);
  }

  function goPrevious() {
    setQuestionError("");
    if (showPartBreak) {
      setShowPartBreak(false);
      return;
    }
    if (currentIndex > 0) setCurrentIndex(currentIndex - 1);
  }

  function continueToNextPart() {
    const firstOpen = questions.findIndex((question) => !answers[question.questionCode]);
    if (firstOpen !== -1) {
      setCurrentIndex(firstOpen);
      setShowPartBreak(false);
    }
  }

  async function startOrContinue() {
    try {
      setBusy(true);
      setMessage("");
      timeUpRef.current = false;
      const nextSession = await callSession("post", "start");
      if (nextSession?.state === "RUNNING") placeAtFirstUnanswered(nextSession);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (error) {
      setMessage(error.response?.data?.message || "The test could not be started. Please check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function takeBreak() {
    try {
      setBusy(true);
      await queueSave();
      await callSession("post", "pause");
      setShowPartBreak(false);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (error) {
      const data = error.response?.data;
      if (data?.session) applyResponse({ session: data.session });
      setMessage(data?.message || "The break could not be started. Please check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  // Enter on an answer selects it and moves on; it never submits the test.
  function handleQuestionKeyDown(event) {
    if (event.key !== "Enter" || event.isComposing) return;
    const target = event.target;
    if (!(target instanceof HTMLInputElement) || target.type !== "radio") return;
    event.preventDefault();
    target.click();
    goNext();
  }

  const partCount = test?.partCount || testSession?.categories?.length || 0;
  const currentPartNumber = currentQuestion
    ? (testSession?.categories || []).find((category) => category.category === currentQuestion.category)?.number
    : testSession?.currentPart;
  const finishedPart = (testSession?.categories || []).find((category) => category.number === currentPartNumber);
  const isLastQuestionOverall = Boolean(currentQuestion) && currentQuestion.questionNumber === totalQuestions;
  const timeLimitMinutes = Math.round((test?.timeLimitSeconds || 2700) / 60);
  const expiresText = invitation?.expiresAt ? formatDate(invitation.expiresAt) : null;

  return (
    <main id="main-content" tabIndex="-1" className="ss-skills-page">
      <p className="visually-hidden" aria-live="assertive" role="status">{timeAnnouncement}</p>

      <section className="ss-skills-hero" aria-labelledby="skills-page-title">
        <div className="container">
          <div className="row align-items-center g-4">
            <div className="col-12 col-lg-8">
              <a
                href="/"
                className="df-back-link d-flex align-items-center gap-2 mb-4"
                onClick={(event) => {
                  event.preventDefault();
                  onBackHome();
                }}
              >
                <i className="bi bi-arrow-left" aria-hidden="true" /> Back to home
              </a>
              <span className="ss-small-label light">Basic IT skills test</span>
              <h1 id="skills-page-title">Complete your basic IT skills test</h1>
              <p>
                Answer 25 multiple-choice questions about everyday computer, internet and online learning tasks, in 6 short parts. You have 45 minutes in total, and you can take a break between parts. Your result is added to your application for the selection committee.
              </p>
            </div>
            <div className="col-12 col-lg-4">
              <div className="ss-selected-card">
                <span>About the test</span>
                <strong>25 questions · 45 minutes</strong>
                <small>Breaks allowed between parts · submit once</small>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="container py-5">
        <div className="row g-4 align-items-start">
          <div className="col-12 col-xl-8">
            {loading && (
              <div className="alert ss-alert-info" role="status" aria-live="polite">
                <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />
                Verifying your secure test invitation...
              </div>
            )}

            {message && (
              <div className="alert ss-alert-info" role="status" aria-live="polite">
                <i className="bi bi-info-circle" aria-hidden="true" /> {message}
                {canRequestNewLink && onCheckStatus && (
                  <div className="mt-3">
                    <button type="button" className="btn ss-btn-primary" onClick={onCheckStatus}>
                      <i className="bi bi-envelope-arrow-up" aria-hidden="true" /> Go to the application status page
                    </button>
                  </div>
                )}
              </div>
            )}

            {attempt ? (
              <ResultPanel attempt={attempt} applicant={applicant} onCheckStatus={onCheckStatus} />
            ) : testSession?.state === "NOT_STARTED" ? (
              <section className="ss-skills-card" aria-labelledby="start-title">
                <span className="ss-small-label dark">Before you start</span>
                <h2 id="start-title">Read this, then press Start</h2>
                <ul className="ss-skills-rules">
                  <li>There are <strong>{totalQuestions} questions</strong> in <strong>{partCount} parts</strong>. You see one question at a time.</li>
                  <li>You have <strong>{timeLimitMinutes} minutes</strong> in total. The timer starts when you press Start.</li>
                  <li>After each part you can <strong>take a break</strong>. The timer stops during the break and continues when you come back.</li>
                  <li>Closing this page does <strong>not</strong> stop the timer straight away. Take a break between parts to stop it.</li>
                  <li>If your phone switches off or loses its connection, the timer stops about 1½ minutes later, so you can continue with the time you had left. This works up to <strong>3 times</strong>, for <strong>30 minutes</strong> in total; after that the timer keeps running.</li>
                  <li>When the time runs out, the test ends and the answers you have given are submitted. Unanswered questions score 0.</li>
                  {expiresText && <li>Your link expires on <strong>{expiresText}</strong>. Finish the test before then, including any breaks.</li>}
                </ul>
                {applicant && (
                  <div className="ss-skills-applicant-strip" role="note">
                    <i className="bi bi-person-check" aria-hidden="true" />
                    <span>
                      Test for <strong>{applicant.firstName} {applicant.lastName}</strong> · {applicant.applicationReference} · {applicant.participantCode}
                    </span>
                  </div>
                )}
                <button type="button" className="btn ss-btn-primary" onClick={startOrContinue} disabled={busy}>
                  <i className="bi bi-play-circle" aria-hidden="true" /> {busy ? "Starting…" : `Start the test (${timeLimitMinutes} minutes)`}
                </button>
              </section>
            ) : testSession?.state === "PAUSED" ? (
              <section className="ss-skills-card" aria-labelledby="break-title">
                <span className="ss-small-label dark">On a break</span>
                <h2 id="break-title">Your test is paused</h2>
                <p>The timer has stopped. Your answers are saved. When you are ready, press Continue to carry on with part {testSession.currentPart} of {partCount}.</p>
                <div className="ss-status-summary-grid mt-3" role="list">
                  <div role="listitem">
                    <span>Time left</span>
                    <strong>{describeMinutes(testSession.remainingSeconds)}</strong>
                  </div>
                  <div role="listitem">
                    <span>Questions answered</span>
                    <strong>{testSession.answeredCount} of {totalQuestions}</strong>
                  </div>
                  {testSession.interruptions?.count > 0 && (
                    <div role="listitem">
                      <span>Lost connection</span>
                      <strong>{testSession.interruptions.count} of {testSession.interruptions.maxCount} times</strong>
                    </div>
                  )}
                  {expiresText && (
                    <div role="listitem">
                      <span>Come back before</span>
                      <strong>{expiresText}</strong>
                    </div>
                  )}
                </div>
                <p className="mt-3 mb-3">You can close this page and come back later using the same link from your email.</p>
                <button type="button" className="btn ss-btn-primary" onClick={startOrContinue} disabled={busy}>
                  <i className="bi bi-play-circle" aria-hidden="true" /> {busy ? "Continuing…" : "Continue the test"}
                </button>
              </section>
            ) : running ? (
              <section className="ss-skills-card" aria-labelledby="test-title">
                <h2 id="test-title" className="visually-hidden">{test?.title || "Basic IT Skills Test"}</h2>
                <TimerBar
                  remainingSeconds={remainingSeconds ?? testSession.remainingSeconds}
                  currentPart={currentPartNumber || testSession.currentPart}
                  partCount={partCount}
                  questionNumber={showPartBreak ? null : currentQuestion?.questionNumber}
                  totalQuestions={totalQuestions}
                />
                <div className="ss-skills-progress" aria-hidden="true">
                  <span style={{ width: `${progressPercent}%` }} />
                </div>

                {showPartBreak ? (
                  <div className="ss-skills-part-break">
                    <h3 ref={partHeadingRef} tabIndex="-1">
                      {testSession.allAnswered ? "You have answered every question" : `Part ${finishedPart?.number || currentPartNumber} of ${partCount} is complete`}
                    </h3>
                    {testSession.allAnswered ? (
                      <>
                        <p>You can go back to check your answers, or submit the test now.</p>
                        <div className="ss-confirmation-actions">
                          <button type="button" className="btn ss-btn-outline" onClick={goPrevious} disabled={busy}>
                            <i className="bi bi-arrow-left" aria-hidden="true" /> Back
                          </button>
                          <button type="button" className="btn ss-btn-primary" onClick={() => submitTest()} disabled={busy}>
                            <i className="bi bi-send-check" aria-hidden="true" /> {busy ? "Submitting…" : "Submit the test"}
                          </button>
                        </div>
                      </>
                    ) : (
                      <>
                        <p>
                          You have {describeMinutes(remainingSeconds ?? testSession.remainingSeconds)} left. Would you like to take a break? The timer stops during a break, and you can come back later with the same link.
                        </p>
                        <div className="ss-confirmation-actions">
                          <button type="button" className="btn ss-btn-primary" onClick={continueToNextPart} disabled={busy}>
                            <i className="bi bi-arrow-right" aria-hidden="true" /> Continue to part {(finishedPart?.number || currentPartNumber) + 1}
                          </button>
                          <button type="button" className="btn ss-btn-outline" onClick={takeBreak} disabled={busy || !testSession.canPause}>
                            <i className="bi bi-pause-circle" aria-hidden="true" /> {busy ? "Pausing…" : "Take a break"}
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                ) : currentQuestion ? (
                  <div onKeyDown={handleQuestionKeyDown}>
                    <p className="ss-skills-part-label">
                      Part {currentPartNumber} of {partCount}: {currentQuestion.category}
                    </p>
                    <SkillsTestQuestion
                      question={currentQuestion}
                      value={answers[currentQuestion.questionCode]}
                      onChange={handleAnswerChange}
                      headingRef={questionHeadingRef}
                    />
                    {questionError && <p className="ss-field-error" role="alert">{questionError}</p>}
                    <div className="ss-confirmation-actions mt-3">
                      <button type="button" className="btn ss-btn-outline" onClick={goPrevious} disabled={busy || currentIndex === 0}>
                        <i className="bi bi-arrow-left" aria-hidden="true" /> Previous
                      </button>
                      <button type="button" className="btn ss-btn-primary" onClick={goNext} disabled={busy}>
                        {isLastQuestionOverall ? "Finish" : "Next question"} <i className="bi bi-arrow-right" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ) : null}
              </section>
            ) : null}
          </div>

          <div className="col-12 col-xl-4">
            <div className="ss-sticky-panel">
              <div className="ss-help-card">
                <span className="ss-small-label dark">How this works</span>
                <ol>
                  <li>You submitted your application and passed the first eligibility check.</li>
                  <li>We emailed you this private test link. It works for 3 days. If it expires, you can ask once for a new link, which works for 24 hours.</li>
                  <li>Answer 25 questions in 45 minutes. You can take a break after each part.</li>
                  <li>The selection committee reviews your application and test result together.</li>
                </ol>
              </div>

              {invitation && (
                <div className="ss-help-card mt-4">
                  <span className="ss-small-label dark">Your link</span>
                  <p className="mb-1">Status: <strong>{formatInvitationStatus(invitation.status)}</strong></p>
                  <p className="mb-0">Expires: <strong>{formatDate(invitation.expiresAt)}</strong></p>
                </div>
              )}

              <div className="ss-help-card mt-4">
                <span className="ss-small-label dark">Important</span>
                <p className="mb-0">
                  {hasInvitationToken
                    ? "You can submit the test only once. If you open this link again after submitting, you will see your saved result."
                    : "Use the secure invitation link sent to your email address. For your privacy and security, the test cannot be opened using an application reference."}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}

export default SkillsTestPage;
