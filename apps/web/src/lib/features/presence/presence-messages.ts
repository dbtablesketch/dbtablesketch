// The words about who else has the diagram open (RT-02).
export const presenceMessages = {
  /** Names the avatars in the top bar as a group. */
  peopleHere: "People here",
  /** Somebody who gave no name. */
  somebody: "Somebody",
  guest: "Guest",
  /** Said in an avatar's tooltip; who may edit has no words there. */
  levels: {
    view: "Can view",
    comment: "Can comment",
  },
  /** Why a click on an avatar goes nowhere: they read the code or the docs, or left the tab at it. */
  notAtCanvas: "Not at the canvas now",
  /** An avatar's name for a screen reader (RT-02.9). */
  isEditing: (name: string) => `${name}, editing`,
  isViewing: (name: string) => `${name}, viewing`,
  /** The people without an avatar of their own; the button shows the start of it. */
  more: (count: number) => `+${count}`,
  moreLabel: (count: number) => `+${count} more people here`,
  /** On a narrow screen, in place of the avatars. */
  countHere: (count: number) => `${count} here`,
};
