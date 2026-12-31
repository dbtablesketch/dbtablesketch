// Steps for the tests of who is here: a connection as the server tells of it.
import type { LivePresentPerson } from "@dbtablesketch/core-protocol";

export function tabOf(
  connectionId: string,
  userId: string,
  details: Partial<LivePresentPerson> = {},
): LivePresentPerson {
  return {
    connection_id: connectionId,
    user_id: userId,
    name: `${userId} Example`,
    access: "edit",
    is_guest: false,
    avatar_id: null,
    cursor: null,
    selection: [],
    code_selection: null,
    code_revision: null,
    view: null,
    place: "canvas",
    is_presenting: false,
    following: null,
    ...details,
  };
}
