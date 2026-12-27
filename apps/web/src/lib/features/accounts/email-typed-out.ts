/**
 * Whether the email is typed out to confirm deleting its account (AC-02.1, SV-10.5), as the server
 * compares them: trimmed, ASCII letters without case, every other character as is.
 */
export function isEmailTypedOut(typedText: string, email: string): boolean {
  const typedEmail = lowercaseAscii(typedText.trim());
  return typedEmail !== "" && typedEmail === lowercaseAscii(email.trim());
}

function lowercaseAscii(text: string): string {
  return text.replace(/[A-Z]/g, (letter) => letter.toLowerCase());
}
