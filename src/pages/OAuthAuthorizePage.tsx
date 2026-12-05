import { useRef, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { useMutation, useQuery } from "convex/react";
import { api } from "@convex/api";
import { PageShell } from "../components/layout/PageShell";
import { PageLoading } from "../components/layout/PageLoading";
import { useAccessCode } from "../hooks/useAccessCode";
import { serverMessage } from "../lib/serverError";

function errorText(e: unknown) {
  const msg = e instanceof Error ? e.message : "";
  // Production redacts the text of a plain Error, so the backend throws a
  // ConvexError for what people should read (serverMessage). The regex still
  // covers a dev deployment, which shows plain Errors.
  const m = msg.match(/Uncaught Error: (.*?)(?: at |\n|$)/);
  return serverMessage(e, m?.[1] ?? "Something went wrong");
}

// The approval buttons are only offered when this page is the whole window.
export function OAuthAuthorizePage() {
  if (window.top === window.self) return <Authorize />;
  return (
    <PageShell>
      <p className="sdek">Open this page in its own tab to continue.</p>
    </PageShell>
  );
}

// Where an AI app (ChatGPT, Claude, …) sends someone to approve its connection.
// /oauth/authorize on the backend redirects here with ?request=<id>; Allow and
// Deny bounce the browser back to the app.
function Authorize() {
  const [params] = useSearchParams();
  const requestId = params.get("request");
  const { code: savedCode } = useAccessCode();
  // A code typed here is used for this approval only — it isn't saved, so it
  // doesn't change who the rest of the site thinks you are.
  const [entered, setEntered] = useState("");
  const [typedSession, setTypedSession] = useState<string>();
  const code = typedSession ?? savedCode;
  const attemptAccessCode = useMutation(api.trips.attemptAccessCode);
  const endSession = useMutation(api.trips.endSession);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const info = useQuery(api.oauth.getRequest, requestId ? { requestId, ...(code ? { code } : {}) } : "skip");
  const approve = useMutation(api.oauth.approve);
  const deny = useMutation(api.oauth.deny);

  async function go(fn: () => Promise<string>) {
    setBusy(true);
    setMessage("");
    try {
      const url = await fn();
      if (typedSession) await endSession({ code: typedSession }).catch(() => {});
      window.location.assign(url);
    } catch (e) {
      setMessage(errorText(e));
      setBusy(false);
    }
  }

  async function submitTyped(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const result = await attemptAccessCode({ code: entered.trim() });
      if (result.session) setTypedSession(result.session);
      else {
        setMessage(
          result.locked
            ? "Too many wrong codes just now. Try again in a few minutes."
            : "That code didn't work — double check it and try again."
        );
      }
    } catch (err) {
      setMessage(errorText(err));
    }
    setBusy(false);
  }

  // Using a code changes the query args, which makes `info` undefined for a
  // moment. Keep showing the last loaded view meanwhile.
  const last = useRef<typeof info>(undefined);
  if (info) last.current = info;
  const view = info ?? last.current;
  const reloading = info === undefined && view !== undefined;

  let body;
  if (view === undefined && requestId) {
    body = <PageLoading />;
  } else if (!requestId || info === null || view === undefined) {
    body = (
      <>
        <h2 className="shead" style={{ marginTop: 0 }}>
          Request expired
        </h2>
        <p className="sdek">This connection request is no longer valid. Start again from the app.</p>
      </>
    );
  } else {
    const canWrite = view.access === "write";
    body = (
      <>
        <h2 className="shead" style={{ marginTop: 0 }}>
          Connect {view.clientName}?
        </h2>
        {view.access === null && (
          <form onSubmit={(e) => void submitTyped(e)}>
            <p className="sdek">
              MCP access isn't turned on for your account. If you have an access code that includes it, enter it
              here.
            </p>
            <div style={{ display: "flex", gap: 10 }}>
              <input
                className="ai-input"
                placeholder="Access code"
                value={entered}
                onChange={(e) => setEntered(e.target.value)}
                aria-label="Access code"
              />
              <button className="btn" type="submit" disabled={busy || !entered.trim()}>
                Use code
              </button>
            </div>
          </form>
        )}
        {view.access !== null && (
          <>
            <p className="sdek">
              <strong>{view.clientName}</strong> is asking to connect to your trips. It will be able to:
            </p>
            <ul className="sdek" style={{ paddingLeft: 20 }}>
              <li>Look up your trips — days, flights, hotels, action items and weather</li>
              {canWrite && <li>Create and edit trips and action items</li>}
              {!canWrite && <li>Nothing else — this connection is read-only</li>}
            </ul>
            <p className="sdek">
              After you decide, you'll be sent back to <code>{view.redirectHost}</code>. Only approve apps you
              trust. You can disconnect it any time in Settings.
            </p>
            <div style={{ display: "flex", gap: 10 }}>
              <button
                className="btn"
                disabled={busy || reloading}
                onClick={() => void go(() => approve({ requestId: requestId!, ...(code ? { code } : {}) }))}
              >
                Allow
              </button>
              <button
                className="btn"
                disabled={busy}
                onClick={() => void go(() => deny({ requestId: requestId! }))}
              >
                Deny
              </button>
            </div>
          </>
        )}
        {message && (
          <p className="sdek" role="status">
            {message}
          </p>
        )}
      </>
    );
  }

  return (
    <PageShell>
      <div style={{ maxWidth: 480, margin: "80px auto", padding: "0 20px" }}>{body}</div>
    </PageShell>
  );
}
