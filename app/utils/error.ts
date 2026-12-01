/**
 * A readable message from anything a `catch` receives: an Error (ApiError included) or a thrown string.
 * Anything else — or an empty message — gets the fallback.
 */
export function errorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'string' && error) return error;
  return fallback;
}
