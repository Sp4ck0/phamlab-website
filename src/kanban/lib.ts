import { useMemo } from "react";
import { BOARD_COPY } from "./types";
import type { Board, Card, CategoryKey, Kind, LaneId, PersonId, Weight } from "./types";

export const uid = () => Math.random().toString(36).slice(2, 10);

/** How many Done cards the board loads and shows before "Show N more". */
export const DONE_PREVIEW = 10;

export function laneOf(board: Board, cardId: string): LaneId | null {
  for (const lane of Object.keys(board.lanes) as LaneId[]) {
    if (board.lanes[lane].includes(cardId)) return lane;
  }
  return null;
}

/** The board type's lane wording, with any per-board overrides from the server applied. */
export function boardLanes(board: Board) {
  return BOARD_COPY[board.type].lanes.map((l) => ({ ...l, ...board.laneLabels?.[l.id] }));
}

/**
 * The lanes with the filtered-out cards left out. Done is cut to the cards the board has
 * loaded (its newest DONE_PREVIEW until expanded) first: an older card's category isn't known
 * until it is loaded, so `older` says how many weren't looked at.
 */
export function filterLanes(
  lanes: Board["lanes"],
  cards: Board["cards"],
  hidden: ReadonlySet<CategoryKey>,
  allDone: boolean
) {
  const looked = allDone ? lanes.settled : lanes.settled.slice(0, DONE_PREVIEW);
  const keep = (ids: string[]) => ids.filter((id) => cards[id] && !hidden.has(cards[id].category ?? "none"));
  return {
    lanes: {
      raised: keep(lanes.raised),
      talking: keep(lanes.talking),
      doing: keep(lanes.doing),
      followup: keep(lanes.followup),
      settled: keep(looked),
    } as Board["lanes"],
    older: lanes.settled.length - looked.length,
  };
}

/**
 * A drag happens among the visible cards only; this replays it on the full lanes. Only the
 * dragged card moves, so the hidden ones keep their places: it goes before the visible card
 * that now follows it, else after the one before it, else to the top of the lane.
 */
export function applyShownMove(full: Board["lanes"], shown: Board["lanes"], next: Board["lanes"], id: string) {
  const ids = Object.keys(full) as LaneId[];
  const from = ids.find((l) => shown[l].includes(id));
  const to = ids.find((l) => next[l].includes(id));
  if (!from || !to) return full;
  const at = next[to].indexOf(id);
  if (from === to && shown[from].indexOf(id) === at) return full;

  const result = Object.fromEntries(ids.map((l) => [l, full[l].filter((x) => x !== id)])) as Board["lanes"];
  const after = next[to][at + 1];
  const before = next[to][at - 1];
  const index = after ? result[to].indexOf(after) : before ? result[to].indexOf(before) + 1 : 0;
  result[to].splice(index, 0, id);
  return result;
}

/**
 * Is this touch a quick, mostly-horizontal flick? Left is "next", right is "previous".
 * Slow touches (a long-press drag) and mostly-vertical ones (scrolling) are not swipes.
 */
export function swipeDirection(
  start: { x: number; y: number; t: number },
  end: { x: number; y: number; t: number }
): "next" | "prev" | null {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  if (end.t - start.t > 600 || Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return null;
  return dx < 0 ? "next" : "prev";
}

/** One entry in a card's conversation thread. */
export type Reply = Card["log"][number];

/** Which a/b seat the current viewer writes as; "a" if their code has no seat. */
export const viewerSeat = (board: Board): PersonId => board.viewerPersonId ?? "a";

// Just who wrote it, so a tile can use these with a card's lastReply summary.
type ReplyAuthor = Pick<Reply, "by" | "byName">;

export function replyAuthor(board: Board, reply: ReplyAuthor) {
  return board.type === "pair" ? board.people[reply.by].name : (reply.byName ?? "Someone");
}

export function isMine(board: Board, reply: ReplyAuthor) {
  return board.type === "pair" ? reply.by === viewerSeat(board) : reply.byName === board.viewerName;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "today" / "yesterday" / "Oct 3" (with the year once it isn't this one), in local time. */
export function dayLabel(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  const days = Math.round(
    (new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() -
      new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) /
      86400000
  );
  if (days === 0) return "today";
  if (days === 1) return "yesterday";
  return `${MONTHS[d.getMonth()]} ${d.getDate()}${d.getFullYear() === now.getFullYear() ? "" : ` ’${String(d.getFullYear()).slice(2)}`}`;
}

const MAX_EDGE = 2000; // long edge; keeps text in bug screenshots legible
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // matches the server cap

/** Downscale to MAX_EDGE and re-encode as WebP; GIFs and small-enough files pass through. */
async function prepareImage(file: File): Promise<{ blob: Blob; w: number; h: number }> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  if (file.type === "image/gif" || (scale === 1 && file.size <= MAX_UPLOAD_BYTES / 4)) {
    bitmap.close();
    return { blob: file, w, h };
  }
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.85));
  if (!blob) throw new Error("Couldn't process that image");
  return { blob, w, h };
}

