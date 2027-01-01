export async function getOwnedNote<T extends { userId: string }>(
  session: { id: string } | null,
  id: string,
  load: (id: string) => Promise<T | null>,
) {
  if (!session) {
    return Response.json(
      { error: 'Unauthorized' },
      { status: 401 }
    );
  }

  const note = await load(id);

  if (!note || note.userId !== session.id) {
    return Response.json(
      { error: 'Note not found' },
      { status: 404 }
    );
  }

  return note;
}