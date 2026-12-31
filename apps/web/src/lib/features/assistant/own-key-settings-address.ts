// Where a person sets their own AI key (AI-13.1): the section of /settings/account, which takes the focus
// when it is opened at this address.
import { resolve } from "$app/paths";

export const ownKeySectionId = "own-ai-key";

export const ownKeySettingsAddress = () => `${resolve("/settings/account")}#${ownKeySectionId}`;
