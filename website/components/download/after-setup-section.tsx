import { ArchiveRestoreIcon, LockIcon, MailIcon, UsersIcon } from "lucide-react";
import Link from "next/link";

import { selfHostedTint, TintedIcon } from "@/components/landing/table-tint";

import { DownloadSection } from "./download-section";

/** The docs pages an admin needs next (docs/wiki/self-hosting). */
const guides = [
  {
    href: "/docs/self-hosting/https-and-proxy",
    title: "HTTPS and a proxy",
    description: "Before people use it over a network.",
    Icon: LockIcon,
  },
  {
    href: "/docs/self-hosting/accounts-and-settings",
    title: "Accounts and settings",
    description: "Let others in, and choose how they join.",
    Icon: UsersIcon,
  },
  {
    href: "/docs/self-hosting/email",
    title: "Email",
    description: "For invitations and forgotten passwords.",
    Icon: MailIcon,
  },
  {
    href: "/docs/self-hosting/backup-and-upgrade",
    title: "Backup and upgrade",
    description: "Keep the data safe and move to a new release.",
    Icon: ArchiveRestoreIcon,
  },
];

/** Where to go once the server runs. */
export function AfterSetupSection() {
  return (
    <DownloadSection
      headingId="after-setup-heading"
      title="Once it runs"
      description={
        <>
          The{" "}
          <Link
            className="text-blueprint underline underline-offset-4"
            href="/docs/self-hosting/docker"
          >
            Docker guide
          </Link>{" "}
          has every step in detail. These come next:
        </>
      }
      testId="after-setup"
    >
      <ul style={selfHostedTint} className="grid gap-3 sm:grid-cols-2">
        {guides.map((guide) => (
          <li key={guide.href}>
            <Link
              href={guide.href}
              className="flex h-full items-center gap-3.5 rounded-xl border bg-fd-card p-4 shadow-sm transition-colors hover:border-(--tint)/50"
            >
              <TintedIcon Icon={guide.Icon} />
              <span className="grid gap-0.5">
                <span className="font-semibold">{guide.title}</span>
                <span className="text-sm text-fd-muted-foreground">{guide.description}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </DownloadSection>
  );
}
