// Speech to text via any OpenAI-compatible /audio/transcriptions endpoint
// (OpenAI whisper-1, Groq whisper-large-v3, or a local server).
// Node 18+ has FormData/Blob, so this needs no dependency.
export async function transcribe(buffer, mime = 'audio/ogg') {
  const key = process.env.STT_API_KEY ?? process.env.LLM_API_KEY;
  if (!key) throw new Error('STT_API_KEY (or LLM_API_KEY) is not set');

  const ext = mime.includes('mp4') ? 'm4a' : mime.includes('mpeg') ? 'mp3' : 'ogg';
  const form = new FormData();
  form.append('file', new Blob([buffer], { type: mime }), `note.${ext}`);
  form.append('model', process.env.STT_MODEL ?? 'whisper-1');

  const base = process.env.STT_BASE_URL ?? 'https://api.openai.com/v1';
  const res = await fetch(`${base}/audio/transcriptions`, {
    method: 'POST',
    headers: { authorization: `Bearer ${key}` },
    body: form,
  });
  if (!res.ok) throw new Error(`transcribe ${res.status}: ${await res.text()}`);

  const data = await res.json();
  return String(data.text ?? '').trim();
}
