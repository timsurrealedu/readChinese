import test from "node:test";
import assert from "node:assert/strict";
import { buildReaderNodes, splitNonWordSurface } from "./reader-layout.ts";

function reconstruct(nodes: ReturnType<typeof buildReaderNodes>): string {
  return nodes
    .map((n) => {
      if (n.kind === "cluster") return `${n.leading}${n.item.surface}${n.trailing}`;
      if (n.kind === "other") return `${n.leading}${n.text}${n.trailing}`;
      return n.text;
    })
    .join("");
}

test("attaches colon to preceding word and opening quote + comma to following word", () => {
  const items = [
    { surface: "小鱼", type: "word" },
    { surface: "问", type: "word" },
    { surface: "大鱼", type: "word" },
    { surface: "：“", type: "other" },
    { surface: "妈妈", type: "word" },
    { surface: "，", type: "other" },
  ];
  const nodes = buildReaderNodes(items);
  assert.equal(nodes.length, 4);
  assert.deepEqual(nodes[2], {
    kind: "cluster",
    key: "w-2",
    leading: "",
    item: items[2],
    wordIndex: 2,
    trailing: "：",
  });
  assert.deepEqual(nodes[3], {
    kind: "cluster",
    key: "w-4",
    leading: "“",
    item: items[4],
    wordIndex: 4,
    trailing: "，",
  });
  assert.equal(reconstruct(nodes), "小鱼问大鱼：“妈妈，");
});

test("attaches separate consecutive trailing punctuation tokens together", () => {
  const items = [
    { surface: "好", type: "word" },
    { surface: "。", type: "other" },
    { surface: "”", type: "other" },
  ];
  const nodes = buildReaderNodes(items);
  assert.equal(nodes.length, 1);
  assert.deepEqual(nodes[0], {
    kind: "cluster",
    key: "w-0",
    leading: "",
    item: items[0],
    wordIndex: 0,
    trailing: "。”",
  });
});

test("splits adjacent closing and opening brackets between neighboring words", () => {
  const items = [
    { surface: "红楼梦", type: "word" },
    { surface: "》（", type: "other" },
    { surface: "上", type: "word" },
    { surface: "）", type: "other" },
  ];
  const nodes = buildReaderNodes(items);
  assert.equal(nodes.length, 2);
  assert.equal(nodes[0].kind, "cluster");
  assert.equal(nodes[1].kind, "cluster");
  if (nodes[0].kind === "cluster" && nodes[1].kind === "cluster") {
    assert.equal(nodes[0].trailing, "》");
    assert.equal(nodes[1].leading, "（");
    assert.equal(nodes[1].trailing, "）");
    assert.equal(nodes[1].wordIndex, 2);
  }
});

test("handles mixed numbers, Latin words, and spaces without orphan punctuation", () => {
  const items = [
    { surface: "2026", type: "other" },
    { surface: "年", type: "word" },
    { surface: "，", type: "other" },
    { surface: "去", type: "word" },
    { surface: "New York！", type: "other" },
  ];
  const nodes = buildReaderNodes(items);
  assert.equal(reconstruct(nodes), "2026年，去New York！");
  assert.deepEqual(
    nodes.map((n) => n.kind),
    ["other", "cluster", "cluster", "other", "space", "other"]
  );
  const last = nodes[nodes.length - 1];
  if (last.kind === "other") {
    assert.equal(last.text, "York");
    assert.equal(last.trailing, "！");
  }
});

test("preserves standalone leading or trailing punctuation without dropping characters", () => {
  const dash = "\u2014\u2014";
  const items = [
    { surface: dash, type: "other" },
    { surface: "鲁迅", type: "word" },
    { surface: "……", type: "other" },
  ];
  const nodes = buildReaderNodes(items);
  assert.equal(reconstruct(nodes), `${dash}鲁迅……`);
  assert.equal(splitNonWordSurface("New York").length, 3);
});
