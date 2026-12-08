import { API_BASE_URL } from "../../config/api";
import BulkEmailSender from "./BulkEmailSender";

function plural(count, one, many) {
  return `${count} ${count === 1 ? one : many}`;
}

const SHARED = {
  skippedLabel: "no longer needed a link",
  sendVerb: "Send links to",
  personOne: "applicant",
  personMany: "applicants",
  confirmLabel: "Send the links",
  loadError: "Unable to check who is waiting for a test link.",
  startError: "Unable to start sending test links.",
};

const GROUPS = {
  // Everyone waiting for a link that never reached them or has expired.
  waiting: {
    path: "bulk-resend",
    text: {
      ...SHARED,
      id: "test-links",
      icon: "bi-send-check",
      title: "Send test links to everyone waiting",
      describeWaiting: (waiting) => (
        <><strong>{plural(waiting, "applicant is", "applicants are")}</strong> waiting for a Basic IT Skills Test link that never reached them or has expired.</>
      ),
      nobodyWaiting: "Nobody is waiting for a test link. Everyone has a working link, has started the test or has finished it.",
      explainer: "Each gets a new link that works for 3 days. Anyone part-way through the test is left alone.",
      confirmTitle: (batch) => `Send test links to ${plural(batch, "applicant", "applicants")}?`,
      confirmBody: <p>Each applicant gets an email with a new Basic IT Skills Test link that works for 3 days, with a short apology for the delay or for an earlier link that did not open. Any older link they have stops working.</p>,
    },
  },
  // Links that went out and still work but were never opened, including those that would not load.
  unopened: {
    path: "bulk-resend-unopened",
    text: {
      ...SHARED,
      id: "test-links-unopened",
      icon: "bi-arrow-repeat",
      title: "Send again to applicants who have not opened their link",
      describeWaiting: (waiting) => (
        <><strong>{plural(waiting, "applicant has", "applicants have")}</strong> a working test link that has not been opened.</>
      ),
      nobodyWaiting: "Everyone with a working test link has opened it.",
      explainer: "Use this if the test would not open for applicants. The page cannot tell who tried and got an error, so everyone who has not opened their link is included. Each gets a new link that works for 3 days, with an apology in case their earlier link did not open.",
      confirmTitle: (batch) => `Send new test links to ${plural(batch, "applicant", "applicants")}?`,
      confirmBody: <p>Each applicant gets a new Basic IT Skills Test link that works for 3 days, saying sorry in case their earlier link did not open. Their earlier link stops working. Applicants part-way through the test are left alone.</p>,
    },
  },
};

// group: "waiting" (link never arrived or expired) or "unopened" (link sent but never opened).
function BulkTestLinkResend({ group = "waiting", ...props }) {
  const { path, text } = GROUPS[group];
  return <BulkEmailSender endpoint={`${API_BASE_URL}/api/basic-skills-test/invitations/${path}`} text={text} {...props} />;
}

export default BulkTestLinkResend;
