import { useEffect, useRef, useState } from "react";
import { GOALS, MAX_GOALS, PACES, loadPrefs, savePrefs, stepAfterTap, toggleGoal, toggleUnsure, type IntroPrefs } from "../../lib/datingIntro";
import "../../styles/datingIntro.css";

const SPLASH_MS = 1600;

/** The art panel beside each step. */
const SCENES = [
  { art: "💖", line: "Every conversation begins somewhere.", sub: "Practice without pressure." },
  { art: "💬", line: "Your story. Your pace.", sub: "Pick what matters to you." },
  { art: "📚", line: "Curiosity goes a long way.", sub: "Small habits matter." },
  { art: "📈", line: "Notice the small wins.", sub: "Patterns, not points." },
  { art: "🛡️", line: "People over points. Always.", sub: "Connection first." },
];

const REPLIES = [
  {
    id: "pivot",
    text: "Nice. So what do you do on weekends?",
    verdict: "A chance to connect 💡",
    why: "Friendly, but it changes the subject. Try noticing the win first.",
  },
  {
    id: "responsive",
    text: "That sounds so satisfying! What finally clicked?",
    verdict: "That builds on it ✨",
    why: "It acknowledges the win and asks something specific. There's more than one good way to do that.",
  },
];

const SOURCES = [
  { url: "https://pubmed.ncbi.nlm.nih.gov/28447835/", text: "Huang et al. (2017): asking questions and being liked" },
  {
    url: "https://www.sas.rochester.edu/psy/people/faculty/reis_harry/assets/pdf/ReisClarkHolmes_2004.pdf",
    text: "Reis, Clark and Holmes (2004): feeling that a partner is responsive",
  },
  { url: "https://pubmed.ncbi.nlm.nih.gov/15301629/", text: "Gable et al. (2004): sharing good news" },
];

/**
 * The Dating Simulator's introduction: a splash, then five steps. Mounted only while open, so a
 * replay starts from the top. A native <dialog>, so Esc, focus trapping and focus return come free.
 * Tapping either half of the window also moves between steps (the buttons do the same by keyboard).
 */
