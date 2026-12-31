// The heading of a part of the list of reviewed changes.
import { changeReviewMessages as labels } from "#lib/i18n/change-review-messages.ts";
import { compareListMessages as listLabels } from "#lib/i18n/compare-list-messages.ts";

import type { ReviewSection } from "./reviewed-changes.ts";

export function reviewSectionName(section: ReviewSection): string {
  return section in labels.sections
    ? labels.sections[section as keyof typeof labels.sections]
    : listLabels.sections[section as keyof typeof listLabels.sections];
}
