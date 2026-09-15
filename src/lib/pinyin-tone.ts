const TONE_MARKS = new Map(
  ["āēīōūǖ", "áéíóúǘ", "ǎěǐǒǔǚ", "àèìòùǜ"].flatMap((vowels, index) =>
    [...vowels].map((vowel) => [vowel, index + 1] as const)
  )
);

export function toneOf(syllable: string): number {
  for (const char of syllable.normalize("NFC")) {
    const tone = TONE_MARKS.get(char);
    if (tone) return tone;
  }
  return 0;
}
