// biome-ignore-all lint/nursery/useReactCompiler: merge picker caches known contacts in refs during render
"use client";

import { getUserFacingError } from "@bondery/helpers/api";
import { detachPromise } from "@bondery/helpers/async";
import {
  errorNotificationTemplate,
  loadingNotificationTemplate,
  ModalTitle,
  type PeoplePickerOnSearch,
  successNotificationTemplate,
} from "@bondery/mantine-next";
import type {
  Contact,
  ContactPreview,
  ContactSelectable,
  MergeConflictChoice,
  MergeConflictField,
} from "@bondery/schemas";
import { Center, Loader, Stack, Text } from "@mantine/core";
import { modals } from "@mantine/modals";
import { notifications } from "@mantine/notifications";
import { IconArrowMerge } from "@tabler/icons-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { getMergeAvatarIdentity } from "@/lib/api/domains/contacts";
import { useCommonTranslations, useMergeWithModalTranslations } from "@/lib/i18n/generated/hooks";
import { bothHaveDefinedAvatars, hasMergeAvatarChoice } from "@/lib/merge/hasMergeAvatarChoice";
import { createModalId, useModalDismiss } from "@/lib/modals";
import { routePerson } from "@/lib/navigation/route/person";
import { useMergeContactsMutation } from "@/lib/query/hooks/useContactMutations";
import {
  getAutoLastInteractionChoice,
  listMergeFieldConflicts,
  toPersonPreview,
} from "../../utils/merge-conflict-helpers";
import { MergeWithPickStep } from "../merge/MergeWithPickStep";
import { MergeWithResolveStep } from "../merge/MergeWithResolveStep";

interface OpenMergeWithModalParams {
  contacts: Contact[];
  contactsHasMore?: boolean;
  disableLeftPicker?: boolean;
  disableRightPicker?: boolean;
  initialConflictChoices?: Partial<Record<MergeConflictField, MergeConflictChoice>>;
  leftPersonId: string;
  onSearch?: PeoplePickerOnSearch<ContactSelectable>;
  onSuccess?: () => void;
  people?: ContactPreview[];
  redirectToMergedPerson?: boolean;
  rightPersonId?: string;
}

type Step = "pick" | "resolve" | "processing";

const mergeRequestsInFlight = new Set<string>();
const mergeRequestsCompleted = new Set<string>();

function mergeRequestKey(leftPersonId: string, rightPersonId: string): string {
  return [leftPersonId, rightPersonId].toSorted((a, b) => Number(a > b) - Number(a < b)).join(":");
}

function MergeWithModalTitle() {
  const t = useMergeWithModalTranslations();
  return <ModalTitle icon={<IconArrowMerge size={22} />} text={t("ModalTitle")} />;
}

interface MergeWithModalProps {
  contacts: Contact[];
  contactsHasMore: boolean;
  disableLeftPicker: boolean;
  disableRightPicker: boolean;
  initialConflictChoices?: Partial<Record<MergeConflictField, MergeConflictChoice>>;
  initialLeftPersonId: string;
  initialRightPersonId?: string;
  modalId: string;
  onSearch?: PeoplePickerOnSearch<ContactSelectable>;
  onSuccess?: () => void;
  people?: ContactPreview[];
  redirectToMergedPerson: boolean;
}

