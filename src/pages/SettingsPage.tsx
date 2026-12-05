import { useState, useSyncExternalStore } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useConvexAuth, useQuery } from "convex/react";
import { useAuthActions } from "@convex-dev/auth/react";
import { api } from "@convex/api";
import { PageShell } from "../components/layout/PageShell";
import { PageLoading } from "../components/layout/PageLoading";
import { SettingsSection } from "../components/SettingsSection";
import { McpTokens } from "../components/McpTokens";
import { NotificationChannels } from "../components/NotificationChannels";
import { useAccessCode } from "../hooks/useAccessCode";
import { useSettings } from "../hooks/useSettings";
import { loadFollowAiReads, saveFollowAiReads, loadFollowAi, loadShowAiActivity, saveFollowAi, saveShowAiActivity, subscribeFollowAi } from "../lib/followAi";
import { saveCalendarApp, useCalendarApp } from "../lib/calendarApp";
import { clearLastTab, loadStartPage, saveStartPage } from "../lib/lastTab";
import { saveDistances, saveDistanceUnit, useDistancesOn, useDistanceUnit, useMyLocation, type MyLocation } from "../lib/myLocation";

const THEMES = [
  ["light", "Light"],
  ["dark", "Dark"],
  ["system", "System"],
] as const;

const START_PAGES = [
  ["last", "Last"],
  ["trips", "Trips"],
  ["boards", "Boards"],
] as const;

const LOCATION_STATUS: Record<MyLocation["status"], string> = {
  off: "",
  asking: "Waiting for your location…",
  ok: "Location found.",
  denied: "Location is blocked for this site in your browser settings.",
  unavailable: "Couldn't get your location.",
};

