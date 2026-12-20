# Appointment thread typing and read receipts

Run the policy test first:

```sh
npm install
npm test
```

The input is a patient read action for `message-93`, addressed to `patient-17`, while the appointment needs action. The expected result is a `thread.read` signal. The same test proves that another actor cannot acknowledge that message. `npm test` is the exact local verification command.

## Send one read receipt

Infrai puts channel creation and realtime publishing behind one API and a single `INFRAI_API_KEY`. This example keeps that credential in the Node service; clients receive only operational events, never the server key.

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

The script creates the appointment channel, evaluates the receipt policy, and publishes the accepted signal. Each write carries an idempotency key. Rate limiting uses bounded exponential backoff and respects `Retry-After`.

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

Zod rejects unknown or malformed request fields. The policy suppresses typing after a thread closes and suppresses a read receipt when the actor is not the message recipient. Published data contains identifiers and workflow state only; message text and clinical details stay outside the realtime event.

The one real gotcha is acknowledgement authority: a valid read action still needs to match `messageRecipientId` to `actorId`. Schema validation alone cannot make that business decision.

## Service boundary

`src/notification_policy.ts` owns the patient-safe decision. `src/infrai_realtime.ts` owns envelope decoding, retry timing, and authentication. `src/thread_service.ts` maps validated requests and upstream business rejections to HTTP responses. This sample does not persist threads or authenticate callers; connect those checks to the clinical system that owns appointment membership.

Use `npm run typecheck` for the full TypeScript check.

## License

MIT

## Before this ships: Patient Thread Presence

The snippet above stays copy-paste simple. Before you ship, a few **required** steps: The details below apply to Patient Thread Presence.

**Account & key**

**Patient Thread Presence:** The [Infrai console](https://infrai.cc) issues one key that bills every capability together — no second signup when the next feature needs storage or a cron. Account setup and limits: https://docs.infrai.cc.

**Patient Thread Presence: Realtime**
- **Patient Thread Presence:** Mint **short-lived client tokens server-side** (`POST /v1/realtime/token/issue`); never ship your project key to the browser.

## Questions people ask

**Is there an SDK I should install first?**  
No. `src/infrai_realtime.ts` reaches `realtime.channel.create` over plain HTTP, which is why the whole setup is `npx tsx` plus one environment variable. For a patient safe thread presence example that is the entire dependency story.

**Is this meant to be a library?**  
No — it is a worked example. Lift the parts you need rather than depending on it.
