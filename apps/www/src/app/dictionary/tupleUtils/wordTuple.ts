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
  // Almost no word has a canonical word, so it's left off rather than sent as `null`.
  canonicalWord?: readonly [id: number, characters: string, meaning: string],
];

type TupleWord = {
  id: number;
  characters: string;
  pinyin: string;
  meaning: string;
  hskLevel: HskLevel | null;
  canonicalWord: { id: number; characters: string; meaning: string } | null;
};

export const wordToTuple = ({
  id,
  characters,
  pinyin,
  meaning,
  hskLevel,
  canonicalWord,
}: TupleWord): WordTuple =>
  canonicalWord === null
    ? [id, characters, pinyin, meaning, hskLevel]
    : [
        id,
        characters,
        pinyin,
        meaning,
        hskLevel,
        [canonicalWord.id, canonicalWord.characters, canonicalWord.meaning],
      ];

/** `frequencyOrder` is the tuple's position: the server sends words most frequent first. */
export const wordFromTuple = (
  [id, characters, pinyin, meaning, hskLevel, canonicalWord]: WordTuple,
  frequencyOrder: number,
): TupleWord & { frequencyOrder: number } => ({
  id,
  characters,
  pinyin,
  meaning,
  hskLevel,
  frequencyOrder,
  canonicalWord:
    canonicalWord === undefined
      ? null
      : { id: canonicalWord[0], characters: canonicalWord[1], meaning: canonicalWord[2] },
});
