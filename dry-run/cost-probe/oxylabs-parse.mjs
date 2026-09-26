// Oxylabs parsed-content readers. ChatGPT and Gemini answer in `response_text` / `markdown_text`;
// Perplexity answers in `answer_results_md`, with `answer_results` blocks of [text, {link_url}, ...]
// and its sources under `additional_results.sources_results`.
export function oxylabsText(c) {
  for (const k of ["response_text", "markdown_text", "answer_results_md"]) if (typeof c?.[k] === "string" && c[k].trim()) return c[k].trim();
  if (Array.isArray(c?.answer_results)) {
    const text = c.answer_results.flat(2).filter(x => typeof x === "string").join("\n").trim();
    if (text) return text;
  }
  return "";
}

export function oxylabsCitations(c) {
  const lists = [c?.citations, c?.additional_results?.sources_results, c?.sources];
  const urls = [];
  for (const list of lists) if (Array.isArray(list)) for (const x of list) {
    const u = typeof x === "string" ? x : x?.url ?? x?.link ?? x?.link_url;
    if (typeof u === "string") urls.push(u);
  }
  return [...new Set(urls)];
}
