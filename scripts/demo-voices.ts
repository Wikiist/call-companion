/**
 * Makes the voice track for the demo call replay with Gemini text-to-speech.
 *
 * Output (static files the Live call screen reads; without them the voice button stays hidden):
 *   public/audio/demo-call.mp3   one track, each line placed at its call time
 *   public/audio/demo-call.json  when each line is spoken
 *
 * Run in PowerShell from the repo root (needs Bun and ffmpeg). Paste a Google AI Studio key
 * (starts with "AIza") or a kie.ai key at the hidden prompt; it lives only in that terminal:
 *   $env:TTS_API_KEY = Read-Host -MaskInput "Gemini or kie.ai API key"; bun scripts/demo-voices.ts; Remove-Item Env:TTS_API_KEY
 *
 * Options:
 *   --force              make every clip again (default: reuse clips cached in node_modules/.cache/demo-voices)
 *   --only=l03,l07       make only these lines again
 *   --engine=sapi        Windows voices, only to test the pipeline offline (robotic; never ship it)
 *   GEMINI_TTS_MODEL / KIE_TTS_MODEL   override the model
 *   ELEVENLABS_API_KEY + ELEVENLABS_VOICE_ID
 *                        voice the consultant's lines with an ElevenLabs voice instead, for example
 *                        a clone of your own voice made in the ElevenLabs app
 *   --recordings=FOLDER  use your own recordings for any line that has one: FOLDER/l01.m4a,
 *                        FOLDER/l05.ogg ... (any audio format). Default folder: recordings/.
 *                        Each one gets a light cleanup (rumble, steady noise), then is
 *                        trimmed and levelled. No API key is needed when every other line is cached.
 *
 * The request shapes follow the Gemini TTS interactions API and the kie.ai jobs API; Gemini audio
 * gets two repairs (an inner WAV header that clicks, a C2PA trailer that hisses).
 */
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import demoCall from "../src/cc/assets/demo-call.json";

type Line = (typeof demoCall.lines)[number];
type Voice = { name: string; style: string };

/**
 * One Gemini voice per speaker, with how they speak. Styles use positive phrasing only.
 * The style is sent as metadata, so it is never read aloud.
 */
const ACCENT = "English with a light, natural Polish accent";
const VOICES: Record<string, Voice> = {
  wiktor: {
    name: "Achird",
    style: `${ACCENT}, a warm and curious consultant leading a friendly discovery call, relaxed conversational pace`,
  },
  anna: {
    name: "Kore",
    style: `${ACCENT}, a confident, busy COO on a video call, clear and direct, natural pace`,
  },
  tomasz: {
    name: "Puck",
    style: `${ACCENT}, a head of sales describing a weekly chore, a little tired, wry, conversational`,
  },
  marta: {
    name: "Sulafat",
    style: `${ACCENT}, a practical and kind operations lead, warm, natural pace`,
  },
  piotr: {
    name: "Algenib",
    style: `${ACCENT}, a careful finance controller, dry and measured, quietly sceptical`,
  },
};

const RATE = 24000; // Hz, mono, 16-bit
const OUT_DIR = "public/audio";
const CACHE = "node_modules/.cache/demo-voices";
const argv = process.argv.slice(2);
const flag = (name: string) => argv.find(a => a.startsWith(`--${name}`));
const force = !!flag("force");
const only = flag("only=")?.slice("--only=".length).split(",") ?? null;
const sapiTest = !!flag("engine=sapi");
const recordingsDir =
  flag("recordings=")?.slice("--recordings=".length) ?? "recordings";
/** Your own recording of a line, if there is one (l01.m4a, l01.ogg, l01.wav ...). */
function recording(line: Line): string | null {
  if (!existsSync(recordingsDir)) return null;
  const file = readdirSync(recordingsDir).find(f =>
    f.toLowerCase().startsWith(`${line.id}.`),
  );
  return file ? join(recordingsDir, file) : null;
}
/**
 * Light cleanup for your recordings: cut rumble below 80 Hz and gently reduce steady noise, then
 * the usual trim and the same loudness as the Gemini clips. A stronger chain (EQ lift for clarity,
 * compression) was tried and rejected by ear: it also lifted the room noise.
 */
