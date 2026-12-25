import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { PageShell } from "../components/layout/PageShell";
import { PageLoading } from "../components/layout/PageLoading";
import { TripHeader } from "../components/trip/TripHeader";
import { AlertsPanel } from "../components/trip/AlertsPanel";
import { DetailedView } from "../components/trip/DetailedView";
import type { DaysControl } from "../components/trip/DetailedView";
import { ActionItems } from "../components/trip/ActionItems";
import { ItemEditingProvider } from "../components/trip/ItemEditing";
import { TripMap } from "../components/trip/TripMap";
import { TripNote } from "../components/trip/TripNote";
import { TripEntryBoundary } from "../components/trip/TripEntryBoundary";
import { useTrip } from "../hooks/useTrip";
import { useRememberTab } from "../hooks/useRememberTab";
import { useResolvedDays } from "../hooks/useResolvedDays";
import { useTasks } from "../hooks/useTasks";
import { useShareLinkFocus } from "../hooks/useShareLinkFocus";
import { useActionItemEdits } from "../hooks/useActionItemEdits";
import { useActivityEdits } from "../hooks/useActivityEdits";
import { useEntryEdits } from "../hooks/useEntryEdits";
import { EntryEditingProvider } from "../components/trip/EntryEditing";
import { useTripWeather } from "../hooks/useTripWeather";
import { todayISO } from "../lib/dueDates";
import { assignLegColors } from "../lib/tripLogic";
import { dayGaps, gapDates, withChoices } from "../lib/tasks";
import { MAP_FOCUS_EVENT, addMarks, deriveTaskPoints, derivePoints, deriveRouteAddresses, deriveWeatherStops, focusOnMapKey, type MapMark } from "../lib/mapPoints";
import { TripTabs } from "../components/trip/TripTabs";
import { tabFromHash, tripPanelId, tripTabId, withTab, type TripTab } from "../lib/tripTabs";
import { useAiFocus, useRedirectAiFocus } from "../hooks/useAiFocus";
import { useAiReading } from "../hooks/useAiReading";
import { BLINK_MS } from "../lib/flash";
import { proposalInItinerary } from "../components/trip/itemTile";
import type { Place, Vote } from "../lib/types";
import { NotFoundOrDenied } from "./NotFoundOrDenied";
import { useAction, useMutation, useQuery } from "convex/react";
import { api } from "@convex/api";
import { useAccessCode } from "../hooks/useAccessCode";
import { batchedPhotos } from "../lib/cityPhoto";
import { useMediaQuery } from "../hooks/useMediaQuery";
import { usePinMap, usePinMapSide } from "../lib/pinMap";
import { useScrollLinkedBars } from "../lib/hideBars";
import { blockedWhileOffline, savedLabel } from "../lib/offline";
import { CommentsContext } from "../components/trip/ItemComments";
import { useNavCollapsed } from "../lib/navCollapsed";

// Where "Show on the trip map" scrolls to on desktop, where the map sits above the day picker.
const TRIP_MAP_ID = "trip-map";

export function TripPage() {
  return <TripEntryBoundary><TripPageEntry /></TripEntryBoundary>;
}

