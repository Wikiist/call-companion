/**
 * Where a call's words come from. Every source ends in the same thing: lines with a speaker name
 * (when the source knows it) and text, fed to the matching engine one by one.
 *
 * Ready now:
 *  - browser microphone captions (captions.ts): no speaker names, everyone is "Speaker";
 *  - a pasted transcript or export: speaker names, so the People map knows who said what.
 *
 * Ready for Viktor to connect (each turns its transcript into TranscriptEntry[] and calls
 * live.importTranscript, or streams entries one by one for a live call):
 *  - Google Meet, Microsoft Teams, Zoom: their meeting transcripts or a meeting bot;
 *  - Fireflies, Fathom, Granola, Gong and other note-takers that Viktor already integrates with.
 */
export type TranscriptEntry = {
  speaker: string | null;
  text: string;
  t: number | null;
};

export type TranscriptSource = {
  id: string;
  label: string;
  /** "ready" works in this demo; "connect" needs Viktor's server connection. */
  status: "ready" | "connect";
  /** Whether the source knows who is speaking. */
  speakers: boolean;
  /** One line on how it would be connected. */
  how: string;
};

export const transcriptSources: TranscriptSource[] = [
  {
    id: "microphone",
    label: "Microphone (browser captions)",
    status: "ready",
    speakers: false,
    how: "Chrome turns your microphone into text, sentence by sentence. It cannot tell people apart.",
  },
  {
    id: "paste",
    label: "Paste a transcript",
    status: "ready",
    speakers: true,
    how: "Paste a Meet, Teams, Zoom or note-taker transcript. Lines like “Anna: …” keep who said what.",
  },
  {
    id: "google-meet",
    label: "Google Meet",
    status: "connect",
    speakers: true,
    how: "Meet's transcript (Google Meet REST API) after the call, or a meeting bot for live lines.",
  },
  {
    id: "microsoft-teams",
    label: "Microsoft Teams",
    status: "connect",
    speakers: true,
    how: "The meeting transcript from Microsoft Graph, or a Teams bot for live lines.",
  },
  {
    id: "zoom",
    label: "Zoom",
    status: "connect",
    speakers: true,
    how: "Zoom's cloud recording transcript, or real-time media streams for live lines.",
  },
  {
    id: "note-takers",
    label: "Fireflies, Fathom, Granola, Gong",
    status: "connect",
    speakers: true,
    how: "Viktor already connects to these note-takers: read the transcript when the call ends.",
  },
];

const clockToSeconds = (clock: string) =>
  clock
    .split(":")
    .map(Number)
    .reduce((total, part) => total * 60 + part, 0);

/**
 * Reads the common transcript layouts:
 *  "Anna: text", "[00:12] Anna: text", "00:12 Anna: text", "Anna (00:12): text",
 *  and the note-taker layout where a "Anna  00:12" line is followed by the text lines.
 * Lines without a speaker keep speaker null.
 */
export function parseTranscript(raw: string): TranscriptEntry[] {
  const out: TranscriptEntry[] = [];
  let current: { speaker: string; t: number | null } | null = null;
  const time = String.raw`(\d{1,2}:\d{2}(?::\d{2})?)`;
  const name = String.raw`([A-ZÀ-ŽĄĆĘŁŃÓŚŹŻ][\p{L}.'’-]*(?: [A-ZÀ-ŽĄĆĘŁŃÓŚŹŻ][\p{L}.'’-]*){0,3})`;
  const withName = new RegExp(
    String.raw`^\[?${time}?\]?\s*${name}\s*(?:\(${time}\))?\s*[:：]\s*(.+)$`,
    "u",
  );
  const header = new RegExp(String.raw`^${name}\s+${time}$`, "u");
  for (const rawLine of raw.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const m = withName.exec(line);
    if (m) {
      const t = m[1] ?? m[3];
      out.push({
        speaker: m[2],
        text: m[4].trim(),
        t: t ? clockToSeconds(t) : null,
      });
      current = null;
      continue;
    }
    const h = header.exec(line);
    if (h) {
      current = { speaker: h[1], t: clockToSeconds(h[2]) };
      continue;
    }
    const text = line.replace(/^\[?\d{1,2}:\d{2}(?::\d{2})?\]?\s*/, "");
    out.push({
      speaker: current?.speaker ?? null,
      text,
      t: current?.t ?? null,
    });
    if (current) current = { ...current, t: null };
  }
  return out.filter(e => e.text.length > 1);
}
