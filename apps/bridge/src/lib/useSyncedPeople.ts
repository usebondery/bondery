import { detachPromise } from "@bondery/helpers/async";
import { useCallback, useEffect, useRef, useState } from "react";
import { onBridgeChanged, type SyncedPeople, type SyncedPerson, syncedPeople } from "./ipc";

interface PeopleList extends SyncedPeople {
  /** The search this list answers. */
  search: string;
}

/**
 * Put a new first page on top of the loaded list. A change moves a person to the top, so the
 * rest keeps its order. A loaded record that is on the new page, unchanged, proves that nobody
 * is missing between the two. Without one the list starts again from the new page.
 */
function mergeFirstPage(loaded: PeopleList, first: PeopleList): PeopleList {
  const before = new Map(loaded.people.map((person) => [person.id, person.syncedAt]));
  const joined = first.people.some((person) => before.get(person.id) === person.syncedAt);
  if (!joined || loaded.search !== first.search) {
    return first;
  }
  const people = append(first.people, loaded.people);
  return { ...first, hasMore: people.length < first.total, people };
}

function append(start: SyncedPerson[], rest: SyncedPerson[]): SyncedPerson[] {
  const seen = new Set(start.map((person) => person.id));
  return [...start, ...rest.filter((person) => !seen.has(person.id))];
}

/**
 * The people that Bondery Bridge added or read, for one search. The first page is read again on
 * each `bridge-changed`, so a person appears while the sync still runs.
 */
function useSyncedPeople(search: string) {
  const [list, setList] = useState<PeopleList | null>(null);
  const [failed, setFailed] = useState(false);
  const [moreFailed, setMoreFailed] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const newest = useRef(0);

  const reload = useCallback(async () => {
    newest.current += 1;
    const request = newest.current;
    try {
      const first = { ...(await syncedPeople(search, 0)), search };
      if (request === newest.current) {
        setList((loaded) => (loaded === null ? first : mergeFirstPage(loaded, first)));
        setFailed(false);
      }
    } catch {
      if (request === newest.current) {
        setFailed(true);
      }
    }
  }, [search]);

  useEffect(() => {
    const pending = onBridgeChanged(() => detachPromise(reload()));
    // Read after the listener exists, so no change falls between the two.
    detachPromise(pending.then(reload, reload));
    return () => {
      // An answer for the last search must not land in the next one.
      newest.current += 1;
      detachPromise(pending.then((stop) => stop()));
    };
  }, [reload]);

  const offset = list?.people.length ?? 0;
  const loadMore = useCallback(async () => {
    setLoadingMore(true);
    setMoreFailed(false);
    try {
      const page = await syncedPeople(search, offset);
      setList((loaded) =>
        loaded === null || loaded.search !== search
          ? loaded
          : { ...page, people: append(loaded.people, page.people), search },
      );
    } catch {
      setMoreFailed(true);
    } finally {
      setLoadingMore(false);
    }
  }, [search, offset]);

  return {
    /** True when nothing answers this search because the newest read did not work. */
    failed: failed && list?.search !== search,
    list,
    loadingMore,
    loadMore,
    moreFailed,
    reload,
    /** True while the list on screen still answers the search before this one. */
    searching: list !== null && list.search !== search,
  };
}

export type { PeopleList };
export { mergeFirstPage, useSyncedPeople };
