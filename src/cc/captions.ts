/**
 * Live captions for mic mode (05-matching-engine.md, "Mic mode").
 *
 * The Live call talks to a CaptionSource, never to a speech API directly, so a
 * second provider (for example Viktor's server-side `startTranscription` with
 * `src/lib/viktor-speech`) can be added without touching the screen or the store.
 * The default provider is the browser's Web Speech API, as the spec asks.
 */
export type CaptionHandlers = {
  /** Audio capture started: the microphone permission was granted. */
  onStart: () => void;
  /** Text still being recognised; replace the previous interim text. */
  onInterim: (text: string) => void;
  /** One finished utterance: becomes a transcript line. */
  onFinal: (text: string) => void;
  /** The microphone permission was refused. */
  onBlocked: () => void;
  /** Captions stopped for any other reason (network, no device). */
  onError: (message: string) => void;
};
export type CaptionController = { start: () => void; stop: () => void };
export type CaptionSource = {
  id: string;
  label: string;
  supported: () => boolean;
  create: (handlers: CaptionHandlers) => CaptionController;
};

type RecognitionResult = { isFinal: boolean; 0: { transcript: string } };
type RecognitionEvent = {
  resultIndex: number;
  results: ArrayLike<RecognitionResult>;
};
type Recognition = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onresult: ((event: RecognitionEvent) => void) | null;
};
type RecognitionConstructor = new () => Recognition;

function recognitionConstructor(): RecognitionConstructor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: RecognitionConstructor;
    webkitSpeechRecognition?: RecognitionConstructor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export const browserCaptions: CaptionSource = {
  id: "browser",
  label: "Microphone (browser captions)",
  supported: () => recognitionConstructor() !== null,
  create(handlers) {
    const Ctor = recognitionConstructor();
    if (!Ctor) {
      return {
        start: () => handlers.onError("Captions need Chrome."),
        stop: () => {},
      };
    }
    let recording = false;
    let started = false;
    let recognition: Recognition | null = null;
    const open = () => {
      const r = new Ctor();
      r.continuous = true;
      r.interimResults = true;
      r.lang = "en-US";
      r.onstart = () => {
        if (!started) {
          started = true;
          handlers.onStart();
        }
      };
      r.onresult = event => {
        let interim = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          const text = result[0].transcript.trim();
          if (!text) continue;
          if (result.isFinal) handlers.onFinal(text);
          else interim = `${interim} ${text}`.trim();
        }
        handlers.onInterim(interim);
      };
      r.onerror = event => {
        if (
          event.error === "not-allowed" ||
          event.error === "service-not-allowed"
        ) {
          recording = false;
          handlers.onBlocked();
        } else if (event.error === "audio-capture") {
          recording = false;
          handlers.onError("No microphone found.");
        } else if (event.error === "network") {
          recording = false;
          handlers.onError("Captions lost the connection.");
        }
        // "no-speech" and "aborted" end the run; onend restarts it while recording.
      };
      r.onend = () => {
        // Chrome stops after a pause in speech: start again while still recording.
        if (recording) {
          try {
            r.start();
          } catch {
            recording = false;
            handlers.onError("Captions stopped.");
          }
        }
      };
      return r;
    };
    return {
      start() {
        recording = true;
        recognition = open();
        try {
          recognition.start();
        } catch {
          recording = false;
          handlers.onError("Captions could not start.");
        }
      },
      stop() {
        recording = false;
        recognition?.stop();
        recognition = null;
      },
    };
  },
};
