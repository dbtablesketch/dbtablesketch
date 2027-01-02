// Only in the server build; the layout answers the static build with the not-found page.
import { loadNotificationSettingsStartPage } from "#lib/features/notifications/load-notification-pages.ts";

import type { PageLoad } from "./$types";

export const load: PageLoad = async () => ({
  NotificationSettingsStartPage: await loadNotificationSettingsStartPage?.(),
});
