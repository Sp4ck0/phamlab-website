import type { FlagsReport, FlagItem } from "./reportTypes";

export function FlagsReportView({ report }: { report: FlagsReport }) {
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
