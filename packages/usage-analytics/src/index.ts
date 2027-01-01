// @dbtablesketch/usage-analytics: counting the use of the published website and its app in the
// browser (WS-11, decision D41). Nothing is asked of Google before the visitor agrees, and only
// names from the lists in usage-names.ts are ever handed over. No component and no dependency: the
// website (React) and the app (Svelte) each draw the question themselves. Self-Hosted never has it.
export {
  keepChoice,
  readChoice,
  shouldAsk,
  usageChoiceName,
  visitorOf,
  type ChoiceStorage,
  type UsageChoice,
  type Visitor,
} from "./choice";
export { googleIdsOf, type GoogleIds } from "./google-ids";
export { loadContainer, stopUsageAnalytics, type ContainerPage } from "./load-container";
export { createUsageSender, type UsageSender, type UsageSenderOptions } from "./send-usage";
export {
  actionNames,
  docsPageName,
  handedOverEvents,
  handedOverNames,
  pageNames,
  siteVersionOf,
  usageSiteOrigin,
  type ActionName,
  type DocsPageName,
  type HandedOverEvent,
  type HandedOverName,
  type KindOfAction,
  type PageName,
  type SiteVersion,
} from "./usage-names";
