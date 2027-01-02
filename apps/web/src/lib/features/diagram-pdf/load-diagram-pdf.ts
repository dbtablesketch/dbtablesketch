// The way to the writer of the diagram's PDF, which loads only when one is asked for (EX-15.5):
// nothing else imports it but this `import()`.
import { downloadPdfMessages } from "#lib/i18n/download-pdf-messages.ts";

export async function loadDiagramPdfWriter() {
  try {
    return await import("./diagram-pdf-file.ts");
  } catch (error) {
    throw new Error(downloadPdfMessages.couldNotWrite, { cause: error });
  }
}
