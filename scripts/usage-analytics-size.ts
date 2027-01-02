// What the usage analytics (WS-11) add to the app, which bundle-size.ts never sees, since the build it
// measures has no IDs: compares a build without them to one with them. They load when the page is idle,
// so the first load may only grow by the calls that count something, in nine places, and by what loads
// the rest. The first build measured 800 bytes, with two files loaded for it; now it is one.
// The same calls measured 784, 790 and 803 bytes in three builds of 2027-01-02, since gzip packs the
// code around them differently, so the budget leaves some room above them.
//
//     bun scripts/usage-analytics-size.ts <build without> <build with>
import { bundleSizes, type BundleSizes } from "./bundle-size";

const firstLoadGrowthBudgetBytes = 850;

/** One line when the first load grew by more than its budget; empty within it. */
export function usageAnalyticsSizeProblems(without: BundleSizes, withThem: BundleSizes): string[] {
  const growth = withThem.firstLoadGzipBytes - without.firstLoadGzipBytes;
  return growth > firstLoadGrowthBudgetBytes
    ? [
        `The usage analytics add ${growth} bytes gzip to the first load, over their budget of ${firstLoadGrowthBudgetBytes} bytes`,
      ]
    : [];
}

if (import.meta.main) {
  const [folderWithout, folderWith] = process.argv.slice(2);
  if (folderWithout === undefined || folderWith === undefined) {
    throw new Error("Give the folder of a build without the usage analytics and of one with them");
  }
  const without = bundleSizes(folderWithout);
  const withThem = bundleSizes(folderWith);
  console.log(
    `With the usage analytics: first load ${withThem.firstLoadGzipBytes} bytes gzip (${without.firstLoadGzipBytes} without), total ${withThem.totalGzipBytes} (${without.totalGzipBytes} without)`,
  );
  const problems = usageAnalyticsSizeProblems(without, withThem);
  if (problems.length > 0) {
    console.error(problems.join("\n"));
    process.exit(1);
  }
}
