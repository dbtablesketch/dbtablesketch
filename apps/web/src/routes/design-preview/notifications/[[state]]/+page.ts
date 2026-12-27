// The design preview of the pages about a person's emails: not found in a build without the preview
// (vite.config.ts) and for a state it does not have.
import { error } from "@sveltejs/kit";

import { loadPreviewNotifications } from "#lib/features/notifications/load-notification-pages.ts";

import type { PageLoad } from "./$types";

// Written here and not read from the preview's own files, which a build without it leaves out.
const viewNames = [
  "settings",
  "settings-saved",
  "settings-failed",
  "settings-not-confirmed",
  "account-confirmed",
  "account-not-confirmed",
  "account-sent",
  "account-too-often",
  "confirm-signed-out",
  "confirm-done",
  "confirm-not-working",
  "confirm-link-missing",
  "confirm-failed",
  "unsubscribe",
  "unsubscribe-done",
  "unsubscribe-failed",
  "unsubscribe-not-working",
  "unsubscribe-link-missing",
] as const;

export const load: PageLoad = ({ params }) => {
  const state = params.state ?? "settings";
  const viewName = viewNames.find((name) => name === state);
  if (loadPreviewNotifications === undefined || viewName === undefined) {
    error(404, "Not Found");
  }
  return { viewName };
};
