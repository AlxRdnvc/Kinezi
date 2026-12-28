import type { ChatMessage } from "@kinezi/protocol/lobby";

// A table's sync window may overlap messages already delivered to this view.
// Do not store the scrollback in browser storage or merge across channels.
export function mergeTableChat(current: ChatMessage[], recent: ChatMessage[]) {
  if (!current.length) return recent;
  const merged = new Map([...current, ...recent].map((message) => [message.id, message]));
  return [...merged.values()].sort((a, b) => a.sentAt.localeCompare(b.sentAt));
}
