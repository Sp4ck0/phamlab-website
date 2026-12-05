import { CollisionPriority } from '@dnd-kit/abstract';
import { useDroppable } from '@dnd-kit/react';
import type { Board, LaneId } from '../types';
import { boardLanes, DONE_PREVIEW } from '../lib';
import { CardTile } from './CardTile';

interface Props {
  lane: LaneId;
  board: Board;
  onOpen: (id: string) => void;
  onStartAdd: (lane: LaneId) => void;
  /** True when the in-progress draft is targeting this column. */
  hasDraft: boolean;
  /**
   * The Done lane only shows its newest DONE_PREVIEW cards until expanded (new
   * cards are prepended, so the head is newest). The page owns this because
   * expanding also asks the server for the rest of the cards.
   */
  expanded: boolean;
  onExpandedChange: (expanded: boolean) => void;
  /**
   * Set while a category filter is on (the board's lanes then hold only matching cards): how
   * many Done cards weren't loaded, so aren't known to match or not.
   */
  older?: number;
  /** Phone layout: the tabs name the lane. */
  compact?: boolean;
}

export function Lane({ lane, board, onOpen, onStartAdd, hasDraft, expanded, onExpandedChange, older, compact }: Props) {
  const meta = boardLanes(board).find((l) => l.id === lane)!;
  const { ref, isDropTarget } = useDroppable({
    id: lane,
    type: 'column',
    accept: 'card',
    collisionPriority: CollisionPriority.Low,
  });

  const visible = board.lanes[lane];
  const filtering = older !== undefined;
  const hidden = lane === 'settled' && !expanded && !filtering ? Math.max(0, visible.length - DONE_PREVIEW) : 0;
  const shown = hidden ? visible.slice(0, DONE_PREVIEW) : visible;
  const unchecked = lane === 'settled' ? (older ?? 0) : 0;

  return (
    <section className="lane" data-over={isDropTarget || undefined} data-compact={compact || undefined}>
      <header className="lane__head">
        <div className="lane__titles">
          <h2 className="lane__name">{meta.name}</h2>
          <p className="lane__blurb">{meta.blurb}</p>
        </div>
        <div className="lane__tools">
          {!compact && (
            <button
              type="button"
              className="lane__add-top"
              data-draft={hasDraft || undefined}
              aria-label={hasDraft ? 'Go to draft' : `Write a new card in ${meta.name}`}
              title={hasDraft ? 'Go to draft' : `Write a new card in ${meta.name}`}
              onClick={() => onStartAdd(lane)}
            >
              {hasDraft ? '✎' : '+'}
            </button>
          )}
          <span className="lane__count">
            {visible.length || ''}
            {unchecked > 0 && '+'}
          </span>
        </div>
      </header>

      <div className="lane__body" ref={ref}>
        {shown.map((id, index) => {
          // A dangling id (references a card that's gone) shouldn't take the
          // whole board down — just skip that tile.
          const card = board.cards[id];
          if (!card) return null;
          return (
            <CardTile key={id} card={card} index={index} lane={lane} board={board} onOpen={onOpen} />
          );
        })}

        {hidden > 0 && (
          <button className="lane__more" onClick={() => onExpandedChange(true)}>
            Show {hidden} more ›
          </button>
        )}
        {unchecked > 0 && (
          <button className="lane__more" onClick={() => onExpandedChange(true)}>
            Show matches in {unchecked} older ›
          </button>
        )}
        {expanded && lane === 'settled' && (filtering || visible.length > DONE_PREVIEW) && (
          <button className="lane__more" onClick={() => onExpandedChange(false)}>
            ‹ Show newest {DONE_PREVIEW} only
          </button>
        )}

        {visible.length === 0 && (
          <p className="lane__empty">{filtering ? 'Nothing in these categories.' : 'Nothing here yet.'}</p>
        )}

        <button className="lane__add" data-draft={hasDraft || undefined} onClick={() => onStartAdd(lane)}>
          {hasDraft ? 'Go to draft ›' : '+ write one'}
        </button>
      </div>
    </section>
  );
}
