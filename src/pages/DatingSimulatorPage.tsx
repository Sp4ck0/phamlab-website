import { useEffect, useState } from "react";
import { api } from "@convex/api";
import { DatingIntro } from "../components/dating/DatingIntro";
import { GatedPage } from "../components/layout/GatedPage";
import { loadDate, saveDate } from "../lib/datingDate";
import { PersonaSelect } from "../components/dating/PersonaSelect";
import { ChatScreen } from "../components/dating/ChatScreen";
import { ReportView } from "../components/dating/ReportView";
import "../styles/dating.css";

export function DatingSimulatorPage() {
  return (
    <GatedPage check={api.dating.checkDatingAccess} tab="/dating-simulator">
      {(code) => <DatingSimulator code={code} />}
    </GatedPage>
  );
}

function DatingSimulator({ code }: { code: string }) {
  const [date, setDate] = useState(loadDate);
  // Only a date picked just now has its opening line spoken; a restored one stays quiet.
  const [justPicked, setJustPicked] = useState(false);
  // The intro lies over the partner list, so closing it returns there untouched.
  const [intro, setIntro] = useState(false);
  const about = () => setIntro(true);

  useEffect(() => saveDate(date), [date]);

  function leave() {
    setDate(null);
    setJustPicked(false);
  }

  function view() {
    if (!date) {
      return (
        <PersonaSelect
          code={code}
          onAbout={about}
          onSelect={(persona, opener) => {
            setJustPicked(true);
            setDate({ persona, messages: [{ role: "assistant", content: opener }], report: null });
          }}
        />
      );
    }

    if (date.report) {
      return (
        <ReportView
          code={code}
          persona={date.persona}
          transcript={date.messages}
          coachingReport={date.report}
          onContinue={() => {
            setJustPicked(false);
            setDate({ ...date, report: null });
          }}
          onLeave={leave}
        />
      );
    }

    return (
      <ChatScreen
        code={code}
        persona={date.persona}
        messages={date.messages}
        speakOpener={justPicked}
        onMessagesChange={(messages) => setDate((d) => d && { ...d, messages })}
        onReport={(report) => setDate((d) => d && { ...d, report })}
        onLeave={leave}
      />
    );
  }

  return (
    <>
      {view()}
      {intro && <DatingIntro onClose={() => setIntro(false)} />}
    </>
  );
}
