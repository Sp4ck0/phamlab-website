import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@convex/api";
import { GatedPage } from "../components/layout/GatedPage";

export function RpaPage() {
  return (
    <GatedPage check={api.rpa.checkRpaAccess} tab="/rpa">
      {(code) => <Rpa code={code} />}
    </GatedPage>
  );
}

function Rpa({ code }: { code: string }) {
  const runs = useQuery(api.rpa.recent, { code });
  const start = useMutation(api.rpa.start);
  const [targetCode, setTargetCode] = useState("");
  const [headless, setHeadless] = useState(false);
  const [target, setTarget] = useState<"mac" | "browserstack">("mac");
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      // BrowserStack has no window of ours to show or hide.
      await start({ code, targetCode, target, headless: target === "browserstack" || headless });
      setTargetCode("");
    } catch (err) {
      setError((err as { data?: string }).data ?? "Couldn't start the run.");
    }
  }

  return (
    <div style={{ maxWidth: 520, padding: "36px 0" }}>
      <h2 className="shead" style={{ marginTop: 0 }}>RPA</h2>
      <p className="sdek">Opens the site in a browser and types a code into the unlock form.{" "}
        {target === "mac" ? (
          "The worker must be running on your Mac."
        ) : (
          <>Watch the session in <a href="https://automate.browserstack.com/" target="_blank" rel="noreferrer">BrowserStack</a>. Its recording includes the typed code.</>
        )}</p>
      <form onSubmit={submit} style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 12 }}>
        <input
          type="password"
          autoComplete="off"
          aria-label="Code to type in"
          placeholder="Code to type in"
          value={targetCode}
          onChange={(e) => setTargetCode(e.target.value)}
          style={{ width: "100%", padding: "10px 14px", border: "1px solid var(--border)", borderRadius: 10, fontSize: 16, fontFamily: "inherit", background: "var(--card)", color: "var(--text-primary)" }}
        />
        <div style={{ display: "flex", gap: 8 }}>
          <button type="button" className="chip" aria-pressed={target === "mac"} onClick={() => setTarget("mac")}>This Mac</button>
          <button type="button" className="chip" aria-pressed={target === "browserstack"} onClick={() => setTarget("browserstack")}>BrowserStack</button>
        </div>
        {target === "mac" && <div style={{ display: "flex", gap: 8 }}>
          <button type="button" className="chip" aria-pressed={!headless} onClick={() => setHeadless(false)}>Live</button>
          <button type="button" className="chip" aria-pressed={headless} onClick={() => setHeadless(true)}>Headless</button>
        </div>}
        <button className="btn" type="submit" disabled={!targetCode.trim()}>Execute</button>
      </form>
      {error && <p className="sdek" style={{ color: "var(--danger)" }}>{error}</p>}
      {runs?.map((run) => (
        <div key={run._id} className="card" style={{ marginTop: 14 }}>
          <strong>{new Date(run._creationTime).toLocaleTimeString()} · {run.target === "browserstack" ? "BrowserStack" : run.headless ? "Headless" : "Live"} · {run.status}</strong>
          <ol style={{ margin: "8px 0 0 18px" }}>
            {run.steps.map((step, i) => <li key={i}>{step}</li>)}
          </ol>
        </div>
      ))}
    </div>
  );
}
