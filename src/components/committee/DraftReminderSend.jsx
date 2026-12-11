import { API_BASE_URL } from "../../config/api";
import BulkEmailSender from "./BulkEmailSender";

function plural(count, one, many) {
  return `${count} ${count === 1 ? one : many}`;
}

// Reminds people who saved an application but did not submit it how to continue.
const TEXT = {
  id: "draft-reminders",
  icon: "bi-hourglass-split",
  title: "Remind people to finish their application",
  describeWaiting: (waiting) => (
    <><strong>{plural(waiting, "person has", "people have")}</strong> an unfinished application saved and could not continue, or have not come back to it.</>
  ),
  nobodyWaiting: "Nobody needs a reminder right now.",
  explainer: "Each gets an email with a link to Continue my application, with their saved reference filled in. They then ask for a code by email. Reminders also go out automatically once a day, and nobody gets more than one in 24 hours.",
  skippedLabel: "had already finished or were reminded",
  sendVerb: "Remind",
  personOne: "person",
  personMany: "people",
  confirmTitle: (batch) => `Send a reminder to ${plural(batch, "person", "people")}?`,
  confirmLabel: "Send the reminders",
  confirmBody: <p>Each person gets an email saying their answers are saved, apologising that the code may not have reached them earlier, and explaining how to continue. The email does not contain a code.</p>,
  loadError: "Unable to check who has an unfinished application.",
  startError: "Unable to start sending reminders.",
};

function DraftReminderSend(props) {
  return <BulkEmailSender endpoint={`${API_BASE_URL}/api/registrations/drafts/reminders`} text={TEXT} {...props} />;
}

export default DraftReminderSend;