function TripPageEntry() {
  const { slug } = useParams<{ slug: string }>();
  const { trip, isLoading, offline, savedAt, notSaved } = useTrip(slug);
  useRememberTab(trip ? `/trip/${slug}` : null);

  const [onlyGaps, setOnlyGaps] = useState(false);
  const [daysControl, setDaysControl] = useState<DaysControl | null>(null);

  // Agenda / Tasks / Map / Notes. The choice is mirrored into the URL (?tab=) so a reload or a shared link
  // keeps the view, but quietly: through the router it would count as a new page, which scrolls to
  // the top and rebuilds the whole trip page.
  const [params] = useSearchParams();
  const [tab, setTabState] = useState<TripTab>(() => tabFromHash(`?${params.toString()}`));
  const tabRef = useRef(tab);
  tabRef.current = tab;
  // Each tab keeps its own scroll position; one not opened yet starts with the tab bar in view.
  const tabsRef = useRef<HTMLDivElement>(null);
  const scrolls = useRef<Partial<Record<TripTab, number>>>({});
  const setTab = useCallback((next: TripTab) => {
    if (next === tabRef.current) return;
    scrolls.current[tabRef.current] = window.scrollY;
    setTabState(next);
    window.history.replaceState(window.history.state, "", withTab(window.location.href, next));
  }, []);
  const firstTab = useRef(true);
  useLayoutEffect(() => {
    if (firstTab.current) { firstTab.current = false; return; }
    const saved = scrolls.current[tab];
    const bar = tabsRef.current;
    const panel = document.getElementById(tripPanelId(tab));
    const pinned = bar && getComputedStyle(bar).position === "sticky";
    const above = pinned ? bar.getBoundingClientRect().bottom + 8 : 64;
    const top = saved ?? (panel ? Math.min(window.scrollY, panel.getBoundingClientRect().top + window.scrollY - above) : window.scrollY);
    window.scrollTo({ top: Math.max(0, top), behavior: "instant" });
  }, [tab]);
  // The agenda and map stay mounted once shown, so coming back is instant; the map loads on first visit.
  // (The note stays unmounted when hidden: the floating note is shown then, and two editors of one note would diverge.)
  const [seen, setSeen] = useState<Partial<Record<TripTab, true>>>({ agenda: true });
  useEffect(() => { if (!seen[tab]) setSeen((s) => ({ ...s, [tab]: true })); }, [tab, seen]);
  // Desktop has room for everything on one page: no tabs, the map above the day picker, the floating note.
  // The tabs are for phones and tablets: up to the width where the site menu turns into a side bar (globals.css 780px).
  const desktop = useMediaQuery("(min-width: 781px)");
  const desktopRef = useRef(desktop);
  desktopRef.current = desktop;
  // Desktop can pin the map above the date strip; it then follows the day and tile being looked at.
  const [pinMap, setPinMap] = usePinMap();
  const pinned = desktop && pinMap;
  const pinnedRef = useRef(pinned);
  pinnedRef.current = pinned;
  // A wide window can pin it at the side instead: itinerary on the left, map down the right. How wide
  // depends on the menu beside them: the full one takes 175px more than the strip.
  const wide = useMediaQuery(useNavCollapsed() ? "(min-width: 860px)" : "(min-width: 1035px)");
  const [pinSide, setPinSide] = usePinMapSide();
  const side = pinned && wide && pinSide;
  // The pinned map's height (on top), for the date strip to sit under it and for jumps to land below both.
  const pageRef = useRef<HTMLDivElement>(null);
  const hasTrip = !!trip;
  // Phones: the tabs and date strip slide up and back with the reader's scrolling.
  useScrollLinkedBars(pageRef, !desktop && hasTrip);
  useEffect(() => {
    const page = pageRef.current, section = document.getElementById(TRIP_MAP_ID);
    if (!pinned || side || !page || !section) return;
    const set = () => page.style.setProperty("--pinned-map-h", `${section.offsetHeight}px`);
    set();
    const ro = new ResizeObserver(set);
    ro.observe(section);
    return () => {
      ro.disconnect();
      page.style.removeProperty("--pinned-map-h");
    };
  }, [pinned, side, hasTrip]);
  // Bring the trip map into view: the Map tab on a phone; on desktop the map is already on the page, so
  // scroll down to it, unless it is pinned (already in view).
  const openMap = useCallback(() => {
    if (!desktopRef.current) {
      if (tabRef.current !== "map") setTab("map");
    } else if (!pinnedRef.current) document.getElementById(TRIP_MAP_ID)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [setTab]);
  // "Show on the trip map" from the agenda: on a phone open the Map tab, then hand it the place once it
  // is there; on desktop the map is already on the page (it shows the place itself), so scroll down to it.
  const pendingMapKey = useRef<string | null>(null);
  useEffect(() => {
    const onFocus = (e: Event) => {
      // The map isn't there to take the place until its tab is open (desktop shows it itself).
      if (!desktopRef.current && tabRef.current !== "map") pendingMapKey.current = (e as CustomEvent<string>).detail;
      openMap();
    };
    window.addEventListener(MAP_FOCUS_EVENT, onFocus);
    return () => window.removeEventListener(MAP_FOCUS_EVENT, onFocus);
  }, [openMap]);
  useEffect(() => {
    if (tab !== "map" || !pendingMapKey.current) return;
    const key = pendingMapKey.current;
    pendingMapKey.current = null;
    focusOnMapKey(key);
  }, [tab]);
  // Places the AI marked (mark_on_map), kept only while this page is open: gone on reload or
  // when the tab closes, and not carried to another trip. Each call adds its places, opens the
  // map (the Map tab on a phone; on desktop, scrolls to it unless pinned) and has it fit them.
  const [marks, setMarks] = useState<MapMark[]>([]);
  const [fitMarks, setFitMarks] = useState<string | null>(null);
  useEffect(() => {
    setMarks([]);
    setFitMarks(null);
  }, [slug]);
  const { focus: markFocus, consume: consumeMark } = useAiFocus("mark");
  useEffect(() => {
    if (!markFocus) return;
    consumeMark(markFocus.nonce, BLINK_MS);
    setMarks((m) => addMarks(m, markFocus.target.places, markFocus.nonce, Date.now(), markFocus.target.icon));
    setFitMarks(markFocus.nonce);
    openMap();
  }, [markFocus, consumeMark, openMap]);
  // show_on_map: open the map like a mark does and have it fit these places, adding nothing.
  const [mapView, setMapView] = useState<{ nonce: string; places: Place[] } | null>(null);
  const { focus: viewFocus, consume: consumeView } = useAiFocus("mapView");
  useEffect(() => {
    if (!viewFocus) return;
    consumeView(viewFocus.nonce, BLINK_MS);
    setMapView({ nonce: viewFocus.nonce, places: viewFocus.target.places });
    openMap();
  }, [viewFocus, consumeView, openMap]);
  const aiReading = useAiReading(slug);
  // clear_map_markers: drop every mark (itinerary pins aren't marks) and tell the AI how many went.
  const { code } = useAccessCode();
  const reportCleared = useMutation(api.mcpFocus.reportCleared);
  const { focus: clearFocus, consume: consumeClear } = useAiFocus("clearMarks");
  useEffect(() => {
    if (!clearFocus) return;
    consumeClear(clearFocus.nonce);
    setMarks([]);
    setFitMarks(null);
    void reportCleared({ ...(code ? { code } : {}), nonce: clearFocus.nonce, count: marks.length });
  }, [clearFocus, consumeClear, reportCleared, code, marks.length]);
  const filterRef = useRef<HTMLButtonElement>(null);

  const resolvedDays = useResolvedDays(trip);
  const legColors = assignLegColors(resolvedDays);
  const today = todayISO();
  const liveTasks = useTasks(slug || "", today);
  const { loaded, ticks, done, pendingVotes } = liveTasks;
  const tasks = useMemo(() => withChoices(liveTasks.tasks, trip?.choices, pendingVotes), [liveTasks.tasks, trip?.choices, pendingVotes]);
  // Offline the trip is read-only: every edit below is refused (lib/offline.ts).
  const { setDone, setDue, toggleTick: toggle, toggleActionItem, vote: castVote, setOutcome } = blockedWhileOffline(
    {
      setDone: liveTasks.setDone,
      setDue: liveTasks.setDue,
      toggleTick: liveTasks.toggleTick,
      toggleActionItem: liveTasks.toggleActionItem,
      vote: liveTasks.vote,
      setOutcome: liveTasks.setOutcome,
    },
    offline
  );
  const comments = blockedWhileOffline({ add: liveTasks.addComment, remove: liveTasks.removeComment }, offline);
  // A pick in a pick-one question takes the viewer's pick off its other options.
  const vote = (itemId: string, value: Vote | null) => {
    const choice = tasks.find((t) => t.key === `item:${itemId}`)?.choice;
    castVote(itemId, value, value === "yes" && choice?.pick === "one" ? choice.otherPicks : []);
  };
  useShareLinkFocus(slug, !!trip && loaded);
  // The AI edited a proposed item that has a place in the itinerary: show it there (its tile on its day, or
  // what it became), like its "Show in itinerary", rather than its row in the list.
  const redirectFocus = useRedirectAiFocus();
  const { focus: itemFocus } = useAiFocus("actionItem");
  const proposalAt = itemFocus ? proposalInItinerary(itemFocus.target.id, tasks, resolvedDays) : null;
  const [proposalDate, proposalTile] = [proposalAt?.date, proposalAt?.tile];
  useEffect(() => {
    if (!itemFocus || !proposalDate) return;
    const target = proposalTile ? { kind: "tile" as const, date: proposalDate, tile: proposalTile } : { kind: "day" as const, date: proposalDate };
    redirectFocus(itemFocus.nonce, { slug: itemFocus.slug, target, nonce: `${itemFocus.nonce}:itinerary` });
  }, [itemFocus, proposalDate, proposalTile, redirectFocus]);
  // A shared link, the AI or the map's "See in itinerary" points at a day or tile (the agenda) or at a task or
  // action item (the Tasks tab, where its row is).
  const dayPointer = [useAiFocus("day").focus, useAiFocus("tile").focus].find(Boolean)?.nonce;
  const taskPointer = [useAiFocus("task").focus, proposalAt ? null : itemFocus].find(Boolean)?.nonce;
  useEffect(() => {
    if (dayPointer && tabRef.current !== "agenda") setTab("agenda");
  }, [dayPointer, setTab]);
  useEffect(() => {
    if (taskPointer && tabRef.current !== "tasks") setTab("tasks");
  }, [taskPointer, setTab]);
  // "Only gaps" follows the task list, so it can't disagree with Action Items.
  const isGap = useMemo(() => {
    if (!loaded) return undefined;
    const dates = gapDates(tasks);
    return (day: { date: string }) => dates.has(day.date);
  }, [loaded, tasks]);
  const gapsByDate = useMemo(() => dayGaps(tasks), [tasks]);
  const { addItem, updateItem, removeItem, promoteItem, unpromoteItem, addChoice, updateChoice, removeChoice } = blockedWhileOffline(useActionItemEdits(slug || ""), offline);
  // The admin's live switches. Unknown (loading, offline) leaves photos on: the server enforces
  // them, and photos already kept in this browser should still show offline.
  const features = useQuery(api.appConfig.features);
  // Every stored item by id: an itinerary entry approved from one shows its wording and votes as History.
  // Day headers' city photos and tiles' place photos: each asked for once while the page is open
  // (and kept in this browser for later visits), in one call for whatever scrolled into view together.
  const getCityPhotos = useAction(api.cityPhotos.getCityPhotos);
  const getPlacePhotos = useAction(api.cityPhotos.getPlacePhotos);
  const cityPhoto = useMemo(() => {
    const one = batchedPhotos((c: { city: string; country: string }) => `${c.city}|${c.country}`, (cities) => getCityPhotos({ slug: slug || "", code, cities }), undefined, "city");
    return (city: string, country: string) => one({ city, country });
  }, [getCityPhotos, slug, code]);
  const placePhoto = useMemo(() => batchedPhotos((placeId: string) => placeId, (placeIds) => getPlacePhotos({ slug: slug || "", code, placeIds }), undefined, "place"), [getPlacePhotos, slug, code]);
  const itemTasks = useMemo(() => Object.fromEntries(tasks.filter((t) => t.key.startsWith("item:")).map((t) => [t.key.slice("item:".length), t])), [tasks]);
  const { updateActivity, removeActivity } = blockedWhileOffline(useActivityEdits(slug || ""), offline);
  const entryEdits = blockedWhileOffline(useEntryEdits(slug || ""), offline);
  const weather = useTripWeather(slug);
  const weatherStops = useMemo(() => deriveWeatherStops(resolvedDays, weather), [resolvedDays, weather]);

  if (isLoading) {
    return (
      <PageShell>
        <PageLoading />
      </PageShell>
    );
  }

  if (notSaved) {
    return (
      <PageShell>
        <div className="note offline-note" role="status">
          You're offline, and this trip isn't saved on this device yet. Open it once while online and it will be
          kept here for next time.
        </div>
      </PageShell>
    );
  }

  if (!trip) {
    return (
      <PageShell>
        <NotFoundOrDenied />
      </PageShell>
    );
  }

  const mapPlanPoints = derivePoints(resolvedDays);
  // The map comes from Google, so a trip shown from the copy on this device (offline) has none.
  const map = savedAt !== null ? (
    <div className="note">The map needs a connection.</div>
  ) : !features?.map ? (
    // Wait for the switch before mounting, so a switched-off map is never loaded.
    features ? (
      <div className="note">The map is turned off.</div>
    ) : (
      <div className="note" role="status" aria-label="Loading map">
        <div className="boot-spinner" style={{ margin: "0 auto" }} />
      </div>
    )
  ) : (
    <TripMap
      points={mapPlanPoints}
      days={resolvedDays}
      route={deriveRouteAddresses(resolvedDays)}
      weatherStops={weatherStops}
      candidates={deriveTaskPoints(tasks, mapPlanPoints)}
      proposedItems={tasks.filter((t) => !!t.places?.length)}
      pin={desktop ? { on: pinMap, set: setPinMap, side: wide ? { on: pinSide, set: setPinSide } : undefined } : undefined}
      marks={marks}
      fitMarks={fitMarks}
      onMarksFitted={() => setFitMarks(null)}
      view={mapView}
      onViewed={() => setMapView(null)}
      onClearMarks={() => {
        setMarks([]);
        setFitMarks(null);
      }}
    />
  );
  // The High priority panel and the two lists (action items, proposed items): on desktop part of the one page,
  // on a phone the Tasks tab.
  const alerts = (
    <AlertsPanel tasks={tasks} items={trip.actionItems || []} groups={trip.groups} onSetDone={setDone} />
  );
  const taskLists = (
  <CommentsContext.Provider value={comments}>
  <ActionItems
    tasks={tasks}
    items={trip.actionItems || []}
    groups={trip.groups}
    onSetDone={setDone}
    today={today}
    defaultDue={trip.days[0]?.date ?? today}
    onSetDue={setDue}
    pendingVotes={pendingVotes}
    onVote={vote}
    onSetOutcome={setOutcome}
    days={resolvedDays}
    onPromote={promoteItem}
    onUnpromote={unpromoteItem}
    choices={trip.choices}
    onAddChoice={addChoice}
    onUpdateChoice={updateChoice}
    onRemoveChoice={removeChoice}
  />
  </CommentsContext.Provider>
  );
  // On a phone, the agenda is a tab panel; on desktop it is just the page.
  const agendaPanel = desktop
    ? {}
    : { role: "tabpanel", id: tripPanelId("agenda"), "aria-labelledby": tripTabId("agenda"), hidden: tab !== "agenda" };

  return (
    <PageShell>
      <ItemEditingProvider
        key={trip._id}
        tasks={tasks}
        items={trip.actionItems || []}
        groups={trip.groups}
        days={resolvedDays}
        choices={trip.choices}
        tripStart={trip.days[0]?.date ?? today}
        tripEnd={trip.days[trip.days.length - 1]?.date ?? today}
        defaultDue={trip.days[0]?.date ?? today}
        onAddItem={addItem}
        onUpdateItem={updateItem}
        onRemoveItem={removeItem}
        onSetDone={setDone}
        onSetDue={setDue}
      >
      <EntryEditingProvider
        key={trip._id}
        days={trip.days}
        groups={trip.groups}
        ticks={ticks}
        onAddActivity={entryEdits.addActivity}
        onSaveStay={entryEdits.saveHotelStay}
        onRemoveStay={entryEdits.removeHotelStay}
        onSaveTransport={entryEdits.saveTransport}
        onRemoveTransport={entryEdits.removeTransport}
        onUnpromote={unpromoteItem}
      >
      {offline && savedAt !== null && (
        <div className="offline-saved">Showing the copy saved on this device on {savedLabel(savedAt)}.</div>
      )}
      <div ref={pageRef} className={`trip-page${pinned ? " map-pinned" : ""}${side ? " map-side" : ""}`} data-tab={desktop ? "agenda" : tab}>
        {/* Phones show the trip summary on the Agenda tab only (CSS): the map and the note start under the tabs. */}
        <div className="trip-summary">
        <TripHeader
          kicker={trip.kicker}
          title={trip.title}
          dateRangeLabel={trip.dateRangeLabel}
          days={trip.days}
          highlightStat={trip.highlightStat}
          groups={trip.groups}
          filterRef={filterRef}
          onlyGaps={onlyGaps}
          onOnlyGapsChange={setOnlyGaps}
          daysControl={daysControl}
        />
        </div>

        {/* Phones only: moved to the top of the page and pinned there (CSS). */}
        {/* The spacer before it is where hideBars.ts puts the room that moves it while it scrolls away. */}
        {!desktop && <div className="trip-bars-spacer" aria-hidden="true" />}
        {!desktop && (
          <div className="trip-tabs-bar" ref={tabsRef}>
            <TripTabs tab={tab} onChange={setTab} />
          </div>
        )}

        <div {...agendaPanel}>
          {desktop && alerts}

          {/* Desktop: the map between the trip summary and the day picker (TripMap has its own heading). */}
          {desktop && (
            <section className="trip-map-section" id={TRIP_MAP_ID}>
              {map}
            </section>
          )}

          <CommentsContext.Provider key={trip._id} value={comments}>
            <DetailedView
              aiReading={aiReading}
              canLookUpPlaces={features?.map}
              days={resolvedDays}
              legColors={legColors}
              weather={weather}
              groups={trip.groups}
              ticks={ticks}
              onlyGaps={onlyGaps}
              isGap={isGap}
              dayGaps={gapsByDate}
              onToggle={toggle}
              onOnlyGapsChange={setOnlyGaps}
              filterRef={filterRef}
              onDaysControl={setDaysControl}
              actionItems={(trip.actionItems || []).filter((i) => i.kind !== "proposed")}
              proposedItems={tasks.filter((t) => t.kind === "proposed" && t.outcome !== "dropped")}
              pendingVotes={pendingVotes}
              onVote={vote}
              actionItemsDone={done}
              onToggleActionItem={toggleActionItem}
              onEditActivity={updateActivity}
              onRemoveActivity={removeActivity}
              itemTasks={itemTasks}
              onPromote={promoteItem}
              onUnpromote={unpromoteItem}
              onSetOutcome={setOutcome}
              cityPhoto={features?.cityPhotos === false ? undefined : cityPhoto}
              placePhoto={features?.placePhotos === false ? undefined : placePhoto}
            />
          </CommentsContext.Provider>

          {desktop && taskLists}

          <footer>
            Trip content is stored in Convex — ask to have a change made rather than editing code. Check-offs are saved
            for everyone with access to this trip.
          </footer>
        </div>
        {!desktop && (
          <div role="tabpanel" id={tripPanelId("tasks")} aria-labelledby={tripTabId("tasks")} hidden={tab !== "tasks"}>
            {alerts}
            {taskLists}
          </div>
        )}
        {!desktop && (seen.map || tab === "map") && (
          <div role="tabpanel" id={tripPanelId("map")} aria-labelledby={tripTabId("map")} hidden={tab !== "map"}>
            {map}
          </div>
        )}
        {!desktop && tab === "notes" && (
          <div role="tabpanel" id={tripPanelId("notes")} aria-labelledby={tripTabId("notes")}>
            <TripNote slug={slug || ""} inline />
          </div>
        )}

        {(desktop || tab !== "notes") && <TripNote slug={slug || ""} />}
      </div>
      </EntryEditingProvider>
      </ItemEditingProvider>
    </PageShell>
  );
}
