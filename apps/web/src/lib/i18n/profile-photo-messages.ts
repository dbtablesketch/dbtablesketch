// The words of the photo on /settings/account (AC-07), apart from `en.ts` since only that page says them.
import type { PhotoProblem } from "#lib/features/accounts/small-photo.ts";

const problems: Record<PhotoProblem, string> = {
  "too-large": "The photo can be 5 MB at most.",
  "no-picture": "This file is not a picture that works here. Choose a PNG, JPEG, WebP or GIF file.",
  "not-readable": "This picture cannot be read. It may be damaged. Choose another one.",
};

export const profilePhotoMessages = {
  heading: "Photo",
  description: "Shown beside your name to people who are signed in here.",
  hint: "PNG, JPEG, WebP or GIF, 5 MB at most. The middle of the picture is used, and the original stays on your computer.",
  upload: "Upload photo",
  change: "Change photo",
  remove: "Remove photo",
  removing: "Removing...",
  save: "Save photo",
  saving: "Saving...",
  cancel: "Cancel",
  /** Announced with the look at a chosen file. */
  chosen: "This is how your photo will look. Save it to use it.",
  saved: "Your photo is saved.",
  removed: "Your photo is removed.",
  unexpectedProblem: "The photo could not be saved. Try again.",
  problems,
};
