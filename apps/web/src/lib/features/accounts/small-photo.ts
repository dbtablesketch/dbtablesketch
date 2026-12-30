// Makes the small picture that is a person's photo out of the file they chose (AC-07.2, AC-07.3): its
// middle square, turned as the camera held it, as a JPEG. Only that is ever sent: the file itself, its
// name and its metadata stay in the browser (D40).

/** What a chosen file may have. */
export const largestFileBytes = 5 * 1024 * 1024;
/** The width and the height of the photo. */
export const photoSide = 256;
/** What the server takes. */
export const largestPhotoBytes = 64 * 1024;

export type PhotoProblem = "too-large" | "no-picture" | "not-readable";
export type SmallPhoto = { photo: Blob } | { problem: PhotoProblem };

/** Tried in turn until the photo is small enough. */
const qualities = [0.9, 0.8, 0.7, 0.6, 0.5, 0.4];

const signatureLength = 12;

/** Whether a file begins as a PNG, JPEG, WebP or GIF does, whatever its name says. */
export function isPictureBeginning(firstBytes: Uint8Array): boolean {
  const text = String.fromCharCode(...firstBytes.subarray(0, signatureLength));
  return (
    text.startsWith("\x89PNG\r\n\x1a\n") ||
    text.startsWith("\xff\xd8\xff") ||
    text.startsWith("GIF87a") ||
    text.startsWith("GIF89a") ||
    (text.startsWith("RIFF") && text.slice(8) === "WEBP")
  );
}

export async function makeSmallPhoto(file: File): Promise<SmallPhoto> {
  if (file.size > largestFileBytes) {
    return { problem: "too-large" };
  }
  try {
    const firstBytes = new Uint8Array(await file.slice(0, signatureLength).arrayBuffer());
    if (file.type === "image/svg+xml" || !isPictureBeginning(firstBytes)) {
      return { problem: "no-picture" };
    }
    const picture = await decodeSmall(file);
    try {
      return { photo: await writePhoto(picture) };
    } finally {
      picture.close();
    }
  } catch {
    // Damaged, gone from the disk meanwhile, or more than the browser can hold.
    return { problem: "not-readable" };
  }
}

/**
 * The picture with its shorter side as long as the photo's. It is made small while it is decoded, since
 * a file of 5 MB can have 100 megapixels. Which side is the shorter one shows only afterwards.
 */
async function decodeSmall(file: File): Promise<ImageBitmap> {
  const options: ImageBitmapOptions = { imageOrientation: "from-image", resizeQuality: "high" };
  const picture = await createImageBitmap(file, { ...options, resizeWidth: photoSide });
  if (picture.height >= photoSide) {
    return picture;
  }
  picture.close();
  return createImageBitmap(file, { ...options, resizeHeight: photoSide });
}

async function writePhoto(picture: ImageBitmap): Promise<Blob> {
  const canvas = new OffscreenCanvas(photoSide, photoSide);
  const context = canvas.getContext("2d");
  if (context === null) {
    throw new Error("The browser gives no canvas.");
  }
  // What is see-through becomes white: a JPEG has no transparency.
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, photoSide, photoSide);
  const shorterSide = Math.min(picture.width, picture.height);
  context.drawImage(
    picture,
    (picture.width - shorterSide) / 2,
    (picture.height - shorterSide) / 2,
    shorterSide,
    shorterSide,
    0,
    0,
    photoSide,
    photoSide,
  );
  for (const quality of qualities) {
    const photo = await canvas.convertToBlob({ type: "image/jpeg", quality });
    if (photo.size <= largestPhotoBytes) {
      return photo;
    }
  }
  throw new Error("The photo stays too large.");
}
