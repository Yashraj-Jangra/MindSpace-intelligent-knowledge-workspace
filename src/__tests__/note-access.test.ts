import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getOwnedNote } from '../lib/note-access';

const owner = { id: 'alice' };
const note = { id: 'n1', userId: owner.id };

test('Reject unauthenticated users', async () => {
  const result = await getOwnedNote(null, note.id, async () => {
    throw new Error('Unexpected note lookup');
  });

  assert.ok(result instanceof Response);
  assert.equal(result.status, 401);
});

for (const found of [null, { ...note, userId: 'bob' }]) {
  test(found ? 'Reject another user’s note' : 'Reject missing note', async () => {
    const result = await getOwnedNote(owner, note.id, async () => found);

    assert.ok(result instanceof Response);
    assert.equal(result.status, 404);
    assert.deepEqual(await result.json(), {
      error: 'Note not found',
    });
  });
}

test('Allow access to owned notes', async () => {
  const result = await getOwnedNote(owner, note.id, async id => {
    assert.equal(id, note.id);
    return note;
  });

  assert.equal(result, note);
});