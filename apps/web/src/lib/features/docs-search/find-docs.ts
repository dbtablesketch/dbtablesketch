// Finds pages of the user docs by the words a person types into the command palette (NV-12.2).
// A page is found when it has every word. Titles come first, then headings, then text; inside each
// of them the whole phrase comes before its words apart, and at the end the docs' own order decides.
// A word found only inside another one ("print" in "Blueprint") comes after all of these.
import type { UserDocs, UserDocsPage } from "./user-docs.ts";

export type FoundDocs = {
  /** The address below the site's (`siteAddress`), with the heading's id when there is one. */
  address: string;
  title: string;
  /** Null when the result is the page and not one of its headings. */
  heading: string | null;
  /** One line of plain text from the place that was found, cut at words. */
  excerpt: string;
  /** Where the words were found. */
  matched: "title" | "heading" | "text";
};

const shortestSearch = 3;
const mostResults = 5;
const mostResultsOfOnePage = 2;
const longestExcerpt = 120;
/** What an excerpt shows before the place that was found. */
const excerptLead = 40;

/** Words of a question that say nothing about its answer. They still count in the phrase. */
const fillerWords = new Set(
  "a an and are can do does for from how i in is it my of on or the to what where with".split(" "),
);

/** What people type for something that the docs call by another name. */
const docsNames = new Map([
  ["dark mode", "dark theme"],
  ["light mode", "light theme"],
  ["log in", "sign in"],
  ["login", "sign in"],
]);

const places = ["title", "heading", "text"] as const;

/** How well the words were found, the best first. */
const closeness = { phrase: 0, oneLine: 1, oneSection: 2, onePage: 3 };

type Search = { phrase: string; words: string[] };

type Candidate = {
  result: FoundDocs;
  /** Compared from the first number to the last; the smaller one comes first. */
  order: number[];
};

function readSearch(typed: string): Search | null {
  const phrase = typed.trim().toLowerCase().replace(/\s+/g, " ");
  if (phrase.length < shortestSearch) {
    return null;
  }
  let question = ` ${phrase.replace(/ ?\?+$/, "")} `;
  for (const [typedName, docsName] of docsNames) {
    question = question.replaceAll(` ${typedName} `, ` ${docsName} `);
  }
  question = question.trim();
  const words = question.split(" ").filter((word) => word !== "");
  const tellingWords = words.filter((word) => !fillerWords.has(word));
  const searchedWords = tellingWords.length > 0 ? tellingWords : words;
  return searchedWords.length > 0
    ? { phrase: question, words: searchedWords }
    : { phrase, words: [phrase] };
}

function hasEveryWord(text: string, words: string[]): boolean {
  return words.every((word) => text.includes(word));
}

/** Whether the word stands at the start of a word of the text: "art" does not in "start". */
function startsAWord(text: string, word: string): boolean {
  for (let at = text.indexOf(word); at !== -1; at = text.indexOf(word, at + 1)) {
    if (at === 0 || !/[\p{L}\p{N}]/u.test(text.charAt(at - 1))) {
      return true;
    }
  }
  return false;
}

/** 0 when every word starts a word of the text, 1 when one is only inside another word. */
function insideWords(text: string, words: string[]): number {
  return words.every((word) => startsAWord(text, word)) ? 0 : 1;
}

function firstPlaceOf(line: string, { phrase, words }: Search): number {
  const phraseAt = line.indexOf(phrase);
  if (phraseAt !== -1) {
    return phraseAt;
  }
  const wordPlaces = words.map((word) => line.indexOf(word)).filter((at) => at !== -1);
  return wordPlaces.length > 0 ? Math.min(...wordPlaces) : 0;
}

/** The line that says the most about the search: with the phrase, or else with the most words. */
function bestLine(text: string, { phrase, words }: Search): string {
  let best = { line: "", wordCount: -1 };
  for (const line of text.split("\n")) {
    const lowerCaseLine = line.toLowerCase();
    if (lowerCaseLine.includes(phrase)) {
      return line;
    }
    const wordCount = words.filter((word) => lowerCaseLine.includes(word)).length;
    if (wordCount > best.wordCount) {
      best = { line, wordCount };
    }
  }
  return best.line;
}

/** A piece of the text's best line around the first place found, cut at spaces. */
function excerptOf(text: string, search: Search): string {
  const line = bestLine(text, search).replace(/\s+/g, " ").trim();
  if (line.length <= longestExcerpt) {
    return line;
  }
  const foundAt = firstPlaceOf(line.toLowerCase(), search);
  const lastStart = line.length - longestExcerpt;
  let start = Math.max(0, Math.min(foundAt - excerptLead, lastStart));
  if (start > 0) {
    const nextSpace = line.indexOf(" ", start);
    start = nextSpace !== -1 && nextSpace < foundAt ? nextSpace + 1 : start;
  }
  let end = Math.min(line.length, start + longestExcerpt);
  if (end < line.length) {
    const lastSpace = line.lastIndexOf(" ", end);
    end = lastSpace > foundAt ? lastSpace : end;
  }
  return `${start > 0 ? "…" : ""}${line.slice(start, end)}${end < line.length ? "…" : ""}`;
}

