import { z } from "zod";
import type { ThreadSignal } from "./infrai_realtime.js";

const actionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("typing"),
    requestId: z.string().min(8).max(100),
    threadId: z.string().min(1).max(100),
    actorId: z.string().min(1).max(100),
    actorRole: z.enum(["patient", "clinician", "scheduler"]),
    appointmentState: z.enum(["scheduled", "needs_action", "closed"]),
    observedAt: z.string().datetime({ offset: true }),
  }).strict(),
  z.object({
    action: z.literal("read"),
    requestId: z.string().min(8).max(100),
    threadId: z.string().min(1).max(100),
    actorId: z.string().min(1).max(100),
    actorRole: z.enum(["patient", "clinician", "scheduler"]),
    appointmentState: z.enum(["scheduled", "needs_action", "closed"]),
    messageId: z.string().min(1).max(100),
    messageRecipientId: z.string().min(1).max(100),
    observedAt: z.string().datetime({ offset: true }),
  }).strict(),
]);

export type ThreadAction = z.infer<typeof actionSchema>;

export type PolicyDecision =
  | { publish: true; channel: string; idempotencyKey: string; signal: ThreadSignal }
  | { publish: false; reason: "thread_closed" | "not_message_recipient" };

export function parseThreadAction(input: unknown): ThreadAction {
  return actionSchema.parse(input);
}

export function decideNotification(action: ThreadAction): PolicyDecision {
  if (action.appointmentState === "closed") {
    return { publish: false, reason: "thread_closed" };
  }
  if (action.action === "read" && action.messageRecipientId !== action.actorId) {
    return { publish: false, reason: "not_message_recipient" };
  }

  const messageId = action.action === "read" ? action.messageId : undefined;
  return {
    publish: true,
    channel: `appointment-thread:${action.threadId}`,
    idempotencyKey: action.requestId,
    signal: {
      kind: action.action === "typing" ? "thread.typing" : "thread.read",
      threadId: action.threadId,
      actorId: action.actorId,
      actorRole: action.actorRole,
      ...(messageId === undefined ? {} : { messageId }),
      observedAt: action.observedAt,
    },
  };
}
