import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { DragDropProvider, KeyboardSensor, PointerSensor } from "@dnd-kit/react";
import { PointerActivationConstraints } from "@dnd-kit/dom";
import { move } from "@dnd-kit/helpers";
import type { Id } from "@convex/dataModel";
import { PageShell } from "../components/layout/PageShell";
import { GateLink, GateMessage } from "../components/layout/GateMessage";
import { PageLoading } from "../components/layout/PageLoading";
import { useAccessCode } from "../hooks/useAccessCode";
import { serverMessage } from "../lib/serverError";
import { useKanbanBoard, useKanbanCard } from "../kanban/useKanbanBoard";
import { useRememberTab } from "../hooks/useRememberTab";
import { useAiCardFocus } from "../hooks/useAiFocus";
import { BLINK_MS } from "../lib/flash";
import { useMediaQuery } from "../hooks/useMediaQuery";
import { Lane } from "../kanban/components/Lane";
import { LaneTabs } from "../kanban/components/LaneTabs";
import { MoveTray, MOVE_PREFIX } from "../kanban/components/MoveTray";
import { CardDrawer } from "../kanban/components/CardDrawer";
import { NewCardPane } from "../kanban/components/NewCardPane";
import { NotifyMenu } from "../kanban/components/NotifyMenu";
import { CategoryFilter } from "../kanban/components/CategoryFilter";
import { useHiddenCategories } from "../kanban/useHiddenCategories";
import { BOARD_COPY } from "../kanban/types";
import { applyShownMove, boardLanes, filterLanes, laneOf, swipeDirection, useDue, viewerSeat } from "../kanban/lib";
import type { Board, LaneId, NewCardDraft } from "../kanban/types";
import "../kanban/kanban.css";

// Every card id present in `lanes`, across all lanes combined — used to
// make sure a drag never silently drops or duplicates a card.
function allCardIds(lanes: Board["lanes"]) {
  return Object.values(lanes).flat().slice().sort();
}

function sameCardIds(a: Board["lanes"], b: Board["lanes"]) {
  const idsA = allCardIds(a);
  const idsB = allCardIds(b);
  return idsA.length === idsB.length && idsA.every((id, i) => id === idsB[i]);
}

// Every lane holds the same cards in the same order.
function sameLanes(a: Board["lanes"], b: Board["lanes"]) {
  return (Object.keys(a) as (keyof Board["lanes"])[]).every((l) => a[l].join() === b[l].join());
}

// Ref callback: tells the board how much page sits above and below it
// (the offline bar, wrap padding) so its CSS height can fill the rest of the
// viewport. Re-measured on resize.
function fitToViewport(el: HTMLDivElement | null) {
  if (!el) return;
  const fit = () => {
    const top = el.getBoundingClientRect().top + window.scrollY;
    const bottomPad = parseFloat(getComputedStyle(el.parentElement!).paddingBottom) || 0;
    el.style.setProperty("--kb-offset", `${top + bottomPad}px`);
  };
  fit();
  window.addEventListener("resize", fit);
  return () => window.removeEventListener("resize", fit);
}

