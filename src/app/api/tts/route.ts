import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const MAX_TEXT_LEN = 500;
const GOOGLE_CHUNK_LEN = 180;

function chunkText(text: string, maxLen: number): string[] {
  if (text.length <= maxLen) return [text];
  const parts = text.split(/(?<=[。！？!?；;，,])/).filter(Boolean);
  const chunks: string[] = [];
  let current = "";
  for (const part of parts) {
    if (current.length + part.length <= maxLen) {
      current += part;
    } else {
      if (current) chunks.push(current);
      if (part.length <= maxLen) {
        current = part;
      } else {
        for (let i = 0; i < part.length; i += maxLen) {
          chunks.push(part.slice(i, i + maxLen));
        }
        current = "";
      }
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

async function fetchGoogleTts(text: string, tl: string): Promise<Buffer> {
  const chunks = chunkText(text, GOOGLE_CHUNK_LEN);
  const buffers: Buffer[] = [];
  for (const chunk of chunks) {
    const url = `https://translate.google.com/translate_tts?ie=UTF-8&q=${encodeURIComponent(chunk)}&tl=${encodeURIComponent(tl)}&client=tw-ob`;
    const res = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36",
        Referer: "https://translate.google.com/",
      },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(`Google TTS HTTP ${res.status}`);
    const arr = await res.arrayBuffer();
    if (arr.byteLength === 0) throw new Error("Empty TTS audio");
    buffers.push(Buffer.from(arr));
  }
  return Buffer.concat(buffers);
}

async function synthesizeEspeak(text: string, lang: string): Promise<Buffer> {
  const voice = lang === "zh-TW" ? "cmn" : "cmn";
  const { stdout } = await execFileAsync(
    "espeak-ng",
    ["-v", voice, "--stdout", text],
    { encoding: "buffer", maxBuffer: 8 * 1024 * 1024, timeout: 8000 }
  );
  return stdout;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const text = (searchParams.get("text") ?? "").trim();
  const lang = searchParams.get("lang") === "zh-TW" ? "zh-TW" : "zh-CN";

  if (!text) {
    return Response.json({ error: "Missing text parameter" }, { status: 400 });
  }

  const clipped = text.slice(0, MAX_TEXT_LEN);

  try {
    const mp3 = await fetchGoogleTts(clipped, lang);
    return new Response(new Uint8Array(mp3), {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "public, max-age=86400",
      },
    });
  } catch {
    try {
      const wav = await synthesizeEspeak(clipped, lang);
      return new Response(new Uint8Array(wav), {
        status: 200,
        headers: {
          "Content-Type": "audio/wav",
          "Cache-Control": "public, max-age=86400",
        },
      });
    } catch {
      return Response.json(
        { error: "Unable to synthesize Mandarin audio" },
        { status: 502 }
      );
    }
  }
}
