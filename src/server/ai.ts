import {
  createGatewayFetch,
  gatewayRefusal,
  providerBaseUrl,
  refusalFromError,
} from "@every-app/sdk/server";
import { env } from "cloudflare:workers";

// Both calls go to OpenAI through the Gateway's AI proxy, which holds the key.
const TRANSCRIBE_MODEL = "whisper-1";
const PICK_MODEL = "gpt-4o-mini";

/** An AI call that failed, with a sentence the page can show. */
export class AiError extends Error {}

async function call(path: string, init: RequestInit): Promise<unknown> {
  let response: Response;
  try {
    response = await createGatewayFetch({ env })(
      `${providerBaseUrl("openai")}${path}`,
      init,
    );
  } catch (error) {
    const refusal = refusalFromError(error);
    throw new AiError(
      refusal?.setup ?? refusal?.message ?? "The model couldn't be reached.",
    );
  }
  const refusal = await gatewayRefusal(response);
  if (refusal) {
    throw new AiError(
      refusal.code.endsWith("_not_configured")
        ? `Clip finding isn't set up: an admin adds an OpenAI key to the Gateway.${refusal.setup ? ` ${refusal.setup}` : ""}`
        : refusal.message,
    );
  }
  const body = (await response.json().catch(() => null)) as {
    error?: { message?: string };
  } | null;
  if (!response.ok || !body) {
    throw new AiError(
      body?.error?.message ?? `The model answered ${response.status}.`,
    );
  }
  return body;
}

export interface TranscribedWord {
  word: string;
  start: number;
  end: number;
}

/** Timed words for one WAV chunk, in any language the model hears. */
export async function transcribe(audio: Blob): Promise<TranscribedWord[]> {
  const form = new FormData();
  form.append("file", audio, "audio.wav");
  form.append("model", TRANSCRIBE_MODEL);
  form.append("response_format", "verbose_json");
  form.append("timestamp_granularities[]", "word");
  const body = (await call("/v1/audio/transcriptions", {
    method: "POST",
    body: form,
  })) as { words?: TranscribedWord[] };
  return body.words ?? [];
}

/** One chat completion that must answer a JSON object. */
export async function chatJson(system: string, user: string): Promise<unknown> {
  const body = (await call("/v1/chat/completions", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      model: PICK_MODEL,
      response_format: { type: "json_object" },
      temperature: 0.4,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    }),
  })) as { choices?: { message?: { content?: string } }[] };
  const content = body.choices?.[0]?.message?.content ?? "";
  try {
    return JSON.parse(content);
  } catch {
    throw new AiError("The model's answer wasn't readable. Try again.");
  }
}
