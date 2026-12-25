import { useState } from "react";
import { useAction } from "convex/react";
import { api } from "@convex/api";
import { serverMessage } from "../../lib/serverError";
import type { ChatMessage, CoachingReport, PersonaRow } from "../../lib/datingDate";
import type { RubricReport, FlagsReport } from "./reportTypes";
import { LeaveDate } from "./controls";
import { RubricReportView } from "./RubricReportView";
import { FlagsReportView } from "./FlagsReportView";
import { DeliveryReportView, type DeliveryReport, type VoiceTurn } from "./DeliveryReportView";

const SCORE_LABELS: { key: keyof CoachingReport["scores"]; label: string }[] = [
  { key: "warmth", label: "Warmth" },
  { key: "listening", label: "Listening" },
  { key: "play", label: "Play" },
  { key: "clarity", label: "Clarity" },
  { key: "curiosity", label: "Curiosity" },
  { key: "closing", label: "Closing" },
];

type ReportTab = "coaching" | "delivery" | "rubric" | "flags";

export function ReportView({
  code,
  persona,
  transcript,
  voiceTurns,
  coachingReport,
  onContinue,
  onLeave,
}: {
  code: string;
  persona: PersonaRow;
  transcript: ChatMessage[];
  voiceTurns: VoiceTurn[];
  coachingReport: CoachingReport;
  onContinue: () => void;
  onLeave: () => void;
}) {
  const generateRubricReport = useAction(api.datingActions.generateRubricReport);
  const generateFlagsReport = useAction(api.datingActions.generateFlagsReport);
  const summarizeDelivery = useAction(api.datingActions.summarizeDelivery);
  const [tab, setTab] = useState<ReportTab>("coaching");
  const [rubricReport, setRubricReport] = useState<RubricReport | null>(null);
  const [flagsReport, setFlagsReport] = useState<FlagsReport | null>(null);
  const [deliveryReport, setDeliveryReport] = useState<DeliveryReport | null>(null);
  const [loadingTab, setLoadingTab] = useState<ReportTab | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function selectTab(next: ReportTab) {
    setTab(next);
    setError(null);
    if (next === "delivery" && !deliveryReport) {
      setLoadingTab("delivery");
      try {
        const typedTurns = transcript.filter((m) => m.role === "user").length - voiceTurns.length;
        const result = await summarizeDelivery({ code, turns: voiceTurns.map((t) => t.metrics), typedTurns });
        setDeliveryReport(result);
      } catch (err) {
        setError(serverMessage(err, "Couldn't generate the delivery report."));
      } finally {
        setLoadingTab(null);
      }
    }
    if (next === "rubric" && !rubricReport) {
      setLoadingTab("rubric");
      try {
        const result = await generateRubricReport({ code, personaId: persona.id, transcript });
        setRubricReport(result as RubricReport);
      } catch (err) {
        setError(serverMessage(err, "Couldn't generate the rubric report."));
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
        setError(serverMessage(err, "Couldn't generate the flags report."));
      } finally {
        setLoadingTab(null);
      }
    }
  }

  return (
    <div style={{ padding: "40px 0 0", maxWidth: 640 }}>
      <h2 className="shead" style={{ marginTop: 0 }}>
        Date report — {persona.name}
      </h2>

      <div style={{ display: "flex", gap: 8, marginBottom: 16, flexWrap: "wrap" }}>
        <button className="btn" aria-pressed={tab === "coaching"} onClick={() => selectTab("coaching")}>
          Your coaching
        </button>
        {/* Only spoken turns are measured: a typed-only date has no delivery to report. */}
        {voiceTurns.length > 0 && (
          <button className="btn" aria-pressed={tab === "delivery"} onClick={() => selectTab("delivery")} aria-busy={loadingTab === "delivery"}>
            Delivery
            {loadingTab === "delivery" && <span className="boot-spinner boot-spinner--sm" aria-hidden="true" style={{ marginLeft: 8 }} />}
          </button>
        )}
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
      {tab === "delivery" &&
        (deliveryReport ? (
          <DeliveryReportView report={deliveryReport} recordings={voiceTurns.map((t) => t.audio)} />
        ) : loadingTab === "delivery" ? (
          <p className="sdek">Analyzing…</p>
        ) : null)}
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
