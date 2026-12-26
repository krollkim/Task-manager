import { NextResponse } from 'next/server';
import mongoose from 'mongoose';
import { MESSAGES, type Messages } from '@/i18n/messages';
import { getT, localeFromRequest } from '@/i18n/server';

// Route errors: the data layer throws httpError(message, 404) for an unknown id; Mongoose's own validation /
// cast errors (data the schema refuses — an unknown priority, a date that isn't one) are the client's fault
// → 400; anything else (the network, a bug) has no status of its own and answers 500.
//
// Languages: the data layer runs without the request, so an error carries its sentence as a dictionary
// selector (`httpError(m => m.server.tasks.notFound, 404)`); the route's errorResponse(error, request)
// picks the request's language (tm_locale cookie, else Accept-Language, else English). `error.message`
// is always the English sentence (logs, tests).

/**
 * A sentence for the user: a selector into the dictionary, read in the request's language when the route
 * answers — or a ready string (text a validator already wrote in the request's language), sent as is.
 */
export type ErrorText = string | ((m: Messages) => string);

/** The sentence in one language */
export const textIn = (text: ErrorText, m: Messages): string => (typeof text === 'function' ? text(m) : text);

/** The dictionary for a request (English without one) */
export const messagesFor = (request?: Request | null): Messages =>
  request ? getT(localeFromRequest(request)) : MESSAGES.en;

/** An Error carrying the HTTP status its route answers with; its message is the English sentence */
export const httpError = (text: ErrorText, status: number) =>
  Object.assign(new Error(textIn(text, MESSAGES.en)), { status, text });

/** The status a thrown httpError carries — undefined for every other error */
function errorStatus(error: unknown): number | undefined {
  return error instanceof Error && 'status' in error && typeof error.status === 'number' ? error.status : undefined;
}

/** An error's own sentence in the dictionary's language: an httpError's selector, else its message ('' without one) */
export function errorText(error: unknown, m: Messages): string {
  if (!(error instanceof Error)) return '';
  if ('text' in error && (typeof error.text === 'function' || typeof error.text === 'string')) {
    return textIn(error.text as ErrorText, m);
  }
  return error.message;
}

type FieldError = mongoose.Error.ValidatorError | mongoose.Error.CastError;

/** "dueDate" → "due date", "sub.assigneeId" → "assignee id", "_id" → "id" (the English label; the dictionary maps it) */
function fieldLabel(path: string | undefined): string {
  const last = (path ?? '').split('.').pop() || 'value';
  return last.replace(/^_+/, '').replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase() || 'value';
}

/**
 * One readable sentence for a field Mongoose refused. A schema's own message (`required: [true, 'Meeting
 * title is required']`) is kept (translated when the dictionary knows it); Mongoose's defaults ("Path
 * `priority` (`x`, length 9) is longer than…") name the field in backticks — those are rewritten.
 */
function fieldMessage(error: FieldError, m: Messages): string {
  const v = m.server.validation;
  const label = v.field(fieldLabel(error.path));
  if (error instanceof mongoose.Error.CastError) return v.invalid(label);
  const own = error.message;
  if (own && !own.includes(`\`${error.path}\``)) return v.own(own);
  const props = (error.properties ?? {}) as Record<string, unknown>;
  const value = typeof error.value === 'string' || typeof error.value === 'number' ? String(error.value) : '';
  switch (error.kind) {
    case 'required':
      return v.required(label);
    case 'enum':
      return value ? v.notOneOf(value, label) : v.invalid(label);
    case 'maxlength':
      return v.maxLength(label, String(props.maxlength));
    case 'minlength':
      return v.minLength(label, String(props.minlength));
    case 'max':
      return v.max(label, String(props.max));
    case 'min':
      return v.min(label, String(props.min));
    default:
      return v.invalid(label);
  }
}

/** The 400 message for Mongoose's ValidationError (its first field, not the whole dump) / CastError — else null */
function invalidDataMessage(error: unknown, m: Messages): string | null {
  if (error instanceof mongoose.Error.ValidationError) {
    const first = Object.values(error.errors)[0];
    return first ? fieldMessage(first, m) : m.server.validation.invalidData;
  }
  if (error instanceof mongoose.Error.CastError) return fieldMessage(error, m);
  return null;
}

/**
 * A route's error answer: `{ error: <message> }` with the error's own status (httpError), 400 for data the
 * schema refuses (Mongoose ValidationError / CastError, one readable sentence), or 500 — in the request's
 * language. Without a message of its own (`fallback` unset) the body is `{}` and the client shows its own text.
 */
export function errorResponse(error: unknown, request?: Request | null, fallback?: ErrorText) {
  const m = messagesFor(request);
  const invalid = invalidDataMessage(error, m);
  if (invalid) return NextResponse.json({ error: invalid }, { status: 400 });
  const own = errorText(error, m);
  const message = own || (fallback === undefined ? undefined : textIn(fallback, m));
  return NextResponse.json({ error: message }, { status: errorStatus(error) || 500 });
}