const POLISH = "highpass=f=80,afftdn=nr=8:nf=-55";
const key = (
  process.env.TTS_API_KEY ??
  process.env.GEMINI_API_KEY ??
  process.env.KIE_API_KEY ??
  ""
).trim();
const engine: "sapi" | "google" | "kie" = sapiTest
  ? "sapi"
  : key.startsWith("AIza")
    ? "google"
    : "kie";
const eleven =
  process.env.ELEVENLABS_API_KEY && process.env.ELEVENLABS_VOICE_ID
    ? {
        key: process.env.ELEVENLABS_API_KEY,
        voice: process.env.ELEVENLABS_VOICE_ID,
      }
    : null;
const GOOGLE_MODEL =
  process.env.GEMINI_TTS_MODEL ?? "gemini-3.8-flash-lite-tts";
const KIE_MODEL =
  process.env.KIE_TTS_MODEL ?? "google/gemini-3-8-flash-lite-tts";

function fail(message: string): never {
  console.error(`\n${message}\n`);
  process.exit(1);
}
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const hash = (...parts: string[]) =>
  createHash("sha1").update(parts.join("|")).digest("hex").slice(0, 12);

// ---------- Audio helpers ----------

const tag = (b: Uint8Array, at: number, t: string) =>
  at + 4 <= b.length && [...t].every((c, i) => b[at + i] === c.charCodeAt(0));

/** Gemini payload repairs: an inner WAV header clicks, a C2PA trailer hisses. */
function repairGeminiWav(bytes: Uint8Array): Uint8Array {
  if (!tag(bytes, 0, "RIFF") || !tag(bytes, 8, "WAVE")) return bytes;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let at = 12;
  while (at + 8 <= bytes.length) {
    const size = view.getUint32(at + 4, true);
    if (tag(bytes, at, "data")) {
      const start = at + 8;
      let pcm = bytes.subarray(start);
      // 1. A second RIFF header inside the data.
      if (tag(pcm, 0, "RIFF") && tag(pcm, 8, "WAVE")) {
        const inner = new DataView(pcm.buffer, pcm.byteOffset, pcm.byteLength);
        let i = 12;
        while (i + 8 <= pcm.length) {
          if (tag(pcm, i, "data")) {
            pcm = pcm.subarray(i + 8);
            break;
          }
          i += 8 + inner.getUint32(i + 4, true);
        }
      }
      // 2. "C2PA" + u32 length that runs to the end of the payload.
      const v = new DataView(pcm.buffer, pcm.byteOffset, pcm.byteLength);
      for (let i = pcm.length - 8; i >= 0; i--) {
        if (!tag(pcm, i, "C2PA")) continue;
        const end = i + 8 + v.getUint32(i + 4, true);
        if (end === pcm.length || end === pcm.length - 1) {
          pcm = pcm.subarray(0, i - (i % 2));
          break;
        }
      }
      const out = new Uint8Array(start + pcm.length - (pcm.length % 2));
      out.set(bytes.subarray(0, start));
      out.set(pcm.subarray(0, out.length - start), start);
      const o = new DataView(out.buffer);
      o.setUint32(4, out.length - 8, true);
      o.setUint32(at + 4, out.length - start, true);
      return out;
    }
    at += 8 + size + (size % 2);
  }
  return bytes;
}

function ffmpeg(args: string[]) {
  const run = Bun.spawnSync(["ffmpeg", "-y", "-loglevel", "error", ...args]);
  if (run.exitCode !== 0) fail(`ffmpeg failed: ${run.stderr.toString()}`);
}
const work = join(tmpdir(), `demo-voices-${process.pid}`);
mkdirSync(work, { recursive: true });
const s16 = ["-f", "s16le", "-ar", String(RATE), "-ac", "1"];
const samples = (raw: Buffer) =>
  new Int16Array(raw.buffer, raw.byteOffset, raw.byteLength >> 1).slice();

