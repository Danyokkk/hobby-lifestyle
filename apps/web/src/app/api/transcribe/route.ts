import { currentUser } from "@/lib/session";
import { AIError, transcribe } from "@/server/ai/openai";

export const dynamic = "force-dynamic";

/** Voice dictation: the AI writes down what was said, in the app's language. Audio is not stored. */
export async function POST(req: Request) {
  const u = await currentUser();
  if (!u) return Response.json({ error: "Sign in first." }, { status: 401 });
  const form = await req.formData().catch(() => null);
  const audio = form?.get("audio");
  if (!(audio instanceof Blob) || audio.size === 0) return Response.json({ error: "No audio received." }, { status: 400 });
  if (audio.size > 12 * 1024 * 1024) return Response.json({ error: "That recording is too long." }, { status: 413 });
  try {
    const name = audio instanceof File && /\.(webm|mp4|m4a|ogg|wav|mp3)$/.test(audio.name) ? audio.name : "speech.webm";
    const lang = form?.get("lang");
    return Response.json({ text: await transcribe(audio, name, lang === "ru" || lang === "en" ? lang : undefined) });
  } catch (err) {
    return Response.json({ error: err instanceof AIError ? err.message : "Transcription failed." }, { status: 502 });
  }
}
