// A prototype landing page for a visa appointment helper. Sign-in and checks are
// mocked; saving and charging a card go through Stripe in test mode. Nothing
// contacts the visa site, whose terms forbid automated access.
import { useEffect, useRef, useState } from "react";
import { api } from "@convex/api";
import { useAction } from "convex/react";
import { useSearchParams } from "react-router-dom";
import { GatedPage } from "../components/layout/GatedPage";
import "../styles/visa.css";

const CITIES: Record<string, string[]> = {
  Canada: ["Calgary", "Halifax", "Montreal", "Ottawa", "Quebec City", "Toronto", "Vancouver"],
  Mexico: ["Ciudad Juarez", "Guadalajara", "Hermosillo", "Matamoros", "Merida", "Mexico City", "Monterrey", "Nogales", "Nuevo Laredo", "Tijuana"],
  "United Kingdom": ["Belfast", "London"],
};

// Placeholder pricing: a sooner date costs more.
const WINDOWS = [
  { label: "Within 1 month", price: 120 },
  { label: "Within 3 months", price: 80 },
  { label: "Within 6 months", price: 50 },
];

const QUESTIONS = [
  ["Does this book on the real visa site?", "No. The site's Terms of Use forbid bots and scripts, and it can suspend accounts that use them. This is a demonstration of the experience only."],
  ["Is an earlier date guaranteed?", "No. Openings depend on the consulate, which is why payment would come only after success."],
  ["When would I be charged?", "Only after you have an earlier appointment. Saving a card charges nothing. This prototype runs Stripe in test mode, so no real money can move."],
  ["What happens to my details?", "Card details go straight to Stripe's own page. Your email and choices stay in this browser tab. The visa password is never saved or sent."],
];

export function VisaPage() {
  return (
    <GatedPage check={api.rpa.checkRpaAccess} tab="/rpa">
      {(code) => <Landing code={code} />}
    </GatedPage>
  );
}

// The app routes by hash, so in-page links scroll rather than change the address.
const show = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });

// Saving a card leaves the page for Stripe's, so the choices are kept for the way back.
const KEPT = "slotwatch";
function kept(): { email?: string; signedIn?: boolean; country?: string; city?: string; people?: number; within?: number } {
  try {
    return JSON.parse(sessionStorage.getItem(KEPT) ?? "{}");
  } catch {
    return {};
  }
}
const reason = (err: unknown) => (err as { data?: string }).data ?? "Stripe couldn't be reached. Try again.";

