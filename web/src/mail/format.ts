const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });
export function initials(name: string) {
  const words = name
    .trim()
    .replace(/^To: /, "")
    .split(/\s+/)
    .filter((word) => !/^(?:jr|sr|ii|iii|iv)\.?$/i.test(word));
  const pair = words.length > 1 ? [words[0], words[words.length - 1]] : words;
  return (
    pair
      .map((word) => graphemes.segment(word)[Symbol.iterator]().next().value?.segment)
      .join("")
      .toLocaleUpperCase() || "?"
  );
}

export function localPart(address: string) {
  return address.split("@")[0];
}
export function shortAddress(address: string, limit: number) {
  const local = localPart(address);
  if (local.length <= limit) return local;
  const suffix = local.split(/[._+-]/).at(-1);
  const end = suffix && suffix.length < limit - 1 ? suffix : local.slice(-5);
  return local.slice(0, limit - end.length - 1) + "…" + end;
}
export function timestamp(time: number) {
  const date = new Date(time);
  const today = date.toDateString() === new Date().toDateString();
  return date.toLocaleString(
    "en-US",
    today
      ? { hour: "numeric", minute: "2-digit" }
      : {
          month: "short",
          day: "numeric",
          year: date.getFullYear() === new Date().getFullYear() ? undefined : "numeric",
        },
  );
}
