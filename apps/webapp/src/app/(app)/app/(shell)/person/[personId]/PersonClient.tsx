// biome-ignore-all lint/nursery/useReactCompiler: intentional ref sync and controlled local state for React Compiler
"use client";

import { formatContactName } from "@bondery/helpers/contact";
import { WEBAPP_ROUTES } from "@bondery/helpers/globals/paths";
import { Center, Loader, Paper, Stack } from "@mantine/core";
import { IconUser, IconUserCircle } from "@tabler/icons-react";
import { useRouter } from "next/navigation";
import { useRef } from "react";
import { useBatchEnrichFromLinkedIn } from "@/components/extension/useBatchEnrichFromLinkedIn";
import { PageHeader } from "@/components/shell/PageHeader";
import { PageWrapper } from "@/components/shell/PageWrapper";
import { useProvideCommandContext } from "@/lib/commands";
import { usePatchDocumentTitle } from "@/lib/documentTitle";
import {
  useAddPeopleToGroupSelectionModalTranslations,
  useCommonTranslations,
  useContactActionMenuTranslations,
  useContactAddressTranslations,
  useContactImportantDatesTranslations,
  useContactInfoTranslations,
  useEnrichFromLinkedInTranslations,
  useInteractionsPageTranslations,
  usePersonRelationshipsTranslations,
  usePersonTabsTranslations,
  useSingleContactPageTranslations,
  useValidationTranslations,
} from "@/lib/i18n/generated/hooks";
import { useInteractionTypeLabel } from "@/lib/i18n/useInteractionTypeLabel";
import { useSlashCommands } from "@/lib/i18n/useSlashCommands";
import { routeAssert } from "@/lib/navigation/route/assert";
import {
  useCreateContactRelationshipMutation,
  useDeleteContactRelationshipMutation,
  usePutContactImportantDatesMutation,
  useUpdateContactMutation,
  useUpdateContactRelationshipMutation,
} from "@/lib/query/hooks/useContactMutations";
import {
  useContactGroupsQuery,
  useContactImportantDatesQuery,
  useContactInteractionsQuery,
  useContactLinkedInDataQuery,
  useContactQuery,
  useContactRelationshipsQuery,
  useContactsSelectableListQuery,
} from "@/lib/query/hooks/useContacts";
import { useContactMergeRecommendation } from "@/lib/query/hooks/useMergeRecommendations";
import { PERSON_SELECTABLE_CONTACTS } from "@/lib/query/personPageQueryParams";
import { PersonDetailTabs } from "./components/chrome/PersonDetailTabs";
import { ContactIdentitySection } from "./components/info/ContactIdentitySection";
import { RecommendationsSection } from "./components/linkedin/RecommendationsSection";
import { ContactNotesSection } from "./components/notes/ContactNotesSection";
import { createMentionSuggestion } from "./editor/mentionSuggestion";
import { createSlashCommandSuggestion } from "./editor/slashCommandSuggestion";
import { usePersonContactFormState } from "./hooks/usePersonContactFormState";
import { usePersonContactHandlers } from "./hooks/usePersonContactHandlers";
import { usePersonItemActions } from "./hooks/usePersonItemActions";
import { usePersonModalActions } from "./hooks/usePersonModalActions";
import { usePersonNotesEditor } from "./hooks/usePersonNotesEditor";
import { usePersonTabNavigation } from "./hooks/usePersonTabNavigation";

interface PersonClientProps {
  initialTab?: string;
  /** When true, renders the page as the "Myself" profile view: no back button, custom header, hides delete/merge actions. */
  myselfMode?: boolean;
  personId: string;
}

