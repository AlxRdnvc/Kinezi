import { type Cards, compareCards, suit } from "@kinezi/engine";

export function reconcile(hand: Cards, saved: unknown): number[] {
  const previous = Array.isArray(saved)
    ? saved.filter((id): id is number => hand.includes(id))
    : [];
  return [...new Set([...previous, ...hand])];
}

export function reorder(cards: Cards, from: number, to: number) {
  const copy = cards.slice();
  if (from < 0 || to < 0 || from >= copy.length || to >= copy.length) return copy;
  const [id] = copy.splice(from, 1);
  if (id !== undefined) copy.splice(to, 0, id);
  return copy;
}

export function sortHand(cards: Cards, by: "rank" | "suit") {
  return cards
    .slice()
    .sort((a, b) => (by === "rank" ? compareCards(a, b) : suit(a) - suit(b) || compareCards(a, b)));
}

// Keep the last arrangement through handoffs even if browser writes fail.
const unsaved = new Map<string, Cards>();

export function readOrder(key: string, hand: Cards) {
  const pending = unsaved.get(key);
  if (pending) return reconcile(hand, pending);
  try {
    return reconcile(hand, JSON.parse(localStorage.getItem(key) ?? "null"));
  } catch {
    return hand.slice();
  }
}

export function saveOrder(key: string, order: Cards | null) {
  unsaved.delete(key);
  try {
    if (order === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(order));
  } catch {
    if (order !== null) unsaved.set(key, order.slice());
  }
}
