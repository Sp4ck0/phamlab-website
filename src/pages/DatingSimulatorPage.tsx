import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useAction, useQuery } from "convex/react";
import { api } from "@convex/api";
import { DatingIntro } from "../components/dating/DatingIntro";
import { PageShell } from "../components/layout/PageShell";
import { PageLoading } from "../components/layout/PageLoading";
import { useAccessCode } from "../hooks/useAccessCode";
import { useRememberTab } from "../hooks/useRememberTab";
import { serverMessage } from "../lib/serverError";
import { loadDate, saveDate, type ChatMessage, type CoachingReport, type PersonaRow } from "../lib/datingDate";
import "../styles/dating.css";

interface RubricReport {
  overallRead: string;
  overallConfidence: "High" | "Moderate" | "Low" | "Insufficient";
  insights: { priority: string; insight: string; score: string; confidence: string; why: string }[];
  dynamics: {
    reciprocity: string;
    selfDisclosure: string;
    emotionalResponsiveness: string;
    humor: string;
    disagreement: string;
  };
  compatibility: { domain: string; userEvidence: string; fit: string }[];
  riskFlags: { flag: string; evidence: string; interpretation: string; confidence: string }[];
  positiveSignals: { signal: string; evidence: string; confidence: string }[];
  suggestedQuestions: { question: string; why: string }[];
  limits: string;
}

interface FlagsReport {
  overallSnapshot: string;
  greenSignals: { signal: string; evidence: string }[];
  redFlags: FlagItem[];
  yellowFlags: FlagItem[];
  doNotOverread: string[];
  clarifyingQuestions: string[];
  nextStepGuidance: string;
}

interface FlagItem {
  flag: string;
  evidence: string;
  interpretation: string;
  severity: number;
  confidence: number;
  alternativeExplanations: string[];
}

const SCORE_LABELS: { key: keyof CoachingReport["scores"]; label: string }[] = [
  { key: "warmth", label: "Warmth" },
  { key: "listening", label: "Listening" },
  { key: "play", label: "Play" },
  { key: "clarity", label: "Clarity" },
  { key: "curiosity", label: "Curiosity" },
  { key: "closing", label: "Closing" },
];

export function DatingSimulatorPage() {
  const { code } = useAccessCode();
  const isAuthorized = useQuery(api.dating.checkDatingAccess, code ? { code } : "skip");
  useRememberTab(isAuthorized ? "/dating-simulator" : null);

  // Without a code the query is skipped and useQuery returns undefined
  // forever — that must fall through to "Not authorized" below, not the
  // loading state, or a visitor with no code saved gets stuck on
  // "Loading…" indefinitely.
  if (code && isAuthorized === undefined) {
    return (
      <PageShell>
        <PageLoading />
      </PageShell>
    );
  }

  if (!isAuthorized) {
    return (
      <PageShell>
        <div style={{ padding: "80px 0" }}>
          <h2 className="shead" style={{ marginTop: 0 }}>
            Not authorized
          </h2>
          <p className="sdek">
            This page is restricted. <Link to="/unlock" style={{ color: "var(--accent-1)" }}>Enter a code</Link>.
          </p>
        </div>
      </PageShell>
    );
  }

  return (
    <PageShell>
      <DatingSimulator code={code!} />
    </PageShell>
  );
}

