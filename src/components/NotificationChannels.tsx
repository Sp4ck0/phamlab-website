import { useEffect, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@convex/api";
import type { Id } from "@convex/dataModel";
import { useAccessCode } from "../hooks/useAccessCode";
import { serverMessage } from "../lib/serverError";
import { ChannelIcon } from "./ChannelIcon";
import { PushDevice } from "./PushDevice";
import { readThisDeviceId, unsubscribeThisDevice } from "../lib/pushDevice";
import { SettingsSection } from "./SettingsSection";
import { useKanbanBoards } from "../kanban/useKanbanBoards";
import { BoardNotifyChips, NotifyChips } from "../kanban/components/NotifyMenu";
import { TOPIC_EVENTS } from "../lib/notifyTopics";
import { useAccessibleTrips } from "../hooks/useAccessibleTrips";

type ChannelType = "email" | "slack" | "discord" | "push";
// Email is switched off (the backend rejects it) until a sender is set up;
// TYPE_COPY keeps its entry so any existing email channel still renders.
const ADDABLE_TYPES: ChannelType[] = ["slack", "discord"];
type Channel = {
  _id: Id<"notification_channels">;
  type: ChannelType;
  label: string;
  masked: string;
  status: "pending" | "verified";
};

const TYPE_COPY: Record<
  ChannelType,
  { label: string; placeholder: string; hint: string; steps?: { needs: string; list: string[] } }
> = {
  email: { label: "Email", placeholder: "you@example.com", hint: "We'll email a 6-digit code to confirm it." },
  // Added from the "This device" block (PushDevice), never from the form below.
  push: { label: "Push", placeholder: "", hint: "" },
  slack: {
    label: "Slack",
    placeholder: "https://hooks.slack.com/services/…",
    hint: "Paste an Incoming Webhook URL, then click Connect. We'll post a 6-digit code to that Slack channel; type it back here to finish.",
    steps: {
      needs: "You need permission to add apps in the workspace.",
      list: [
        "Go to api.slack.com/apps → Create New App → From scratch. Name it something like “phamlab notify” and pick the workspace.",
        "In the app, open Incoming Webhooks and switch it on.",
        "Click Add New Webhook to Workspace, choose the channel (or your own DM) it should post to, and click Allow.",
        "Copy the URL. It looks like https://hooks.slack.com/services/T…/B…/….",
      ],
    },
  },
  discord: {
    label: "Discord",
    placeholder: "https://discord.com/api/webhooks/…",
    hint: "Paste a channel webhook URL, then click Connect. We'll post a 6-digit code to that Discord channel; type it back here to finish.",
    steps: {
      needs: "You need the “Manage Webhooks” permission on the server, which you have if you own it.",
      list: [
        "Open the server, then go to the channel's gear icon → Integrations → Webhooks.",
        "Click New Webhook, give it a name (and optionally an avatar), and pick the channel it should post to.",
        "Click Copy Webhook URL. It looks like https://discord.com/api/webhooks/….",
      ],
    },
  },
};

function errorText(e: unknown) {
  const msg = e instanceof Error ? e.message : "";
  // Production redacts the text of a plain Error, so the backend throws a
  // ConvexError for what people should read (serverMessage). The regex still
  // covers a dev deployment, which shows plain Errors.
  const m = msg.match(/Uncaught Error: (.*?)(?: at |\n|$)/);
  return serverMessage(e, m?.[1] ?? "Something went wrong");
}

function ChannelRow({ channel }: { channel: Channel }) {
  const { code } = useAccessCode();
  const args = code ? { code } : {};
  const confirm = useMutation(api.notifications.confirmChannel);
  const resend = useMutation(api.notifications.resendCode);
  const remove = useMutation(api.notifications.removeChannel);
  const [entered, setEntered] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setMessage("");
    try {
      await fn();
    } catch (e) {
      setMessage(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  // Push rows are devices: tag the one this browser owns, so "iPhone" and "Mac"
  // read as two phones/computers and not two "this device"s.
  const isThisDevice = channel.type === "push" && readThisDeviceId() === channel._id;

  return (
    <div className="setting-row" style={{ alignItems: "flex-start" }}>
      <div style={{ minWidth: 0 }}>
        <div className="setting-label notif-name">
          <ChannelIcon type={channel.type} /> {channel.label}
          {isThisDevice && (
            <span
              style={{
                marginLeft: 8,
                padding: "1px 8px",
                borderRadius: 999,
                background: "var(--chip-bg)",
                color: "var(--text-secondary)",
                fontSize: 11,
                fontWeight: 500,
              }}
            >
              This device
            </span>
          )}
        </div>
        <div className="sdek">
          {channel.type === "push" ? "Push notifications" : channel.masked} ·{" "}
          {channel.status === "verified"
            ? "Connected"
            : `Not connected yet — we posted a 6-digit code to your ${TYPE_COPY[channel.type].label} channel. Enter it below.`}
        </div>
        {channel.status === "pending" && (
          <form
            className="notif-confirm"
            onSubmit={(e) => {
              e.preventDefault();
              void run(async () => {
                const res = await confirm({ ...args, channelId: channel._id, entered });
                if (res && !res.ok) setMessage("That code doesn't match.");
              });
            }}
          >
            <input
              className="ai-input"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="6-digit code"
              value={entered}
              onChange={(e) => setEntered(e.target.value.replace(/\D/g, ""))}
              aria-label="Confirmation code"
            />
            <button className="btn" type="submit" disabled={busy || entered.length !== 6}>
              Confirm
            </button>
            <button
              className="btn"
              type="button"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await resend({ ...args, channelId: channel._id });
                  setMessage("New code sent.");
                })
              }
            >
              Resend
            </button>
          </form>
        )}
        {message && <div className="sdek" role="status">{message}</div>}
      </div>
      <button
        className="btn"
        disabled={busy}
        onClick={() =>
          void run(async () => {
            await remove({ ...args, channelId: channel._id });
            // Removing this device's row also switches push off in this browser.
            if (isThisDevice) await unsubscribeThisDevice();
          })
        }
      >
        Remove
      </button>
    </div>
  );
}

