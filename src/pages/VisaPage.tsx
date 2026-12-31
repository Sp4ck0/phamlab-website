// A prototype landing page for a visa appointment helper. Everything on it is
// mocked and stays in this component: nothing is saved or sent, and nothing
// contacts the visa site, whose terms forbid automated access.
import { useEffect, useRef, useState } from "react";
import { api } from "@convex/api";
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

export function VisaPage() {
  return (
    <GatedPage check={api.rpa.checkRpaAccess} tab="/rpa">
      {() => <Landing />}
    </GatedPage>
  );
}

function Landing() {
  const [email, setEmail] = useState("");
  const [signedIn, setSignedIn] = useState(false);
  const [country, setCountry] = useState("Canada");
  const [city, setCity] = useState(CITIES.Canada[0]);
  const [people, setPeople] = useState(1);
  const [within, setWithin] = useState(0);
  const [cardSaved, setCardSaved] = useState(false);
  const price = WINDOWS[within].price * people;

  const steps = [
    { title: "Sign in", text: "Create an account.", done: signedIn },
    { title: "Save a card", text: "Stripe holds it. Nothing is charged yet.", done: cardSaved },
    { title: "Set your dates", text: "Pick a city and the range you can attend.", done: false },
    { title: "Pay on success", text: "Charged only once you have the earlier date.", done: false },
  ];

  return (
    <div className="visa">
      <p className="visa-note" role="note">
        Prototype. Sign-in, payment and the test run are simulated. Nothing is saved or sent, and the visa site is never
        contacted. Use made-up details.
      </p>

      <header className="visa-hero">
        <div>
          <h1>Get an earlier U.S. visa appointment</h1>
          <p className="visa-lede">
            Tell us your city and the dates that work. The idea: we watch for an opening, so you don't refresh all day,
            and you pay only if you get one.
          </p>
          {signedIn ? (
            <p className="visa-done">Signed in as {email} (pretend).</p>
          ) : (
            <form className="visa-signin" onSubmit={(e) => { e.preventDefault(); setSignedIn(true); }}>
              <label>Email<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
              <button className="visa-go" type="submit">Sign in (mock)</button>
            </form>
          )}
        </div>
        <SampleCalendar />
      </header>

      <ol className="visa-steps">
        {steps.map((s) => (
          <li key={s.title} className={s.done ? "done" : undefined}><strong>{s.title}</strong>{s.text}</li>
        ))}
      </ol>

      {signedIn && (
        <section className="visa-panel">
          <h2>Payment</h2>
          {cardSaved ? (
            <p className="visa-done">Card saved (pretend). Nothing charged.</p>
          ) : (
            <button className="visa-go" type="button" onClick={() => setCardSaved(true)}>Save a card with Stripe (mock)</button>
          )}
        </section>
      )}

      {signedIn && cardSaved && <Order city={city} />}

      <section>
        <h2>What it would cost</h2>
        <div className="visa-panel visa-estimate">
          <form className="visa-fields" onSubmit={(e) => e.preventDefault()}>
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
            <label>Applicants<input type="number" min={1} max={8} value={people} onChange={(e) => setPeople(Math.min(8, Math.max(1, Number(e.target.value) || 1)))} /></label>
            <label>How soon
              <select value={within} onChange={(e) => setWithin(Number(e.target.value))}>
                {WINDOWS.map((w, i) => <option key={w.label} value={i}>{w.label}</option>)}
              </select>
            </label>
          </form>
          <div className="visa-price">
            <output aria-live="polite">US${price}</output>
            <span>on success, sample price</span>
          </div>
        </div>
      </section>

      <section>
        <h2>Questions</h2>
        <details>
          <summary>Does this book on the real visa site?</summary>
          <p>No. The site's Terms of Use forbid bots and scripts, and it can suspend accounts that use them.</p>
        </details>
        <details>
          <summary>Is an earlier date guaranteed?</summary>
          <p>No. Openings depend on the consulate, which is why payment would come only after success.</p>
        </details>
      </section>
    </div>
  );
}

// An illustration with made-up dates: March 2027 begins on a Monday.
function SampleCalendar() {
  return (
    <figure className="visa-cal" aria-label="Sample: an appointment on 24 March replaced by an earlier opening on 9 March">
      <header><strong>March 2027</strong><span>Sample</span></header>
      <div className="visa-days" aria-hidden="true">
        {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => <span className="head" key={i}>{d}</span>)}
        <span />
        {Array.from({ length: 31 }, (_, i) => i + 1).map((day) => (
          <span key={day} className={day === 9 ? "open" : day === 24 ? "was" : undefined}>{day}</span>
        ))}
      </div>
      <p>Booked for 24 March. An opening on 9 March is 15 days sooner.</p>
    </figure>
  );
}

const pause = () => 1500 + Math.random() * 1500;
const addDays = (date: string, days: number) => new Date(Date.parse(date) + days * 86_400_000).toISOString().slice(0, 10);

function Order({ city }: { city: string }) {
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
    <section className="visa-panel">
      <h2>Your appointment account</h2>
      <form className="visa-fields" onSubmit={testRun} autoComplete="off">
        <label>Visa account email<input type="email" required autoComplete="off" /></label>
        <label>Visa account password<input type="password" required autoComplete="new-password" /></label>
        <label>Earliest date<input type="date" required value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label>Latest date<input type="date" required min={from} value={to} onChange={(e) => setTo(e.target.value)} /></label>
        <button className="visa-go visa-wide" type="submit" disabled={running}>{running ? "Running…" : "Test run (simulated)"}</button>
      </form>
      {steps.length > 0 && <ol className="visa-run" aria-live="polite">{steps.map((s) => <li key={s}>{s}</li>)}</ol>}
    </section>
  );
}
