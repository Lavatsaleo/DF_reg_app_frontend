import { API_BASE_URL } from "../../config/api";
import BulkEmailSender from "./BulkEmailSender";

function plural(count, one, many) {
  return `${count} ${count === 1 ? one : many}`;
}

// Sends a fresh Basic IT Skills Test link to everyone waiting for one that never reached them.
const TEXT = {
  id: "test-links",
  icon: "bi-send-check",
  title: "Send test links to everyone waiting",
  describeWaiting: (waiting) => (
    <><strong>{plural(waiting, "applicant is", "applicants are")}</strong> waiting for a Basic IT Skills Test link that never reached them or has expired.</>
  ),
  nobodyWaiting: "Nobody is waiting for a test link. Everyone has a working link, has started the test or has finished it.",
  explainer: "Each gets a new link that works for 3 days. Anyone part-way through the test is left alone.",
  skippedLabel: "no longer needed a link",
  sendVerb: "Send links to",
  personOne: "applicant",
  personMany: "applicants",
  confirmTitle: (batch) => `Send test links to ${plural(batch, "applicant", "applicants")}?`,
  confirmLabel: "Send the links",
  confirmBody: <p>Each applicant gets an email with a new Basic IT Skills Test link that works for 3 days, with a short apology that the email is late. Any older link they have stops working.</p>,
  loadError: "Unable to check who is waiting for a test link.",
  startError: "Unable to start sending test links.",
};

function BulkTestLinkResend(props) {
  return <BulkEmailSender endpoint={`${API_BASE_URL}/api/basic-skills-test/invitations/bulk-resend`} text={TEXT} {...props} />;
}

export default BulkTestLinkResend;
