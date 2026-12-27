import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { MainView, SyncedPeople, SyncedPerson } from "../../lib/ipc";
import * as ipc from "../../lib/ipc";
import { mergeFirstPage } from "../../lib/useSyncedPeople";
import { renderWindow } from "../../test/render";
import { PeoplePage } from "./PeoplePage";

vi.mock("../../lib/ipc");

const PHOTO = "data:image/png;base64,Y2FzZXk=";
const navigate = vi.fn<(view: MainView) => void>();
let changed: () => void = () => undefined;
let onScreen: () => void = () => undefined;

function person(id: string, overrides: Partial<SyncedPerson> = {}): SyncedPerson {
  return {
    added: true,
    hasPhoto: false,
    headline: null,
    id,
    name: id,
    profile: null,
    syncedAt: `at-${id}`,
    when: "today at 02:14",
    ...overrides,
  };
}

function page(people: SyncedPerson[], total = people.length): SyncedPeople {
  return { hasMore: total > people.length, people, total };
}

/** An observer that reports the end of the list as visible when the test says so. */
function observeByHand() {
  vi.stubGlobal("IntersectionObserver", function observer(notify: IntersectionObserverCallback) {
    return {
      disconnect: () => undefined,
      observe: (target: Element) => {
        onScreen = () =>
          notify(
            [{ isIntersecting: true, target } as unknown as IntersectionObserverEntry],
            null as unknown as IntersectionObserver,
          );
      },
      unobserve: () => undefined,
    };
  });
}

function rowNames(): string[] {
  return screen.getAllByRole("listitem").map((item) => item.querySelector("p")?.textContent ?? "");
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.unstubAllGlobals();
  vi.mocked(ipc.onBridgeChanged).mockImplementation((handler) => {
    changed = handler;
    return Promise.resolve(() => undefined);
  });
  vi.mocked(ipc.syncedPersonPhoto).mockResolvedValue(PHOTO);
});

