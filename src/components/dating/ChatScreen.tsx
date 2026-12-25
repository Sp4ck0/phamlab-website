import { useEffect, useRef, useState, type FormEvent } from "react";
import { useAction } from "convex/react";
import { api } from "@convex/api";
import { serverMessage } from "../../lib/serverError";
import { extractAcoustics } from "../../lib/voiceAcoustics";
import type { ChatMessage, CoachingReport, PersonaRow } from "../../lib/datingDate";
import { LeaveDate } from "./controls";
import type { VoiceTurn } from "./DeliveryReportView";
import { IconVolume2, IconVolumeX, IconSend, IconMic, IconStop } from "./icons";

export function ChatScreen({
  code,
  persona,
  messages,
  speakOpener,
  onMessagesChange,
  onVoiceTurn,
  onReport,
  onLeave,
}: {
  code: string;
  persona: PersonaRow;
  messages: ChatMessage[];
  speakOpener: boolean;
  onMessagesChange: (messages: ChatMessage[]) => void;
  onVoiceTurn: (turn: VoiceTurn) => void;
  onReport: (report: CoachingReport) => void;
  onLeave: () => void;
}) {
  const chat = useAction(api.datingActions.chat);
  const generateReport = useAction(api.datingActions.generateReport);
  const speak = useAction(api.datingActions.speak);
  const transcribe = useAction(api.datingActions.transcribe);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [grading, setGrading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [voiceOn, setVoiceOn] = useState(true);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const spokenCountRef = useRef(speakOpener ? 0 : messages.length);
  // False once this screen is gone, so a late reply, report or voice can't land in another date.
  const aliveRef = useRef(true);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const currentSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      currentSourceRef.current?.stop();
      const recorder = mediaRecorderRef.current;
      if (recorder?.state === "recording") {
        recorder.onstop = () => recorder.stream.getTracks().forEach((t) => t.stop());
        recorder.stop();
      }
    };
  }, []);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages.length, sending]);

  // Speak any assistant message that arrived since we last spoke — covers
  // both the opening line and every subsequent reply, without replaying on
  // unrelated re-renders. Web Audio API (decode + BufferSource) instead of
  // <audio src=blob:> — the latter can silently stall at readyState
  // HAVE_NOTHING for some responses; decodeAudioData is far more reliable.
  useEffect(() => {
    if (!voiceOn) return;
    const idx = messages.length - 1;
    if (idx < spokenCountRef.current) return;
    const last = messages[idx];
    if (!last || last.role !== "assistant") return;
    spokenCountRef.current = idx + 1;
    (async () => {
      try {
        const bytes = await speak({ code, personaId: persona.id, text: last.content });
        const ctx = audioCtxRef.current ?? (audioCtxRef.current = new AudioContext());
        if (ctx.state === "suspended") await ctx.resume();
        const decoded = await ctx.decodeAudioData((bytes as ArrayBuffer).slice(0));
        if (!aliveRef.current) return;
        currentSourceRef.current?.stop();
        const source = ctx.createBufferSource();
        source.buffer = decoded;
        source.connect(ctx.destination);
        currentSourceRef.current = source;
        source.start();
      } catch {
        // Voice is an enhancement, not critical — fail silently.
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages, voiceOn]);

  async function requestReply(history: ChatMessage[]) {
    setError(null);
    setSending(true);
    try {
      const { reply } = await chat({ code, personaId: persona.id, history });
      if (aliveRef.current) onMessagesChange([...history, { role: "assistant", content: reply }]);
    } catch (err) {
      setError(serverMessage(err, "They didn't reply — try again."));
    } finally {
      setSending(false);
    }
  }

  async function sendMessage(text: string, voice?: VoiceTurn) {
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    const next = [...messages, { role: "user" as const, content: trimmed }];
    onMessagesChange(next);
    if (voice) onVoiceTurn(voice);
    setDraft("");
    await requestReply(next);
  }

  async function toggleRecording() {
    if (recording) {
      mediaRecorderRef.current?.stop();
      setRecording(false);
      return;
    }
    setError(null);
    try {
      // Auto gain control would boost a trailing-off last word and hide the
      // volume fades the Delivery report measures.
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { autoGainControl: false } });
      const mimeType = MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "";
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
        setTranscribing(true);
        try {
          // Volume and pitch for the Delivery report; undefined if this browser can't decode
          // its own recording (pace and wording are still measured).
          const acoustics = await extractAcoustics(blob);
          const buf = await blob.arrayBuffer();
          const { text, voiceMetrics } = await transcribe({ code, audio: buf, mimeType: blob.type, acoustics });
          if (!aliveRef.current) return;
          if (text) await sendMessage(text, voiceMetrics ? { metrics: voiceMetrics, audio: blob } : undefined);
          else setError("Didn't catch any speech — try again.");
        } catch (err) {
          setError(serverMessage(err, "Couldn't transcribe that."));
        } finally {
          setTranscribing(false);
        }
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setError("Microphone access denied or unavailable.");
    }
  }

  async function send(e: FormEvent) {
    e.preventDefault();
    await sendMessage(draft);
  }

  async function endAndGrade() {
    setGrading(true);
    setError(null);
    try {
      const result = await generateReport({ code, personaId: persona.id, transcript: messages });
      if (aliveRef.current) onReport(result as CoachingReport);
    } catch (err) {
      setError(serverMessage(err, "Couldn't generate the report."));
      setGrading(false);
    }
  }

  // One message at a time: anything sent meanwhile would be lost once the recording is added.
  const speaking = recording || transcribing;
  const said = messages.some((m) => m.role === "user");
  // The last thing said is yours and nothing is on its way: the reply failed, or the page was left.
  const unanswered = !sending && messages[messages.length - 1]?.role === "user";

  return (
    <div className="date-chat">
      <header className="date-head">
        <div className="date-who">
          <h2>
            On a date with {persona.name}, {persona.age}
          </h2>
          <p>{persona.blurb}</p>
        </div>
        <div className="date-actions">
          <LeaveDate ask={said} disabled={grading} onLeave={onLeave} />
          <button className="btn date-primary" onClick={endAndGrade} disabled={grading || sending || speaking || !said}>
            {grading ? "Grading…" : "Finish date"}
          </button>
        </div>
      </header>

      <p className="date-scene">
        You've just sat down with {persona.name} at a café. Type what you'd say out loud.
      </p>

      <div ref={listRef} className="date-thread" role="log">
        {messages.map((m, i) => (
          <div key={i} className="date-row" data-role={m.role}>
            {m.role === "assistant" && (
              <span className="date-avatar" aria-hidden="true">
                {messages[i - 1]?.role === "assistant" ? "" : persona.name[0]}
              </span>
            )}
            <div className="date-bubble">{m.content}</div>
          </div>
        ))}
        {sending && (
          <div className="date-row" data-role="assistant">
            <span className="date-avatar" aria-hidden="true">
              {persona.name[0]}
            </span>
            <div className="date-bubble date-typing" aria-label={`${persona.name} is typing`}>
              <i />
              <i />
              <i />
            </div>
          </div>
        )}
        {unanswered && (
          <button type="button" className="btn date-retry" onClick={() => requestReply(messages)} disabled={grading || speaking}>
            No reply yet. Try again
          </button>
        )}
      </div>

      {error && <p className="date-error">{error}</p>}

      <form onSubmit={send} className="date-composer">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Say something…"
          aria-label="Your message"
          disabled={sending || grading || speaking}
        />
        <button
          type="button"
          className="btn"
          aria-pressed={voiceOn}
          onClick={() => setVoiceOn((v) => !v)}
          title={voiceOn ? "Turn voice off" : "Turn voice on"}
        >
          {voiceOn ? <IconVolume2 /> : <IconVolumeX />}
        </button>
        <button
          type="button"
          className="btn"
          aria-pressed={recording}
          data-recording={recording}
          onClick={toggleRecording}
          disabled={sending || grading || transcribing}
          title={recording ? "Stop recording" : "Speak your message"}
        >
          {recording ? <IconStop /> : transcribing ? "…" : <IconMic />}
        </button>
        <button className="btn" type="submit" aria-label="Send" disabled={sending || grading || speaking || !draft.trim()}>
          <span className="date-send-text">Send</span>
          <span className="date-send-icon">
            <IconSend />
          </span>
        </button>
      </form>
    </div>
  );
}
