type InfraiErrorBody = {
  code?: string;
  message?: string;
  [key: string]: unknown;
};

type InfraiEnvelope<T> = {
  ok: boolean;
  data?: T;
  error?: InfraiErrorBody;
  metadata?: unknown;
};

export class InfraiError extends Error {
  public readonly status: number;
  public readonly detail: InfraiErrorBody;

  constructor(
    status: number,
    detail: InfraiErrorBody,
  ) {
    super(detail.message ?? "Infrai request rejected");
    this.name = "InfraiError";
    this.status = status;
    this.detail = detail;
  }
}

export type ThreadSignal = {
  kind: "thread.typing" | "thread.read";
  threadId: string;
  actorId: string;
  actorRole: "patient" | "clinician" | "scheduler";
  messageId?: string;
  observedAt: string;
};

export class InfraiRealtimeClient {
  private readonly baseUrl = "https://api.infrai.cc";
  private readonly apiKey: string;
  private readonly request: typeof fetch;

  constructor(
    apiKey: string,
    request: typeof fetch = fetch,
  ) {
    this.apiKey = apiKey;
    this.request = request;
  }

  async createChannel(channel: string, idempotencyKey: string): Promise<unknown> {
    return this.post("/v1/realtime/channel/create", {
      channel,
      type: "presence",
    }, idempotencyKey);
  }

  async publish(channel: string, signal: ThreadSignal, idempotencyKey: string): Promise<unknown> {
    // infrai.realtime.publish
    return this.post("/v1/realtime/publish", {
      channel,
      event: signal.kind,
      data: signal,
      account_id: signal.actorId,
    }, idempotencyKey);
  }

  private async post(path: string, body: Record<string, unknown>, idempotencyKey: string): Promise<unknown> {
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const response = await this.request(`${this.baseUrl}${path}`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyKey,
        },
        body: JSON.stringify(body),
      });
      const envelope = await this.decode(response);

      if (response.status === 429 && attempt < 3) {
        await this.pause(this.retryDelay(response.headers.get("retry-after"), attempt));
        continue;
      }
      if (!envelope.ok) {
        throw new InfraiError(response.status, envelope.error ?? { message: "Request rejected" });
      }
      if (response.status >= 500) {
        throw new Error(`Infrai transport status ${response.status}`);
      }
      return envelope.data;
    }
    throw new Error("Retry budget exhausted");
  }

  private async decode(response: Response): Promise<InfraiEnvelope<unknown>> {
    const value: unknown = await response.json();
    if (typeof value !== "object" || value === null || !("ok" in value)) {
      throw new Error("Invalid Infrai envelope");
    }
    return value as InfraiEnvelope<unknown>;
  }

  private retryDelay(retryAfter: string | null, attempt: number): number {
    if (retryAfter !== null && /^\d+$/.test(retryAfter)) {
      return Number(retryAfter) * 1000;
    }
    return 250 * (2 ** attempt);
  }

  private pause(milliseconds: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, milliseconds));
  }
}
