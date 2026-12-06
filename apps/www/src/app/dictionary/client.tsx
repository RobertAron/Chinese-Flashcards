"use client";
import Fuse from "fuse.js";
import { useSearchParams } from "next/navigation";
import { Suspense, use, useDeferredValue, useEffect, useMemo, useState } from "react";
import { HskFilter, type HskFilterLevel, hskFilterLevels } from "vocab-ui/HskFilter";
import { Skeleton } from "vocab-ui/Skeleton";
import { TextField } from "vocab-ui/TextField";
import { WordOutline } from "@/components/challenges/WordOutline";
import { wordToAudioSource } from "@/utils/idToAudioSource";
import { type WordTuple, wordFromTuple } from "./tupleUtils/wordTuple";

const stripPinyinTones = (input: string) =>
  input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ü/g, "u")
    .replace(/ǖ|ǘ|ǚ|ǜ/g, "u");

const hskRank = (hskLevel: string | null) => (hskLevel === null ? 8 : Number(hskLevel.slice(3)) || 8);

/**
 * 0 = the query is exactly this word, 1 = the word contains the query's characters or starts with
 * its pinyin, 2 = fuzzy match. Pinyin needs the prefix check (fuzzy "hao" also finds "zhao"), but a
 * character anywhere in a word is as good a match as at its start, so HSK level orders those.
 */
function matchTier(
  word: { characters: string; pinyin: string; toneless: string; meaning: string },
  q: string,
  qToneless: string,
) {
  const pinyin = word.pinyin.toLowerCase();
  const toneless = word.toneless.toLowerCase();
  if (word.characters === q || pinyin === q || toneless === qToneless) return 0;
  if (
    word.characters.includes(q) ||
    pinyin.startsWith(q) ||
    toneless.startsWith(qToneless) ||
    word.meaning.toLowerCase() === q
  )
    return 1;
  return 2;
}

export function SearchPage({ words }: { words: Promise<WordTuple[]> }) {
  const [input, setInput] = useState("");
  // Searching every word takes tens of milliseconds, so let the text field update first and the results catch up.
  const deferredInput = useDeferredValue(input);
  const [hskLevels, setHskLevels] = useState<ReadonlySet<HskFilterLevel>>(() => new Set(hskFilterLevels));
  return (
    <div className="flex w-full flex-col gap-3 py-4">
      <div className="flex flex-col gap-2">
        <h1 className="text-5xl font-bold underline">Dictionary</h1>
        <TextField aria-label="Search" placeholder="Search..." value={input} onChange={(e) => setInput(e)} />
        <HskFilter selected={hskLevels} onChange={setHskLevels} />
      </div>
      <hr className="my-1 border border-gray-400" />
      <Suspense fallback={<ResultsSkeleton />}>
        <SyncSearchFromUrl setInput={setInput} />
        <SearchResults words={words} input={deferredInput} hskLevels={hskLevels} />
      </Suspense>
    </div>
  );
}

/**
 * useSearchParams() blocks prerendering, so it lives inside the results
 * Suspense boundary to keep the heading and search box in the instant shell.
 */
function SyncSearchFromUrl({ setInput }: { setInput: (value: string) => void }) {
  const searchParams = useSearchParams();
  const searchFromUrl = searchParams.get("search") ?? "";
  useEffect(() => {
    if (searchFromUrl) setInput(searchFromUrl);
  }, [searchFromUrl, setInput]);
  return null;
}

function ResultsSkeleton() {
  return (
    <>
      <Skeleton className="h-5 w-64" />
      {[0, 1, 2, 3, 4, 5].map((row) => (
        <Skeleton className="h-20 w-full" key={row} />
      ))}
    </>
  );
}

function SearchResults({
  words: wordsPromise,
  input,
  hskLevels,
}: {
  words: Promise<WordTuple[]>;
  input: string;
  hskLevels: ReadonlySet<HskFilterLevel>;
}) {
  const wordTuples = use(wordsPromise);
  const words = useMemo(
    () =>
      wordTuples.map((tuple, index) => {
        const word = wordFromTuple(tuple, index);
        return { ...word, toneless: stripPinyinTones(word.pinyin) };
      }),
    [wordTuples],
  );
  const fuseWords = useMemo(() => {
    return new Fuse(words, {
      distance: 0.4,
      threshold: 0.1, // lower = stricter, higher = fuzzier
      minMatchCharLength: 1,
      ignoreLocation: true,
      includeScore: true,
      keys: [
        { name: "characters", weight: 1 },
        { name: "pinyin", weight: 0.9 },
        { name: "toneless", weight: 0.8 },
        { name: "meaning", weight: 0.1 },
      ],
    });
  }, [words]);
  const q = input.trim().toLowerCase();
  const qToneless = stripPinyinTones(q);
  const matchingWords =
    input === ""
      ? words
      : fuseWords
          .search(input)
          .map((result) => ({
            item: result.item,
            tier: matchTier(result.item, q, qToneless),
            // The 0.1 threshold means every result already matched well, so blend the normalized
            // score (0-1) with HSK level: each HSK level costs a quarter of the full score range,
            // so common words float to the top unless a rarer word is a clearly better match.
            cost: (result.score ?? 0) / 0.1 + hskRank(result.item.hskLevel) * 0.25,
          }))
          .sort((a, b) => a.tier - b.tier || a.cost - b.cost || a.item.frequencyOrder - b.item.frequencyOrder)
          .map((ele) => ele.item);
  const visibleWords = matchingWords.filter((word) => hskLevels.has(word.hskLevel ?? "none"));
  return (
    <>
      {/* Always rendered (and mirrored in ResultsSkeleton) so results never jump when the count changes. */}
      <p className="h-5 text-sm text-gray-600 tabular-nums">
        {visibleWords.length.toLocaleString()} / {matchingWords.length.toLocaleString()}{" "}
        {matchingWords.length === 1 ? "word matches" : "words match"} the current filter
      </p>
      {visibleWords.slice(0, 30).map((word) => {
        return (
          <WordOutline
            className="grow-0"
            word={{
              type: "word",
              audioSrc: wordToAudioSource(word.id),
              ...word,
              emojiChallenge: null,
              meaning: word.canonicalWord?.meaning ?? word.meaning,
            }}
            key={word.id}
          />
        );
      })}
    </>
  );
}
