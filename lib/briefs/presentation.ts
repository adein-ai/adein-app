/** Exact customer-facing passages, separated from instructions and evidence. */
export function pasteReadyPassages(brief: string): string[] {
  return [...brief.matchAll(/^Paste-ready copy:[ \t]*(\S[^\r\n]*)$/gim)]
    .map((match) => match[1].trim().replace(/^[“"]|[”"]$/g, ""))
    .filter((copy) => copy.length > 0 && !/\[|\bYOUR_[A-Z_]+|\(source:|\bsource:\s*https?:/i.test(copy));
}
