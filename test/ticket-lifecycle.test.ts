import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildLifecycleFieldsForCreate,
  buildLifecycleFieldsForUpdate,
} from '../api/services/ticket-lifecycle';

test('todo ticket creation has no lifecycle timestamps', () => {
  assert.deepEqual(buildLifecycleFieldsForCreate('To Do'), {});
});

test('in-progress ticket creation starts lifecycle', () => {
  const fields = buildLifecycleFieldsForCreate('In Progress');
  assert.ok(fields.startedAt instanceof Date);
  assert.equal(fields.completedAt, null);
});

test('done ticket creation starts and completes lifecycle', () => {
  const fields = buildLifecycleFieldsForCreate('Done');
  assert.ok(fields.startedAt instanceof Date);
  assert.ok(fields.completedAt instanceof Date);
});

test('moving to in progress preserves start and clears completion', () => {
  const startedAt = new Date('2026-01-01T00:00:00.000Z');
  const fields = buildLifecycleFieldsForUpdate('In Progress', {
    startedAt,
    completedAt: new Date('2026-01-02T00:00:00.000Z'),
  });

  assert.equal(fields.startedAt, startedAt);
  assert.equal(fields.completedAt, null);
});

test('moving back to todo clears completion', () => {
  const fields = buildLifecycleFieldsForUpdate('To Do', {
    startedAt: new Date('2026-01-01T00:00:00.000Z'),
    completedAt: new Date('2026-01-02T00:00:00.000Z'),
  });

  assert.equal(fields.completedAt, null);
});
