import { useMemo, useRef, useState } from "react";
import { useMutation } from "convex/react";
import { useQuery } from "convex-helpers/react/cache";
import { api } from "@convex/api";
import type { Id } from "@convex/dataModel";
import { useAccessCode } from "../hooks/useAccessCode";
import { serverMessage } from "../lib/serverError";
import { todayISO } from "../lib/dueDates";
import { DONE_PREVIEW, uploadImages } from "./lib";
import type { Board, Card, LaneId, QuickAddDraft } from "./types";

// uploadImages returns plain-string ids; the mutations want branded storage ids.
type ReplyImages = { id: Id<"_storage">; w: number; h: number; thumb?: Id<"_storage"> }[];

// The open card in full — note, replies, every image — for the drawer. The
// board itself only carries tile-sized summaries. Undefined while loading (the
// drawer shows a spinner rather than a truncated note it could then overwrite),
// null if there's no such card to show.
export function useKanbanCard(boardId: Id<"kanban_boards"> | undefined, cardId: string | null): Card | null | undefined {
  const { code } = useAccessCode();
  const result = useQuery(
    api.kanban.getCard,
    code && boardId && cardId ? { code, boardId, cardId: cardId as Id<"kanban_cards"> } : "skip"
  );
  return useMemo(() => {
    if (!result) return undefined;
    if (!result.authorized || !result.card) return null;
    const doc = result.card;
    const last = doc.log[doc.log.length - 1];
    return {
      ...doc,
      id: doc._id,
      replyCount: doc.log.length,
      lastReply: last ? { at: last.at, by: last.by, byName: last.byName } : null,
      noteImageCount: doc.noteImageUrls.length,
    } as unknown as Card;
  }, [result]);
}