function closenessInText(lowerCaseText: string, { phrase, words }: Search): number {
  if (lowerCaseText.includes(phrase)) {
    return closeness.phrase;
  }
  return lowerCaseText.split("\n").some((line) => hasEveryWord(line, words))
    ? closeness.oneLine
    : closeness.oneSection;
}

/** Every place of one page where the search is found; its text only when no name is. */
function candidatesOf(page: UserDocsPage, search: Search): Candidate[] {
  const { words } = search;
  const title = page.title.toLowerCase();
  // The description is the first text of the page, and says best what it is about.
  const sections = [{ heading: null, slug: null, text: page.description }, ...page.sections].map(
    (section) => ({
      ...section,
      lowerCaseHeading: section.heading?.toLowerCase() ?? "",
      lowerCaseText: section.text.toLowerCase(),
    }),
  );
  const pageText = [
    title,
    ...sections.flatMap((section) => [section.lowerCaseHeading, section.lowerCaseText]),
  ].join("\n");
  if (!hasEveryWord(pageText, words)) {
    return [];
  }

  const candidate = (
    matched: FoundDocs["matched"],
    section: { heading: string | null; slug: string | null; text: string },
    searchedText: string,
    ...order: number[]
  ): Candidate => ({
    result: {
      address: section.slug === null ? page.address : `${page.address}#${section.slug}`,
      title: page.title,
      heading: section.heading,
      excerpt: excerptOf(section.text === "" ? page.description : section.text, search),
      matched,
    },
    order: [insideWords(searchedText, words), places.indexOf(matched), ...order],
  });

  const named: Candidate[] = [];
  if (hasEveryWord(title, words)) {
    named.push(
      candidate(
        "title",
        { heading: null, slug: null, text: page.description },
        title,
        closenessInText(title, search),
      ),
    );
  }
  for (const section of sections) {
    const heading = section.lowerCaseHeading;
    // "export sql" is the heading "SQL" of the page "Export".
    const headingWithTitle = `${title}\n${heading}`;
    if (words.some((word) => heading.includes(word)) && hasEveryWord(headingWithTitle, words)) {
      named.push(
        candidate("heading", section, headingWithTitle, closenessInText(headingWithTitle, search)),
      );
    }
  }
  // A name that has a word only inside another one does not hide a better place in the text.
  if (named.some(({ order }) => order[0] === 0)) {
    return named;
  }

  const inText = sections.flatMap((section, position) => {
    const sectionText = `${title}\n${section.lowerCaseHeading}\n${section.lowerCaseText}`;
    if (!hasEveryWord(sectionText, words)) {
      return [];
    }
    const found = closenessInText(section.lowerCaseText, search);
    const isDescription = position === 0;
    return [
      candidate(
        "text",
        section,
        sectionText,
        found === closeness.phrase ? 0 : 1,
        isDescription ? 0 : 1,
        found,
      ),
    ];
  });
  const [bestInText] = inText.sort(compareCandidates);
  if (bestInText) {
    // The better of the two stays when both open the same place.
    const { address } = bestInText.result;
    const isBetterInText = bestInText.order[0] === 0;
    const isSamePlace = named.some(({ result }) => result.address === address);
    return isSamePlace && !isBetterInText
      ? named
      : [...named.filter(({ result }) => result.address !== address), bestInText];
  }
  if (named.length > 0) {
    return named;
  }
  // The words are in different sections: the page itself is the result, after all others.
  const wholeText = [page.description, ...page.sections.map((section) => section.text)].join("\n");
  return [
    candidate(
      "text",
      { heading: null, slug: null, text: wholeText },
      pageText,
      1,
      1,
      closeness.onePage,
    ),
  ];
}

function compareCandidates(first: Candidate, second: Candidate): number {
  const differentAt = first.order.findIndex((value, index) => value !== second.order[index]);
  return differentAt === -1
    ? 0
    : (first.order[differentAt] ?? 0) - (second.order[differentAt] ?? 0);
}

/** Up to five places of the docs for what was typed, the best first; none below three characters. */
export function findDocs(userDocs: UserDocs, typed: string): FoundDocs[] {
  const search = readSearch(typed);
  if (search === null) {
    return [];
  }
  // Sorting keeps the docs' order between equal candidates.
  return userDocs.pages
    .flatMap((page) =>
      candidatesOf(page, search).sort(compareCandidates).slice(0, mostResultsOfOnePage),
    )
    .sort(compareCandidates)
    .slice(0, mostResults)
    .map(({ result }) => result);
}