function DatingSimulator({ code }: { code: string }) {
  const [date, setDate] = useState(loadDate);
  // Only a date picked just now has its opening line spoken; a restored one stays quiet.
  const [justPicked, setJustPicked] = useState(false);
  // The intro lies over whichever view is showing, so closing it returns there untouched.
  const [intro, setIntro] = useState(false);
  const about = () => setIntro(true);

  useEffect(() => saveDate(date), [date]);

  function leave() {
    setDate(null);
    setJustPicked(false);
  }

  function view() {
    if (!date) {
      return (
        <PersonaSelect
          code={code}
          onAbout={about}
          onSelect={(persona, opener) => {
            setJustPicked(true);
            setDate({ persona, messages: [{ role: "assistant", content: opener }], report: null });
          }}
        />
      );
    }

    if (date.report) {
      return (
        <ReportView
          code={code}
          persona={date.persona}
          transcript={date.messages}
          coachingReport={date.report}
          onAbout={about}
          onContinue={() => {
            setJustPicked(false);
            setDate({ ...date, report: null });
          }}
          onLeave={leave}
        />
      );
    }

    return (
      <ChatScreen
        code={code}
        persona={date.persona}
        messages={date.messages}
        speakOpener={justPicked}
        onAbout={about}
        onMessagesChange={(messages) => setDate((d) => d && { ...d, messages })}
        onReport={(report) => setDate((d) => d && { ...d, report })}
        onLeave={leave}
      />
    );
  }

  return (
    <>
      {view()}
      {intro && <DatingIntro onClose={() => setIntro(false)} />}
    </>
  );
}

function AboutButton({ onClick, disabled }: { onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" className="btn date-about" disabled={disabled} onClick={onClick}>
      ✦ About
    </button>
  );
}

/** "Back" to the partner list, which asks first when there is a conversation to lose. */
function LeaveDate({ ask, disabled, onLeave }: { ask: boolean; disabled?: boolean; onLeave: () => void }) {
  const [asking, setAsking] = useState(false);

  if (!asking) {
    return (
      <button type="button" className="date-leave" disabled={disabled} onClick={() => (ask ? setAsking(true) : onLeave())}>
        Back
      </button>
    );
  }

  return (
    <div className="date-confirm" role="alertdialog" aria-label="Go back to the partner list?">
      <span>Go back to the partner list? This date will be cleared.</span>
      <button type="button" className="btn" onClick={() => setAsking(false)} autoFocus>
        Cancel
      </button>
      <button type="button" className="btn date-confirm-leave" disabled={disabled} onClick={onLeave}>
        Go back
      </button>
    </div>
  );
}

function PersonaSelect({
  code,
  onSelect,
  onAbout,
}: {
  code: string;
  onSelect: (persona: PersonaRow, opener: string) => void;
  onAbout: () => void;
}) {
  const personas = useQuery(api.dating.listPersonas, { code }) as PersonaRow[] | undefined;
  const chat = useAction(api.datingActions.chat);
  const [starting, setStarting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function pick(p: PersonaRow) {
    setStarting(p.id);
    setError(null);
    try {
      const { reply } = await chat({ code, personaId: p.id, history: [] });
      onSelect(p, reply);
    } catch (err) {
      setError(serverMessage(err, err instanceof Error ? err.message : "Couldn't start the conversation."));
      setStarting(null);
    }
  }

  return (
    <div style={{ padding: "40px 0 0" }}>
      <div className="date-title">
        <h2 className="shead" style={{ marginTop: 0 }}>
          Dating Simulator
        </h2>
        <AboutButton onClick={onAbout} />
      </div>
      <p className="sdek">
        You're on a first date, in person: you've just sat down together at a café. This isn't a dating app chat, so type
        what you'd say out loud. Pick a partner, they talk first. Practice being warm, clear, curious. Hit Finish date
        anytime for instant feedback on Warmth / Listening / Play / Clarity / Curiosity / Closing.
      </p>
      {error && <p style={{ color: "var(--danger)", fontSize: 13 }}>{error}</p>}
      {personas === undefined && (
        <div className="sdek" role="status" aria-label="Loading">
          <div className="boot-spinner boot-spinner--sm" />
        </div>
      )}
      <div style={{ display: "grid", gap: 12, marginTop: 14, maxWidth: 560 }}>
        {personas?.map((p) => (
          <button
            key={p.id}
            type="button"
            className="card"
            disabled={starting !== null}
            onClick={() => pick(p)}
            style={{ textAlign: "left", cursor: "pointer", opacity: starting && starting !== p.id ? 0.5 : 1 }}
          >
            <div className="cmain" style={{ fontSize: 16 }}>
              {p.name}, {p.age}
            </div>
            <div className="sdek" style={{ margin: "4px 0 0" }}>
              {p.blurb}
            </div>
            {starting === p.id && <div className="sdek" style={{ marginTop: 6 }}>Starting…</div>}
          </button>
        ))}
      </div>
    </div>
  );
}

function ChatScreen({
  code,
  persona,
  messages,
  speakOpener,
  onMessagesChange,
  onReport,
  onLeave,
  onAbout,
}: {
  code: string;
  persona: PersonaRow;
  messages: ChatMessage[];
  speakOpener: boolean;
  onMessagesChange: (messages: ChatMessage[]) => void;
  onReport: (report: CoachingReport) => void;
  onLeave: () => void;
  onAbout: () => void;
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
      setError(serverMessage(err, err instanceof Error ? err.message : "They didn't reply — try again."));
    } finally {
      setSending(false);
    }
  }

  async function sendMessage(text: string) {
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    const next = [...messages, { role: "user" as const, content: trimmed }];
    onMessagesChange(next);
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
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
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
          const buf = await blob.arrayBuffer();
          const { text } = await transcribe({ code, audio: buf });
          if (text) await sendMessage(text);
        } catch (err) {
          setError(serverMessage(err, err instanceof Error ? err.message : "Couldn't transcribe that."));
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
      setError(serverMessage(err, err instanceof Error ? err.message : "Couldn't generate the report."));
      setGrading(false);
    }
  }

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
          <button className="btn date-primary" onClick={endAndGrade} disabled={grading || sending || !said}>
            {grading ? "Grading…" : "Finish date"}
          </button>
          {/* Not while recording: the intro would cover the stop button. */}
          <AboutButton onClick={onAbout} disabled={recording} />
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
          <button type="button" className="btn date-retry" onClick={() => requestReply(messages)} disabled={grading}>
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
          disabled={sending || grading}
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
        <button className="btn" type="submit" aria-label="Send" disabled={sending || grading || !draft.trim()}>
          <span className="date-send-text">Send</span>
          <span className="date-send-icon">
            <IconSend />
          </span>
        </button>
      </form>
    </div>
  );
}