export function KanbanPage() {
  const { boardId } = useParams<{ boardId: string }>();
  const { code } = useAccessCode();
  // Done loads its newest cards only until expanded (see useKanbanBoard).
  const [allDone, setAllDone] = useState(false);
  const {
    board,
    isLoading,
    authorized,
    setLanes,
    addCard,
    updateCard,
    removeCard,
    addReply,
    removeReply,
    addNoteImages,
    removeNoteImage,
    markRead,
    markAllRead,
    actionError,
    clearActionError,
  } = useKanbanBoard(boardId as Id<"kanban_boards"> | undefined, { allDone });
  const [hiddenCategories, setHiddenCategories] = useHiddenCategories(boardId);
  useRememberTab(authorized && board ? `/kanban/${boardId}` : null);
  // Phones show one lane at a time, picked from a row of tabs (same breakpoint
  // as styles/narrow.css).
  const narrow = useMediaQuery("(max-width: 720px)");
  const [pickedLane, setPickedLane] = useState<LaneId | null>(null);
  // True while a dragged tile is over a move-tray target (the tile shrinks then).
  const [overMove, setOverMove] = useState(false);
  // Which way the last lane change went, for the slide-in; and where a touch began, for swiping.
  const [slide, setSlide] = useState<"next" | "prev" | null>(null);
  const touchStart = useRef<{ x: number; y: number; t: number } | null>(null);
  // When the current finger went down, and when anything on the page last scrolled: a touch
  // that has started scrolling a column must not also pick up a card (the browser won't let
  // go of a scroll once it has begun, so both would happen at once).
  const touchDownAt = useRef<number | null>(null);
  const scrolledAt = useRef(0);
  useEffect(() => {
    const onScroll = () => (scrolledAt.current = performance.now());
    document.addEventListener("scroll", onScroll, { capture: true, passive: true });
    return () => document.removeEventListener("scroll", onScroll, { capture: true });
  }, []);

  // The open card lives in the address (?card=<id>): copying the address shares the card, opening
  // a shared link opens it, and closing it puts the address back to the board. It replaces the
  // history entry, since opening and closing a card isn't a page change.
  const [params, setParams] = useSearchParams();
  const openId = params.get("card");
  const setOpenId = useCallback(
    (id: string | null) =>
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (id) next.set("card", id);
          else next.delete("card");
          return next;
        },
        { replace: true }
      ),
    [setParams]
  );
  // The board only holds tile summaries; the open card is loaded whole.
  const openCard = useKanbanCard(boardId as Id<"kanban_boards"> | undefined, openId);
  // The card being written in the new-card pane. Minimizing only hides the
  // pane (`paneOpen`); the draft survives until it's added or discarded.
  const [draft, setDraft] = useState<NewCardDraft | null>(null);
  const [paneOpen, setPaneOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  // The card drawer and the new-card pane share the right edge, so opening a
  // card tucks the pane away.
  useEffect(() => {
    if (openId) setPaneOpen(false);
  }, [openId]);
  // The AI pointed at a card (FollowAiEdits brought us here): open it. The
  // drawer loads the card by id, so it works wherever the card sits on the board.
  const { focus: aiFocus, consume: consumeAiFocus } = useAiCardFocus();
  useEffect(() => {
    if (!aiFocus) return;
    setOpenId(aiFocus.target.id);
    consumeAiFocus(aiFocus.nonce, BLINK_MS);
  }, [aiFocus, consumeAiFocus]);
  const due = useDue(board);
  // While dragging, reordering happens against this local copy only — the
  // server mutation fires once on drop, not on every dragover frame. Once
  // the server's board.lanes catches up to what we predicted, or the save
  // settles (see onDragEnd), drop the local override so the live board
  // shows again and future drags start from a fresh server snapshot.
  const [dragLanes, setDragLanes] = useState<Board["lanes"] | null>(null);
  useEffect(() => {
    if (dragLanes && board && JSON.stringify(dragLanes) === JSON.stringify(board.lanes)) {
      setDragLanes(null);
    }
  }, [board, dragLanes]);

  if (!code) {
    return (
      <PageShell>
        <GateMessage title="A board for two">
          Enter your access code to open your kanban board. <GateLink to="/unlock">Enter a code or log in</GateLink>.
        </GateMessage>
      </PageShell>
    );
  }

  if (isLoading) {
    return (
      <PageShell>
        <PageLoading />
      </PageShell>
    );
  }

  if (!authorized || !board) {
    return (
      <PageShell>
        <GateMessage title="Not found">
          That access code doesn't unlock this board. <GateLink to="/kanban">Back to boards</GateLink>.
        </GateMessage>
      </PageShell>
    );
  }

  const lanes = dragLanes ?? board.lanes;
  const displayBoard = dragLanes ? { ...board, lanes } : board;
  const unread = board.unreadOrder;
  const repliesLabel = `${
    board.type === "pair" ? `${board.people[viewerSeat(board) === "a" ? "b" : "a"].name} replied` : "New replies"
  } on ${unread.length} ${unread.length === 1 ? "card" : "cards"}`;
  // The category filter changes only what the lanes draw. Everything that reads or saves the
  // arrangement (the drawer, moves, drops) keeps using the full lanes.
  const categorized = BOARD_COPY[board.type].categories.length > 0;
  const filtered =
    categorized && hiddenCategories.size > 0 ? filterLanes(lanes, board.cards, hiddenCategories, allDone) : null;
  const shownLanes = filtered?.lanes ?? lanes;
  const shownBoard = filtered ? { ...board, lanes: filtered.lanes } : displayBoard;
  const dragged = (event: Parameters<typeof move>[1]) => {
    const next = move(shownLanes, event);
    return filtered ? applyShownMove(lanes, shownLanes, next, String(event.operation.source?.id ?? "")) : next;
  };
  const laneList = boardLanes(board);
  const activeLane = laneList.some((l) => l.id === pickedLane) ? (pickedLane as LaneId) : laneList[0].id;
  // Switch the visible lane (phones), remembering the direction for the slide-in.
  const goLane = (to: LaneId) => {
    const from = laneList.findIndex((l) => l.id === activeLane);
    const next = laneList.findIndex((l) => l.id === to);
    if (next === from || next < 0) return;
    setSlide(next > from ? "next" : "prev");
    setPickedLane(to);
  };
  const swipeTouch = (e: React.TouchEvent, phase: "start" | "end") => {
    const t = phase === "start" ? e.touches[0] : e.changedTouches[0];
    if (!t) return;
    const point = { x: t.clientX, y: t.clientY, t: Date.now() };
    if (phase === "start") {
      touchStart.current = e.touches.length === 1 ? point : null;
      return;
    }
    const start = touchStart.current;
    touchStart.current = null;
    const dir = start && swipeDirection(start, point);
    const to = dir && laneList[laneList.findIndex((l) => l.id === activeLane) + (dir === "next" ? 1 : -1)];
    if (to) goLane(to.id);
  };

  const startAdd = (lane: LaneId) => {
    setDraft((d) =>
      d
        ? { ...d, lane }
        : { lane, title: "", note: "", kind: BOARD_COPY[board.type].defaultKind, weight: "medium", images: [] }
    );
    setOpenId(null);
    setPaneOpen(true);
  };

  const submitDraft = async () => {
    if (!draft || !draft.title.trim() || submitting) return;
    const { lane, images, ...rest } = draft;
    setSubmitting(true);
    setSubmitError("");
    try {
      await addCard(lane, { ...rest, title: draft.title.trim(), note: draft.note.trim() }, images);
      // A card just added must not vanish behind the filter.
      const added = draft.category ?? "none";
      if (hiddenCategories.has(added)) setHiddenCategories([...hiddenCategories].filter((x) => x !== added));
      setDraft(null);
      setPaneOpen(false);
    } catch (e) {
      setSubmitError(serverMessage(e, "Couldn't add that card"));
    } finally {
      setSubmitting(false);
    }
  };

  const moveToLane = (id: string, to: LaneId) => {
    setLanes((lanes) => {
      const next = Object.fromEntries(
        Object.entries(lanes).map(([l, ids]) => [l, ids.filter((x) => x !== id)])
      ) as typeof lanes;
      next[to] = [id, ...next[to]];
      return next;
    });
  };

  return (
    <PageShell fullWidth>
      {/* Keyed: a cached board shows with no loading screen, so the last board's scroll and menus would carry over. */}
      <div
        key={boardId}
        className="kanban-app"
        ref={fitToViewport}
        onPointerDownCapture={(e) => {
          touchDownAt.current = e.pointerType === "touch" ? performance.now() : null;
        }}
      >
        <DragDropProvider
          sensors={[
            PointerSensor.configure({
              activationConstraints(event) {
                // On a phone, picking up is a press-and-hold with the finger nearly still;
                // more movement than that is a scroll.
                return event.pointerType === "touch"
                  ? [new PointerActivationConstraints.Delay({ value: 200, tolerance: 5 })]
                  : [new PointerActivationConstraints.Distance({ value: 4 })];
              },
            }),
            KeyboardSensor,
          ]}
          onBeforeDragStart={(event) => {
            // This touch is already scrolling a column: let it scroll, don't also drag.
            if (touchDownAt.current !== null && scrolledAt.current >= touchDownAt.current) {
              event.preventDefault();
            }
          }}
          onDragStart={() => {
            // A drag is not a swipe, however fast the finger moves.
            touchStart.current = null;
          }}
          onDragOver={(event) => {
            // Over the move tray there is nothing to reorder; the drop decides.
            if (String(event.operation.target?.id ?? "").startsWith(MOVE_PREFIX)) return;
            setDragLanes(dragged(event));
          }}
          onDragEnd={(event) => {
            if (event.canceled) {
              setDragLanes(null);
              return;
            }
            // Dropped on a move-tray target: send the card to the top of that lane.
            const target = String(event.operation.target?.id ?? "");
            if (target.startsWith(MOVE_PREFIX)) {
              const to = target.slice(MOVE_PREFIX.length) as LaneId;
              const id = String(event.operation.source?.id ?? "");
              setDragLanes(null);
              if (id && board.cards[id]) {
                moveToLane(id, to);
                goLane(to);
              }
              return;
            }
            const next = dragged(event);
            // A drag that ends up outside any droppable (or hits some other
            // edge case in dnd-kit's collision detection) can hand back a
            // lanes object that's silently missing or duplicating a card.
            // Never let that reach the server — just drop the drag.
            if (sameLanes(board.lanes, next)) {
              // Dropped back where it started: nothing to save.
              setDragLanes(null);
            } else if (sameCardIds(board.lanes, next)) {
              setDragLanes(next);
              // Once the save is done (or failed), show the live board again,
              // even if someone else changed it meanwhile so it no longer
              // matches exactly; a newer drag keeps its own copy.
              void setLanes(() => next).then(() => setDragLanes((cur) => (cur === next ? null : cur)));
            } else {
              setDragLanes(null);
            }
          }}
        >
          <div className="shell" data-over-move={overMove || undefined}>
            <header className="top">
              <div className="top__brand">
                <h1>{board.name}</h1>
                {board.type === "pair" && (
                  <span className="top__pair">
                    <i className="dot" data-who="a" />
                    {board.people.a.name}
                    <span className="amp">&amp;</span>
                    <i className="dot" data-who="b" />
                    {board.people.b.name}
                  </span>
                )}
                {categorized && (
                  <CategoryFilter hidden={hiddenCategories} onChange={setHiddenCategories} compact={narrow} />
                )}
              </div>

              {/* On phones the labels are shorter (full text kept for screen readers), so the
                  buttons fit on one line under the board's name. */}
              <div className="top__tools">
                <NotifyMenu boardId={boardId as Id<"kanban_boards">} compact={narrow} />
                {unread.length > 0 && (
                  <button
                    className="nudge nudge--replies"
                    onClick={() => setOpenId(unread[0])}
                    title="Longest-waiting one first"
                    aria-label={narrow ? repliesLabel : undefined}
                  >
                    {narrow ? `💬 ${unread.length}` : repliesLabel}
                  </button>
                )}
                {due.length > 0 && (
                  <button
                    className="nudge"
                    onClick={() => setOpenId(due[0].id)}
                    title="Oldest one first"
                    aria-label={narrow ? `${due.length} to check back on` : undefined}
                  >
                    {due.length} to check{narrow ? "" : " back on"}
                  </button>
                )}
                {(unread.length > 0 || board.fresh.length > 0 || due.length > 0) && (
                  <button className="nudge nudge--quiet" onClick={markAllRead}>
                    {narrow ? "Mark read" : "Mark all as read"}
                  </button>
                )}
              </div>
            </header>

            {actionError && (
              <p className="board__error" role="alert">
                {actionError}{" "}
                <button type="button" onClick={clearActionError}>
                  Dismiss
                </button>
              </p>
            )}

            {narrow && <LaneTabs board={shownBoard} active={activeLane} onPick={goLane} older={filtered?.older} />}

            <main
              className="board"
              data-slide={narrow ? slide ?? undefined : undefined}
              // A swipe right goes back a lane; only on the first one does it open the site menu (navSwipe.ts).
              data-nav-swipe={narrow && activeLane !== laneList[0].id ? "off" : undefined}
              onTouchStart={narrow ? (e) => swipeTouch(e, "start") : undefined}
              onTouchEnd={narrow ? (e) => swipeTouch(e, "end") : undefined}
              onTouchCancel={() => (touchStart.current = null)}
            >
              {laneList
                .filter((l) => !narrow || l.id === activeLane)
                .map((l) => (
                  <Lane
                    key={l.id}
                    lane={l.id}
                    board={shownBoard}
                    older={filtered?.older}
                    onOpen={setOpenId}
                    onStartAdd={startAdd}
                    hasDraft={draft?.lane === l.id}
                    expanded={allDone}
                    onExpandedChange={setAllDone}
                    compact={narrow}
                  />
                ))}
            </main>

            {narrow && <MoveTray board={shownBoard} onOverChange={setOverMove} />}

            {narrow && !openId && !paneOpen && (
              <button
                type="button"
                className="fab"
                aria-label={draft ? "Go to draft" : "Write a new card"}
                onClick={() => startAdd(draft?.lane ?? activeLane)}
              >
                {draft ? "✎" : "+"}
              </button>
            )}

            <NewCardPane
              board={displayBoard}
              draft={draft}
              open={paneOpen}
              onChange={(patch) => setDraft((d) => (d ? { ...d, ...patch } : d))}
              onMinimize={() => setPaneOpen(false)}
              onExpand={() => setPaneOpen(true)}
              onDiscard={() => {
                setDraft(null);
                setPaneOpen(false);
              }}
              onSubmit={() => void submitDraft()}
              busy={submitting}
              error={submitError}
            />

            <CardDrawer
              openId={openId}
              summary={openId ? displayBoard.cards[openId] : undefined}
              card={openCard}
              boardId={boardId}
              board={displayBoard}
              lane={openCard ? laneOf(displayBoard, openCard.id) : null}
              onClose={() => setOpenId(null)}
              onChange={updateCard}
              onMove={moveToLane}
              onDelete={(id) => {
                removeCard(id);
                setOpenId(null);
              }}
              onReply={addReply}
              onRemoveReply={removeReply}
              onAddNoteImages={addNoteImages}
              onRemoveNoteImage={removeNoteImage}
              onRead={markRead}
            />
          </div>
        </DragDropProvider>
      </div>
    </PageShell>
  );
}