function MergeWithModal({
  contacts,
  contactsHasMore,
  initialLeftPersonId,
  initialRightPersonId,
  disableLeftPicker,
  disableRightPicker,
  redirectToMergedPerson,
  modalId,
  onSearch,
  onSuccess,
  people,
  initialConflictChoices,
}: MergeWithModalProps) {
  const tCommon = useCommonTranslations();
  const router = useRouter();
  const mergeContactsMutation = useMergeContactsMutation();
  const t = useMergeWithModalTranslations();
  const shouldSkipPickStep =
    disableLeftPicker && disableRightPicker && Boolean(initialRightPersonId);

  const [step, setStep] = useState<Step>(shouldSkipPickStep ? "resolve" : "pick");
  const [leftPersonId, setLeftPersonId] = useState(initialLeftPersonId);
  const [rightPersonId, setRightPersonId] = useState(initialRightPersonId ?? "");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const autoMergeRef = useRef(false);
  const knownContactsRef = useRef<Map<string, Contact>>(new Map());
  const knownPeopleRef = useRef<Map<string, ContactPreview>>(new Map());
  const [conflictChoices, setConflictChoices] = useState<
    Partial<Record<MergeConflictField, MergeConflictChoice>>
  >(initialConflictChoices ?? {});
  const [avatarsHaveDistinctContents, setAvatarsHaveDistinctContents] = useState(() => {
    const left = contacts.find((contact) => contact.id === initialLeftPersonId) ?? null;
    const right = initialRightPersonId
      ? (contacts.find((contact) => contact.id === initialRightPersonId) ?? null)
      : null;
    return !bothHaveDefinedAvatars(left, right);
  });

  const { closeModal, closeModalSync } = useModalDismiss(modalId, isSubmitting);

  useEffect(() => {
    for (const c of contacts) {
      knownContactsRef.current.set(c.id, c);
      const preview = toPersonPreview(c);
      if (preview) {
        knownPeopleRef.current.set(c.id, preview);
      }
    }
  }, [contacts]);

  const handleRightSearch: PeoplePickerOnSearch<ContactSelectable> = async (query, paging) => {
    if (!onSearch) {
      return { contacts: [], hasMore: false };
    }
    const search: PeoplePickerOnSearch<ContactSelectable> = onSearch;
    const page = await search(query, paging);
    const pageContacts = page.contacts.filter((c) => !c.myself && c.id !== leftPersonId);
    for (const contact of pageContacts) {
      const preview = toPersonPreview(contact);
      if (preview) {
        knownPeopleRef.current.set(contact.id, preview);
      }
    }
    return {
      contacts: pageContacts,
      hasMore: page.hasMore,
    };
  };

  const peopleOptions = (() => {
    if (people) {
      return people;
    }
    return contacts.filter((contact) => !contact.myself);
  })();

  const leftContact = contacts.find((candidate) => candidate.id === leftPersonId) || null;

  const rightContact =
    contacts.find((candidate) => candidate.id === rightPersonId) ??
    (rightPersonId ? (knownContactsRef.current.get(rightPersonId) ?? null) : null);

  const leftPerson =
    toPersonPreview(leftContact) ??
    peopleOptions.find((candidate) => candidate.id === leftPersonId) ??
    (leftPersonId ? (knownPeopleRef.current.get(leftPersonId) ?? null) : null);

  const rightPerson =
    toPersonPreview(rightContact) ??
    peopleOptions.find((candidate) => candidate.id === rightPersonId) ??
    (rightPersonId ? (knownPeopleRef.current.get(rightPersonId) ?? null) : null);

  const leftSelectablePeople = peopleOptions.filter((candidate) => candidate.id !== rightPersonId);

  const rightSelectablePeople = peopleOptions.filter((candidate) => candidate.id !== leftPersonId);

  const conflicts = (() => {
    if (!leftContact || !rightContact) {
      return [] as ReturnType<typeof listMergeFieldConflicts>;
    }

    return listMergeFieldConflicts(leftContact, rightContact);
  })();

  const bothHaveAvatars = bothHaveDefinedAvatars(leftContact, rightContact);

  useEffect(() => {
    if (!bothHaveAvatars || !leftPersonId || !rightPersonId) {
      setAvatarsHaveDistinctContents(true);
      return;
    }

    let cancelled = false;
    setAvatarsHaveDistinctContents(false);
    const abort = new AbortController();
    detachPromise(
      getMergeAvatarIdentity(leftPersonId, rightPersonId, { signal: abort.signal }).then(
        (result) => {
          if (!cancelled) {
            setAvatarsHaveDistinctContents(!result.identical);
          }
        },
      ),
      (error: unknown) => {
        if (cancelled || (error instanceof Error && error.name === "AbortError")) {
          return;
        }
        if (!cancelled) {
          setAvatarsHaveDistinctContents(true);
        }
      },
    );

    return () => {
      cancelled = true;
      abort.abort();
    };
  }, [bothHaveAvatars, leftPersonId, rightPersonId]);

  const autoLastInteractionChoice = getAutoLastInteractionChoice(
    leftContact?.lastInteraction,
    rightContact?.lastInteraction,
  );

  const conflictResolutions = (() => ({
    ...conflictChoices,
    ...(autoLastInteractionChoice ? { lastInteraction: autoLastInteractionChoice } : {}),
  }))();
  const goToResolve = () => {
    if (!leftPersonId || !rightPersonId) {
      notifications.show(
        errorNotificationTemplate({
          description: t("SelectBothPeopleError"),
          title: t("ErrorTitle"),
        }),
      );
      return;
    }

    if (leftPersonId === rightPersonId) {
      notifications.show(
        errorNotificationTemplate({
          description: t("DifferentPeopleError"),
          title: t("ErrorTitle"),
        }),
      );
      return;
    }

    if (conflicts.length === 0) {
      detachPromise(handleMerge());
      return;
    }

    setStep("resolve");
  };

  const handleMerge = async () => {
    if (!leftPersonId || !rightPersonId) {
      return;
    }

    const requestKey = mergeRequestKey(leftPersonId, rightPersonId);
    if (mergeRequestsCompleted.has(requestKey)) {
      closeModalSync();
      return;
    }
    if (mergeRequestsInFlight.has(requestKey)) {
      return;
    }
    mergeRequestsInFlight.add(requestKey);

    setStep("processing");
    setIsSubmitting(true);

    const loadingNotificationId = notifications.show({
      ...loadingNotificationTemplate({
        description: t("MergingDescription"),
        title: t("MergingTitle"),
      }),
    });

    try {
      const result = await mergeContactsMutation.mutateAsync({
        conflictResolutions,
        leftPersonId,
        rightPersonId,
      });

      if (!("personId" in result)) {
        throw new Error(t("MergeFailed"));
      }

      mergeRequestsCompleted.add(requestKey);

      closeModalSync();
      onSuccess?.();
      if (redirectToMergedPerson) {
        notifications.hide(loadingNotificationId);
        router.push(routePerson(result.personId));
        return;
      }

      notifications.update({
        ...successNotificationTemplate({
          action: {
            label: tCommon("actions.viewMergedContact"),
            onClick: () => router.push(routePerson(result.personId)),
          },
          reason: "elsewhere",
          title: t("MergeSuccess"),
        }),
        id: loadingNotificationId,
      });
    } catch (error) {
      notifications.update({
        ...errorNotificationTemplate({
          description: getUserFacingError(error, tCommon),
          title: t("CouldNotMerge"),
        }),
        id: loadingNotificationId,
      });
      setStep("resolve");
    } finally {
      mergeRequestsInFlight.delete(requestKey);
      setIsSubmitting(false);
    }
  };

  useEffect(() => {
    if (
      shouldSkipPickStep &&
      step === "resolve" &&
      leftPersonId &&
      rightPersonId &&
      conflicts.length === 0 &&
      !isSubmitting &&
      !autoMergeRef.current
    ) {
      autoMergeRef.current = true;
      detachPromise(handleMerge());
    }
  }, [
    shouldSkipPickStep,
    step,
    leftPersonId,
    rightPersonId,
    conflicts.length,
    isSubmitting,
    // biome-ignore lint/correctness/useExhaustiveDependencies: React Compiler memoizes this function, which Biome cannot see.
    handleMerge,
  ]);

  const fieldLabel = (field: MergeConflictField | "latLng") => t(`Fields.${field}`);

  const showAvatarPicker =
    hasMergeAvatarChoice(leftContact, rightContact) &&
    avatarsHaveDistinctContents &&
    (!shouldSkipPickStep || conflicts.length > 0);

  return (
    <Stack gap="md">
      {step === "pick" ? (
        <MergeWithPickStep
          cancelLabel={t("Cancel")}
          contactsHasMore={contactsHasMore}
          continueLabel={t("Continue")}
          disableLeftPicker={disableLeftPicker}
          disableRightPicker={disableRightPicker}
          isSubmitting={isSubmitting}
          leftPerson={leftPerson}
          leftSelectablePeople={leftSelectablePeople}
          loadingMoreLabel={t("LoadingMoreLabel")}
          loadMoreErrorLabel={t("LoadMoreError")}
          loadMoreRetryLabel={t("LoadMoreRetry")}
          mergeWithLabel={t("MergeWithLabel")}
          noPeopleFoundLabel={t("NoPeopleFound")}
          onCancel={closeModal}
          onContinue={goToResolve}
          onRightSearch={onSearch ? handleRightSearch : undefined}
          onSelectLeft={(personId) => {
            setLeftPersonId(personId);
            if (personId === rightPersonId) {
              setRightPersonId("");
            }
          }}
          onSelectRight={setRightPersonId}
          rightPerson={rightPerson}
          rightSelectablePeople={rightSelectablePeople}
          searchingLabel={t("SearchingLabel")}
          searchPeopleLabel={t("SearchPeople")}
          selectLeftPersonLabel={t("SelectLeftPerson")}
          selectRightPersonLabel={t("SelectRightPerson")}
        />
      ) : null}

      {step === "resolve" ? (
        <MergeWithResolveStep
          backLabel={t("Back")}
          cancelLabel={t("Cancel")}
          conflictChoices={conflictChoices}
          conflictHint={t("ConflictHint")}
          conflicts={conflicts}
          fieldLabel={fieldLabel}
          isSubmitting={isSubmitting}
          leftContact={leftContact}
          mergeLabel={t("Merge")}
          noConflictsLabel={t("NoConflicts")}
          onBack={shouldSkipPickStep ? undefined : () => setStep("pick")}
          onCancel={closeModal}
          onChangeChoice={setConflictChoices}
          onMerge={() => {
            detachPromise(handleMerge());
          }}
          rightContact={rightContact}
          showAvatarPicker={showAvatarPicker}
          showBackButton={!shouldSkipPickStep}
        />
      ) : null}

      {step === "processing" ? (
        <Center py="xl">
          <Stack align="center" gap="sm">
            <Loader />
            <Text c="dimmed" size="sm">
              {t("Processing")}
            </Text>
          </Stack>
        </Center>
      ) : null}
    </Stack>
  );
}

export function openMergeWithModal({
  contacts,
  contactsHasMore = false,
  leftPersonId,
  rightPersonId,
  disableLeftPicker = true,
  disableRightPicker = false,
  redirectToMergedPerson = true,
  onSearch,
  onSuccess,
  people,
  initialConflictChoices,
}: OpenMergeWithModalParams) {
  const modalId = createModalId("merge-with");

  modals.open({
    children: (
      <MergeWithModal
        contacts={contacts}
        contactsHasMore={contactsHasMore}
        disableLeftPicker={disableLeftPicker}
        disableRightPicker={disableRightPicker}
        initialConflictChoices={initialConflictChoices}
        initialLeftPersonId={leftPersonId}
        initialRightPersonId={rightPersonId}
        modalId={modalId}
        onSearch={onSearch}
        onSuccess={onSuccess}
        people={people}
        redirectToMergedPerson={redirectToMergedPerson}
      />
    ),
    className: "min-h-80",
    modalId,
    size: "lg",
    title: <MergeWithModalTitle />,
    trapFocus: true,
  });
}
