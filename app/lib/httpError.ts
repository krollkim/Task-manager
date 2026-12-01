import { NextResponse } from 'next/server';

// Route errors: the data layer throws httpError(message, 404) for an unknown id; anything else
// (Mongoose, the network, a bug) has no status of its own and answers 500.

/** An Error carrying the HTTP status its route answers with */
export const httpError = (message: string, status: number) => Object.assign(new Error(message), { status });

/** The status a thrown httpError carries — undefined for every other error */
function errorStatus(error: unknown): number | undefined {
  return error instanceof Error && 'status' in error && typeof error.status === 'number' ? error.status : undefined;
}

/**
 * A route's error answer: `{ error: <message> }` with the error's own status (httpError) or 500.
 * Without a message of its own (`fallbackMessage` unset) the body is `{}` and the client shows its own text.
 */
export function errorResponse(error: unknown, fallbackMessage?: string) {
  const message = error instanceof Error && error.message ? error.message : fallbackMessage;
  return NextResponse.json({ error: message }, { status: errorStatus(error) || 500 });
}