function Landing({ code }: { code: string }) {
  const [before] = useState(kept);
  const [email, setEmail] = useState(before.email ?? "");
  const [signedIn, setSignedIn] = useState(before.signedIn ?? false);
  const [country, setCountry] = useState(before.country ?? "Canada");
  const [city, setCity] = useState(before.city ?? CITIES.Canada[0]);
  const [people, setPeople] = useState(before.people ?? 1);
  const [within, setWithin] = useState(before.within ?? 0);
  const [mockCard, setMockCard] = useState(false);
  // Stripe sends the browser back with the checkout it just finished.
  const sessionId = useSearchParams()[0].get("card");
  const [card, setCard] = useState<{ amount: number } | null>(null);
  const [cardError, setCardError] = useState<string | null>(null);
  const [opening, setOpening] = useState(false);
  const startCardSave = useAction(api.visaPayments.startCardSave);
  const cardStatus = useAction(api.visaPayments.cardStatus);
  const cardSaved = mockCard || card !== null;
  const price = WINDOWS[within].price * people;

  useEffect(() => {
    if (signedIn) show("visa-order");
  }, [signedIn]);

  useEffect(() => {
    sessionStorage.setItem(KEPT, JSON.stringify({ email, signedIn, country, city, people, within }));
  }, [email, signedIn, country, city, people, within]);

  useEffect(() => {
    if (!sessionId) return;
    cardStatus({ code, sessionId }).then(setCard, (err) => setCardError(reason(err)));
  }, [code, sessionId, cardStatus]);

  async function saveCard() {
    setCardError(null);
    setOpening(true);
    try {
      window.location.assign(await startCardSave({ code, applicants: people, window: within }));
    } catch (err) {
      setCardError(reason(err));
      setOpening(false);
    }
  }

  const steps = [
    { title: "Sign in", text: "Create your account with an email address.", done: signedIn },
    { title: "Save a card", text: "Stripe holds it securely. Nothing is charged yet.", done: cardSaved },
    { title: "Set your dates", text: "Pick a city and the range you can attend.", done: false },
    { title: "Pay on success", text: "You're charged only once you have the earlier date.", done: false },
  ];

  return (
    <div className="visa">
      <div className="visa-top">
        <div className="visa-bar">
          <span className="visa-brand"><i aria-hidden="true" />SlotWatch</span>
          <nav aria-label="On this page">
            <button type="button" onClick={() => show("visa-how")}>How it works</button>
            <button type="button" onClick={() => show("visa-pricing")}>Pricing</button>
            <button type="button" onClick={() => show("visa-faq")}>Questions</button>
          </nav>
        </div>
        <header className="visa-hero">
          <div>
            <h1>Your U.S. visa appointment, sooner</h1>
            <p className="visa-lede">
              Choose your city and the dates that work. We keep watch for an earlier opening, and you pay only if you get
              one.
            </p>
            {signedIn ? (
              <button className="visa-go" type="button" onClick={() => show("visa-order")}>Continue your order</button>
            ) : (
              <form className="visa-signin" onSubmit={(e) => { e.preventDefault(); setSignedIn(true); }}>
                <input type="email" required aria-label="Email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
                <button className="visa-go" type="submit">Get started</button>
              </form>
            )}
            <p className="visa-fine">Prototype: sign-in and checks are simulated, and payment is in Stripe test mode. Use made-up details.</p>
          </div>
          <SampleSlip />
        </header>
      </div>

      {signedIn && (
        <section id="visa-order">
          <h2>Your order</h2>
          <p className="visa-intro">Signed in as {email} (pretend).</p>
          {cardSaved ? (
            <Order city={city} price={card ? card.amount / 100 : price} code={code} sessionId={card ? sessionId : null} />
          ) : (
            <div className="visa-split">
              <div className="visa-main">
                <h3>Save a card</h3>
                <p className="visa-intro">Stripe collects and holds your card on its own page. Nothing is charged until you have an earlier date. In test mode, use card 4242 4242 4242 4242, any future expiry and any CVC.</p>
                <p style={{ marginTop: 18 }}>
                  <button className="visa-go" type="button" onClick={saveCard} disabled={opening}>{opening ? "Opening Stripe…" : "Save a card with Stripe (test)"}</button>
                </p>
                {cardError && (
                  <p role="alert" style={{ marginTop: 12, color: "var(--danger)" }}>
                    {cardError}{" "}
                    <button type="button" className="chip" onClick={() => setMockCard(true)}>Continue without a card (mock)</button>
                  </p>
                )}
              </div>
              <div className="visa-aside">
                <span className="visa-muted">Charged today</span>
                <span className="visa-price">US$0</span>
              </div>
            </div>
          )}
        </section>
      )}

      <section id="visa-how">
        <h2>How it works</h2>
        <ol className="visa-steps">
          {steps.map((s) => (
            <li key={s.title} className={s.done ? "done" : undefined}><h3>{s.title}</h3>{s.text}</li>
          ))}
        </ol>
      </section>

      <section id="visa-pricing">
        <h2>Pay only when it works</h2>
        <p className="visa-intro">The sooner you need the date, the higher the fee. These are sample prices.</p>
        <div className="visa-split">
          <form className="visa-main visa-fields" onSubmit={(e) => e.preventDefault()}>
            <label>Country
              <select value={country} onChange={(e) => { setCountry(e.target.value); setCity(CITIES[e.target.value][0]); }}>
                {Object.keys(CITIES).map((c) => <option key={c}>{c}</option>)}
              </select>
            </label>
            <label>City
              <select value={city} onChange={(e) => setCity(e.target.value)}>
                {CITIES[country].map((c) => <option key={c}>{c}</option>)}
              </select>
            </label>
            <label className="visa-wide">Applicants<input type="number" min={1} max={8} value={people} onChange={(e) => setPeople(Math.min(8, Math.max(1, Number(e.target.value) || 1)))} /></label>
            <fieldset className="visa-wide">
              <legend style={{ marginBottom: 8 }}>How soon</legend>
              <div className="visa-pills">
                {WINDOWS.map((w, i) => (
                  <button key={w.label} type="button" aria-pressed={within === i} onClick={() => setWithin(i)}>{w.label}</button>
                ))}
              </div>
            </fieldset>
          </form>
          <div className="visa-aside">
            <span className="visa-muted">Due on success</span>
            <output className="visa-price" aria-live="polite">US${price}</output>
            <ul className="visa-lines">
              <li><span>City</span>{city}</li>
              <li><span>Applicants</span>{people}</li>
              <li><span>If no date is found</span>US$0</li>
            </ul>
          </div>
        </div>
      </section>

      <section id="visa-faq" className="visa-faq">
        <h2>Questions, answered plainly</h2>
        <div>
          {QUESTIONS.map(([q, a]) => (
            <details key={q}><summary>{q}</summary><p>{a}</p></details>
          ))}
        </div>
      </section>

      <footer className="visa-muted">
        <span className="visa-brand" style={{ color: "var(--text-primary)" }}>SlotWatch</span>
        <p>A prototype, not a live service. Not affiliated with or endorsed by the U.S. government or the official visa appointment site.</p>
      </footer>
    </div>
  );
}

