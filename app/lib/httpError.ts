import { NextResponse } from 'next/server';
import mongoose from 'mongoose';

// Route errors: the data layer throws httpError(message, 404) for an unknown id; Mongoose's own validation /
// cast errors (data the schema refuses — an unknown priority, a date that isn't one) are the client's fault
// → 400; anything else (the network, a bug) has no status of its own and answers 500.

/** An Error carrying the HTTP status its route answers with */
export const httpError = (message: string, status: number) => Object.assign(new Error(message), { status });

/** The status a thrown httpError carries — undefined for every other error */
function errorStatus(error: unknown): number | undefined {
  return error instanceof Error && 'status' in error && typeof error.status === 'number' ? error.status : undefined;
}

type FieldError = mongoose.Error.ValidatorError | mongoose.Error.CastError;

/** "dueDate" → "due date", "sub.assigneeId" → "assignee id", "_id" → "id" */
function fieldLabel(path: string | undefined): string {
  const last = (path ?? '').split('.').pop() || 'value';
  return last.replace(/^_+/, '').replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase() || 'value';
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * One readable sentence for a field Mongoose refused. A schema's own message (`required: [true, 'Meeting
 * title is required']`) is kept; Mongoose's defaults ("Path `priority` (`x`, length 9) is longer than…")
 * name the field in backticks — those are rewritten.
 */
function fieldMessage(error: FieldError): string {
  const label = fieldLabel(error.path);
  if (error instanceof mongoose.Error.CastError) return `Invalid ${label}.`;
  const own = error.message;
  if (own && !own.includes(`\`${error.path}\``)) return own;
  const props = (error.properties ?? {}) as Record<string, unknown>;
  const value = typeof error.value === 'string' || typeof error.value === 'number' ? String(error.value) : '';
  switch (error.kind) {
    case 'required':
      return `${capitalize(label)} is required.`;
    case 'enum':
      return value ? `“${value}” isn’t a valid ${label}.` : `Invalid ${label}.`;
    case 'maxlength':
      return `${capitalize(label)} can be at most ${props.maxlength} characters.`;
    case 'minlength':
      return `${capitalize(label)} needs at least ${props.minlength} characters.`;
    case 'max':
      return `${capitalize(label)} can be at most ${props.max}.`;
    case 'min':
      return `${capitalize(label)} must be at least ${props.min}.`;
    default:
      return `Invalid ${label}.`;
  }
}

/** The 400 message for Mongoose's ValidationError (its first field, not the whole dump) / CastError — else null */
function invalidDataMessage(error: unknown): string | null {
  if (error instanceof mongoose.Error.ValidationError) {
    const first = Object.values(error.errors)[0];
    return first ? fieldMessage(first) : 'Invalid data.';
  }
  if (error instanceof mongoose.Error.CastError) return fieldMessage(error);
  return null;
}

/**
 * A route's error answer: `{ error: <message> }` with the error's own status (httpError), 400 for data the
 * schema refuses (Mongoose ValidationError / CastError, one readable sentence), or 500.
 * Without a message of its own (`fallbackMessage` unset) the body is `{}` and the client shows its own text.
 */
export function errorResponse(error: unknown, fallbackMessage?: string) {
  const invalid = invalidDataMessage(error);
  if (invalid) return NextResponse.json({ error: invalid }, { status: 400 });
  const message = error instanceof Error && error.message ? error.message : fallbackMessage;
  return NextResponse.json({ error: message }, { status: errorStatus(error) || 500 });
}
