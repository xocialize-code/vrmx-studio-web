// A save takes a moment, and the page goes on meanwhile: somebody renames the project, or begins another. What the host
// kept belongs to the project it was made from, and to no other: given to the one that is open by then, that one's next
// save would write over the first.

/**
 * What the open project is called once the host says that a save's files are kept.
 * save: { of: the id of the project it was made from, called: its name then, name: the name it was saved under }
 * open: { id, name } as they are now. → a name given since stays; null: another project is open, and stays what it is
 */
export function nameOnceSaved(save, open) {
  if (open.id !== save.of) return null;
  return open.name === save.called ? save.name : open.name;
}
