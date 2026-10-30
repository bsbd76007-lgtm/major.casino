const BASE = 'http://same-origin.invalid';

/**
 * Returns `value` as a same-origin path ("/x?y#z"), or `fallback` when it
 * would leave the site. Parsing with the URL API, rather than checking
 * prefixes, catches every form a browser resolves off-site: "//evil",
 * "/\evil", and "/\t/evil" (browsers strip tabs and newlines first).
 */
export function sameOriginPath(value: string | null | undefined, fallback: string): string {
  if (!value || !value.startsWith('/')) return fallback;
  let url: URL;
  try {
    url = new URL(value, BASE);
  } catch {
    return fallback;
  }
  if (url.origin !== BASE) return fallback;
  return `${url.pathname}${url.search}${url.hash}`;
}
