import { basePath } from "@/lib/base-path";
import { cn } from "@/lib/utils";

type WindowPictureProps = {
  /** The screenshot in `public/landing`, without its theme. */
  screenshot: string;
  /** Where the picture stands in the window, to show a part of it up close. */
  imageClassName?: string;
};

/** The screenshot in the theme in use; the browser loads only that one. */
export function WindowPicture({ screenshot, imageClassName }: WindowPictureProps) {
  return (["light", "dark"] as const).map((theme) => (
    // A plain image: the site is a static export with no image service.
    <img
      key={theme}
      src={`${basePath}/landing/${screenshot}-${theme}.webp`}
      width={2160}
      height={1290}
      loading="lazy"
      decoding="async"
      alt=""
      className={cn(
        "h-auto max-w-none",
        theme === "light" ? "block dark:hidden" : "hidden dark:block",
        imageClassName,
      )}
    />
  ));
}

/** The three dots on top of a drawn window. */
export function WindowBar() {
  return (
    <div className="flex items-center gap-1 border-b bg-fd-muted px-2 py-1.5">
      {[0, 1, 2].map((dot) => (
        <span key={dot} className="size-1.5 rounded-full bg-fd-muted-foreground/40" />
      ))}
    </div>
  );
}
