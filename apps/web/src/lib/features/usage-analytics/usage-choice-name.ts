// Where the app keeps the answer to whether its use may be counted (WS-11.2): the same name as the
// website, which asks for both, and one of its own in the beta (WS-04.2).
import { storageName } from "#lib/storage/storage-names.ts";

export const appUsageChoiceName = storageName("dbtablesketch.usage-choice");
