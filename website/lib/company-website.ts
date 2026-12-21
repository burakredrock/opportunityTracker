export function normalizeCompanyWebsite(raw: string): string {
  const value = raw.trim();
  if (!value) return "";
  if (/\s/.test(value)) throw new Error("Enter a valid website URL.");
  const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(value) ? value : "https://" + value);
  if (!["https:", "http:"].includes(url.protocol) || url.username || url.password || !url.hostname.includes(".") || url.hostname.endsWith(".")) throw new Error("Enter a valid website URL.");
  return url.href;
}
