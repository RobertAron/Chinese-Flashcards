import { cacheLife } from "next/cache";
import { AppServerPageEntrypoint } from "@/components/AppPage";
import { getPrismaClient } from "@/utils/getPrismaClient";
import { SearchPage } from "./client";
import { type WordTuple, wordToTuple } from "./tupleUtils/wordTuple";

export const ensureStatic = "navigation";

async function getWords(): Promise<WordTuple[]> {
  "use cache";
  cacheLife("max");
  const words = await getPrismaClient().words.findMany({
    orderBy: {
      frequencyRank: "asc",
    },
    select: {
      id: true,
      characters: true,
      pinyin: true,
      meaning: true,
      hskLevel: true,
      audioKey: true,
      canonicalWord: {
        select: {
          id: true,
          characters: true,
          meaning: true,
        },
      },
    },
  });
  return words.map(wordToTuple);
}

export default AppServerPageEntrypoint(() => {
  return <SearchPage words={getWords()} />;
});