export function SettingsPage() {
  const { code, clear } = useAccessCode();
  const { theme, setTheme, tempUnit, setTempUnit } = useSettings();
  const themeChoice = theme ?? "system";
  const followAi = useSyncExternalStore(subscribeFollowAi, loadFollowAi);
  const followAiReads = useSyncExternalStore(subscribeFollowAi, loadFollowAiReads);
  const showAiActivity = useSyncExternalStore(subscribeFollowAi, loadShowAiActivity);
  const [startPage, setStartPage] = useState(loadStartPage);
  const distances = useDistancesOn();
  const distanceUnit = useDistanceUnit();
  // Watching here is what makes the browser ask for permission as soon as Distances is turned on.
  const location = useMyLocation(distances);
  const calendarApp = useCalendarApp();
  const { isAuthenticated } = useConvexAuth();
  const { signOut } = useAuthActions();
  const navigate = useNavigate();
  // undefined = loading, null = no grant (no code and not logged in).
  const settings = useQuery(api.settings.getSettings, code ? { code } : {});

  async function handleLogout() {
    clear();
    clearLastTab();
    if (isAuthenticated) await signOut();
    navigate("/unlock");
  }

  if (settings === undefined) {
    return (
      <PageShell>
        <PageLoading />
      </PageShell>
    );
  }

  if (settings === null) {
    return (
      <PageShell>
        <div style={{ padding: "80px 0" }}>
          <h2 className="shead" style={{ marginTop: 0 }}>
            Not signed in
          </h2>
          <p className="sdek">
            Settings are saved to your access.{" "}
            <Link to="/unlock" style={{ color: "var(--accent-1)" }}>
              Enter a code
            </Link>
            .
          </p>
        </div>
      </PageShell>
    );
  }

  return (
    <PageShell>
      <div style={{ padding: "40px 0" }}>
        <h2 className="shead" style={{ marginTop: 0 }}>
          Settings
        </h2>
        <SettingsSection title="Preferences">
          <div className="setting-row">
            <div>
              <div className="setting-label">Theme</div>
              <div className="sdek">
                Light, dark, or System to match your device. The sun/moon
                button in the menu switches it too.
              </div>
            </div>
            <div
              className="unit-toggle theme-toggle"
              role="radiogroup"
              aria-label="Theme"
              data-pos={THEMES.findIndex(([v]) => v === themeChoice)}
            >
              {THEMES.map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={themeChoice === value}
                  onClick={() => setTheme(value)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="setting-row">
            <div>
              <div className="setting-label">Temperature</div>
              <div className="sdek">Used for weather on days and the map.</div>
            </div>
            <button
              type="button"
              role="switch"
              className="unit-toggle"
              aria-checked={tempUnit === "C"}
              aria-label="Temperature unit, Celsius"
              onClick={() => setTempUnit(tempUnit === "F" ? "C" : "F")}
            >
              <span data-on={tempUnit === "F" ? "true" : undefined}>°F</span>
              <span data-on={tempUnit === "C" ? "true" : undefined}>°C</span>
            </button>
          </div>
          <div className="setting-row">
            <div>
              <div className="setting-label">Open the app at</div>
              <div className="sdek">
                Last is where you left off. Trips or Boards opens the one you
                had open last. Applies to this browser only.
              </div>
            </div>
            <div
              className="unit-toggle theme-toggle"
              role="radiogroup"
              aria-label="Open the app at"
              data-pos={START_PAGES.findIndex(([v]) => v === startPage)}
            >
              {START_PAGES.map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={startPage === value}
                  onClick={() => {
                    saveStartPage(value);
                    setStartPage(value);
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="setting-row">
            <div>
              <div className="setting-label">Calendar</div>
              <div className="sdek">
                Where the 📅 buttons add trip events. Choose Apple on an iPhone,
                iPad or Mac. Applies to this browser only.
              </div>
            </div>
            <button
              type="button"
              role="switch"
              className="unit-toggle calendar-toggle"
              aria-checked={calendarApp === "apple"}
              aria-label="Add events to Apple Calendar"
              onClick={() => saveCalendarApp(calendarApp === "apple" ? "google" : "apple")}
            >
              <span data-on={calendarApp === "google" ? "true" : undefined}>Google</span>
              <span data-on={calendarApp === "apple" ? "true" : undefined}>Apple</span>
            </button>
          </div>
          <div className="setting-row">
            <div>
              <div className="setting-label">Distances</div>
              <div className="sdek">
                Trip days show how far the current and next places are from you,
                and how far apart the others are, in a straight line. Your
                location is never saved or sent to us. Applies to this browser
                only.
              </div>
              <div className="sdek" role="status">{LOCATION_STATUS[location.status]}</div>
            </div>
            <button
              type="button"
              role="switch"
              className="unit-toggle"
              aria-checked={distances}
              aria-label="Show distances on this device"
              onClick={() => saveDistances(!distances)}
            >
              <span data-on={!distances ? "true" : undefined}>Off</span>
              <span data-on={distances ? "true" : undefined}>On</span>
            </button>
          </div>
          <div className="setting-row">
            <div>
              <div className="setting-label">Distance units</div>
              <div className="sdek">Used for distances on trip days. Applies to this browser only.</div>
            </div>
            <button
              type="button"
              role="switch"
              className="unit-toggle"
              aria-checked={distanceUnit === "km"}
              aria-label="Distance units, metric"
              onClick={() => saveDistanceUnit(distanceUnit === "mi" ? "km" : "mi")}
            >
              <span data-on={distanceUnit === "mi" ? "true" : undefined}>mi</span>
              <span data-on={distanceUnit === "km" ? "true" : undefined}>km</span>
            </button>
          </div>
          <div className="setting-row">
            <div>
              <div className="setting-label">Follow AI edits</div>
              <div className="sdek">
                When an AI assistant adds or changes something on a trip, or
                points at part of it, this device opens the trip, scrolls there
                and blinks it. Only the tab you used last moves. Applies to this
                browser only. On or off, while an AI is working the 👀 button at
                the top glows green and the browser tab&apos;s icon blinks a green
                dot.
              </div>
            </div>
            <button
              type="button"
              role="switch"
              className="unit-toggle"
              aria-checked={followAi}
              aria-label="Follow AI edits on this device"
              onClick={() => saveFollowAi(!followAi)}
            >
              <span data-on={!followAi ? "true" : undefined}>Off</span>
              <span data-on={followAi ? "true" : undefined}>On</span>
            </button>
          </div>
          <div className="setting-row">
            <div>
              <div className="setting-label">Follow AI reads</div>
              <div className="sdek">
                When an AI assistant reads a trip you have open, its day cards glow
                amber for a few seconds. The page doesn&apos;t move. Applies to this
                browser only.
              </div>
            </div>
            <button
              type="button"
              role="switch"
              className="unit-toggle"
              aria-checked={followAiReads}
              aria-label="Follow AI reads on this device"
              onClick={() => saveFollowAiReads(!followAiReads)}
            >
              <span data-on={!followAiReads ? "true" : undefined}>Off</span>
              <span data-on={followAiReads ? "true" : undefined}>On</span>
            </button>
          </div>
          <div className="setting-row">
            <div>
              <div className="setting-label">Show what the AI is doing</div>
              <div className="sdek">
                While an AI assistant is working, a small note by the 👀
                button says what it is doing. Off keeps only the green glow and the tab&apos;s dot.
                Applies to this browser only.
              </div>
            </div>
            <button
              type="button"
              role="switch"
              className="unit-toggle"
              aria-checked={showAiActivity}
              aria-label="Show what the AI is doing on this device"
              onClick={() => saveShowAiActivity(!showAiActivity)}
            >
              <span data-on={!showAiActivity ? "true" : undefined}>Off</span>
              <span data-on={showAiActivity ? "true" : undefined}>On</span>
            </button>
          </div>
        </SettingsSection>
        <NotificationChannels />
        <McpTokens />
        <SettingsSection title="Account">
          <div className="setting-row">
            <div>
              <div className="setting-label">Account</div>
              <div className="sdek">
                Forget this device's access code and sign out.
              </div>
            </div>
            <button className="btn" onClick={handleLogout}>
              Log out
            </button>
          </div>
        </SettingsSection>
      </div>
    </PageShell>
  );
}
