export function parseQrAccess(value, currentUrl) {
  let url;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  const current = new URL(currentUrl);
  const code = url.searchParams.get('checkin');
  return url.origin === current.origin && url.pathname === current.pathname && /^[0-9a-f]{64}$/.test(code ?? '')
    ? code
    : null;
}