/** Any audio file (WAV or MP3) → 24 kHz mono 16-bit samples. */
function decode(bytes: Uint8Array, name: string): Int16Array {
  const src = join(work, `${name}.bin`),
    dst = join(work, `${name}.raw`);
  writeFileSync(src, repairGeminiWav(bytes));
  ffmpeg(["-i", src, ...s16, dst]);
  return samples(readFileSync(dst));
}
function filter(pcm: Int16Array, af: string, name: string): Int16Array {
  const src = join(work, `${name}-in.raw`),
    dst = join(work, `${name}-out.raw`);
  writeFileSync(
    src,
    new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength),
  );
  ffmpeg([...s16, "-i", src, "-af", af, ...s16, dst]);
  return samples(readFileSync(dst));
}
const seconds = (pcm: Int16Array) => pcm.length / RATE;
/** Start and end (seconds) of the speech in a clip: pauses under 0.25 s inside it are kept. */
function speechBounds(pcm: Int16Array, name: string): [number, number] {
  const src = join(work, `${name}-bounds.raw`);
  writeFileSync(
    src,
    new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength),
  );
  const run = Bun.spawnSync([
    "ffmpeg",
    "-hide_banner",
    "-nostats",
    ...s16,
    "-i",
    src,
    "-af",
    "silencedetect=n=-50dB:d=0.25",
    "-f",
    "null",
    "-",
  ]);
  const events = [
    ...run.stderr.toString().matchAll(/silence_(start|end): ([\d.]+)/g),
  ].map(m => [m[1], Number(m[2])] as const);
  let from = 0;
  let to = seconds(pcm);
  if (events[0]?.[0] === "start" && events[0][1] === 0 && events[1])
    from = events[1][1];
  if (events.at(-1)?.[0] === "start") to = events.at(-1)?.[1] ?? to;
  return [from, Math.max(from + 0.3, to)];
}
/** Integrated loudness (LUFS) of a clip. */
function loudness(pcm: Int16Array, name: string): number {
  const src = join(work, `${name}-measure.raw`);
  writeFileSync(
    src,
    new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength),
  );
  const run = Bun.spawnSync([
    "ffmpeg",
    "-hide_banner",
    "-nostats",
    ...s16,
    "-i",
    src,
    "-af",
    "ebur128",
    "-f",
    "null",
    "-",
  ]);
  const found = /I:\s+(-?[\d.]+) LUFS\s*\n\s*Threshold/.exec(
    run.stderr.toString(),
  );
  return found ? Number(found[1]) : -19;
}
/** Trims silence at both ends, keeping about 60 ms. */
const TRIM =
  "silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.06,areverse,silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.06,areverse";

// ---------- Engines ----------

async function google(text: string, v: Voice): Promise<Uint8Array> {
  const body = JSON.stringify({
    model: GOOGLE_MODEL,
    input: [
      {
        type: "user_input",
        content: [
          {
            type: "text",
            text,
            annotations: [{ type: "speech_metadata", style: v.style }],
          },
        ],
      },
    ],
    response_format: {
      type: "audio",
      mime_type: "audio/wav",
      sample_rate: RATE,
    },
    generation_config: { speech_config: [{ voice: v.name }] },
  });
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/interactions",
      {
        method: "POST",
        headers: { "x-goog-api-key": key, "content-type": "application/json" },
        body,
      },
    );
    const json = await res.json().catch(() => null);
    if (res.ok) {
      const data = json?.steps
        ?.flatMap((s: { content?: { data?: string }[] }) => s.content ?? [])
        .find((c: { data?: string }) => c.data)?.data;
      if (!data)
        fail(
          `Gemini answered without audio: ${JSON.stringify(json).slice(0, 300)}`,
        );
      return Buffer.from(data, "base64");
    }
    const message = json?.error?.message ?? res.statusText;
    if (res.status === 429 && attempt < 6) {
      const delay = json?.error?.details?.find(
        (d: { retryDelay?: string }) => d.retryDelay,
      )?.retryDelay;
      const wait = delay
        ? Math.ceil(Number.parseFloat(delay))
        : 10 * (attempt + 1);
      if (wait > 120)
        fail(
          "Gemini's daily text-to-speech limit for this key is used up. Run again tomorrow or use a key with billing. Clips made so far are kept.",
        );
      console.log(`  Gemini asks to slow down; waiting ${wait} s`);
      await sleep(wait * 1000);
      continue;
    }
    if (res.status >= 500 && attempt < 3) {
      await sleep(3000);
      continue;
    }
    fail(`Gemini refused the request (${res.status}): ${message}`);
  }
}

