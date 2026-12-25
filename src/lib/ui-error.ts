const FIXES: Record<string, string> = {
  "Email or password is incorrect.": "Email or password is incorrect. Check both fields and try again.",
  "An account with this email already exists.":
    "An account with this email already exists. Sign in or use a different email.",
  "Password must be at least 8 characters.":
    "Password must be at least 8 characters. Enter a longer password.",
  "Enter a valid email address.": "Enter a valid email address. Check the address and try again.",
  "Too many requests.": "Too many requests. Wait a minute and try again.",
  "Sign in required.": "Sign in required. Sign in and try again.",
  "Product name is required.": "Product name is required. Enter a name and try again.",
  "Choose a product.": "Choose a product. Select a product and try again.",
  "Product not found.": "Product not found. Refresh the page and choose a product.",
  "Key not found.": "Key not found. Go back to keys and open the key again.",
  "Instance not found.": "Instance not found. Refresh the page and try again.",
  "Activation limit must be a number or blank.":
    "Activation limit must be a number or blank. Enter a whole number or leave the field blank.",
  "Expiry date is not valid.": "Expiry date is not valid. Enter a date or clear the field.",
  "A key with this value already exists.": "A key with this value already exists. Search for the existing key.",
  "File is larger than 5 MB.": "File is larger than 5 MB. Upload a smaller file.",
  "Request body could not be parsed.": "The request could not be read. Refresh the page and try again.",
  "Choose a product for keys that do not match a product ID.":
    "Choose a product for keys that do not match a product ID. Select or create a product, then preview again.",
  "Unknown export format.": "Unknown export format. Download JSON, keys CSV, or activations CSV.",
};

export function uiError(message: string): string {
  const trimmed = message.trim();
  if (FIXES[trimmed]) return FIXES[trimmed];
  if (/ must be a number\.$/.test(trimmed)) return `${trimmed} Enter digits only.`;
  if (trimmed.endsWith("is not a valid date.")) return `${trimmed} Enter a valid date.`;
  if (
    /try again|check |enter |choose |upload |refresh |sign in|select |search |go back|preview /i.test(
      trimmed,
    )
  ) {
    return trimmed;
  }
  if (!trimmed) return "The request failed. Try again.";
  return trimmed.endsWith(".") ? `${trimmed} Try again.` : `${trimmed}. Try again.`;
}
