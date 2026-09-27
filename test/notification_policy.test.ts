import assert from "node:assert/strict";
import test from "node:test";
import { decideNotification, parseThreadAction } from "../src/notification_policy.js";

test("publishes a read receipt only for the intended patient", () => {
  const base = {
    action: "read" as const,
    requestId: "req-test-1001",
    threadId: "appt-4821",
    actorId: "patient-17",
    actorRole: "patient" as const,
    appointmentState: "needs_action" as const,
    messageId: "message-93",
    observedAt: "2026-09-04T09:30:00+08:00",
  };

  const accepted = decideNotification(parseThreadAction({
    ...base,
    messageRecipientId: "patient-17",
  }));
  assert.equal(accepted.publish, true);
  if (accepted.publish) {
    assert.equal(accepted.signal.kind, "thread.read");
    assert.equal(accepted.signal.messageId, "message-93");
  }

  const rejected = decideNotification(parseThreadAction({
    ...base,
    messageRecipientId: "care-team-4",
  }));
  assert.deepEqual(rejected, { publish: false, reason: "not_message_recipient" });
});

test("suppresses typing state after an appointment thread closes", () => {
  const decision = decideNotification(parseThreadAction({
    action: "typing",
    requestId: "req-test-1002",
    threadId: "appt-4821",
    actorId: "scheduler-8",
    actorRole: "scheduler",
    appointmentState: "closed",
    observedAt: "2026-09-04T09:31:00+08:00",
  }));

  assert.deepEqual(decision, { publish: false, reason: "thread_closed" });
});
