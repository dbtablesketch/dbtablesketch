// The design preview's pretend server for sharing (SH-02): it answers like the real one and keeps
// nothing, so a link it makes opens "This diagram is not shared.".
import { DiagramAccess } from "#lib/features/sharing/diagram-access.svelte.ts";
import type { AccessLevel } from "#lib/storage/server-storage.ts";

import { createPreviewPeopleAccessPorts } from "./preview-people-access.ts";

/** 22 URL-safe characters from 16 random bytes, as the server makes them. */
function pretendShareId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}

export function createPreviewAccess(level: AccessLevel = "admin", isInTeam = false): DiagramAccess {
  const peoplePorts = createPreviewPeopleAccessPorts(isInTeam);
  const access = new DiagramAccess({
    setVisibility: async (visibility) => ({
      visibility,
      shareId: visibility === "public" ? pretendShareId() : null,
    }),
    makeNewLink: async () => ({ visibility: "public", shareId: pretendShareId() }),
    loadPeoplePorts: async () => peoplePorts,
  });
  access.take({ visibility: "private", shareId: null });
  access.level = level;
  return access;
}