describe("people page", () => {
  it("shows who was synced, what happened and when", async () => {
    vi.mocked(ipc.syncedPeople).mockResolvedValue(
      page([
        person("Casey Quinn", { hasPhoto: true, headline: "Keeps the calendar", profile: "saved" }),
        person("Known", { added: false }),
        person("Filled", { added: false, profile: "saved" }),
        person("Private", { added: false, profile: "failed" }),
        person("Both", { profile: "failed" }),
      ]),
    );
    renderWindow(<PeoplePage onNavigate={navigate} />);
    const rows = await screen.findAllByRole("listitem");
    const results = [
      "Added with profile details",
      "Already in Bondery",
      "Profile details added",
      "Profile not read",
      "Added · Profile not read",
    ];
    for (const [index, result] of results.entries()) {
      expect(within(rows[index] as HTMLElement).getByText(result)).toBeInTheDocument();
      expect(rows[index]).toHaveTextContent("today at 02:14");
    }
    expect(screen.getByText("Synced in the last 90 days: 5")).toBeInTheDocument();
    expect(rows[0]).toHaveTextContent("Keeps the calendar");
    await waitFor(() => expect(rows[0]?.querySelector("img")).toHaveAttribute("src", PHOTO));
    expect(ipc.syncedPersonPhoto).toHaveBeenCalledTimes(1);
  });

  it("opens the person in the web app", async () => {
    vi.mocked(ipc.syncedPeople).mockResolvedValue(page([person("Casey")]));
    vi.mocked(ipc.openPerson).mockResolvedValue(null);
    renderWindow(<PeoplePage onNavigate={navigate} />);
    await userEvent.click(
      await screen.findByRole("button", { name: "Open Casey in Bondery, Added, today at 02:14" }),
    );
    expect(ipc.openPerson).toHaveBeenCalledWith("Casey");
  });

  it("leads to the sync status while nobody was synced", async () => {
    vi.mocked(ipc.syncedPeople).mockResolvedValue(page([]));
    renderWindow(<PeoplePage onNavigate={navigate} />);
    expect(await screen.findByText("No synced people yet")).toBeInTheDocument();
    expect(screen.queryByRole("textbox")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "See sync status" }));
    expect(navigate).toHaveBeenCalledWith("sync");
  });

  it("asks the server for a search and names it when nobody matches", async () => {
    vi.mocked(ipc.syncedPeople).mockImplementation((search) =>
      Promise.resolve(search === "" ? page([person("Casey")]) : page([])),
    );
    renderWindow(<PeoplePage onNavigate={navigate} />);
    const field = await screen.findByRole("textbox", { name: "Search by name" });
    await userEvent.type(field, " zoe ");
    expect(
      await screen.findByText("No synced person matches “zoe”.", {}, { timeout: 2000 }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Synced in the last 90 days: 0")).toBeNull();
    expect(ipc.syncedPeople).toHaveBeenCalledTimes(2);
    expect(ipc.syncedPeople).toHaveBeenLastCalledWith("zoe", 0);
    expect(field).toHaveValue(" zoe ");
  });

  it("adds a person on top while a sync runs", async () => {
    vi.mocked(ipc.syncedPeople).mockResolvedValueOnce(page([person("Old")]));
    renderWindow(<PeoplePage onNavigate={navigate} />);
    await screen.findByText("Old");
    vi.mocked(ipc.syncedPeople).mockResolvedValueOnce(page([person("New"), person("Old")]));
    act(() => changed());
    await screen.findByText("New");
    expect(rowNames()).toStrictEqual(["New", "Old"]);
  });

  it("keeps the list when a refresh fails", async () => {
    vi.mocked(ipc.syncedPeople).mockResolvedValueOnce(page([person("Old")]));
    renderWindow(<PeoplePage onNavigate={navigate} />);
    await screen.findByText("Old");
    vi.mocked(ipc.syncedPeople).mockRejectedValueOnce("down");
    act(() => changed());
    await waitFor(() => expect(ipc.syncedPeople).toHaveBeenCalledTimes(2));
    expect(screen.getByText("Old")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("offers another try when the first read fails", async () => {
    vi.mocked(ipc.syncedPeople).mockRejectedValueOnce("down");
    renderWindow(<PeoplePage onNavigate={navigate} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("couldn't load the people");
    vi.mocked(ipc.syncedPeople).mockResolvedValueOnce(page([person("Casey")]));
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Casey")).toBeInTheDocument();
  });

  it("loads the rest at the end of the list and waits after a failure", async () => {
    observeByHand();
    vi.mocked(ipc.syncedPeople).mockResolvedValueOnce(
      page([person("Amara"), person("Bertram")], 3),
    );
    renderWindow(<PeoplePage onNavigate={navigate} />);
    await screen.findByText("Bertram");
    vi.mocked(ipc.syncedPeople).mockRejectedValueOnce("down");
    act(() => onScreen());
    expect(await screen.findByText("The rest of the list didn't load.")).toBeInTheDocument();
    expect(ipc.syncedPeople).toHaveBeenCalledTimes(2);
    vi.mocked(ipc.syncedPeople).mockResolvedValueOnce({
      hasMore: false,
      people: [person("Bertram"), person("Casey")],
      total: 3,
    });
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByText("Casey");
    expect(ipc.syncedPeople).toHaveBeenLastCalledWith("", 2);
    expect(rowNames()).toStrictEqual(["Amara", "Bertram", "Casey"]);
  });
});

describe("a new first page over a loaded list", () => {
  const list = (people: SyncedPerson[], total: number, search = "") => ({
    ...page(people, total),
    search,
  });
  const ids = (people: SyncedPerson[]) => people.map(({ id }) => id);

  it("moves a synced person to the top and keeps the loaded rest", () => {
    const loaded = list([person("A"), person("B"), person("C")], 3);
    const first = list([person("C", { syncedAt: "later" }), person("A")], 3);
    const merged = mergeFirstPage(loaded, first);
    expect(ids(merged.people)).toStrictEqual(["C", "A", "B"]);
    expect(merged.people[0]?.syncedAt).toBe("later");
    expect(merged.hasMore).toBe(false);
  });

  it("starts again when people between the two could be missing", () => {
    const loaded = list([person("A"), person("B")], 2);
    const first = list([person("Y"), person("B", { syncedAt: "later" })], 60);
    expect(mergeFirstPage(loaded, first)).toBe(first);
  });

  it("starts again for another search", () => {
    const first = list([person("A")], 1, "a");
    expect(mergeFirstPage(list([person("A"), person("B")], 2), first)).toBe(first);
  });
});
