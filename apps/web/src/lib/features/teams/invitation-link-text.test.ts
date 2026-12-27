import { expect, test } from "vitest";

import { describeInvitationLink } from "./invitation-link-text.ts";

const email = "dan@example.com";

test("TM-09.2 the text above the link speaks of email only while email is on", () => {
  const textFor = (emailStatus: "queued" | "not_sent", isEmailOn: boolean) =>
    describeInvitationLink({ email, emailStatus }, isEmailOn);
  expect(textFor("queued", true)).toContain("We are sending it to dan@example.com.");
  // Turned on after the page was loaded.
  expect(textFor("queued", false)).toBe(textFor("queued", true));
  expect(textFor("not_sent", true)).toContain("No email went out");
  expect(textFor("not_sent", false)).toContain("Give this link to dan@example.com.");
  expect(textFor("not_sent", false)).not.toMatch(/sending|went out/);
});
