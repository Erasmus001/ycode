import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  SchemaNotReadyError,
  asSchemaNotReadyError,
  isSchemaNotReadyError,
} from '@/lib/schema-not-ready';

test('recognises the PostgREST table-not-found code', () => {
  assert.equal(
    isSchemaNotReadyError({
      code: 'PGRST205',
      message: "Could not find the table 'public.pages' in the schema cache",
    }),
    true,
  );
});

test('recognises older errors that carry the message but no code', () => {
  assert.equal(
    isSchemaNotReadyError({
      message: "Could not find the table 'public.locales' in the schema cache",
    }),
    true,
  );
});

test('does not treat other failures as a missing schema', () => {
  assert.equal(isSchemaNotReadyError({ code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned' }), false);
  assert.equal(isSchemaNotReadyError({ code: '42501', message: 'permission denied for table pages' }), false);
  assert.equal(isSchemaNotReadyError({ message: 'TypeError: fetch failed' }), false);
  assert.equal(isSchemaNotReadyError(null), false);
  assert.equal(isSchemaNotReadyError(undefined), false);
});

test('wraps a matching error as SchemaNotReadyError with context', () => {
  const wrapped = asSchemaNotReadyError(
    { code: 'PGRST205', message: "Could not find the table 'public.pages' in the schema cache" },
    'Failed to fetch homepage',
  );
  assert.ok(wrapped instanceof SchemaNotReadyError);
  assert.equal(wrapped.name, 'SchemaNotReadyError');
  assert.match(wrapped.message, /^Failed to fetch homepage: Could not find the table 'public\.pages'/);
});

test('returns null for errors that should keep their original type', () => {
  assert.equal(asSchemaNotReadyError({ code: 'PGRST116', message: 'no rows' }, 'ctx'), null);
  assert.equal(asSchemaNotReadyError(null, 'ctx'), null);
});
