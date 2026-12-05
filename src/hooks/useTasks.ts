import { useCallback, useMemo, useState } from "react";
import { useMutation } from "convex/react";
import { useQuery } from "convex-helpers/react/cache";
import { api } from "@convex/api";
import { useAccessCode } from "./useAccessCode";
import { useOfflineCopy } from "./useOffline";
import { bookingKey, doneItems, ticksFromTasks } from "../lib/tasks";
import type { Outcome, Status, Task, Vote } from "../lib/types";

// A trip's tasks — bookings to make, days to plan, proposed items, to-dos — with
// done-state and due dates shared by everyone with access to the trip and
// persisted in Convex (tasks.ts). The backend derives the list; `today` is the
// viewer's local date, so a blank day that's already over isn't a gap. Until the
// query resolves the list is empty, so the UI shows the itinerary's own
// booked/needed status rather than a wrong flash of state.
export function useTasks(slug: string, today: string) {
  const { code } = useAccessCode();
  const args = slug ? { slug, code, today } : null;
  const live = useQuery(api.tasks.listTasks, args ?? "skip") as Task[] | undefined;
  // Offline, the list kept on this device (lib/offline.ts), so done ticks still show.
  const result = useOfflineCopy(slug ? `tasks:${slug}` : null, live).value;

  const setStateMut = useMutation(api.tasks.setTaskState).withOptimisticUpdate((store, a) => {
    const q = { slug: a.slug, code: a.code, today };
    const current = store.getQuery(api.tasks.listTasks, q);
    if (!current) return;
    const keys = new Set(a.keys);
    store.setQuery(
      api.tasks.listTasks,
      q,
      current.map((t: Task) => {
        // Settling a proposed item: chosen / dropped closes it, null reopens it.
        if (a.outcome !== undefined && keys.has(t.key)) {
          const { outcome: _prev, ...rest } = t;
          return a.outcome === null
            ? { ...rest, refsDone: [false], done: false }
            : { ...rest, outcome: a.outcome, refsDone: [true], done: true };
        }
        const refsDone = t.refs.map((r: string, i: number) => (a.done !== undefined && keys.has(r) ? a.done : t.refsDone[i]));
        const next = { ...t, refsDone, done: refsDone.every(Boolean) };
        // Clearing an override (null) is left to the server: the default is its to compute.
        return typeof a.dueDate === "string" && t.key === a.keys[0]
          ? { ...next, dueDate: a.dueDate, dueDateIsDefault: false }
          : next;
      })
    );
  });

  // Booking ticks tapped but not yet confirmed. A booking the itinerary already
  // marks booked has no task until it's flipped, so there is nothing for the
  // optimistic update above to change; this shows the flip at once instead.
  const [pending, setPending] = useState<Record<string, Status>>({});

  const tasks = useMemo(() => (result ?? []) as Task[], [result]);
  const ticks = useMemo(() => ({ ...ticksFromTasks(tasks), ...pending }), [tasks, pending]);
  const done = useMemo(() => doneItems(tasks), [tasks]);

  const setDone = useCallback(
    (keys: string[], value: boolean) => {
      void setStateMut({ slug, code, keys, done: value });
    },
    [setStateMut, slug, code]
  );

  // Pass `undefined` to clear the override and fall back to the default.
  const setDue = useCallback(
    (key: string, dueDate: string | undefined) => {
      void setStateMut({ slug, code, keys: [key], dueDate: dueDate ?? null });
    },
    [setStateMut, slug, code]
  );

  // A booking tile's status button: toggle every id in `ids` together (a merged
  // card can stand for more than one underlying booking — see mergeHotelsByName).
  const toggleTick = useCallback(
    (ids: string[], currentStatus: Status) => {
      const next: Status = currentStatus === "needed" ? "booked" : "needed";
      setPending((p) => ({ ...p, ...Object.fromEntries(ids.map((id) => [id, next])) }));
      // The mutation settles once the server's answer has reached the query, so
      // the override can go then. Only drop it if a later tap hasn't replaced it.
      const settle = () =>
        setPending((p) => {
          const rest = { ...p };
          for (const id of ids) if (rest[id] === next) delete rest[id];
          return rest;
        });
      setStateMut({ slug, code, keys: ids.map(bookingKey), done: next === "booked" }).then(settle, settle);
    },
    [setStateMut, slug, code]
  );

  // Votes tapped but not yet confirmed (null = a cleared vote). The server's tally
  // names who voted, which can't be adjusted here without knowing the caller's
  // name, so the list shows this override on top of it (see ProposedItems).
  const voteMut = useMutation(api.votes.setVote);
  const [pendingVotes, setPendingVotes] = useState<Record<string, Vote | null>>({});
  // `unpicks`: in a pick-one question, the options this pick replaces (the server clears them itself).
  const vote = useCallback(
    (itemId: string, value: Vote | null, unpicks: string[] = []) => {
      const shown: [string, Vote | null][] = [[itemId, value], ...unpicks.map((id): [string, null] => [id, null])];
      setPendingVotes((p) => ({ ...p, ...Object.fromEntries(shown) }));
      const settle = () =>
        setPendingVotes((p) => {
          const rest = { ...p };
          for (const [id, v] of shown) if (rest[id] === v) delete rest[id];
          return rest;
        });
      voteMut({ slug, code, itemId, vote: value }).then(settle, settle);
    },
    [voteMut, slug, code]
  );

  const addCommentMut = useMutation(api.comments.addComment);
  const removeCommentMut = useMutation(api.comments.removeComment);
  const addComment = useCallback((itemId: string, text: string) => addCommentMut({ slug, code, itemId, text }), [addCommentMut, slug, code]);
  const removeComment = useCallback((commentId: string) => removeCommentMut({ slug, code, commentId }), [removeCommentMut, slug, code]);

  // Choose or drop a proposed item (closing it), or reopen it with null.
  const setOutcome = useCallback(
    (key: string, outcome: Outcome | null) => {
      void setStateMut({ slug, code, keys: [key], outcome });
    },
    [setStateMut, slug, code]
  );

  const toggleActionItem = useCallback(
    (id: string) => setDone([`item:${id}`], !done[id]),
    [setDone, done]
  );

  // False until the first answer arrives (the tasks are just empty meanwhile).
  const loaded = result !== undefined;

  return { tasks, loaded, ticks, done, setDone, setDue, toggleTick, toggleActionItem, vote, pendingVotes, setOutcome, addComment, removeComment };
}
