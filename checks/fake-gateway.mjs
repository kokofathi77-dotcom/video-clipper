// A local stand-in for the Gateway's AI proxy, used only by the checks. It
// answers the two model calls the app makes with fixed, realistic output.
export const BRIEF = "money mistakes founders make";

const WORDS = [
  ["Most", 0.0, 0.3], ["people", 0.3, 0.7], ["quit", 0.7, 1.1], ["right", 1.1, 1.4], ["before", 1.4, 1.8], ["it", 1.8, 2.0], ["works.", 2.0, 2.4],
  ["I", 2.5, 2.6], ["lost", 2.6, 2.9], ["forty", 2.9, 3.3], ["thousand", 3.3, 3.8], ["dollars", 3.8, 4.2], ["on", 4.2, 4.3], ["my", 4.3, 4.5], ["first", 4.5, 4.7], ["launch.", 4.7, 5.0],
  ["Then", 5.1, 5.4], ["one", 5.4, 5.6], ["small", 5.6, 6.0], ["change", 6.0, 6.4], ["tripled", 6.4, 6.9], ["our", 6.9, 7.1], ["sales.", 7.1, 7.8],
];

const CLIPS = [
  { first: 0, last: 1, headline: "The $40K lesson nobody tells you", reason: "Opens on a bold claim and pays it off with a personal loss.", hook: 92, retention: 84, story: 81, shareability: 88 },
  { first: 1, last: 2, headline: "One change that tripled sales", reason: "A clear turnaround with a concrete number at the end.", hook: 78, retention: 74, story: 86, shareability: 70 },
  { first: 2, last: 2, headline: "Small tweak, big result", reason: "Short and punchy but lacks setup.", hook: 35, retention: 30, story: 22, shareability: 28 },
];

export const FAKE_GATEWAY = `
const WORDS = ${JSON.stringify(WORDS)};
const CLIPS = ${JSON.stringify(CLIPS)};
export default { async fetch(request) {
  const url = new URL(request.url);
  if (request.method === "POST" && url.pathname.endsWith("/audio/transcriptions")) {
    const form = await request.formData();
    if (!form.get("file")) return Response.json({ error: { message: "no file" } }, { status: 400 });
    return Response.json({ task: "transcribe", language: "english", duration: 8,
      text: WORDS.map(w => w[0]).join(" "), words: WORDS.map(([word, start, end]) => ({ word, start, end })) });
  }
  if (request.method === "POST" && url.pathname.endsWith("/chat/completions")) {
    const body = await request.text();
    if (!body.includes(${JSON.stringify(BRIEF)})) return Response.json({ error: { message: "brief missing from prompt" } }, { status: 400 });
    return Response.json({ id: "x", object: "chat.completion", model: "gpt-4o-mini",
      choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content: JSON.stringify({ clips: CLIPS }) } }] });
  }
  return Response.json({ code: "integration_not_configured", message: "not faked" }, { status: 503, headers: { "x-everyapp-error": "integration_not_configured" } });
} };`;

export const fakeGatewayOptions = {
  bindings: { EVERY_APP_GATEWAY: { type: "worker", worker: "fake-gateway" } },
  workers: [{ config: { name: "fake-gateway", compatibilityDate: "2025-01-01",
    manifest: { mainModule: "fake.mjs", modules: { "fake.mjs": { type: "esm", contents: FAKE_GATEWAY } } } } }],
};
