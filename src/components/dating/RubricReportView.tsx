import type { RubricReport } from "./reportTypes";

export function RubricReportView({ report }: { report: RubricReport }) {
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
