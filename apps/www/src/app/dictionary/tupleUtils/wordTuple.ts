import type { HskLevel } from "vocab-db/prisma";

/**
 * Every word goes to the browser for client-side search, so each one is a positional tuple
 * (13k words would otherwise repeat every key name) holding only the fields the page shows.
 * The list arrives in frequency order, so the client uses the index instead of `frequencyRank`.
 */
export type WordTuple = readonly [
  id: number,
  characters: string,
  pinyin: string,
  meaning: string,
  hskLevel: HskLevel | null,
  // Almost no word has a canonical word or its own audio key, so they're left off when both are missing.
  canonicalWord?: readonly [id: number, characters: string, meaning: string] | null,
  audioKey?: string | null,
];

type TupleWord = {
  id: number;
  characters: string;
  pinyin: string;
  meaning: string;
  hskLevel: HskLevel | null;
  audioKey: string | null;
  canonicalWord: { id: number; characters: string; meaning: string } | null;
};

export const wordToTuple = ({
  id,
  characters,
  pinyin,
  meaning,
  hskLevel,
  audioKey,
  canonicalWord,
}: TupleWord): WordTuple =>
  canonicalWord === null && audioKey === null
    ? [id, characters, pinyin, meaning, hskLevel]
    : [
        id,
        characters,
        pinyin,
        meaning,
        hskLevel,
        canonicalWord && [canonicalWord.id, canonicalWord.characters, canonicalWord.meaning],
        audioKey,
      ];

/** `frequencyOrder` is the tuple's position: the server sends words most frequent first. */
export const wordFromTuple = (
  [id, characters, pinyin, meaning, hskLevel, canonicalWord, audioKey]: WordTuple,
  frequencyOrder: number,
): TupleWord & { frequencyOrder: number } => ({
  id,
  characters,
  pinyin,
  meaning,
  hskLevel,
  frequencyOrder,
  audioKey: audioKey ?? null,
  canonicalWord:
    canonicalWord == null
      ? null
      : { id: canonicalWord[0], characters: canonicalWord[1], meaning: canonicalWord[2] },
});
