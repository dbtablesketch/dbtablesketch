// The photos of the design preview's people (AC-07.6): shapes drawn for this, and no pictures of
// anybody. Who is not in the list has initials.

type DrawnPhoto = { sky: string; sun: string; hill: string };

const drawnPhotos: Record<string, DrawnPhoto> = {
  shibbir: { sky: "#fde68a", sun: "#ea580c", hill: "#166534" },
  ada: { sky: "#bae6fd", sun: "#facc15", hill: "#1e3a8a" },
  bea: { sky: "#fbcfe8", sun: "#be185d", hill: "#4c1d95" },
  cleo: { sky: "#ddd6fe", sun: "#ffffff", hill: "#5b21b6" },
  sara: { sky: "#a7f3d0", sun: "#f97316", hill: "#115e59" },
  lina: { sky: "#fecaca", sun: "#b91c1c", hill: "#1f2937" },
};

/** The address of the person's photo, null without one. */
export function previewPhotoOf(personId: string): string | null {
  const photo = drawnPhotos[personId];
  if (photo === undefined) {
    return null;
  }
  const drawing =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="256" height="256">' +
    `<rect width="64" height="64" fill="${photo.sky}"/>` +
    `<circle cx="42" cy="22" r="10" fill="${photo.sun}"/>` +
    `<path d="M0 50 22 28 40 46 50 38 64 50V64H0Z" fill="${photo.hill}"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(drawing)}`;
}

/** A photo that cannot be loaded, so its initials stay. */
export const previewBrokenPhoto = "data:image/jpeg,damaged";
