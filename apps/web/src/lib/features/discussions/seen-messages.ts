// When a message was really seen (DS-03.5): its end is in view and the page is visible. That a thread
// is open is not enough: it may be scrolled up, behind another tab of the panel or in a hidden page.

/**
 * For an element at the end of a message: calls `onSeen` when that is in view on a visible page, at
 * once or later, and each time it comes to be so again. It may tell of the same message more than once.
 */
export function whenSeen(onSeen: () => void): (endOfMessage: HTMLElement) => () => void {
  return (endOfMessage) => {
    let isInView = false;
    const tellWhenSeen = () => {
      if (isInView && document.visibilityState === "visible") {
        onSeen();
      }
    };
    // Against the window: what a scrolled list or a closed panel hides does not count as in view.
    const observer = new IntersectionObserver((entries) => {
      isInView = entries.at(-1)?.isIntersecting ?? false;
      tellWhenSeen();
    });
    observer.observe(endOfMessage);
    document.addEventListener("visibilitychange", tellWhenSeen);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", tellWhenSeen);
    };
  };
}
