// Values the build fills in (vite.config.ts).
declare global {
  namespace App {
    /** What a history entry of the app keeps; a reload forgets it. */
    interface PageState {
      /** Set on /login by /reset-password: the password was just changed (AC-05.5). */
      isPasswordChanged?: boolean;
      /** Set on /login by signing out: where to sign out of the provider too (TM-08.9). */
      providerSignOut?: { providerName: string; address: string };
    }
  }
  const __APP_VERSION__: string;
  const __APP_CHANNEL__: string;
  /** From PUBLIC_BASE_PATH, without a slash at its end; empty for an app at the root. */
  const __APP_BASE_PATH__: string;
  /** From PUBLIC_APP_MODE: "static" when unset, "server" for the build the binary serves. */
  const __APP_MODE__: "static" | "server";
  /** From PUBLIC_APP_COMMIT, else `git rev-parse HEAD`; empty when neither is known. */
  const __APP_COMMIT__: string;
  /** From PUBLIC_APP_RELEASE_TAG, else HEAD's `v<version>` tag; empty for any other build. */
  const __APP_RELEASE_TAG__: string;
  /** The build's name: release tag and commit, or the version without git. */
  const __APP_BUILD_NAME__: string;
  /** Whether the app has its service worker: false for a server, and with PUBLIC_OFFLINE_APP=false. */
  const __HAS_OFFLINE_APP__: boolean;
  /** Whether the app asks to count visits and counts them (WS-11.1): a deploy's static build with both IDs. */
  const __HAS_USAGE_ANALYTICS__: boolean;
  /** The IDs of Google Tag Manager and Google Analytics; null without `__HAS_USAGE_ANALYTICS__`. */
  const __GOOGLE_IDS__: import("../../../packages/usage-analytics/src/google-ids.ts").GoogleIds;
  /** True in `bun run dev` and in a build with PUBLIC_DESIGN_PREVIEW=true (design-preview-setting.ts). */
  const __HAS_DESIGN_PREVIEW__: boolean;
}

export {};