type ReportTab = "coaching" | "rubric" | "flags";

function ReportView({
  code,
  persona,
  transcript,
  coachingReport,
  onContinue,
  onLeave,
  onAbout,
}: {
  code: string;
  persona: PersonaRow;
  transcript: ChatMessage[];
  coachingReport: CoachingReport;
  onContinue: () => void;
  onLeave: () => void;
  onAbout: () => void;
}) {
  const generateRubricReport = useAction(api.datingActions.generateRubricReport);
  const generateFlagsReport = useAction(api.datingActions.generateFlagsReport);
  const [tab, setTab] = useState<ReportTab>("coaching");
  const [rubricReport, setRubricReport] = useState<RubricReport | null>(null);
  const [flagsReport, setFlagsReport] = useState<FlagsReport | null>(null);
  const [loadingTab, setLoadingTab] = useState<ReportTab | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function selectTab(next: ReportTab) {
    setTab(next);
    setError(null);
    if (next === "rubric" && !rubricReport) {
      setLoadingTab("rubric");
      try {
        const result = await generateRubricReport({ code, personaId: persona.id, transcript });
        setRubricReport(result as RubricReport);
      } catch (err) {
        setError(serverMessage(err, err instanceof Error ? err.message : "Couldn't generate the rubric report."));
      } finally {
        setLoadingTab(null);
      }
    }
    if (next === "flags" && !flagsReport) {
      setLoadingTab("flags");
      try {
        const result = await generateFlagsReport({ code, personaId: persona.id, transcript });
        setFlagsReport(result as FlagsReport);
      } catch (err) {
        setError(serverMessage(err, err instanceof Error ? err.message : "Couldn't generate the flags report."));
      } finally {
        setLoadingTab(null);
      }
    }
  }

  return (
    <div style={{ padding: "40px 0 0", maxWidth: 640 }}>
      <div className="date-title">
        <h2 className="shead" style={{ marginTop: 0 }}>
          Date report — {persona.name}
        </h2>
        <AboutButton onClick={onAbout} />
      </div>

      <div style={{ display: "flex", gap: 8, marginBottom: 16, flexWrap: "wrap" }}>
        <button className="btn" aria-pressed={tab === "coaching"} onClick={() => selectTab("coaching")}>
          Your coaching
        </button>
        <button className="btn" aria-pressed={tab === "rubric"} onClick={() => selectTab("rubric")} aria-busy={loadingTab === "rubric"}>
          Partner rubric
          {loadingTab === "rubric" && <span className="boot-spinner boot-spinner--sm" aria-hidden="true" style={{ marginLeft: 8 }} />}
        </button>
        <button className="btn" aria-pressed={tab === "flags"} onClick={() => selectTab("flags")} aria-busy={loadingTab === "flags"}>
          Partner flags
          {loadingTab === "flags" && <span className="boot-spinner boot-spinner--sm" aria-hidden="true" style={{ marginLeft: 8 }} />}
        </button>
      </div>

      {error && <p style={{ color: "var(--danger)", fontSize: 13, marginBottom: 16 }}>{error}</p>}

      {tab === "coaching" && <CoachingReportView report={coachingReport} />}
      {tab === "rubric" && (rubricReport ? <RubricReportView report={rubricReport} /> : loadingTab === "rubric" ? <p className="sdek">Analyzing…</p> : null)}
      {tab === "flags" && (flagsReport ? <FlagsReportView report={flagsReport} /> : loadingTab === "flags" ? <p className="sdek">Analyzing…</p> : null)}

      <div className="date-report-actions">
        <button className="btn date-primary" onClick={onContinue}>
          Continue the conversation
        </button>
        <LeaveDate ask onLeave={onLeave} />
      </div>
    </div>
  );
}

