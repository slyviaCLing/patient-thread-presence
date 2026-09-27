import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { ZodError } from "zod";
import { InfraiError, InfraiRealtimeClient } from "./infrai_realtime.js";
import { decideNotification, parseThreadAction } from "./notification_policy.js";

const apiKey = process.env.INFRAI_API_KEY;
if (!apiKey) throw new Error("Set INFRAI_API_KEY before starting the service");

const realtime = new InfraiRealtimeClient(apiKey);
const port = Number(process.env.PORT ?? "3000");

async function readJson(request: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    const buffer = Buffer.from(chunk);
    size += buffer.length;
    if (size > 16_384) throw new RequestError(413, "Request body is too large");
    chunks.push(buffer);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new RequestError(400, "Request body must be JSON");
  }
}

class RequestError extends Error {
  public readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function send(response: ServerResponse, status: number, body: unknown): void {
  response.writeHead(status, { "content-type": "application/json" });
  response.end(JSON.stringify(body));
}

const server = createServer(async (request, response) => {
  if (request.method !== "POST" || request.url !== "/thread-actions") {
    send(response, 404, { error: "route_not_found" });
    return;
  }

  try {
    const action = parseThreadAction(await readJson(request));
    const decision = decideNotification(action);
    if (!decision.publish) {
      send(response, 200, { status: "suppressed", reason: decision.reason });
      return;
    }
    await realtime.publish(decision.channel, decision.signal, decision.idempotencyKey);
    send(response, 202, {
      status: "published",
      event: decision.signal.kind,
      channel: decision.channel,
    });
  } catch (error) {
    if (error instanceof ZodError) {
      send(response, 400, { error: "invalid_request", issues: error.issues });
      return;
    }
    if (error instanceof RequestError) {
      send(response, error.status, { error: "invalid_request", message: error.message });
      return;
    }
    if (error instanceof InfraiError) {
      const status = error.status >= 400 && error.status < 500 ? error.status : 502;
      send(response, status, { error: error.detail.code ?? "publish_rejected", message: error.message });
      return;
    }
    console.error("thread action failed", error);
    send(response, 502, { error: "publish_failed" });
  }
});

server.listen(port, () => {
  console.log(`patient thread service listening on http://localhost:${port}`);
});
