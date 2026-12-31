// Base64 of bytes of any size, a part at a time, so that no list has an entry for every byte, and
// base64url read back.

/** Bytes encoded at a time: a multiple of three, so that only the last part has padding. */
const encodedPartLength = 3 * 8192;

export function base64Of(bytes: Uint8Array): string {
  let encoded = "";
  for (let start = 0; start < bytes.length; start += encodedPartLength) {
    encoded += btoa(String.fromCharCode(...bytes.subarray(start, start + encodedPartLength)));
  }
  return encoded;
}

/** Base64 for an address: it needs no encoding there, nor in HTML. */
export function base64UrlOf(bytes: Uint8Array): string {
  return base64Of(bytes).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

const base64UrlAlphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const whiteSpace = 64;
const notBase64Url = 65;

/** What each character stands for by its code: six bits, white space, or neither. */
const meaningOfCode = new Uint8Array(128).fill(notBase64Url);
[...base64UrlAlphabet].forEach((letter, sixBits) => {
  meaningOfCode[letter.charCodeAt(0)] = sixBits;
});
for (const space of " \t\n\r\f") {
  meaningOfCode[space.charCodeAt(0)] = whiteSpace;
}

/**
 * The bytes of a text of any size, read in one walk that keeps no copy of it. White space in it is
 * passed over. Throws when the text is empty or not base64url.
 */
export function bytesOfBase64Url(text: string): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(Math.floor((text.length * 3) / 4));
  let byteCount = 0;
  let waitingBits = 0;
  let waitingBitCount = 0;
  for (let position = 0; position < text.length; position++) {
    const meaning = meaningOfCode[text.charCodeAt(position)] ?? notBase64Url;
    if (meaning === whiteSpace) {
      continue;
    }
    if (meaning === notBase64Url) {
      throw new Error("The text is not base64url");
    }
    waitingBits = (waitingBits << 6) | meaning;
    waitingBitCount += 6;
    if (waitingBitCount >= 8) {
      waitingBitCount -= 8;
      bytes[byteCount] = waitingBits >> waitingBitCount;
      byteCount += 1;
      waitingBits &= (1 << waitingBitCount) - 1;
    }
  }
  // One letter alone holds less than a byte, so a text that ends with one was cut.
  if (byteCount === 0 || waitingBitCount === 6) {
    throw new Error("The text is not base64url");
  }
  return bytes.subarray(0, byteCount);
}