// allDone: load every Done card; otherwise only the newest DONE_PREVIEW (the
// server still lists all the ids, so the lane's count and "show more" work).
export function useKanbanBoard(boardId: Id<"kanban_boards"> | undefined, { allDone = false } = {}) {
  const { code } = useAccessCode();
  const latest = useQuery(
    api.kanban.getBoardView,
    code && boardId ? { code, boardId, settledLimit: allDone ? undefined : DONE_PREVIEW } : "skip"
  );
  // Unread/new live in their own query, so opening a card (which marks it
  // read) doesn't reload every tile. Badges fill in once it answers.
  const unreadResult = useQuery(api.kanban.getBoardUnread, code && boardId ? { code, boardId } : "skip");
  // Expanding or collapsing Done changes the query args, and useQuery reports
  // undefined until the new result arrives. Keep showing the last result for
  // the same board meanwhile so the page doesn't flash back to loading.
  const previous = useRef<{ boardId: string; result: typeof latest } | null>(null);
  if (latest !== undefined && boardId) previous.current = { boardId, result: latest };
  const held = previous.current;
  const result = latest ?? (held && held.boardId === boardId ? held.result : undefined);

  const addCardMut = useMutation(api.kanban.addCard);
  const updateCardMut = useMutation(api.kanban.updateCard);
  const removeCardMut = useMutation(api.kanban.removeCard);
  const setLanesMut = useMutation(api.kanban.setLanes);
  const addReplyMut = useMutation(api.kanban.addReply);
  const removeReplyMut = useMutation(api.kanban.removeReply);
  const markReadMut = useMutation(api.kanban.markCardRead);
  const markAllReadMut = useMutation(api.kanban.markBoardRead);
  const uploadUrlMut = useMutation(api.kanban.generateImageUploadUrl);
  const addNoteImagesMut = useMutation(api.kanban.addNoteImages);
  const removeNoteImageMut = useMutation(api.kanban.removeNoteImage);

  // Edits the user doesn't wait on (drag, edit a field, delete) have no form to
  // show a failure in, so a failed one lands here and the page shows it.
  const [actionError, setActionError] = useState("");
  const report = (call: Promise<unknown>) => {
    setActionError("");
    return call.catch((e) => setActionError(serverMessage(e, "Couldn't save that change — try again.")));
  };

  const board: Board | null = useMemo(() => {
    if (!result?.authorized || !result.board) return null;
    const cards: Record<string, Card> = {};
    // Convex documents carry `_id`, but the ported UI (from a plain
    // localStorage board) expects each card's own `id` field.
    // These are summaries: no reply thread (see Card.log), so log is empty.
    for (const [id, doc] of Object.entries(result.board.cards as Record<string, Record<string, unknown>>)) {
      cards[id] = { ...doc, id: doc._id, log: [] } as unknown as Card;
    }
    const unread = unreadResult?.authorized ? unreadResult : null;
    return {
      version: 1,
      name: result.board.name,
      type: result.board.type ?? "pair",
      people: result.board.people,
      viewerPersonId: result.viewerPersonId,
      viewerName: result.viewerName,
      lanes: result.board.lanes,
      laneLabels: result.board.laneLabels,
      unread: unread?.unread ?? {},
      fresh: unread?.fresh ?? [],
      unreadOrder: unread?.unreadOrder ?? [],
      followUps: unread?.followUps ?? [],
      cards,
    };
  }, [result, unreadResult]);

  const isLoading = !!(code && boardId) && result === undefined;
  const authorized = result?.authorized ?? false;

  // Resolves once the save has finished, whether or not it worked.
  function setLanes(update: (lanes: Board["lanes"]) => Board["lanes"]) {
    if (!code || !boardId || !board) return Promise.resolve();
    return report(setLanesMut({ code, boardId, lanes: update(board.lanes) as Record<LaneId, Id<"kanban_cards">[]> }));
  }

  function updateCard(id: string, patch: Partial<Card>) {
    if (!code || !boardId) return;
    report(updateCardMut({ code, boardId, cardId: id as Id<"kanban_cards">, ...patch }));
  }

  function removeCard(id: string) {
    if (!code || !boardId) return;
    report(removeCardMut({ code, boardId, cardId: id as Id<"kanban_cards"> }));
  }

  // Images go to Convex storage first (resized in the browser), then ride
  // along with the mutation as { id, w, h } (plus `thumb` for note images, which
  // are the ones a tile shows). Returned so the caller can show
  // an "uploading" state and surface a failure.
  const uploadFiles = (files: File[], options?: { thumbs: boolean }) => {
    if (!code || !boardId) return Promise.resolve([]);
    return uploadImages(files, () => uploadUrlMut({ code, boardId }), options);
  };

  async function addReply(id: string, text: string, files: File[] = []) {
    if (!code || !boardId) return;
    const images = files.length ? ((await uploadFiles(files)) as ReplyImages) : undefined;
    await addReplyMut({ code, boardId, cardId: id as Id<"kanban_cards">, text, images });
  }

  // Upload first so a failed upload creates nothing, then create the card and
  // attach the images to its longer version.
  async function addCard(lane: LaneId, draft: QuickAddDraft, files: File[] = []) {
    if (!code || !boardId) return;
    const images = files.length ? ((await uploadFiles(files, { thumbs: true })) as ReplyImages) : [];
    const cardId = await addCardMut({ code, boardId, lane, ...draft });
    if (images.length) await addNoteImagesMut({ code, boardId, cardId, images });
  }

  async function addNoteImages(id: string, files: File[]) {
    if (!code || !boardId || !files.length) return;
    const images = (await uploadFiles(files, { thumbs: true })) as ReplyImages;
    await addNoteImagesMut({ code, boardId, cardId: id as Id<"kanban_cards">, images });
  }

  function removeNoteImage(id: string, imageId: string) {
    if (!code || !boardId) return;
    report(removeNoteImageMut({
      code,
      boardId,
      cardId: id as Id<"kanban_cards">,
      imageId: imageId as Id<"_storage">,
    }));
  }

  function removeReply(id: string, replyId: string) {
    if (!code || !boardId) return;
    report(removeReplyMut({ code, boardId, cardId: id as Id<"kanban_cards">, replyId }));
  }

  // `today` (the viewer's own date) also clears the card's check-back once it's due.
  function markRead(id: string) {
    if (!code || !boardId) return;
    void markReadMut({ code, boardId, cardId: id as Id<"kanban_cards">, today: todayISO() });
  }

  // Clears every unread/new badge and due check-back on the board, for this viewer only.
  function markAllRead() {
    if (!code || !boardId) return;
    report(markAllReadMut({ code, boardId, today: todayISO() }));
  }

  return {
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
    clearActionError: () => setActionError(""),
  };
}
