export const CAPACITY = 4;
export const POLL_MS = 15000;

export function normalizeOccupancy(value) {
  if (!Number.isInteger(value) || value < 0) return null;
  return Math.min(value, CAPACITY);
}

export function retryDelay(failures) {
  return failures ? Math.min(POLL_MS * 2 ** (failures - 1), 60000) : POLL_MS;
}