function CoachingReportView({ report }: { report: CoachingReport }) {
  return (
    <div>
      <div className="card" style={{ display: "grid", gap: 10, marginBottom: 16 }}>
        {SCORE_LABELS.map(({ key, label }) => (
          <div key={key} style={{ display: "grid", gap: 4 }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
              <span className="ctype">{label}</span>
              <span>{report.scores[key] === null ? "—" : `${report.scores[key]}/10`}</span>
            </div>
            <div style={{ height: 8, borderRadius: 4, background: "var(--border)", overflow: "hidden" }}>
              <div
                style={{
                  height: "100%",
                  width: `${Math.max(0, Math.min(10, report.scores[key] ?? 0)) * 10}%`,
                  background: "var(--accent-1)",
                }}
              />
            </div>
          </div>
        ))}
      </div>

      <p className="sdek">{report.summary}</p>

      <div style={{ display: "grid", gap: 16, marginTop: 8 }}>
        {report.strengths.length > 0 && (
          <div>
            <div className="ctype" style={{ marginBottom: 6 }}>
              Strengths
            </div>
            <ul style={{ margin: 0, paddingLeft: 20 }}>
              {report.strengths.map((s, i) => (
                <li key={i} className="sdek">
                  {s}
                </li>
              ))}
            </ul>
          </div>
        )}
        <div>
          <div className="ctype" style={{ marginBottom: 6 }}>
            Try next time
          </div>
          <ul style={{ margin: 0, paddingLeft: 20 }}>
            {report.tryNext.map((s, i) => (
              <li key={i} className="sdek">
                {s}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

function RubricReportView({ report }: { report: RubricReport }) {
  return (
    <div style={{ display: "grid", gap: 16 }}>
      <div>
        <p className="sdek" style={{ margin: 0 }}>
          {report.overallRead}
        </p>
        <p className="sdek" style={{ margin: "4px 0 0", fontStyle: "italic" }}>
          Overall evidence confidence: {report.overallConfidence}
        </p>
      </div>

      <div>
        <div className="ctype" style={{ marginBottom: 6 }}>
          Prioritized insights
        </div>
        <div style={{ display: "grid", gap: 8 }}>
          {report.insights.map((ins, i) => (
            <div key={i} className="card" style={{ padding: 12 }}>
              <div className="date-split">
                <span className="ctype">{ins.priority}</span>
                <span>
                  {ins.score === "Unknown" ? "Unknown" : `${ins.score}/5`} · {ins.confidence} confidence
                </span>
              </div>
              <p className="sdek" style={{ margin: 0 }}>
                {ins.insight}
              </p>
              <p className="sdek" style={{ margin: "4px 0 0", opacity: 0.8 }}>
                {ins.why}
              </p>
            </div>
          ))}
        </div>
      </div>

      <div>
        <div className="ctype" style={{ marginBottom: 6 }}>
          Conversation dynamics
        </div>
        <div className="card" style={{ display: "grid", gap: 8, padding: 12 }}>
          <div>
            <strong style={{ fontSize: 13 }}>Reciprocity: </strong>
            <span className="sdek">{report.dynamics.reciprocity}</span>
          </div>
          <div>
            <strong style={{ fontSize: 13 }}>Self-disclosure: </strong>
            <span className="sdek">{report.dynamics.selfDisclosure}</span>
          </div>
          <div>
            <strong style={{ fontSize: 13 }}>Emotional responsiveness: </strong>
            <span className="sdek">{report.dynamics.emotionalResponsiveness}</span>
          </div>
          <div>
            <strong style={{ fontSize: 13 }}>Humor: </strong>
            <span className="sdek">{report.dynamics.humor}</span>
          </div>
          <div>
            <strong style={{ fontSize: 13 }}>Disagreement: </strong>
            <span className="sdek">{report.dynamics.disagreement}</span>
          </div>
        </div>
      </div>

      {report.compatibility.length > 0 && (
        <div>
          <div className="ctype" style={{ marginBottom: 6 }}>
            Compatibility dashboard
          </div>
          <div style={{ display: "grid", gap: 8 }}>
            {report.compatibility.map((c, i) => (
              <div key={i} className="card" style={{ padding: 12 }}>
                <div className="ctype" style={{ marginBottom: 4 }}>
                  {c.domain}
                </div>
                <p className="sdek" style={{ margin: 0 }}>
                  {c.userEvidence}
                </p>
                <p className="sdek" style={{ margin: "4px 0 0", opacity: 0.8 }}>
                  Fit: {c.fit}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      <div>
        <div className="ctype" style={{ marginBottom: 6 }}>
          Risk and caution flags
        </div>
        {report.riskFlags.length === 0 ? (
          <p className="sdek" style={{ margin: 0 }}>No risk flags observed in this conversation.</p>
        ) : (
          <div style={{ display: "grid", gap: 8 }}>
            {report.riskFlags.map((f, i) => (
              <div key={i} className="card" style={{ padding: 12, borderColor: "var(--danger)" }}>
                <div className="ctype" style={{ marginBottom: 4 }}>
                  {f.flag} · {f.confidence} confidence
                </div>
                <p className="sdek" style={{ margin: 0 }}>
                  {f.evidence}
                </p>
                <p className="sdek" style={{ margin: "4px 0 0", opacity: 0.8 }}>
                  {f.interpretation}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      <div>
        <div className="ctype" style={{ marginBottom: 6 }}>
          Positive signals
        </div>
        <div style={{ display: "grid", gap: 8 }}>
          {report.positiveSignals.map((s, i) => (
            <div key={i} className="card" style={{ padding: 12 }}>
              <div className="ctype" style={{ marginBottom: 4 }}>
                {s.signal} · {s.confidence} confidence
              </div>
              <p className="sdek" style={{ margin: 0 }}>
                {s.evidence}
              </p>
            </div>
          ))}
        </div>
      </div>

      <div>
        <div className="ctype" style={{ marginBottom: 6 }}>
          Suggested questions
        </div>
        <ul style={{ margin: 0, paddingLeft: 20 }}>
          {report.suggestedQuestions.map((q, i) => (
            <li key={i} className="sdek" style={{ marginBottom: 6 }}>
              <strong>{q.question}</strong> — {q.why}
            </li>
          ))}
        </ul>
      </div>

      <p className="sdek" style={{ opacity: 0.8 }}>
        <strong>What this conversation cannot tell you: </strong>
        {report.limits}
      </p>
    </div>
  );
}

function FlagsReportView({ report }: { report: FlagsReport }) {
  return (
    <div style={{ display: "grid", gap: 16 }}>
      <p className="sdek" style={{ margin: 0 }}>
        {report.overallSnapshot}
      </p>

      <div>
        <div className="ctype" style={{ marginBottom: 6 }}>
          Green signals
        </div>
        <div style={{ display: "grid", gap: 8 }}>
          {report.greenSignals.map((s, i) => (
            <div key={i} className="card" style={{ padding: 12 }}>
              <div className="ctype" style={{ marginBottom: 4 }}>
                {s.signal}
              </div>
              <p className="sdek" style={{ margin: 0 }}>
                {s.evidence}
              </p>
            </div>
          ))}
        </div>
      </div>

      <FlagList title="Red flags" flags={report.redFlags} emptyText="No red flags observed in this conversation." />
      <FlagList title="Yellow flags" flags={report.yellowFlags} emptyText="No yellow flags observed in this conversation." />

      {report.doNotOverread.length > 0 && (
        <div>
          <div className="ctype" style={{ marginBottom: 6 }}>
            What not to overread
          </div>
          <ul style={{ margin: 0, paddingLeft: 20 }}>
            {report.doNotOverread.map((s, i) => (
              <li key={i} className="sdek">
                {s}
              </li>
            ))}
          </ul>
        </div>
      )}

      {report.clarifyingQuestions.length > 0 && (
        <div>
          <div className="ctype" style={{ marginBottom: 6 }}>
            Questions to clarify
          </div>
          <ul style={{ margin: 0, paddingLeft: 20 }}>
            {report.clarifyingQuestions.map((s, i) => (
              <li key={i} className="sdek">
                {s}
              </li>
            ))}
          </ul>
        </div>
      )}

      <p className="sdek" style={{ opacity: 0.8 }}>
        {report.nextStepGuidance}
      </p>
    </div>
  );
}

function FlagList({ title, flags, emptyText }: { title: string; flags: FlagItem[]; emptyText: string }) {
  return (
    <div>
      <div className="ctype" style={{ marginBottom: 6 }}>
        {title}
      </div>
      {flags.length === 0 ? (
        <p className="sdek" style={{ margin: 0 }}>{emptyText}</p>
      ) : (
        <div style={{ display: "grid", gap: 8 }}>
          {flags.map((f, i) => (
            <div key={i} className="card" style={{ padding: 12, borderColor: "var(--danger)" }}>
              <div className="date-split">
                <span className="ctype">{f.flag}</span>
                <span>
                  Severity {f.severity}/100 · Confidence {Math.round(f.confidence * 100)}%
                </span>
              </div>
              <p className="sdek" style={{ margin: 0 }}>
                {f.evidence}
              </p>
              <p className="sdek" style={{ margin: "4px 0 0", opacity: 0.8 }}>
                {f.interpretation}
              </p>
              {f.alternativeExplanations.length > 0 && (
                <p className="sdek" style={{ margin: "4px 0 0", opacity: 0.7, fontStyle: "italic" }}>
                  Alternative explanations: {f.alternativeExplanations.join("; ")}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function IconVolume2({ size = 18 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M11 5 6 9H2v6h4l5 4V5Z" />
      <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
      <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
    </svg>
  );
}

function IconVolumeX({ size = 18 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M11 5 6 9H2v6h4l5 4V5Z" />
      <line x1="22" y1="9" x2="16" y2="15" />
      <line x1="16" y1="9" x2="22" y2="15" />
    </svg>
  );
}

function IconSend({ size = 18 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M22 2 11 13" />
      <path d="M22 2 15 22l-4-9-9-4 20-7Z" />
    </svg>
  );
}

export function IconMic({ size = 18 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
      <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
      <line x1="12" y1="19" x2="12" y2="22" />
    </svg>
  );
}

export function IconStop({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" />
    </svg>
  );
}
