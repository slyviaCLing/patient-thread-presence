import { InfraiRealtimeClient } from "./infrai_realtime.js";
import { decideNotification, parseThreadAction } from "./notification_policy.js";

const apiKey = process.env.INFRAI_API_KEY;
if (!apiKey) throw new Error("Set INFRAI_API_KEY before running the example");

const action = parseThreadAction({
  action: "read",
  requestId: "req-demo-0001",
  threadId: "appt-4821",
  actorId: "patient-17",
  actorRole: "patient",
  appointmentState: "needs_action",
  messageId: "message-93",
  messageRecipientId: "patient-17",
  observedAt: "2026-09-04T09:30:00+08:00",
});

const decision = decideNotification(action);
if (!decision.publish) throw new Error(`Signal suppressed: ${decision.reason}`);

const realtime = new InfraiRealtimeClient(apiKey);
await realtime.createChannel(decision.channel, `channel-${action.threadId}`);
await realtime.publish(decision.channel, decision.signal, decision.idempotencyKey);
console.log(JSON.stringify({
  status: "published",
  event: decision.signal.kind,
  channel: decision.channel,
}, null, 2));
