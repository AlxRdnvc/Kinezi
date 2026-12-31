export function initials(text: string) {
  const words = text.normalize("NFC").match(/[\p{L}\p{N}]+/gu) ?? [];
  const prefix =
    words.length === 1
      ? (words[0] ?? "")
      : words
          .slice(0, 3)
          .map((word) => Array.from(word)[0])
          .join("");
  return Array.from(prefix.toLocaleUpperCase("sr-Latn")).slice(0, 3).join("");
}