// What each chip and button below means. The chip lines come from TOPIC_EVENTS,
// the same list that draws the chips, so they can't drift apart.
function NotifyHelp({ boards, trips }: { boards: boolean; trips: boolean }) {
  const group = (title: string, kind: "board" | "trip") => (
    <>
      <h4>{title}</h4>
      <ul>
        {TOPIC_EVENTS[kind].map((e) => (
          <li key={e.id}>
            <strong>{e.short}</strong> — {e.help}
          </li>
        ))}
      </ul>
    </>
  );
  return (
    <details className="setting-row notif-help">
      <summary>What do these mean?</summary>
      <p>A highlighted chip is on. You're told when…</p>
      {boards && group("Boards", "board")}
      {trips && group("Trips", "trip")}
      <h4>Buttons</h4>
      <ul>
        <li>
          <strong>Turn on notifications</strong> — get a push on the device you're using. It then shows as a row tagged
          “This device”.
        </li>
        <li>
          <strong>Remove</strong> — delete a channel or device. Removing this device also turns off push in this browser.
        </li>
        <li>
          <strong>Connect Slack / Discord</strong> — add a channel, then confirm it with the 6-digit code it posts
          (Confirm, or Resend for a new one).
        </li>
        {boards && (
          <li>
            <strong>🔔 Notifying / 🔕 Notify me</strong> — the bell in a board's header: the same choices as the board
            chips, as checkboxes.
          </li>
        )}
      </ul>
      <h4>Good to know</h4>
      <ul>
        <li>You're never notified about your own changes.</li>
        <li>Notifications go to the channels and devices you've connected. With none connected, nothing is sent.</li>
        <li>Changes by the AI, or several quick edits, arrive as one summary after about 30 seconds.</li>
      </ul>
    </details>
  );
}

