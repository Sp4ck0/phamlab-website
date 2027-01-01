import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuthActions } from "@convex-dev/auth/react";
import { useConvexAuth } from "convex/react";
import { PageLoading } from "../components/layout/PageLoading";
import { PageShell } from "../components/layout/PageShell";

// Set when leaving for Google, so that coming back signed out can say why.
const TRIED = "google-sign-in";

export function LoginPage() {
  const { signIn } = useAuthActions();
  const { isAuthenticated, isLoading } = useConvexAuth();
  const navigate = useNavigate();
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isLoading) return;
    if (isAuthenticated) {
      sessionStorage.removeItem(TRIED);
      navigate("/", { replace: true });
    } else if (sessionStorage.getItem(TRIED)) {
      sessionStorage.removeItem(TRIED);
      setError("You weren't signed in. Accounts are by invitation, so use the Google account for the invited email address.");
    }
  }, [isAuthenticated, isLoading, navigate]);

  async function google() {
    setError(null);
    setLeaving(true);
    sessionStorage.setItem(TRIED, "1");
    try {
      await signIn("google", { redirectTo: "/#/login" });
    } catch {
      sessionStorage.removeItem(TRIED);
      setError("Couldn't reach Google sign-in. Try again.");
      setLeaving(false);
    }
  }

  if (isLoading || isAuthenticated) {
    return (
      <PageShell>
        <PageLoading />
      </PageShell>
    );
  }

  return (
    <PageShell>
      <div style={{ maxWidth: 420, margin: "80px auto", padding: "0 20px" }}>
        <h2 className="shead" style={{ marginTop: 0 }}>Log in</h2>
        <p className="sdek">Accounts are by invitation.</p>
        <button className="btn btn--lg" type="button" onClick={google} disabled={leaving}>
          {leaving ? "Opening Google…" : "Continue with Google"}
        </button>
        {error && (
          <p className="sdek" role="alert" style={{ color: "var(--danger)", marginTop: 14 }}>{error}</p>
        )}
        <p className="sdek" style={{ marginTop: 28 }}>
          Have a trip code instead? <Link to="/unlock" style={{ color: "var(--accent-1)" }}>Enter it here</Link>
        </p>
      </div>
    </PageShell>
  );
}