export function DatingIntro({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  // 0 is the splash; 1 to SCENES.length are the steps.
  const [step, setStep] = useState(0);
  const [prefs, setPrefs] = useState(loadPrefs);

  useEffect(() => {
    const el = dialog.current;
    if (el && !el.open) el.showModal();
  }, []);

  useEffect(() => {
    if (step > 0) {
      heading.current?.focus();
      return;
    }
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = setTimeout(() => setStep(1), still ? 0 : SPLASH_MS);
    return () => clearTimeout(timer);
  }, [step]);

  function update(next: IntroPrefs) {
    setPrefs(next);
    savePrefs(next);
  }

  const close = () => dialog.current?.close();

  function tap(e: React.MouseEvent<HTMLDialogElement>) {
    // Controls keep their own meaning, and dragging to select text isn't a tap.
    if ((e.target as Element).closest("button, a, input, label, select, textarea, summary")) return;
    if (window.getSelection()?.toString()) return;
    setStep(stepAfterTap(step, SCENES.length, e.clientX, window.innerWidth));
  }

  const scene = SCENES[step - 1];

  return (
    <dialog ref={dialog} className="intro" aria-label="About the Dating Simulator" onClose={onClose} onClick={tap}>
      <button type="button" className="intro-close" aria-label="Close introduction" onClick={close}>
        ✕
      </button>

      {!scene ? (
        <div className="intro-splash">
          <div className="intro-art" aria-hidden="true">
            <span>💗</span>
            <i>✦</i>
            <i>✧</i>
            <i>✦</i>
          </div>
          <h2>
            Practice <em>connection</em>
          </h2>
          <p>A little spark.</p>
          <button type="button" className="btn btn--lg intro-primary" onClick={() => setStep(1)}>
            Continue →
          </button>
        </div>
      ) : (
        <div className="intro-card">
          <aside className="intro-scene">
            <div className="intro-art" aria-hidden="true">
              <span key={scene.art}>{scene.art}</span>
              <i>✦</i>
              <i>✧</i>
              <i>✦</i>
            </div>
            <div>
              <strong>{scene.line}</strong>
              <p>{scene.sub}</p>
            </div>
          </aside>

          <section className="intro-main">
            <div className="intro-count">
              {step} of {SCENES.length}
            </div>
            <div className="intro-progress" aria-hidden="true">
              {SCENES.map((s, i) => (
                <i key={s.art} data-on={i < step || undefined} />
              ))}
            </div>

            {/* Keyed so each step starts scrolled to its top. */}
            <div className="intro-body" key={step}>
              {step === 1 && <Welcome heading={heading} />}
              {step === 2 && <Preferences heading={heading} prefs={prefs} onChange={update} />}
              {step === 3 && <Science heading={heading} />}
              {step === 4 && <Growth heading={heading} />}
              {step === 5 && <OurPromise heading={heading} />}
            </div>

            <footer className="intro-foot">
              {step > 1 && (
                <button type="button" className="btn btn--lg" onClick={() => setStep(step - 1)}>
                  ← Back
                </button>
              )}
              <button
                type="button"
                className="btn btn--lg intro-primary"
                onClick={() => (step < SCENES.length ? setStep(step + 1) : close())}
              >
                {step < SCENES.length ? "Continue →" : "Start practicing"}
              </button>
            </footer>
          </section>
        </div>
      )}
    </dialog>
  );
}

type HeadingRef = React.RefObject<HTMLHeadingElement | null>;

function Title({ heading, kicker, children }: { heading: HeadingRef; kicker: string; children: React.ReactNode }) {
  return (
    <>
      <div className="intro-kicker">{kicker}</div>
      <h2 ref={heading} tabIndex={-1}>
        {children}
      </h2>
    </>
  );
}

function Welcome({ heading }: { heading: HeadingRef }) {
  return (
    <>
      <Title heading={heading} kicker="Hey, you made it">
        Let's make <em>connection</em> feel a little easier.
      </Title>
      <p>
        This is a place to practice being yourself with someone new: staying curious, responding to what they actually
        say, and sharing something of your own. Your partners are fictional, so you can try things, fumble and try again.
      </p>
      <div className="intro-pills">
        <span>💬 Practice real skills</span>
        <span>🎈 No perfect answers</span>
        <span>🔎 Notice what you do</span>
      </div>
      <p className="intro-note">Real conversations are messy. That's fine here.</p>
    </>
  );
}

function Preferences({
  heading,
  prefs,
  onChange,
}: {
  heading: HeadingRef;
  prefs: IntroPrefs;
  onChange: (next: IntroPrefs) => void;
}) {
  const full = prefs.goals.length >= MAX_GOALS;
  return (
    <>
      <Title heading={heading} kicker="Make it yours">
        What would you like to <em>work on?</em>
      </Title>
      <p>Choose up to {MAX_GOALS}.</p>
      <div className="intro-goals">
        {GOALS.map((g) => {
          const on = prefs.goals.includes(g.id);
          return (
            <button
              key={g.id}
              type="button"
              className="intro-choice"
              aria-pressed={on}
              disabled={full && !on}
              onClick={() => onChange(toggleGoal(prefs, g.id))}
            >
              <strong>
                <span aria-hidden="true">{g.icon}</span> {g.name}
              </strong>
              <small>{g.desc}</small>
            </button>
          );
        })}
      </div>
      <div className="intro-row">
        <span className="intro-note" aria-live="polite">
          {prefs.goals.length} of {MAX_GOALS} selected
        </span>
        <button type="button" className="btn" aria-pressed={prefs.unsure} onClick={() => onChange(toggleUnsure(prefs))}>
          Not sure yet
        </button>
      </div>
      <h3>Your pace</h3>
      <div className="intro-row intro-row--start">
        {PACES.map((p) => (
          <button
            key={p.id}
            type="button"
            className="btn"
            aria-pressed={prefs.pace === p.id}
            onClick={() => onChange({ ...prefs, pace: p.id })}
          >
            {p.name}
          </button>
        ))}
      </div>
      <p className="intro-note">{PACES.find((p) => p.id === prefs.pace)?.desc}</p>
      <p className="intro-note">
        These are your preferences, saved in this browser. They don't change how partners act or how hard a date is.
      </p>
    </>
  );
}

function Science({ heading }: { heading: HeadingRef }) {
  const [answer, setAnswer] = useState<string | null>(null);
  const [sources, setSources] = useState(false);
  const picked = REPLIES.find((r) => r.id === answer);

  return (
    <>
      <Title heading={heading} kicker="Under the hood">
        A little <em>science.</em> A lot of heart.
      </Title>
      <p>Research suggests that asking follow-up questions and responding to what someone shares helps people feel heard.</p>
      <div className="intro-box">
        <strong>☕ Maya · a made-up example</strong>
        <p>“I finally fixed that tricky chapter I've been editing. Feels like a win!”</p>
      </div>
      <h3>Which reply builds on that?</h3>
      {REPLIES.map((r) => (
        <button
          key={r.id}
          type="button"
          className="intro-choice"
          aria-pressed={answer === r.id}
          onClick={() => setAnswer(r.id)}
        >
          {r.text}
        </button>
      ))}
      <div aria-live="polite">
        {picked && (
          <div className="intro-box">
            <strong>{picked.verdict}</strong>
            <p>{picked.why}</p>
          </div>
        )}
      </div>
      <button type="button" className="intro-link" aria-expanded={sources} onClick={() => setSources(!sources)}>
        {sources ? "Hide the research" : "See the research"}
      </button>
      {sources && (
        <div className="intro-box">
          <ul>
            {SOURCES.map((s) => (
              <li key={s.url}>
                <a href={s.url} target="_blank" rel="noopener noreferrer">
                  {s.text}
                </a>
              </li>
            ))}
          </ul>
          <p className="intro-note">
            These studies inform the practice. They don't validate this app's feedback, which is a rule-of-thumb reading,
            not a measure of attraction.
          </p>
        </div>
      )}
    </>
  );
}

function Growth({ heading }: { heading: HeadingRef }) {
  return (
    <>
      <Title heading={heading} kicker="Growth over perfection">
        Watch how you <em>show up.</em>
      </Title>
      <p>After a date, feedback points at things you did, so you have something concrete to try next time.</p>
      <figure className="intro-box intro-chart">
        <figcaption>
          <strong>Practice moments over time</strong>
          <span>Example, not your data</span>
        </figcaption>
        <svg viewBox="0 0 320 110" role="img" aria-label="Illustrative chart with made-up values">
          <path className="intro-grid" d="M10 25H310M10 60H310M10 95H310" />
          <path className="intro-area" d="M10 94L70 76L130 76L190 39L250 57L310 15V105H10Z" />
          <polyline points="10,94 70,76 130,76 190,39 250,57 310,15" />
        </svg>
      </figure>
      <div className="intro-habits">
        <div>
          <span aria-hidden="true">👂</span>Notice details
        </div>
        <div>
          <span aria-hidden="true">❓</span>Ask follow-ups
        </div>
        <div>
          <span aria-hidden="true">🌱</span>Share naturally
        </div>
      </div>
      <p className="intro-note">
        Progress isn't tracked over time yet, so yours starts empty. Doing something more often isn't proof you've
        improved, and none of this is a psychological test.
      </p>
    </>
  );
}

function OurPromise({ heading }: { heading: HeadingRef }) {
  return (
    <>
      <Title heading={heading} kicker="Our promise">
        Connection, <em>not perfection.</em>
      </Title>
      <p>This is for becoming a more thoughtful communicator, not for collecting points or learning to manipulate people.</p>
      <ul className="intro-promises">
        <li>
          <span aria-hidden="true">💗</span>
          <p>
            <strong>Fictional people.</strong> Partners aren't real dates, and their reactions are simulated.
          </p>
        </li>
        <li>
          <span aria-hidden="true">🔬</span>
          <p>
            <strong>Research-informed, not clinically validated.</strong> Feedback and scores are not attraction ratings,
            diagnoses or predictions.
          </p>
        </li>
        <li>
          <span aria-hidden="true">🔒</span>
          <p>
            <strong>Your words.</strong> What you type or say is sent to an AI service to play your partner and write
            feedback. The date in progress is kept in this browser, not saved to an account.
          </p>
        </li>
        <li>
          <span aria-hidden="true">🌿</span>
          <p>
            <strong>Your choice.</strong> Leave a date any time, and replay this intro to change your goals or pace.
          </p>
        </li>
      </ul>
    </>
  );
}
