/** Solo link https a Google (`google.com` o un suo sottodominio) diventano cliccabili. */
export function safeCalendarLink(link: unknown): string | null {
  if (typeof link !== "string") return null;
  try {
    const url = new URL(link);
    return url.protocol === "https:" && /(^|\.)google\.com$/.test(url.hostname) ? url.href : null;
  } catch {
    return null;
  }
}
