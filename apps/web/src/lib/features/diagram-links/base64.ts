// Base64 of bytes of any size, a part at a time, so that no list has an entry for every byte.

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
