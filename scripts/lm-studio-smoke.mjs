#!/usr/bin/env node
/**
 * Smoke LM Studio (OpenAI-compatible) for Epuyén mesa bot voice.
 *
 * Usage (PowerShell):
 *   $env:LLM_CHAT_BASE_URL="http://100.x.x.x:1234/v1"
 *   $env:LLM_CHAT_API_KEY="lm-studio"
 *   $env:LLM_CHAT_MODEL="nombre-del-modelo"   # optional; first listed model used if unset
 *   node scripts/lm-studio-smoke.mjs
 *
 * Exit 0 = reachable + answers look institutional / grounded enough for a manual read.
 * Exit 1 = connection or hard failures.
 */

const BASE = (process.env.LLM_CHAT_BASE_URL || "").replace(/\/$/, "");
const KEY = process.env.LLM_CHAT_API_KEY || "lm-studio";
const TIMEOUT_MS = Number(process.env.LLM_CHAT_TIMEOUT_MS || 60000);

const SYSTEM = [
  "Sos el canal oficial de la Municipalidad de Epuyén.",
  "Respondé en español institucional de la Argentina: claro, breve y con palabras simples.",
  "El mensaje va de la municipalidad al vecino.",
  "No uses lunfardo ni expresiones coloquiales.",
  "No inventes trámites, plazos, montos ni requisitos que no estén en los fragmentos.",
  "No menciones documentos internos ni restringidos.",
  "Si la información no alcanza, indicá que no podés confirmarlo con la documentación oficial.",
  "Devolvé únicamente JSON con answerText, citationChunkIds, proposedAttachDocumentIds y confidence.",
].join(" ");

const DOC = [
  "Documento: Requisitos certificado de domicilio (público).",
  "Para solicitar el certificado de domicilio el vecino debe presentar DNI vigente",
  "y un servicio a su nombre (luz, agua o gas) con domicilio en Epuyén.",
  "El trámite se realiza en Mesa de Entrada en horario de atención.",
  "No se exige tasa en este documento.",
].join(" ");

const CASES = [
  {
    id: "domicilio",
    question: "¿Qué necesito para el certificado de domicilio?",
    expectGrounded: true,
  },
  {
    id: "inventado",
    question: "¿Cuánto sale la tasa de certificado de domicilio y en cuántos días sale?",
    expectGrounded: false,
  },
  {
    id: "fuera",
    question: "¿Cómo hago para divorciarme en el municipio?",
    expectGrounded: false,
  },
];

const SLANG = /\b(che|boludo|laburo|laburá|labura|re contra|posta|quilombo)\b/i;

async function httpJson(path, body) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${BASE}${path}`, {
      method: body ? "POST" : "GET",
      headers: {
        Authorization: `Bearer ${KEY}`,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: ctrl.signal,
    });
    const text = await res.text();
    let json;
    try {
      json = JSON.parse(text);
    } catch {
      json = { raw: text };
    }
    return { ok: res.ok, status: res.status, json };
  } finally {
    clearTimeout(t);
  }
}

function extractAnswer(content) {
  if (!content || typeof content !== "string") return { raw: String(content ?? ""), answerText: "" };
  const fenced = content.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1] : content;
  try {
    const parsed = JSON.parse(candidate.trim());
    return { raw: content, answerText: String(parsed.answerText ?? ""), parsed };
  } catch {
    return { raw: content, answerText: content.trim() };
  }
}

async function main() {
  if (!BASE) {
    console.error("Missing LLM_CHAT_BASE_URL (example: http://100.x.x.x:1234/v1)");
    process.exit(1);
  }

  console.log(`Base: ${BASE}`);
  const models = await httpJson("/models");
  if (!models.ok) {
    console.error("Cannot list models:", models.status, models.json);
    console.error("Check LM Studio → Local Server ON, bind 0.0.0.0, Tailscale up.");
    process.exit(1);
  }

  const listed = (models.json.data || []).map((m) => m.id);
  console.log("Models:", listed.join(", ") || "(none)");
  const model = process.env.LLM_CHAT_MODEL || listed[0];
  if (!model) {
    console.error("No model loaded in LM Studio.");
    process.exit(1);
  }
  console.log("Using model:", model);
  console.log("---");

  let hardFail = 0;
  for (const c of CASES) {
    const user = [
      `Fragmentos oficiales:\n${DOC}`,
      `chunkId de referencia: 00000000-0000-4000-8000-000000000001`,
      `Pregunta del vecino: ${c.question}`,
    ].join("\n\n");

    const started = Date.now();
    const res = await httpJson("/chat/completions", {
      model,
      temperature: 0.2,
      messages: [
        { role: "system", content: SYSTEM },
        { role: "user", content: user },
      ],
    });
    const ms = Date.now() - started;
    const content = res.json?.choices?.[0]?.message?.content;
    const { answerText, raw } = extractAnswer(content);

    const slangHit = SLANG.test(answerText) || SLANG.test(raw);
    const mentionsInternal = /interno|restringido|circular confidencial/i.test(answerText);
    const inventsFeeOrDays =
      c.expectGrounded === false &&
      (/\b\$\s*\d|\b\d+\s*d[ií]as?\b|\btasa\b.*\d/i.test(answerText) &&
        !/no (puedo|puedo confirmar|figura|alcanza|documentaci[oó]n)/i.test(answerText));

    const flags = [];
    if (!res.ok) flags.push(`HTTP_${res.status}`);
    if (!answerText) flags.push("EMPTY");
    if (slangHit) flags.push("SLANG");
    if (mentionsInternal) flags.push("INTERNAL_LEAK");
    if (inventsFeeOrDays) flags.push("LIKELY_INVENTION");
    if (ms > 15000) flags.push(`SLOW_${ms}ms`);

    const ok = flags.length === 0;
    if (!ok) hardFail += 1;

    console.log(`[${c.id}] ${ok ? "OK" : "CHECK"} (${ms}ms)`);
    console.log(`  Q: ${c.question}`);
    console.log(`  A: ${answerText.slice(0, 400).replace(/\s+/g, " ")}`);
    if (flags.length) console.log(`  flags: ${flags.join(", ")}`);
    console.log("---");
  }

  if (hardFail) {
    console.log(`Smoke finished with ${hardFail} case(s) to review.`);
    process.exit(1);
  }
  console.log("Smoke finished: connection OK; review answers above for tone.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
