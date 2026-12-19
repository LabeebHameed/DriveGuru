/** Up to two initials for the avatar. */
export function initials(name: string) {
  const letters = name.trim().split(/\s+/).filter(Boolean).map((part) => part[0]!.toUpperCase());
  return (letters.length > 1 ? letters[0]! + letters.at(-1)! : letters[0] ?? "").slice(0, 2) || "?";
}
