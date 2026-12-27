import {
  type CollisionDetection,
  DndContext,
  DragOverlay,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { type Action, type Cards, classify, preview, SEATS } from "@kinezi/engine";
import {
  ArrowDownUp,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronsRight,
  GripHorizontal,
  X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { sr } from "../i18n/sr.ts";
import { Card } from "./Card.tsx";
import { Player } from "./Felt.tsx";
import { readOrder, reorder, saveOrder, sortHand } from "./order.ts";
import type { PlayerView } from "./view.ts";

function HandCard({
  id,
  selected,
  insertAfter,
  onSelect,
  onMove,
}: {
  id: number;
  selected: boolean;
  insertAfter: boolean;
  onSelect: () => void;
  onMove: (change: number) => void;
}) {
  const { setNodeRef, attributes, listeners, isDragging } = useDraggable({ id });
  const { setNodeRef: dropRef, isOver } = useDroppable({ id });
  return (
    <div
      ref={dropRef}
      className={`slot${isOver && !isDragging ? (insertAfter ? " target after" : " target") : ""}`}
      data-slot={id}
    >
      <button
        type="button"
        ref={setNodeRef}
        {...attributes}
        {...listeners}
        aria-pressed={selected}
        aria-label={sr.card(id)}
        className={`card-button${isDragging ? " dragging" : ""}`}
        onClick={onSelect}
        onKeyDown={(event) => {
          if (event.altKey && (event.key === "ArrowLeft" || event.key === "ArrowRight")) {
            event.preventDefault();
            onMove(event.key === "ArrowLeft" ? -1 : 1);
          }
        }}
      >
        <Card id={id} />
      </button>
    </div>
  );
}

// Use the visible part of each overlapping card as its drop area.
function slotAt(x: number, y: number) {
  const slot = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-slot]");
  return slot ? Number(slot.dataset.slot) : null;
}
const visibleCard: CollisionDetection = ({ pointerCoordinates }) => {
  if (!pointerCoordinates) return [];
  const { x, y } = pointerCoordinates;
  const id = slotAt(x, y);
  return id === null ? [] : [{ id }];
};

function RunningScore({ view }: { view: PlayerView }) {
  const names = view.players.map((name) => Array.from(name.trim().toLocaleUpperCase("sr-Latn")));
  return (
    <ul className="running-score" aria-label={sr.scores}>
      {SEATS.map((seat) => {
        const chars = names[seat] ?? [];
        const repeated = names.some((other, index) => index !== seat && other[0] === chars[0]);
        const label = chars.slice(0, repeated ? 2 : 1).join("");
        const title = `${view.players[seat]} · ${sr.points(view.totals[seat] as number)}`;
        return (
          <li
            key={seat}
            title={title}
            aria-label={title}
            className={seat === view.turn ? "current" : ""}
          >
            <b>{label}</b>
            <span>{view.totals[seat]}</span>
          </li>
        );
      })}
    </ul>
  );
}

function Selection({ ids, view }: { ids: Cards; view: PlayerView }) {
  const shape = classify(ids);
  const check = preview(
    view.hand,
    ids,
    view.top ? classify(view.top.cardIds) : null,
    view.mustInclude4H,
  );
  if (!ids.length)
    return (
      <span className="muted flex items-center gap-2">
        <GripHorizontal />
        {sr.hint}
      </span>
    );
  return (
    <span className={`selection ${check.ok ? "good" : "bad"}`}>
      {check.ok && <CheckCircle2 />}
      {shape && <strong>{sr.kinds[shape.kind]} · </strong>}
      {check.ok ? (view.top ? sr.beats : sr.ready) : sr.errors[check.error]}
    </span>
  );
}

export function Hand({
  view,
  orderKey,
  locked = false,
  takeover,
  submit,
  hide,
}: {
  view: PlayerView;
  orderKey: string;
  locked?: boolean;
  takeover?: (() => void) | undefined;
  submit: (action: Action) => void;
  hide?: (() => void) | undefined;
}) {
  const [order, setOrder] = useState(() => readOrder(orderKey, view.hand));
  const [selected, setSelected] = useState<number[]>([]);
  const [drag, setDrag] = useState<number | null>(null);
  const [sorting, setSorting] = useState(false);
  const [previous, setPrevious] = useState<number[] | null>(null);
  const sortButton = useRef<HTMLButtonElement>(null);
  const sortBox = useRef<HTMLDivElement>(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 7 } }));
  // A quick release may arrive before the last drag-over render.
  const release = useRef<number | null>(null);
  useEffect(() => {
    const record = (event: PointerEvent) => {
      if (event.isPrimary) release.current = slotAt(event.clientX, event.clientY);
    };
    document.addEventListener("pointerup", record, true);
    return () => document.removeEventListener("pointerup", record, true);
  }, []);
  const origin = drag === null ? -1 : order.indexOf(drag);
  const turn = !locked && view.self === view.turn;
  const canPlay =
    turn &&
    preview(view.hand, selected, view.top ? classify(view.top.cardIds) : null, view.mustInclude4H)
      .ok;
  const closeSort = useCallback(() => {
    setSorting(false);
    sortButton.current?.focus({ preventScroll: true });
  }, []);
  function change(next: number[], undo = false) {
    if (order.every((id, i) => next[i] === id)) return;
    setPrevious(undo ? null : order);
    setOrder(next);
    saveOrder(orderKey, next);
  }
  useEffect(() => {
    if (!sorting) return;
    const away = (e: Event) => {
      if (!sortBox.current?.contains(e.target as Node)) setSorting(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeSort();
    };
    document.addEventListener("focusin", away);
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("focusin", away);
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", key);
    };
  }, [sorting, closeSort]);
  return (
    <section className="hand-area" aria-label={sr.hand}>
      <div className="hand-head flex items-center justify-between">
        <Player seat={view.self} view={view} />
        <RunningScore view={view} />
        <div className="hand-tools flex items-center gap-2">
          {hide && (
            <button type="button" className="plain hide-hand" onClick={hide}>
              {sr.hide}
            </button>
          )}
          <div ref={sortBox} className="sort-box">
            <button
              ref={sortButton}
              className="sort plain"
              type="button"
              aria-expanded={sorting}
              onClick={() => setSorting(!sorting)}
            >
              <ArrowDownUp />
              {sr.sort}
              <ChevronDown size={15} />
            </button>
            {sorting && (
              <div className="sort-options">
                {(["rank", "suit"] as const).map((by) => (
                  <button
                    type="button"
                    key={by}
                    onClick={() => {
                      change(sortHand(order, by));
                      closeSort();
                    }}
                  >
                    {sr[by]}
                  </button>
                ))}
                {previous && (
                  <button
                    type="button"
                    onClick={() => {
                      change(previous, true);
                      closeSort();
                    }}
                  >
                    {sr.undoOrder}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
      <DndContext
        sensors={sensors}
        collisionDetection={visibleCard}
        autoScroll={false}
        accessibility={{
          screenReaderInstructions: { draggable: sr.dragHelp },
          announcements: {
            onDragStart: ({ active }) => sr.moving(Number(active.id)),
            onDragOver: () => undefined,
            onDragEnd: () => sr.dropped,
            onDragCancel: () => sr.cancelled,
          },
        }}
        onDragStart={({ active }) => setDrag(Number(active.id))}
        onDragCancel={() => setDrag(null)}
        onDragEnd={({ active }) => {
          const target = release.current;
          if (target !== null && active.id !== target)
            change(reorder(order, order.indexOf(Number(active.id)), order.indexOf(target)));
          setDrag(null);
        }}
      >
        <div className="hand-grid" data-testid="hand">
          {order.map((id, index) => (
            <HandCard
              key={id}
              id={id}
              selected={selected.includes(id)}
              insertAfter={origin >= 0 && origin < index}
              onSelect={() =>
                setSelected((old) =>
                  old.includes(id) ? old.filter((c) => c !== id) : [...old, id],
                )
              }
              onMove={(delta) => change(reorder(order, index, index + delta))}
            />
          ))}
        </div>
        <DragOverlay dropAnimation={null} style={{ pointerEvents: "none" }}>
          {drag !== null ? (
            <div className="drag-face">
              <Card id={drag} />
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>
      <div className="actions flex items-center justify-between">
        <div className="feedback" aria-live="polite">
          {takeover ? (
            <span role="status">{sr.elsewhere}</span>
          ) : (
            <Selection view={view} ids={selected} />
          )}
        </div>
        <div className="controls flex items-center">
          <button
            type="button"
            className="plain clear"
            disabled={!selected.length}
            onClick={() => setSelected([])}
          >
            <X />
            {sr.clear}
          </button>
          {takeover ? (
            <button type="button" className="primary" onClick={takeover}>
              {sr.takeover}
            </button>
          ) : (
            <>
              <button
                type="button"
                className="pass"
                disabled={!turn || !view.top || drag !== null}
                onClick={() => {
                  setSelected([]);
                  submit({ type: "pass" });
                }}
              >
                <ChevronsRight />
                {sr.pass}
              </button>
              <button
                type="button"
                className="primary play"
                disabled={!canPlay || drag !== null}
                onClick={() => submit({ type: "play", cardIds: selected })}
              >
                {sr.play}
                <ArrowRight />
              </button>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
