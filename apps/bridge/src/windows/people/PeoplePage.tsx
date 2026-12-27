import { detachPromise } from "@bondery/helpers/async";
import { ActionButton } from "@bondery/mantine-next/ActionButton";
import { Alert, Card, Loader, Stack, Text, TextInput } from "@mantine/core";
import { useDebouncedValue, useIntersection } from "@mantine/hooks";
import { IconAlertTriangle, IconSearch, IconUsers } from "@tabler/icons-react";
import { useEffect, useState } from "react";
import { useBridgeTranslations } from "../../lib/i18n/generated/hooks";
import type { MainView } from "../../lib/ipc";
import { type PeopleList, useSyncedPeople } from "../../lib/useSyncedPeople";
import { LoadingCards } from "../settings/LoadingCards";
import { PersonRow } from "./PersonRow";

/** The same wait as the people search of the web app. */
const SEARCH_DELAY_MS = 600;

/** Who Bondery Bridge added or read, and when. */
function PeoplePage({ onNavigate }: { onNavigate: (view: MainView) => void }) {
  const t = useBridgeTranslations();
  const [text, setText] = useState("");
  const [search] = useDebouncedValue(text.trim(), SEARCH_DELAY_MS);
  const people = useSyncedPeople(search);
  const { failed, list, reload, searching } = people;

  if (failed) {
    return (
      <Alert color="red" icon={<IconAlertTriangle size={18} />} title={t("People.LoadFailed")}>
        <ActionButton color="red" onClick={() => detachPromise(reload())} size="xs" variant="light">
          {t("Welcome.TryAgain")}
        </ActionButton>
      </Alert>
    );
  }
  if (list === null) {
    return <LoadingCards />;
  }
  if (list.total === 0 && list.search === "" && search === "") {
    return <Empty onNavigate={onNavigate} />;
  }

  return (
    <Stack gap="sm">
      <TextInput
        aria-label={t("People.Search")}
        leftSection={<IconSearch size={16} />}
        onChange={(event) => setText(event.currentTarget.value)}
        placeholder={t("People.Search")}
        rightSection={searching ? <Loader size="xs" /> : null}
        value={text}
      />
      <div aria-live="polite">
        {list.total === 0 ? (
          <NoMatch search={list.search} />
        ) : (
          <Text c="dimmed" size="sm">
            {t("People.Count", { count: list.total })}
          </Text>
        )}
      </div>
      {list.total === 0 ? null : <Rows {...people} list={list} />}
    </Stack>
  );
}

function Rows({
  list,
  loadingMore,
  loadMore,
  moreFailed,
  searching,
}: Omit<ReturnType<typeof useSyncedPeople>, "list"> & { list: PeopleList }) {
  const t = useBridgeTranslations();
  const { entry, ref } = useIntersection();
  // A failed page waits for the button, so the list does not ask again and again.
  const next = entry?.isIntersecting === true && list.hasMore && !moreFailed && !searching;

  useEffect(() => {
    if (next && !loadingMore) {
      detachPromise(loadMore());
    }
  }, [next, loadingMore, loadMore]);

  return (
    <>
      <Card component="ul" m={0} p={0} style={{ listStyle: "none" }} withBorder>
        {list.people.map((person) => (
          <PersonRow key={person.id} person={person} />
        ))}
      </Card>
      {list.hasMore && !moreFailed ? (
        <div ref={ref} style={{ minHeight: 24, textAlign: "center" }}>
          <Loader size="sm" />
        </div>
      ) : null}
      {moreFailed ? (
        <Text c="dimmed" size="sm" ta="center">
          {t("People.MoreFailed")}{" "}
          <ActionButton
            onClick={() => detachPromise(loadMore())}
            size="compact-sm"
            variant="subtle"
          >
            {t("Welcome.TryAgain")}
          </ActionButton>
        </Text>
      ) : null}
    </>
  );
}

function NoMatch({ search }: { search: string }) {
  const t = useBridgeTranslations();
  return (
    <Stack align="center" gap={4} py="xl">
      <Text ta="center">{t("People.NoMatch", { search })}</Text>
      <Text c="dimmed" size="sm" ta="center">
        {t("People.NoMatchHelp")}
      </Text>
    </Stack>
  );
}

function Empty({ onNavigate }: { onNavigate: (view: MainView) => void }) {
  const t = useBridgeTranslations();
  return (
    <Stack align="center" gap="sm" py="xl">
      <IconUsers color="var(--mantine-color-dimmed)" size={40} stroke={1.5} />
      <Text fw={600}>{t("People.EmptyTitle")}</Text>
      <Text c="dimmed" maw={380} size="sm" ta="center">
        {t("People.EmptyBody")}
      </Text>
      <ActionButton onClick={() => onNavigate("sync")} size="xs" variant="light">
        {t("People.SeeSync")}
      </ActionButton>
    </Stack>
  );
}

export { PeoplePage };
