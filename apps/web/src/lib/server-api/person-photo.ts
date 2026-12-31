// The photo of a person whose name an answer or a message of the server tells (AC-07.6).

/** Where the person's photo is, left out without one. */
export type PersonPhoto = { photoAddress?: string };

/** The photo with the id that stands beside the name; none when the id is null or missing. */
export const photoOf = (avatarId: string | null | undefined): PersonPhoto =>
  avatarId === null || avatarId === undefined
    ? {}
    : { photoAddress: `/api/avatars/${encodeURIComponent(avatarId)}` };