// An illustration with made-up dates: March 2027 begins on a Monday.
function SampleSlip() {
  return (
    <figure className="visa-slip" aria-label="Sample: an appointment on 24 March moved to an earlier opening on 9 March">
      <div className="visa-move">
        <span className="old"><small>Booked</small><strong>24 Mar</strong></span>
        <b aria-hidden="true">→</b>
        <span className="new"><small>Earlier opening</small><strong>9 Mar</strong></span>
      </div>
      <div className="visa-days" aria-hidden="true">
        {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => <span className="head" key={i}>{d}</span>)}
        <span />
        {Array.from({ length: 31 }, (_, i) => i + 1).map((day) => (
          <span key={day} className={day === 9 ? "open" : day === 24 ? "was" : undefined}>{day}</span>
        ))}
      </div>
      <figcaption>Sample dates, March 2027</figcaption>
    </figure>
  );
}

const pause = () => 1500 + Math.random() * 1500;
const addDays = (date: string, days: number) => new Date(Date.parse(date) + days * 86_400_000).toISOString().slice(0, 10);

function Order({ city, price, code, sessionId }: { city: string; price: number; code: string; sessionId: string | null }) {
  const chargeSaved = useAction(api.visaPayments.chargeSaved);
  const [charge, setCharge] = useState<string | null>(null);
  const [charging, setCharging] = useState(false);

  async function chargeNow(id: string) {
    setCharging(true);
    try {
      const result = await chargeSaved({ code, sessionId: id });
      setCharge(result.status === "succeeded" ? `Charged US$${result.amount / 100} to the test card.` : `Stripe says the payment is: ${result.status}.`);
    } catch (err) {
      setCharge(reason(err));
    }
    setCharging(false);
  }

  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [steps, setSteps] = useState<string[]>([]);
  const [running, setRunning] = useState(false);
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  function testRun(e: React.FormEvent) {
    e.preventDefault();
    const inRange = addDays(from, Math.floor((Date.parse(to) - Date.parse(from)) / 86_400_000 / 2));
    const script = [
      "Opened the sign-in page",
      "Signed in",
      "Read the current appointment (sample)",
      `Checked open dates in ${city}`,
      `Sample opening found: ${inRange}. Nothing was changed.`,
    ];
    setSteps([]);
    setRunning(true);
    let at = 0;
    timers.current = script.map((_, i) => {
      at += pause();
      return window.setTimeout(() => {
        setSteps(script.slice(0, i + 1));
        if (i === script.length - 1) setRunning(false);
      }, at);
    });
  }

  return (
    <div className="visa-split">
      <form className="visa-main visa-fields" onSubmit={testRun} autoComplete="off">
        <h3 className="visa-wide">Your appointment account</h3>
        <label>Visa account email<input type="email" required autoComplete="off" /></label>
        <label>Visa account password<input type="password" required autoComplete="new-password" /></label>
        <label>Earliest date<input type="date" required value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label>Latest date<input type="date" required min={from} value={to} onChange={(e) => setTo(e.target.value)} /></label>
        <button className="visa-go visa-wide" type="submit" disabled={running}>{running ? "Running…" : "Test run (simulated)"}</button>
      </form>
      <div className="visa-aside">
        <h3>Test run</h3>
        <p className="visa-muted">{city}. US${price} due only on success. {sessionId ? "Test card saved with Stripe." : "Card saved (pretend)."}</p>
        {steps.length === 0 && !running && <p className="visa-muted">Fill in the form and run a test to see each step here.</p>}
        <ol className="visa-run" aria-live="polite">{steps.map((s) => <li key={s}>{s}</li>)}</ol>
        {sessionId && (
          <>
            <button className="visa-go" type="button" onClick={() => chargeNow(sessionId)} disabled={charging}>
              {charging ? "Charging…" : "Simulate success: charge test card"}
            </button>
            {charge && <p className="visa-muted" role="status">{charge}</p>}
          </>
        )}
      </div>
    </div>
  );
}
