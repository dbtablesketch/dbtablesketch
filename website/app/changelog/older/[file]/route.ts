import {
  olderPageCount,
  olderPageFileName,
  olderPageReleases,
} from "@/lib/changelog/changelog-pages";
import { loadChangelog } from "@/lib/changelog/load-changelog";

// Written at export time as out/changelog/older/1.json and so on, which the changelog page loads
// when somebody asks for older releases or searches.
export const dynamic = "force-static";
export const dynamicParams = false;

/** Always at least one file, empty without older releases, since an export needs one. */
export function generateStaticParams(): { file: string }[] {
  const pageCount = Math.max(1, olderPageCount(loadChangelog().length));
  return Array.from({ length: pageCount }, (_, index) => ({ file: olderPageFileName(index + 1) }));
}

export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  return Response.json(olderPageReleases(loadChangelog(), Number.parseInt(file, 10)));
}
