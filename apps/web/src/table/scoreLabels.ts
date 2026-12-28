// Use the first distinguishing letter when players share their first two letters.
// A seat number breaks any remaining ties without widening the score strip.
export function scoreLabels(players: readonly string[]): string[] {
  const names = players.map((name) =>
    Array.from((name.trim().split(" ")[0] ?? "").toLocaleUpperCase("sr-Latn")),
  );
  const labels = names.map((chars, seat) => {
    const peers = names.filter((other, index) => index !== seat && other[0] === chars[0]);
    if (!peers.length) return chars[0] ?? "";
    const next = chars.find((c, i) => i > 0 && peers.every((other) => other[i] !== c));
    return [chars[0], next ?? chars[1]].join("");
  });
  return labels.map((label, seat) =>
    labels.indexOf(label) === labels.lastIndexOf(label) ? label : `${names[seat]?.[0]}${seat + 1}`,
  );
}
