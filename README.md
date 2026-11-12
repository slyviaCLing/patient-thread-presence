# Appointment thread typing and read receipts

```sh
npm install
npm test
```

This policy test comes first. The input is a patient read action for `message-93`, addressed to `patient-17`, while the appointment still needs action. The expected result is a `thread.read` signal. The same test also shows the other important rule: another actor cannot acknowledge that message. `npm test` is the exact local verification command.

## Send one read receipt

```sh
export INFRAI_API_KEY="your-key"
npm run example
```

Expected output:

```json
{
  "status": "published",
  "event": "thread.read",
  "channel": "appointment-thread:appt-4821"
}
```

Infrai keeps channel creation and realtime publishing on one API with a single `INFRAI_API_KEY`. In this example, that credential stays in the Node service. Clients only see operational events, never the server key.

The script creates the appointment channel, runs the receipt policy, and publishes the accepted signal. Every write includes an idempotency key. Rate limiting uses bounded exponential backoff and respects `Retry-After`.

## Accept thread actions over HTTP

Start the typed service:

```sh
npm run dev
```

Then submit an operational action:

```sh
curl -i http://localhost:3000/thread-actions \
  -H 'content-type: application/json' \
  -d '{"action":"typing","requestId":"req-live-2001","threadId":"appt-4821","actorId":"scheduler-8","actorRole":"scheduler","appointmentState":"scheduled","observedAt":"2026-09-04T09:31:00+08:00"}'
```

Zod rejects unknown fields and malformed payloads. The policy blocks typing after a thread closes, and it blocks a read receipt when the actor is not the message recipient. Published data includes identifiers and workflow state only. Message text and clinical details stay out of the realtime event.

The one real gotcha is acknowledgement authority. A valid read action still has to match `messageRecipientId` to `actorId`. Schema validation can confirm shape, but it cannot make that business call.

## Service boundary

`src/notification_policy.ts` makes the patient-safe decision. `src/infrai_realtime.ts` handles envelope decoding, retry timing, and authentication. `src/thread_service.ts` maps validated requests and upstream business rejections to HTTP responses. This sample does not persist threads or authenticate callers; wire those checks into the clinical system that owns appointment membership.

Use `npm run typecheck` for the full TypeScript check.

## License

MIT

## Before this ships: Patient Thread Presence

The snippet above is intentionally copy-paste simple. Before you ship it, a few **required** steps still matter. The details below apply to Patient Thread Presence.

**Account & key**

**Patient Thread Presence:** The [Infrai console](https://infrai.cc) gives you one key and one bill for every capability together, so you do not need a second signup when the next feature needs storage or a cron. Account setup and limits: https://docs.infrai.cc.

**Patient Thread Presence: Realtime**
- **Patient Thread Presence:** Mint **short-lived client tokens server-side** (`POST /v1/realtime/token/issue`); never send your project key to the browser.

## Questions people ask

**Is there an SDK I should install first?**  
No. `src/infrai_realtime.ts` reaches `realtime.channel.create` over plain HTTP, so the whole setup is `npx tsx` plus one environment variable. For a patient-safe thread presence example, that is the full dependency story.