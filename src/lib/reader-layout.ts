const LEADING_CHAR_RE = /^[“‘「『（〈《【(\[]$/;
const TRAILING_CHAR_RE = /^[，。、；：？！…\u2014”’」』）〉》】.,!?;:\])]$/;
const SPACE_CHAR_RE = /^[\s\u3000]$/;

export interface NonWordRun {
  kind: "leading" | "trailing" | "space" | "other";
  text: string;
}

export type ReaderNode<T extends { surface: string; type: string }> =
  | {
      kind: "cluster";
      key: string;
      leading: string;
      item: T;
      wordIndex: number;
      trailing: string;
    }
  | {
      kind: "punct";
      key: string;
      text: string;
    }
  | {
      kind: "other";
      key: string;
      leading: string;
      text: string;
      trailing: string;
    }
  | {
      kind: "space";
      key: string;
      text: string;
    };

export function splitNonWordSurface(surface: string): NonWordRun[] {
  const runs: NonWordRun[] = [];
  for (const ch of surface) {
    const kind: NonWordRun["kind"] = SPACE_CHAR_RE.test(ch)
      ? "space"
      : LEADING_CHAR_RE.test(ch)
        ? "leading"
        : TRAILING_CHAR_RE.test(ch)
          ? "trailing"
          : "other";
    const last = runs[runs.length - 1];
    if (last && last.kind === kind) {
      last.text += ch;
    } else {
      runs.push({ kind, text: ch });
    }
  }
  return runs;
}

export function buildReaderNodes<T extends { surface: string; type: string }>(
  items: T[]
): ReaderNode<T>[] {
  const nodes: ReaderNode<T>[] = [];
  let pendingLeading = "";
  let keyCounter = 0;

  const flushLeading = () => {
    if (!pendingLeading) return;
    nodes.push({ kind: "punct", key: `p-${keyCounter++}`, text: pendingLeading });
    pendingLeading = "";
  };

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const isWord = item.type === "hanzi" || item.type === "word";

    if (isWord) {
      nodes.push({
        kind: "cluster",
        key: `w-${i}`,
        leading: pendingLeading,
        item,
        wordIndex: i,
        trailing: "",
      });
      pendingLeading = "";
      continue;
    }

    const runs = splitNonWordSurface(item.surface);
    for (const run of runs) {
      if (run.kind === "leading") {
        pendingLeading += run.text;
        continue;
      }

      if (run.kind === "trailing") {
        const prev = nodes[nodes.length - 1];
        if (!pendingLeading && prev && (prev.kind === "cluster" || prev.kind === "other")) {
          prev.trailing += run.text;
        } else {
          flushLeading();
          nodes.push({ kind: "punct", key: `p-${keyCounter++}`, text: run.text });
        }
        continue;
      }

      if (run.kind === "space") {
        flushLeading();
        const prev = nodes[nodes.length - 1];
        if (prev && prev.kind === "space") {
          prev.text += run.text;
        } else {
          nodes.push({ kind: "space", key: `s-${keyCounter++}`, text: run.text });
        }
        continue;
      }

      nodes.push({
        kind: "other",
        key: `o-${keyCounter++}`,
        leading: pendingLeading,
        text: run.text,
        trailing: "",
      });
      pendingLeading = "";
    }
  }

  flushLeading();
  return nodes;
}
