import { currentUser } from "@/lib/session";
import { AIError, transcribe } from "@/server/ai/openai";

export const dynamic = "force-dynamic";

/** Voice fallback for browsers without live speech recognition. Audio is not stored. */
export async function POST(req: Request) {
  const u = await currentUser();
  if (!u) return Response.json({ error: "Sign in first." }, { status: 401 });
  const form = await req.formData().catch(() => null);
  const audio = form?.get("audio");
  if (!(audio instanceof Blob) || audio.size === 0) return Response.json({ error: "No audio received." }, { status: 400 });
  if (audio.size > 12 * 1024 * 1024) return Response.json({ error: "That recording is too long." }, { status: 413 });
  try {
    return Response.json({ text: await transcribe(audio) });
  } catch (err) {
    return Response.json({ error: err instanceof AIError ? err.message : "Transcription failed." }, { status: 502 });
  }
}