export function NotificationChannels() {
  const { code } = useAccessCode();
  const args = code ? { code } : {};
  // Typed by hand: the notifications<->notificationDelivery modules reference
  // each other, so Convex infers these results as `any`.
  const channels = useQuery(api.notifications.listChannels, args) as Channel[] | null | undefined;
  const add = useMutation(api.notifications.addChannel);
  const [type, setType] = useState<ChannelType>("slack");
  const [target, setTarget] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const { boards } = useKanbanBoards();
  const { trips } = useAccessibleTrips();

  // The daily trip reminder goes out at 9am where you are, so keep the server's
  // copy of this browser's time zone current (it follows you when you travel).
  const settings = useQuery(api.settings.getSettings, args) as { timeZone: string | null } | null | undefined;
  const saveTimeZone = useMutation(api.settings.setTimeZone);
  const savedZone = settings?.timeZone;
  useEffect(() => {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (settings && zone && savedZone !== zone) void saveTimeZone({ ...(code ? { code } : {}), timeZone: zone }).catch(() => {});
  }, [settings, savedZone, code, saveTimeZone]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await add({ ...args, type, label: TYPE_COPY[type].label, target });
      setTarget("");
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <SettingsSection
      id="notifications"
      title="Notifications"
      description="Connect a channel, then choose what to be notified about on each board and trip."
    >
      <PushDevice channelIds={(channels ?? []).map((c) => c._id)} />
      {(channels ?? []).map((c) => (
        <ChannelRow key={c._id} channel={c} />
      ))}
      <form className="setting-row notif-add" onSubmit={(e) => void submit(e)}>
        <div className="notif-type" role="group" aria-label="Channel type">
          {ADDABLE_TYPES.map((t) => (
            <button
              key={t}
              type="button"
              className="btn notif-type__opt"
              aria-pressed={type === t}
              onClick={() => setType(t)}
            >
              <ChannelIcon type={t} size={16} /> {TYPE_COPY[t].label}
            </button>
          ))}
        </div>
        <input
          className="ai-input notif-add__target"
          placeholder={TYPE_COPY[type].placeholder}
          value={target}
          onChange={(e) => setTarget(e.target.value)}
          aria-label="Channel address"
        />
        <button className="btn" type="submit" disabled={busy || !target.trim()}>
          {busy ? "Connecting…" : `Connect ${TYPE_COPY[type].label}`}
        </button>
        <div className="sdek notif-add__hint">{error || TYPE_COPY[type].hint}</div>
        {TYPE_COPY[type].steps && (
          <details className="sdek notif-add__hint notif-steps">
            <summary>How do I get a {TYPE_COPY[type].label} webhook URL?</summary>
            <p>{TYPE_COPY[type].steps.needs}</p>
            <ol>
              {TYPE_COPY[type].steps.list.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>
            <p>Treat the URL like a password: anyone who has it can post to that channel.</p>
          </details>
        )}
      </form>
      {boards.length > 0 && (
        <div className="setting-row notif-boards">
          <div className="setting-label">Notify me about</div>
          {boards.map((b) => (
            <div key={b._id} className="notif-boardrow">
              <span className="notif-boardrow__name">{b.name}</span>
              <BoardNotifyChips boardId={b._id} />
            </div>
          ))}
        </div>
      )}
      {trips && trips.length > 0 && (
        <div className="setting-row notif-boards">
          <div className="setting-label">{boards.length > 0 ? "Trips" : "Notify me about"}</div>
          {trips.map((t) => (
            <div key={t._id} className="notif-boardrow">
              <span className="notif-boardrow__name">
                {t.navIcon} {t.title}
              </span>
              <NotifyChips kind="trip" targetId={t._id} />
            </div>
          ))}
          {savedZone && (
            <div className="sdek notif-zone">
              Trip reminders arrive around 9am in your time zone: {savedZone.replace(/_/g, " ")}. It's taken from the
              device you last opened Settings on.
            </div>
          )}
        </div>
      )}
      <NotifyHelp boards={boards.length > 0} trips={!!trips && trips.length > 0} />
    </SettingsSection>
  );
}
