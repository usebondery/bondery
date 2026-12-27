import { detachPromise } from "@bondery/helpers/async";
import { PhotoAvatar } from "@bondery/mantine-next/PhotoAvatar";
import { Text, Tooltip, UnstyledButton } from "@mantine/core";
import { useEffect, useState } from "react";
import { useBridgeTranslations } from "../../lib/i18n/generated/hooks";
import { openPerson, type SyncedPerson, syncedPersonPhoto } from "../../lib/ipc";
import { useRowAction } from "../../lib/useRowAction";
import classes from "./PersonRow.module.css";

/** Readable at this size on the row in both themes. */
const WARNING_TEXT = "light-dark(var(--mantine-color-orange-9), var(--mantine-color-orange-4))";

/** Read once for each person: a photo that is on screen stays while the list refreshes. */
function usePersonPhoto({ hasPhoto, id }: SyncedPerson): string | undefined {
  const [photo, setPhoto] = useState<string | null>(null);

  useEffect(() => {
    if (!hasPhoto) {
      return;
    }
    let active = true;
    detachPromise(
      syncedPersonPhoto(id).then((next) => {
        if (active) {
          setPhoto(next);
        }
      }),
    );
    return () => {
      active = false;
    };
  }, [hasPhoto, id]);

  return hasPhoto && photo !== null ? photo : undefined;
}

/** One person: who, what happened, and when. A click opens the person in the web app. */
function PersonRow({ person }: { person: SyncedPerson }) {
  const t = useBridgeTranslations();
  const photo = usePersonPhoto(person);
  const open = useRowAction();
  const result = useResult(person);

  return (
    <li className={classes["item"]}>
      <UnstyledButton
        aria-label={[t("People.Open", { name: person.name }), result.text, person.when].join(", ")}
        className={classes["row"]}
        onClick={() => detachPromise(open.run(() => openPerson(person.id)))}
      >
        <PhotoAvatar name={person.name} radius="xl" size={36} src={photo} />
        <div className={classes["who"]}>
          <Text fw={500} size="sm" truncate>
            {person.name}
          </Text>
          {person.headline === null ? null : (
            <Text c="dimmed" size="xs" truncate>
              {person.headline}
            </Text>
          )}
        </div>
        <div className={classes["what"]}>
          <Text className={classes["when"]} size="sm">
            {person.when}
          </Text>
          <Tooltip disabled={result.help === null} label={result.help}>
            <Text c={result.help === null ? "dimmed" : WARNING_TEXT} size="xs">
              {result.text}
            </Text>
          </Tooltip>
        </div>
      </UnstyledButton>
    </li>
  );
}

function useResult(person: SyncedPerson): { help: string | null; text: string } {
  const t = useBridgeTranslations();
  if (person.profile === "failed") {
    const text = t("People.NotRead");
    return {
      help: t("People.NotReadHelp"),
      text: person.added ? `${t("People.Added")} · ${text}` : text,
    };
  }
  if (person.added) {
    return {
      help: null,
      text: person.profile === "saved" ? t("People.AddedWithDetails") : t("People.Added"),
    };
  }
  return {
    help: null,
    text: person.profile === "saved" ? t("People.DetailsAdded") : t("People.AlreadyThere"),
  };
}

export { PersonRow };