const THUMB_EDGE = 640; // long edge of a tile preview: a ~300px tile on a 2x screen

/** A small copy for the board tile, or null when there is none to gain (a GIF would stop
 *  moving; a small image, or a copy no smaller, saves nothing) or it can't be made. */
async function makeThumb(blob: Blob, w: number, h: number): Promise<Blob | null> {
  const scale = THUMB_EDGE / Math.max(w, h);
  if (blob.type === "image/gif" || scale >= 1) return null;
  try {
    const bitmap = await createImageBitmap(blob);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const encode = (type: string) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.8));
    let thumb = await encode("image/webp");
    if (thumb?.type !== "image/webp") {
      // A browser that can't write WebP (Safari): JPEG, on white where the image is see-through.
      ctx.globalCompositeOperation = "destination-over";
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      thumb = await encode("image/jpeg");
    }
    return thumb && thumb.size < blob.size ? thumb : null;
  } catch {
    return null; // the tile shows the full image
  }
}

async function uploadBlob(blob: Blob, getUploadUrl: () => Promise<string>) {
  const res = await fetch(await getUploadUrl(), {
    method: "POST",
    headers: { "Content-Type": blob.type },
    body: blob,
  });
  if (!res.ok) throw new Error("Upload failed");
  const { storageId } = (await res.json()) as { storageId: string };
  return storageId;
}

/** Upload images to Convex storage; returns the { id, w, h } the mutations take.
 *  `thumbs`: also upload a small preview (`thumb`) of each, for images a tile can show. */
export async function uploadImages(files: File[], getUploadUrl: () => Promise<string>, { thumbs = false } = {}) {
  return Promise.all(
    files.map(async (file) => {
      const { blob, w, h } = await prepareImage(file);
      const small = thumbs ? await makeThumb(blob, w, h) : null;
      const id = await uploadBlob(blob, getUploadUrl);
      return { id, w, h, ...(small ? { thumb: await uploadBlob(small, getUploadUrl) } : {}) };
    })
  );
}

/** Image files from a paste event (screenshots arrive as clipboard files). */
export const pastedImages = (e: React.ClipboardEvent) =>
  Array.from(e.clipboardData.files).filter((f) => f.type.startsWith("image/"));

/** True when a drag holds files (from the desktop), not text or a link. */
export const carriesFiles = (dt: Pick<DataTransfer, "types"> | null) =>
  !!dt && Array.from(dt.types).includes("Files");

/** Image files from a drop; anything else dropped alongside is left out. */
export const droppedImages = (dt: Pick<DataTransfer, "files">) =>
  Array.from(dt.files).filter((f) => f.type.startsWith("image/"));

export function progress(card: Card) {
  const total = card.actions.length;
  const done = card.actions.filter((a) => a.done).length;
  return { total, done, ratio: total ? done / total : 0 };
}

export const WEIGHT_RANK: Record<Weight, number> = { minor: 0, medium: 1, major: 2 };

export const KIND_TONE: Record<Kind, string> = {
  appreciation: "var(--gold)",
  feedback: "var(--ink-soft)",
  feature: "var(--ink-soft)",
  bug: "var(--ink-soft)",
};

const today = () => new Date().toISOString().slice(0, 10);

/**
 * Cards whose follow-up date has arrived. Drives the nudge in the header. Reads
 * the server's list (board.followUps) rather than board.cards, which doesn't
 * hold the Done cards past the newest few.
 */
export function useDue(board: Board | null) {
  return useMemo(() => {
    if (!board) return [];
    const now = today();
    return board.followUps
      .filter((c) => c.followUp <= now)
      // Heaviest first, then oldest — so the nudge opens the one that matters most.
      .sort((x, y) => WEIGHT_RANK[y.weight] - WEIGHT_RANK[x.weight] || (x.followUp < y.followUp ? -1 : 1));
  }, [board]);
}