async function kie(text: string, v: Voice): Promise<Uint8Array> {
  const headers = {
    Authorization: `Bearer ${key}`,
    "content-type": "application/json",
  };
  const body = JSON.stringify({
    model: KIE_MODEL,
    input: {
      temperature: 0.7,
      speakers: [{ speaker_id: "Speaker 1", voice_name: v.name }],
      dialogue_turns: [{ speaker_id: "Speaker 1", text, style: v.style }],
    },
  });
  // kie fails about 1 in 10 short tasks on its side; one more task on the same model.
  for (let task = 0; task < 2; task++) {
    let taskId: string | undefined;
    for (let attempt = 0; attempt < 6 && !taskId; attempt++) {
      const res = await fetch("https://api.kie.ai/api/v1/jobs/createTask", {
        method: "POST",
        headers,
        body,
      });
      const json = await res.json().catch(() => ({}));
      if (res.status === 429 || json.code === 429) {
        await sleep(2000 * (attempt + 1));
        continue;
      }
      if (res.status === 401 || json.code === 401)
        fail("kie.ai refused the key (401).");
      if (
        !res.ok ||
        (json.code != null && json.code !== 200) ||
        !json.data?.taskId
      )
        fail(
          `kie.ai createTask failed (${res.status}, code ${json.code}): ${json.msg ?? ""}`,
        );
      taskId = json.data.taskId as string;
    }
    if (!taskId)
      fail("kie.ai is busy (429 on every try). Run again in a minute.");
    const started = Date.now();
    while (Date.now() - started < 300_000) {
      await sleep(Date.now() - started < 30_000 ? 1000 : 3000);
      const res = await fetch(
        `https://api.kie.ai/api/v1/jobs/recordInfo?taskId=${encodeURIComponent(taskId)}`,
        { headers: { Authorization: `Bearer ${key}` } },
      ).catch(() => null);
      const d = res?.ok ? (await res.json().catch(() => null))?.data : null;
      if (d?.state === "fail") break;
      if (d?.state !== "success") continue;
      const url = JSON.parse(d.resultJson ?? "{}")?.resultUrls?.[0];
      if (!url) fail("kie.ai finished without a result URL.");
      for (let i = 0; i < 3; i++) {
        const audio = await fetch(url).catch(() => null);
        if (audio?.ok) return new Uint8Array(await audio.arrayBuffer());
        await sleep(1000 * (i + 1));
      }
      fail("Could not download the kie.ai result.");
    }
    console.log("  kie.ai task failed; trying once more");
  }
  fail("kie.ai failed twice on the same line.");
}

