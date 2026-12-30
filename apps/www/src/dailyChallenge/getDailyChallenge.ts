import { cacheLife } from "next/cache";
import React from "react";
import type { PhraseDefinition, WordDefinition } from "@/components/challenges/challengeServerUtils";
import { getPrismaClient } from "@/utils/getPrismaClient";
import { phraseToAudioSource, phraseToImageSource, wordToAudioSource } from "@/utils/idToAudioSource";
import { punctuation, punctuationCharacters, spacePunctuation } from "@/utils/specialCharacters";
import { deDupe } from "@/utils/structureUtils";
import { hashString } from "./date";

const DAILY_PHRASE_COUNT = 3;
const DAILY_WORD_COUNT = 6;

function seededShuffle<T>(items: T[], seed: number): T[] {
  let state = seed >>> 0;
  const random = () => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296;
  };
  const result = items.slice();
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    [result[index], result[swapIndex]] = [result[swapIndex]!, result[index]!];
  }
  return result;
}

const canonicalWordSelect = { select: { id: true, characters: true, meaning: true } } as const;

/**
 * Ids of phrases made only of HSK 1 words and punctuation, filtered in SQL so no word data is loaded.
 * Written as "no word that is neither" with an explicit null check: punctuation has no HSK level, and
 * `every` would let a null slip through SQL's three-valued logic.
 */
async function getHsk1PhraseIds() {
  const phrases = await getPrismaClient().phrases.findMany({
    where: {
      PhraseWords: {
        some: {},
        none: {
          word: {
            OR: [{ hskLevel: null }, { hskLevel: { not: "hsk1" } }],
            NOT: punctuationCharacters.map((character) => ({ characters: { contains: character } })),
          },
        },
      },
    },
    orderBy: { id: "asc" },
    select: { id: true },
  });
  return phrases.map(({ id }) => id);
}

async function getPhrases(ids: number[]) {
  const phrases = await getPrismaClient().phrases.findMany({
    where: { id: { in: ids } },
    select: {
      id: true,
      meaning: true,
      audioKey: true,
      imageKey: true,
      PhraseWords: {
        orderBy: { order: "asc" },
        select: {
          word: {
            select: {
              id: true,
              characters: true,
              pinyin: true,
              meaning: true,
              hskLevel: true,
              frequencyRank: true,
              buildingBlockOnly: true,
              audioKey: true,
              canonicalWord: canonicalWordSelect,
            },
          },
        },
      },
    },
  });
  const phrasesById = new Map(phrases.map((phrase) => [phrase.id, phrase]));
  return ids.flatMap((id) => phrasesById.get(id) ?? []);
}

export const getDailyChallenge = React.cache(async function getDailyChallenge(dateKey: string) {
  "use cache";
  cacheLife("max");
  const seed = hashString(dateKey);
  const selectedPhrases = await getPhrases(
    seededShuffle(await getHsk1PhraseIds(), seed).slice(0, DAILY_PHRASE_COUNT),
  );

  const phraseWords = deDupe(
    selectedPhrases
      .flatMap(({ PhraseWords }) => PhraseWords.map(({ word }) => word))
      .filter((word) => !word.buildingBlockOnly && !punctuation.test(word.characters)),
    (word) => word.canonicalWord?.id ?? word.id,
  );
  const leastCommonWordIds = new Set(
    phraseWords
      .toSorted((a, b) => b.frequencyRank - a.frequencyRank)
      .slice(0, DAILY_WORD_COUNT)
      .map((word) => word.id),
  );

  return {
    words: phraseWords
      .filter((word) => leastCommonWordIds.has(word.id))
      .map(
        ({ id, characters, pinyin, meaning, hskLevel, audioKey, canonicalWord }): WordDefinition => ({
          id,
          characters,
          pinyin,
          hskLevel,
          meaning: canonicalWord?.meaning ?? meaning,
          type: "word",
          audioSrc: wordToAudioSource({ id, audioKey }),
          canonicalWord: canonicalWord ?? null,
        }),
      ),
    phrases: selectedPhrases.map(
      ({ PhraseWords, id, meaning, audioKey, imageKey }): PhraseDefinition => ({
        id,
        meaning,
        type: "phrase",
        words: PhraseWords.map(({ word }) => ({
          id: word.id,
          characters: word.characters,
          pinyin: word.pinyin,
          hskLevel: word.hskLevel,
          meaning: word.canonicalWord?.meaning ?? word.meaning,
          canonicalWord: word.canonicalWord ?? null,
        })).filter((word) => !punctuation.test(word.characters)),
        characters: PhraseWords.map(({ word }) => word.characters)
          .join(" ")
          .replaceAll(spacePunctuation, "")
          .trim(),
        pinyin: PhraseWords.map(({ word }) => word.pinyin)
          .join(" ")
          .replaceAll(spacePunctuation, "")
          .trim(),
        audioSrc: phraseToAudioSource({ id, audioKey }),
        imageSrc: phraseToImageSource({ id, imageKey }),
      }),
    ),
  };
});

export type DailyChallenge = Awaited<ReturnType<typeof getDailyChallenge>>;
