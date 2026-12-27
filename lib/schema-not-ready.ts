/**
 * Classification for "the database has no Ycode schema yet" failures.
 *
 * Kept in its own module (no `server-only`, no Next.js imports) so both the
 * fetch layer and plain unit tests can use it.
 *
 * Pure module: safe to import from knexfile.ts and node --test.
 */

/** PostgREST error code: the queried table is absent from the schema cache. */
const TABLE_NOT_FOUND_ERROR_CODE = 'PGRST205';

/**
 * A PostgREST error payload (`supabase.from(...)` result `error`).
 * Only the fields we inspect are required.
 */
interface PostgrestLikeError {
  code?: string;
  message?: string;
}

/**
 * Thrown when PostgREST answers but the table it asked for isn't
 * there — i.e. migrations haven't run against this database yet, or the
 * schema cache is stale.
 *
 * Distinct from a transient failure (network, auth, timeout): those stay
 * plain `Error`s so callers can keep treating them as real failures.
 */
export class SchemaNotReadyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SchemaNotReadyError';
  }
}

/**
 * Whether a PostgREST error means "table not in schema cache" (PGRST205).
 *
 * Matches on the code (PostgREST ≥ 13) and on the message text, which older
 * PostgREST releases emitted without the code.
 */
export function isSchemaNotReadyError(error: PostgrestLikeError | null | undefined): boolean {
  if (!error) return false;
  if (error.code === TABLE_NOT_FOUND_ERROR_CODE) return true;
  return typeof error.message === 'string' && error.message.includes('Could not find the table');
}

/**
 * Wrap a PostgREST error as `SchemaNotReadyError` when it means the schema is
 * missing; otherwise return null so the caller keeps its original error.
 */
export function asSchemaNotReadyError(
  error: PostgrestLikeError | null | undefined,
  context: string,
): SchemaNotReadyError | null {
  if (!isSchemaNotReadyError(error)) return null;
  return new SchemaNotReadyError(`${context}: ${error?.message ?? 'table not found'}`);
}
