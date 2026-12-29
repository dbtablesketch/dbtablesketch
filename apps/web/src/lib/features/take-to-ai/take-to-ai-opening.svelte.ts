// Whether Take to your AI is open (AI-10.1), and its dialog once it was. The dialog stays on the page
// from then on, so the question is still there when it is opened again.
import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

import { messages } from "#lib/i18n/en.ts";

import { loadTakeToAi } from "./load-take-to-ai.ts";

type TakeToAiDialog = Awaited<ReturnType<typeof loadTakeToAi>>["default"];

export class TakeToAiOpening {
  isOpen = $state(false);
  Dialog = $state.raw<TakeToAiDialog | null>(null);

  open = async (): Promise<void> => {
    this.isOpen = true;
    try {
      this.Dialog ??= (await loadTakeToAi()).default;
    } catch {
      this.isOpen = false;
      toast.error(messages.takeToAiNotLoaded);
    }
  };

  close = (): void => {
    this.isOpen = false;
  };
}
