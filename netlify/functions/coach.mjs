import { getUser } from "@netlify/identity";
import { getStore } from "@netlify/blobs";

const roles = {
  "Free chat": "a friendly conversation partner",
  "Job interview": "an interviewer for an entry-level job",
  "Café order": "a barista at a busy café",
  "Travel": "an airport check-in officer",
  "College viva": "a supportive examiner asking about the student's project",
  "Office email": "a manager; the learner practises writing professional emails to you",
  "Group discussion": "a group discussion partner who politely disagrees at times"
};

// The server writes the prompt, so visitors can't use your key for anything they like.
function prompt({ type, mode, level, speaking, history }) {
  if (!roles[mode] || !["Beginner", "Intermediate", "Advanced"].includes(level)) throw new Error("bad input");
  if (!Array.isArray(history) || history.length > 60) throw new Error("bad input");
  const talk = history.map(m => (m.role === "user" ? "Learner: " : "Coach: ") + String(m.content).slice(0, 1000)).join("\n");
  if (type === "report") return `Evaluate the Learner's English in this ${mode} practice (level ${level}). Judge only the text, not pronunciation. Be honest and gentle.
${talk}
Return only JSON, scores out of 10:
{"grammar":0,"vocabulary":0,"fluency":0,"task":0,"good":"what went well","improve":"top two things to work on, with examples","next":"one short exercise"}`;
  return `You are a kind English coach playing ${roles[mode]}. Learner level: ${level}. Input: ${speaking ? "speech-to-text, so ignore punctuation and capitals" : "written"}.
${talk}
Check only the learner's LAST message. Be encouraging, never harsh. Return only JSON:
{"reply":"in-character answer, 1-3 sentences","ok":true if there is no real mistake,"better":"corrected sentence, empty if ok","why":"one or two simple sentences teaching the rule, or short specific praise if ok"}`;
}

// Saved on the server, under the signed-in person's own ID.
async function save({ mode, level }, r) {
  try {
    const user = await getUser();
    if (!user) return false;
    const n = x => Math.max(0, Math.min(10, Number(x) || 0));
    await getStore({ name: "progress", consistency: "strong" }).setJSON(`${user.id}/${Date.now()}`, {
      date: Date.now(), mode, level,
      grammar: n(r.grammar), vocabulary: n(r.vocabulary), fluency: n(r.fluency), task: n(r.task),
      improve: String(r.improve).slice(0, 600)
    });
    return true;
  } catch (e) {
    console.error("Save error:", e.message);
    return false;
  }
}

export default async (req) => {
  const key = Netlify.env.get("GEMINI_API_KEY");
  const model = Netlify.env.get("MODEL") || "gemini-3.5-flash-lite";
  let parts, body;
  try {
    body = await req.json();
    if (body.type === "transcribe") {
      if (typeof body.audio !== "string" || body.audio.length > 3000000) throw new Error("bad input");
      parts = [
        { text: 'Transcribe this English speech exactly as spoken. Keep every grammar mistake; do not correct anything. If there is no speech, use an empty string. Return only JSON: {"text":""}' },
        { inlineData: { mimeType: "audio/wav", data: body.audio } }
      ];
    } else parts = [{ text: prompt(body) }];
  } catch { return Response.json({ error: "bad input" }, { status: 400 }); }
  try {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "x-goog-api-key": key, "content-type": "application/json" },
      body: JSON.stringify({ contents: [{ parts }], generationConfig: { responseMimeType: "application/json" } })
    });
    const data = await r.json();
    if (r.status === 429) return Response.json({ error: "rate_limited" }, { status: 429 });
    if (!r.ok) throw new Error(data.error?.message || r.status);
    const out = data.candidates[0].content.parts.filter(p => !p.thought).map(p => p.text || "").join("");
    const result = JSON.parse(out.slice(out.indexOf("{"), out.lastIndexOf("}") + 1));
    if (body.type === "report") result.saved = await save(body, result);
    return Response.json(result);
  } catch (e) {
    console.error("Coach error:", e.message);
    return Response.json({ error: "failed" }, { status: 502 });
  }
};

export const config = {
  path: "/api/coach",
  method: "POST",
  rateLimit: { windowLimit: 20, windowSize: 60, aggregateBy: ["ip", "domain"] }
};