export function PersonClient({ personId, initialTab, myselfMode = false }: PersonClientProps) {
  const router = useRouter();
  const tCommon = useCommonTranslations();
  const tActions = useContactActionMenuTranslations();
  const tEnrich = useEnrichFromLinkedInTranslations();
  const tImportantDates = useContactImportantDatesTranslations();
  const tPersonPage = useSingleContactPageTranslations();
  const tVal = useValidationTranslations();
  const tAddress = useContactAddressTranslations();
  const tTabs = usePersonTabsTranslations();
  const tInteractions = useInteractionsPageTranslations();
  const tContactInfo = useContactInfoTranslations();
  const tEditGroups = useAddPeopleToGroupSelectionModalTranslations();
  const tRelationships = usePersonRelationshipsTranslations();
  const getInteractionTypeLabel = useInteractionTypeLabel();
  const slashCommands = useSlashCommands();
  const slashCommandSuggestion = createSlashCommandSuggestion(slashCommands);
  const { startForPerson } = useBatchEnrichFromLinkedIn();

  const updateContactMutation = useUpdateContactMutation(personId);
  const createRelationshipMutation = useCreateContactRelationshipMutation(personId);
  const updateRelationshipMutation = useUpdateContactRelationshipMutation(personId);
  const deleteRelationshipMutation = useDeleteContactRelationshipMutation(personId);
  const putImportantDatesMutation = usePutContactImportantDatesMutation(personId);

  const { data: fetchedContact } = useContactQuery(personId);
  const { data: linkedInData } = useContactLinkedInDataQuery(personId);
  const { data: relationships = [] } = useContactRelationshipsQuery(personId);
  const { data: fetchedImportantDates } = useContactImportantDatesQuery(personId);
  const { data: personGroups = [] } = useContactGroupsQuery(personId);
  const { data: personActivities = [] } = useContactInteractionsQuery(personId);
  const { data: mergeRecommendation = null } = useContactMergeRecommendation(personId);
  const { data: selectableContactsData } = useContactsSelectableListQuery(
    PERSON_SELECTABLE_CONTACTS,
  );

  const selectableContacts = (selectableContactsData?.contacts ?? []).filter(
    (candidate) => candidate.id !== personId,
  );

  const { activeTab, handleTabChange } = usePersonTabNavigation(initialTab);

  const {
    contact,
    currentPersonPreview,
    emails,
    importantDates,
    lastInteractionSource,
    phones,
    resolvedContact,
    selectablePeople,
    setContact,
    setEditedValues,
    setEmails,
    setImportantDates,
    setPhones,
    signalPrefix,
    whatsappPrefix,
  } = usePersonContactFormState({
    fetchedContact,
    fetchedImportantDates,
    personActivities,
    personId,
    selectableContacts,
  });

  usePatchDocumentTitle(resolvedContact ? formatContactName(resolvedContact) : undefined);

  const mentionSeedRef = useRef(selectableContacts);
  mentionSeedRef.current = selectableContacts;
  const mentionHasMoreRef = useRef(false);
  mentionHasMoreRef.current = selectableContactsData?.pagination.hasMore ?? false;
  const mentionCurrentPersonRef = useRef(resolvedContact);
  mentionCurrentPersonRef.current = resolvedContact;
  const mentionSuggestion = createMentionSuggestion({
    getContactsHasMore: () => mentionHasMoreRef.current,
    getCurrentPerson: () => mentionCurrentPersonRef.current,
    getSeed: () => mentionSeedRef.current,
  });

  const {
    handleAddRelationship,
    handleContactFieldBlur,
    handleDeleteRelationship,
    handleSaveAddress,
    handleSaveContactInfo,
    handleSaveImportantDates,
    handleSaveKeepFrequency,
    handleSaveLastInteraction,
    handleSocialSave,
    handleUpdateRelationship,
    relationshipsSaving,
    savingField,
    savingLastInteraction,
  } = usePersonContactHandlers({
    contact,
    createRelationshipMutation,
    deleteRelationshipMutation,
    emails,
    importantDates,
    personId,
    phones,
    putImportantDatesMutation,
    setContact,
    setEditedValues,
    signalPrefix,
    tAddress,
    tCommon,
    tContactInfo,
    tImportantDates,
    tInteractions,
    tPersonPage,
    tRelationships,
    tVal,
    updateContactMutation,
    updateRelationshipMutation,
    whatsappPrefix,
  });

  const { editor } = usePersonNotesEditor({
    contact,
    mentionSuggestion,
    onSaveNotes: handleSocialSave,
    slashCommandSuggestion,
    tPersonPage,
  });

  const {
    openAddToGroupsModal,
    openDeleteModal,
    openMergeWithModalForCurrentPerson,
    openShareModal,
  } = usePersonModalActions({
    contact,
    contactsHasMore: selectableContactsData?.pagination.hasMore ?? false,
    personId,
    resolvedContact,
    selectableContacts,
  });

  const itemActions = usePersonItemActions({
    contact,
    myselfMode,
    onDelete: openDeleteModal,
    onEditGroups: openAddToGroupsModal,
    onMergeWith: openMergeWithModalForCurrentPerson,
    onShare: openShareModal,
  });

  useProvideCommandContext({
    logInteraction: {
      contacts: contact
        ? [contact, ...selectableContacts].filter(
            (item, index, self) => self.findIndex((other) => other.id === item.id) === index,
          )
        : selectableContacts,
      contactsHasMore: selectableContactsData?.pagination.hasMore ?? false,
      initialParticipantIds: myselfMode ? undefined : [personId],
    },
  });

  const nameRef = useRef<HTMLDivElement>(null);

  if (!contact || !linkedInData) {
    return (
      <PageWrapper>
        <Center py="xl">
          <Loader />
        </Center>
      </PageWrapper>
    );
  }

  return (
    <PageWrapper>
      <Stack gap="xl">
        <PageHeader
          backOnClick={
            myselfMode
              ? undefined
              : () => {
                  if (typeof window !== "undefined" && window.history.length > 1) {
                    router.back();
                    return;
                  }
                  router.push(routeAssert(WEBAPP_ROUTES.PEOPLE));
                }
          }
          helpDoc={myselfMode ? "concepts.myself" : undefined}
          helpLabel={myselfMode ? tPersonPage("MyselfPageDescription") : undefined}
          icon={myselfMode ? IconUserCircle : IconUser}
          itemActions={{
            actions: itemActions,
            menuLabel: tActions("ActionsButton"),
            title: formatContactName(contact),
          }}
          scrollTitle={
            myselfMode ? undefined : { label: formatContactName(contact), watch: nameRef }
          }
          title={myselfMode ? tPersonPage("MyselfPageTitle") : tPersonPage("DetailsPageTitle")}
        />

        <RecommendationsSection
          linkedinHandle={contact.linkedin ?? null}
          mergeRecommendation={mergeRecommendation}
          personId={personId}
          showEnrichCard={Boolean(contact.linkedin) && !linkedInData.syncedAt}
        />

        <Paper p={{ base: "md", sm: "xl" }} radius="md" shadow="sm" withBorder>
          <Stack gap="lg">
            <ContactIdentitySection
              contact={contact}
              emails={emails}
              nameRef={nameRef}
              onEmailsChange={setEmails}
              onPhonesChange={setPhones}
              onSaveContactInfo={handleSaveContactInfo}
              personId={personId}
              phones={phones}
              savingField={savingField}
            />

            <ContactNotesSection
              editor={editor}
              notesUpdatedAt={contact.notesUpdatedAt}
              savingField={savingField}
            />

            <PersonDetailTabs
              activeTab={activeTab}
              contact={contact}
              contactsHasMore={selectableContactsData?.pagination.hasMore ?? false}
              currentPersonPreview={currentPersonPreview}
              enrichLabel={tEnrich("MenuLabel")}
              getInteractionTypeLabel={getInteractionTypeLabel}
              handleContactFieldBlur={handleContactFieldBlur}
              handleSaveAddress={handleSaveAddress}
              handleSaveImportantDates={handleSaveImportantDates}
              handleSaveKeepFrequency={handleSaveKeepFrequency}
              handleSaveLastInteraction={handleSaveLastInteraction}
              importantDates={importantDates}
              lastInteractionSource={lastInteractionSource}
              linkedInData={linkedInData}
              onAddRelationship={handleAddRelationship}
              onDeleteRelationship={handleDeleteRelationship}
              onEnrich={() => startForPerson(personId, contact.linkedin)}
              onImportantDatesChange={setImportantDates}
              onTabChange={handleTabChange}
              onUpdateRelationship={handleUpdateRelationship}
              openAddToGroupsModal={openAddToGroupsModal}
              personGroups={personGroups}
              personId={personId}
              relationships={relationships}
              relationshipsSaving={relationshipsSaving}
              router={router}
              savingField={savingField}
              savingLastInteraction={savingLastInteraction}
              selectablePeople={selectablePeople}
              tEditGroupsTitle={tEditGroups("Title")}
              tInteractions={tInteractions}
              tTabs={tTabs}
            />
          </Stack>
        </Paper>
      </Stack>
    </PageWrapper>
  );
}
