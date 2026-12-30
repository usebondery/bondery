/** The people a tag has on the server, and the people picked in the editor. */
interface TagPeopleSelection {
  saved: string[];
  selected: string[];
}

/**
 * Takes a fresh list from the server and keeps the edits the user made. Saving the name refetches
 * the list, so without this a retry would compare the server with itself and save nothing.
 */
function rebaseTagPeople({ saved, selected }: TagPeopleSelection, nextSaved: string[]) {
  const wasSaved = new Set(saved);
  const isSelected = new Set(selected);
  const kept = nextSaved.filter((id) => isSelected.has(id) || !wasSaved.has(id));
  const added = selected.filter((id) => !wasSaved.has(id));

  return { saved: nextSaved, selected: [...new Set([...kept, ...added])] };
}

/** The changes that turn the saved list into the picked one. */
function diffTagPeople({ saved, selected }: TagPeopleSelection) {
  const wasSaved = new Set(saved);
  const isSelected = new Set(selected);

  return {
    toAdd: selected.filter((id) => !wasSaved.has(id)),
    toRemove: saved.filter((id) => !isSelected.has(id)),
  };
}

/**
 * Saves the tag, then its people. A failed tag save throws. A failed people save is a result,
 * because the tag itself is already saved and the user must hear both facts.
 */
async function saveTagThenPeople<TTag>(options: {
  savePeople: (tag: TTag) => Promise<void>;
  saveTag: () => Promise<TTag>;
}): Promise<{ arePeopleSaved: boolean; tag: TTag }> {
  const tag = await options.saveTag();
  try {
    await options.savePeople(tag);
  } catch {
    return { arePeopleSaved: false, tag };
  }
  return { arePeopleSaved: true, tag };
}

export { diffTagPeople, rebaseTagPeople, saveTagThenPeople, type TagPeopleSelection };