async function elevenLabs(text: string): Promise<Uint8Array> {
  const res = await fetch(
    `https://api.elevenlabs.io/v1/text-to-speech/${eleven?.voice}`,
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "xi-api-key": eleven?.key ?? "",
        accept: "audio/mpeg",
      },
      body: JSON.stringify({
        text,
        model_id: "eleven_multilingual_v2",
        voice_settings: {
          stability: 0.5,
          similarity_boost: 0.85,
          use_speaker_boost: true,
        },
      }),
    },
  );
  if (!res.ok)
    fail(`ElevenLabs error ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return new Uint8Array(await res.arrayBuffer());
}

function sapi(text: string, speakerIndex: number, name: string): Uint8Array {
  const file = join(work, `${name}-sapi.wav`);
  const script = `Add-Type -AssemblyName System.Speech
$s = New-Object System.Speech.Synthesis.SpeechSynthesizer
$v = @($s.GetInstalledVoices() | ForEach-Object { $_.VoiceInfo.Name })
$s.SelectVoice($v[${speakerIndex} % $v.Count])
$s.SetOutputToWaveFile('${file}')
$s.Speak([Console]::In.ReadToEnd())
$s.Dispose()`;
  const run = Bun.spawnSync(
    ["powershell.exe", "-NoProfile", "-Command", script],
    {
      stdin: new TextEncoder().encode(text),
    },
  );
  if (run.exitCode !== 0)
    fail(`Windows speech failed: ${run.stderr.toString()}`);
  return readFileSync(file);
}

// ---------- Clips ----------

const speakerIds = demoCall.speakers.map(s => s.id);
const consultantId = demoCall.speakers.find(s => s.isConsultant)?.id;
const viaEleven = (l: Line) =>
  !!eleven && l.speakerId === consultantId && engine !== "sapi";

function clipPath(line: Line) {
  const v = VOICES[line.speakerId];
  const own = recording(line);
  const source = own
    ? `recording:${own}:${statSync(own).size}:${statSync(own).mtimeMs}:${POLISH}:bounds`
    : engine === "sapi"
      ? "sapi"
      : viaEleven(line)
        ? `eleven:${eleven?.voice}`
        : `gemini:${engine === "kie" ? KIE_MODEL : GOOGLE_MODEL}:${v.name}:${v.style}`;
  return join(CACHE, `${line.id}-${hash(source, line.text)}.raw`);
}
function cached(line: Line): Int16Array | null {
  return existsSync(clipPath(line))
    ? samples(readFileSync(clipPath(line)))
    : null;
}

async function makeClip(line: Line) {
  const own = recording(line);
  if (own) {
    // A fixed gain to the Gemini clips' loudness. (loudnorm here dropped the last half second.)
    const clean = filter(decode(readFileSync(own), line.id), POLISH, line.id);
    // Cut only the silence before the first and after the last word. silenceremove cut soft first
    // words ("Let's") and short pauses at the start of some takes.
    const [from, to] = speechBounds(clean, line.id);
    const trimmed = filter(
      clean,
      `atrim=start=${Math.max(0, from - 0.06).toFixed(3)}:end=${(to + 0.12).toFixed(3)}`,
      `${line.id}-trim`,
    );
    const gain = -19 - loudness(trimmed, line.id);
    const pcm = filter(
      trimmed,
      `volume=${gain.toFixed(1)}dB,alimiter=limit=0.8:level=disabled`,
      `${line.id}-level`,
    );
    if (seconds(pcm) < 0.3)
      fail(`The recording for ${line.id} is silent: ${own}`);
    writeFileSync(
      clipPath(line),
      new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength),
    );
    return;
  }
  const v = VOICES[line.speakerId];
  const bytes =
    engine === "sapi"
      ? sapi(line.text, speakerIds.indexOf(line.speakerId), line.id)
      : viaEleven(line)
        ? await elevenLabs(line.text)
        : engine === "kie"
          ? await kie(line.text, v)
          : await google(line.text, v);
  const pcm = filter(decode(bytes, line.id), TRIM, line.id);
  if (seconds(pcm) < 0.3) fail(`The clip for ${line.id} came back silent.`);
  writeFileSync(
    clipPath(line),
    new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength),
  );
}

async function makeClips() {
  mkdirSync(CACHE, { recursive: true });
  const todo = demoCall.lines.filter(l =>
    only ? only.includes(l.id) : force || !cached(l),
  );
  console.log(
    `${todo.length} of ${demoCall.lines.length} lines to voice (${todo.filter(l => recording(l)).length} from your recordings, the rest with ${engine}).`,
  );
  // kie runs tasks side by side (its limit is 20 new tasks per 10 s); Google goes one by one.
  const lanes = engine === "kie" ? 4 : 1;
  let next = 0,
    done = 0;
  await Promise.all(
    Array.from({ length: lanes }, async () => {
      while (next < todo.length) {
        const line = todo[next++];
        await makeClip(line);
        console.log(`  ${++done}/${todo.length} ${line.id} ${line.speakerId}`);
      }
    }),
  );
}

// ---------- Track ----------

function buildTrack() {
  const lines = demoCall.lines;
  const placed: { id: string; start: number; end: number }[] = [];
  const clips: { at: number; pcm: Int16Array }[] = [];
  let free = Number.NEGATIVE_INFINITY; // when the previous clip ends
  lines.forEach((line, i) => {
    let pcm = cached(line);
    if (!pcm) fail(`Missing clip for ${line.id}. Run the script again.`);
    const next = lines[i + 1]?.t ?? demoCall.durationSec;
    const window = next - line.t - 0.3;
    // A line that would run into the next speaker is spoken up to 15 % faster.
    if (window > 0 && seconds(pcm) > window) {
      const factor = Math.min(1.15, seconds(pcm) / window);
      if (factor > 1.02)
        pcm = filter(pcm, `atempo=${factor.toFixed(3)}`, `${line.id}-tempo`);
    }
    const at = Math.max(line.t, free + 0.2);
    clips.push({ at, pcm });
    placed.push({
      id: line.id,
      start: +at.toFixed(2),
      end: +(at + seconds(pcm)).toFixed(2),
    });
    free = at + seconds(pcm);
  });
  const total = Math.ceil(Math.max(free, demoCall.durationSec) + 1) * RATE;
  const mix = new Int16Array(total);
  for (const { at, pcm } of clips) mix.set(pcm, Math.round(at * RATE));

  mkdirSync(OUT_DIR, { recursive: true });
  const raw = join(work, "mix.raw");
  writeFileSync(raw, new Uint8Array(mix.buffer));
  ffmpeg([
    ...s16,
    "-i",
    raw,
    "-af",
    "loudnorm=I=-18:TP=-1.5:LRA=11",
    "-ar",
    "44100",
    "-c:a",
    "libmp3lame",
    "-b:a",
    "96k",
    join(OUT_DIR, "demo-call.mp3"),
  ]);
  const model =
    engine === "kie" ? KIE_MODEL : engine === "google" ? GOOGLE_MODEL : null;
  writeFileSync(
    join(OUT_DIR, "demo-call.json"),
    `${JSON.stringify({ engine, model, lines: placed }, null, 1)}\n`,
  );
  const late = placed.filter((p, i) => p.start - lines[i].t > 0.5);
  console.log(
    `\nWrote ${OUT_DIR}/demo-call.mp3 (${(total / RATE).toFixed(0)} s) and demo-call.json.`,
  );
  if (late.length)
    console.log(
      `${late.length} line(s) start a little after their transcript time: ${late.map(l => l.id).join(", ")}`,
    );
  if (engine === "sapi")
    console.log("Test voices only: delete public/audio before committing.");
}

const needsVoice = demoCall.lines.some(
  l => !recording(l) && (force || (only ? only.includes(l.id) : !cached(l))),
);
if (engine !== "sapi" && !key && needsVoice)
  fail(
    'No API key. Run:\n  $env:TTS_API_KEY = Read-Host -MaskInput "Gemini or kie.ai API key"; bun scripts/demo-voices.ts; Remove-Item Env:TTS_API_KEY',
  );
if (Bun.spawnSync(["ffmpeg", "-version"]).exitCode !== 0)
  fail("ffmpeg is not on PATH.");
try {
  await makeClips();
  buildTrack();
} finally {
  rmSync(work, { recursive: true, force: true });
}
