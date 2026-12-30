import { StarIcon } from "lucide-react";

type GithubStarBadgeProps = {
  /** The stars as text, such as `1.2k`; null shows no number. */
  countText: string | null;
};

/** The header's GitHub link content: a star, "GitHub" and, with more than one star, their count. */
export function GithubStarBadge({ countText }: GithubStarBadgeProps) {
  return (
    <span className="inline-flex items-center gap-1.5 text-sm">
      <StarIcon aria-hidden="true" className="size-3.5" />
      {/* The space keeps the text "GitHub 1.2k", which the link's label starts with (WCAG 2.5.3). */}
      {"GitHub "}
      {countText !== null && (
        <span
          data-star-count
          className="rounded-full bg-blueprint/10 px-1.5 py-0.5 text-xs font-medium tabular-nums"
        >
          {countText}
        </span>
      )}
    </span>
  );
}
