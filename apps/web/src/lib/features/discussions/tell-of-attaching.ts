// Says what came of attaching a discussion, also when its panel was closed meanwhile.
import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

import type { TellOfAttaching } from "./attach-mode.svelte.ts";

export const tellOfAttaching: TellOfAttaching = (sentence, isProblem) => {
  if (isProblem) {
    toast.error(sentence);
  } else {
    toast.success(sentence);
  }
};
