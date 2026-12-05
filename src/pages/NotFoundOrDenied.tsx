import { GateLink, GateMessage } from "../components/layout/GateMessage";

// Shown for both "trip doesn't exist" and "you don't have access" —
// deliberately the same UI either way, so a denied visitor can't tell
// which one it was (no slug-enumeration leak).
export function NotFoundOrDenied() {
  return (
    <GateMessage title="Not found">
      Either this trip doesn't exist, or you don't have access to it yet.{" "}
      <GateLink to="/unlock">Enter a code or log in</GateLink> to unlock it.
    </GateMessage>
  );
}
