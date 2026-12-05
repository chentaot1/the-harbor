const whitespace = /[\p{Z}\u0009-\u000d\u001c-\u001f]/u;
const punctuation = /[!-/:-@\[-`{-~\p{P}]/u;
const stripTaskBoundary = /^[\s,;./→·&-]+|[\s,;./→·&-]+$/gu;
const maxTokens = 256;
const effortLabels = ["Quick win", "Medium", "Heavy"];
const urgencyLabels = ["No urgency", "Soon", "Due now"];

export function vocabulary(text) {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  if (lines.at(-1) === "") lines.pop();
  return new Map(lines.map((token, index) => [token, index]));
}

function basicTokens(text) {
  const tokens = [];
  for (let start = 0; start < text.length;) {
    if (whitespace.test(text[start])) {
      start++;
      continue;
    }
    let end = start + 1;
    if (!punctuation.test(text[start])) {
      while (end < text.length && !whitespace.test(text[end]) && !punctuation.test(text[end])) end++;
    }
    tokens.push({ start, end, word: text.slice(start, end).toLowerCase() });
    start = end;
  }
  return tokens;
}

function wordPieces(word, vocab) {
  const parts = [];
  for (let start = 0; start < word.length;) {
    let end = word.length;
    const prefix = start === 0 ? "" : "##";
    let candidate = prefix + word.slice(start, end);
    while (end > start && !vocab.has(candidate)) {
      candidate = prefix + word.slice(start, --end);
    }
    if (end === start) return ["[UNK]"];
    parts.push(candidate);
    start = end;
  }
  return parts;
}

export function encode(text, vocab) {
  const ids = [vocab.get("[CLS]")];
  const offsets = [[0, 0]];
  let truncated = false;
  tokens:
  for (const { start, end, word } of basicTokens(text)) {
    const pieces = wordPieces(word, vocab);
    let cursor = start;
    for (const [index, piece] of pieces.entries()) {
      if (ids.length === maxTokens - 1) {
        truncated = true;
        break tokens;
      }
      const next = index === pieces.length - 1 ? end : Math.min(end, cursor + piece.replace(/^##/, "").length);
      ids.push(vocab.get(piece));
      offsets.push([cursor, next]);
      cursor = next;
    }
  }
  ids.push(vocab.get("[SEP]"));
  offsets.push([0, 0]);
  return { ids, offsets, truncated };
}

export function argmax(values, start = 0) {
  let best = 0;
  for (let index = 1; index < 3; index++) {
    if (values[start + index] > values[start + best]) best = index;
  }
  return best;
}

export function extractTasks(text, logits, offsets) {
  const labels = offsets.map(([start, end], index) => start === end ? 0 : argmax(logits, index * 3));
  const tasks = [];
  const recorded = new Set();
  for (let index = 0; index < labels.length;) {
    if (labels[index] === 0) {
      index++;
      continue;
    }
    const start = offsets[index][0];
    let end = offsets[index++][1];
    while (labels[index] === 2) end = offsets[index++][1];
    const title = text.slice(start, end).replace(stripTaskBoundary, "");
    if (title.length < 2 || recorded.has(title.toLowerCase())) continue;
    tasks.push(title);
    recorded.add(title.toLowerCase());
  }
  return tasks;
}

export function prioritize(rows) {
  return rows
    .sort((a, b) => b.urgency - a.urgency || a.effort - b.effort || a.title.length - b.title.length)
    .map(row => ({ title: row.title, effort: effortLabels[row.effort], urgency: urgencyLabels[row.urgency] }));
}
