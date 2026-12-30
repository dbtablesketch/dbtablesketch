// How the changelog page shows the parsed changelog: groups of one name put together, the start of
// an entry that says what it is about, and what a search finds. Pure logic.
import type { ChangelogEntry, ChangelogGroup, ChangelogRelease } from "./parse-changelog";

/** Entries up to this many characters are shown whole; longer ones open on demand. */
export const shortEntryLength = 215;

/** Puts groups with the same heading together, in the order the headings first come. */
export function mergeGroups(groups: readonly ChangelogGroup[]): ChangelogGroup[] {
  const entriesByHeading = new Map<string, ChangelogEntry[]>();
  for (const group of groups) {
    entriesByHeading.set(group.heading, [
      ...(entriesByHeading.get(group.heading) ?? []),
      ...group.entries,
    ]);
  }
  return [...entriesByHeading].map(([heading, entries]) => ({ heading, entries }));
}

/** Inline code, bold text and links, which a lead never ends inside of. */
const markedTextPattern = /`[^`]*`|\*\*[^*]*\*\*|\[[^\]]*\]\([^)]*\)/g;

/** A colon, or the end of a sentence before the next one starts. */
const leadEndPattern = /:(?=\s)|[.!?](?=\s+[A-Z`*[])/g;

/** Shorter starts, such as `Import:`, say too little on their own. */
const shortestLead = 20;

/** Splits an entry after its first statement, which says what it is about. */
export function splitLead(text: string): { lead: string; rest: string } {
  // Same length, so the places found in it are places in the text.
  const unmarkedText = text.replace(markedTextPattern, (marked) => "x".repeat(marked.length));
  for (const leadEnd of unmarkedText.matchAll(leadEndPattern)) {
    const end = leadEnd.index + 1;
    if (end >= shortestLead) {
      return { lead: text.slice(0, end), rest: text.slice(end) };
    }
  }
  return { lead: text, rest: "" };
}

/** Whether an entry is about Self-Hosted only, by how the changelog starts such entries. */
export function isServerEntry(entry: ChangelogEntry): boolean {
  return /^On a server\b/.test(entry.text);
}

/** Whether every word of the search is somewhere in the entry. */
function matchesSearch(entry: ChangelogEntry, words: readonly string[]): boolean {
  const text = entry.text.toLowerCase();
  return words.every((word) => text.includes(word));
}

/** The releases with only the entries that fit the search and the chosen heading, if any. */
export function filterReleases<Release extends ChangelogRelease>(
  releases: readonly Release[],
  { search, heading }: { search: string; heading: string | null },
): Release[] {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  return releases
    .map((release) => ({
      ...release,
      groups: release.groups
        .filter((group) => heading === null || group.heading === heading)
        .map((group) => ({
          ...group,
          entries: group.entries.filter((entry) => matchesSearch(entry, words)),
        }))
        .filter((group) => group.entries.length > 0),
    }))
    .filter((release) => release.groups.length > 0);
}

/** How many entries each heading has over all releases, in the order the headings first come. */
export function countByHeading(
  releases: readonly ChangelogRelease[],
): { heading: string; count: number }[] {
  return mergeGroups(releases.flatMap((release) => release.groups)).map((group) => ({
    heading: group.heading,
    count: group.entries.length,
  }));
}
