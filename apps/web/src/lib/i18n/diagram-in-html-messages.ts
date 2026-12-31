// Why an HTML file was not opened as a diagram (EX-14.5). A file of its own, since only opening an HTML
// file needs it and the start page's first load has a budget (PF-03.1).
export const diagramInHtmlMessages = {
  none: "This file holds no diagram.",
  cutShort:
    "This file is not complete: its end is missing. Download or copy it again, then open it.",
  damaged:
    "This file is damaged, so the diagram in it cannot be read. Download or copy it again, then open it.",
  several: "This file holds more than one diagram, so it is not clear which one to open.",
  tooLarge: "The diagram in this file is over the limit of 64 MB.",
  fileTooLarge:
    "This file is over the limit of 96 MB, which no HTML file exported here reaches, so it was not read.",
};
