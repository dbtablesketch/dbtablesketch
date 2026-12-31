// Why an image was not opened as a diagram (EX-13.5). A file of its own, since only opening an image
// needs it and the start page's first load has a budget (PF-03.1).
export const diagramInImageMessages = {
  none: "This image holds no diagram. Images exported with Include the diagram do.",
  cutShort:
    "This image is not complete: its end is missing. Download or copy it again, then open it.",
  wrongChecksum:
    "This image is damaged: its checksum is wrong, so the diagram in it cannot be read. Download or copy it again, then open it.",
  several: "This image holds more than one diagram, so it is not clear which one to open.",
  tooLarge: "The diagram in this image is over the limit of 64 MB.",
  fileTooLarge:
    "This image is over the limit of 256 MB, which no image exported here reaches, so it was not read.",
};
