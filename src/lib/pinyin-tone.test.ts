import test from "node:test";
import assert from "node:assert/strict";
import { toneOf } from "./pinyin-tone.ts";

test("detects tones by diacritic for every pinyin vowel", () => {
  for (const [vowels, tone] of [
    ["āēīōūǖ", 1],
    ["áéíóúǘ", 2],
    ["ǎěǐǒǔǚ", 3],
    ["àèìòùǜ", 4],
  ] as const) {
    for (const vowel of vowels) assert.equal(toneOf(`h${vowel}o`), tone);
  }
});

test("returns neutral tone when no diacritic is present", () => {
  assert.equal(toneOf("shi"), 0);
});
