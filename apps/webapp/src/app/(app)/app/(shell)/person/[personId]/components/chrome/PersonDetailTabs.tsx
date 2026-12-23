"use client";

import { detachPromise } from "@bondery/helpers/async";
import { type TabItem, Tabs } from "@bondery/mantine-next";
import type {
  Contact,
  ContactPreview,
  ContactRelationshipWithPeople,
  ContactSelectable,
  GroupWithCount,
  ImportantDate,
  LinkedInDataResponse,
  RelationshipType,
} from "@bondery/schemas";
import type { TranslateFn } from "@bondery/translations";
import { Button, Group, Stack, Text } from "@mantine/core";
import {
  IconBrandLinkedin,
  IconCalendarEvent,
  IconPlus,
  IconTags,
  IconUserCircle,
} from "@tabler/icons-react";
import type { AppRouterInstance } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { KeepInTouchSelect } from "@/app/(app)/app/(shell)/keep-in-touch/components/KeepInTouchSelect";
import {
  computeNextDueDate,
  keepInTouchDueWithoutInteraction,
} from "@/app/(app)/app/(shell)/keep-in-touch/utils/keepInTouchConfig";
import { DatePickerWithPresets } from "@/components/interactions/DatePickerWithPresets";
import { useUserLocale } from "@/components/shell/localeProvider";
import {
  datePickerValueToIsoDateTime,
  isoDateTimeToDatePickerValue,
} from "@/lib/dates/toIsoDateTime";
import { useCommonTranslations } from "@/lib/i18n/generated/hooks";
import { routeGroup } from "@/lib/navigation/route/group";
import { GroupCard } from "../../../../groups/components/GroupCard";
import { openNewActivityModal } from "../../../../interactions/components/openNewActivityModal";
import type { ContactAddressSavePayload } from "../../utils/contactAddressUtils";
import type { PersonTabValue } from "../../utils/personTabConstants";
import { ContactAddressSection } from "../info/ContactAddressSection";
import { ContactImportantDatesSection } from "../info/ContactImportantDatesSection";
import { ContactPreferenceSection } from "../info/ContactPreferenceSection";
import { ContactRelationshipsSection } from "../info/ContactRelationshipsSection";
import { PersonInteractionsSection } from "../interactions/PersonInteractionsSection";
import { LinkedInTab } from "../linkedin/LinkedInTab";
import { PersonTagsInput } from "./PersonTagsInput";

function ignoreGroupCardMenuAction() {
  // no-op: person group chips navigate on click and hide the action menu
}

interface PersonDetailTabsProps {
  activeTab: PersonTabValue;
  contact: Contact;
  contactsHasMore?: boolean;
  currentPersonPreview: ContactPreview;
  enrichLabel: string;
  getInteractionTypeLabel: (type: string) => string;
  handleContactFieldBlur: (field: string, value: string) => void;
  handleSaveAddress: (payload: ContactAddressSavePayload) => Promise<void>;
  handleSaveImportantDates: (datesOverride?: ImportantDate[]) => Promise<void>;
  handleSaveKeepFrequency: (value: string | null) => Promise<void>;
  handleSaveLastInteraction: (date: string | null) => Promise<void>;
  importantDates: ImportantDate[];
  lastInteractionSource: { type: "activity"; activityType: string } | { type: "manual" } | null;
  linkedInData: LinkedInDataResponse;
  onAddRelationship: (relationshipType: RelationshipType, relatedPersonId: string) => Promise<void>;
  onDeleteRelationship: (relationshipId: string) => Promise<void>;
  onEnrich: () => void;
  onImportantDatesChange: (dates: ImportantDate[]) => void;
  onTabChange: (value: string | null) => void;
  onUpdateRelationship: (
    relationshipId: string,
    relationshipType: RelationshipType,
    relatedPersonId: string,
  ) => Promise<void>;
  openAddToGroupsModal: () => void;
  personGroups: GroupWithCount[];
  personId: string;
  relationships: ContactRelationshipWithPeople[];
  relationshipsSaving: boolean;
  router: AppRouterInstance;
  savingField: string | null;
  savingLastInteraction: boolean;
  selectableContacts: ContactSelectable[];
  selectablePeople: ContactPreview[];
  tEditGroupsTitle: string;
  tInteractions: TranslateFn<"InteractionsPage">;
  tTabs: TranslateFn<"PersonTabs">;
}

export function PersonDetailTabs({
  activeTab,
  contact,
  currentPersonPreview,
  enrichLabel,
  getInteractionTypeLabel,
  handleContactFieldBlur,
  handleSaveAddress,
  handleSaveImportantDates,
  handleSaveKeepFrequency,
  handleSaveLastInteraction,
  importantDates,
  lastInteractionSource,
  linkedInData,
  onAddRelationship,
  onDeleteRelationship,
  onEnrich,
  onImportantDatesChange,
  onTabChange,
  openAddToGroupsModal,
  personGroups,
  personId,
  relationships,
  relationshipsSaving,
  router,
  savingField,
  savingLastInteraction,
  selectableContacts,
  contactsHasMore = false,
  selectablePeople,
  tEditGroupsTitle,
  tInteractions,
  tTabs,
  onUpdateRelationship,
}: PersonDetailTabsProps) {
  const tCommon = useCommonTranslations();
  const { timezone } = useUserLocale();
  const items: TabItem[] = [
    {
      content: (
        <Stack gap="lg">
          <Group align="flex-start" gap="md" grow>
            <Stack gap={4}>
              <DatePickerWithPresets
                clearable
                clearButtonProps={{ "aria-label": tCommon("a11y.clearDate") }}
                disabled={savingLastInteraction}
                label={tInteractions("LastInteractionInput")}
                onChange={(val) => {
                  detachPromise(
                    handleSaveLastInteraction(
                      datePickerValueToIsoDateTime(val as Date | string | null, timezone),
                    ),
                  );
                }}
                placeholder={tCommon("dates.never")}
                value={isoDateTimeToDatePickerValue(contact.lastInteraction, timezone)}
              />
              {lastInteractionSource ? (
                <Text c="dimmed" size="xs">
                  {lastInteractionSource.type === "activity"
                    ? tInteractions("LastInteractionViaActivity", {
                        type: getInteractionTypeLabel(lastInteractionSource.activityType),
                      })
                    : tInteractions("LastInteractionManual")}
                </Text>
              ) : null}
            </Stack>
            <KeepInTouchSelect
              dueTodayWithoutInteraction={keepInTouchDueWithoutInteraction(
                contact.lastInteraction,
                contact.keepFrequencyDays,
              )}
              nextDueDate={computeNextDueDate(contact.lastInteraction, contact.keepFrequencyDays)}
              onChange={(val) => handleSaveKeepFrequency(val === "none" ? null : val)}
              value={contact.keepFrequencyDays?.toString() ?? "none"}
            />
          </Group>
          <Stack gap="xs">
            <Text fw={600} size="sm">
              {tTabs("Interactions")}
            </Text>
            <Button
              leftSection={<IconPlus size={16} />}
              onClick={() => {
                openNewActivityModal({
                  contacts: [contact, ...selectableContacts].filter(
                    (item, index, self) =>
                      self.findIndex((other) => other.id === item.id) === index,
                  ),
                  contactsHasMore,
                  initialParticipantIds: [contact.id],
                });
              }}
              size="xs"
              style={{ alignSelf: "flex-start" }}
              variant="light"
            >
              {tInteractions("AddActivity")}
            </Button>
            <PersonInteractionsSection contact={contact} personId={personId} />
          </Stack>
        </Stack>
      ),
      icon: <IconCalendarEvent size={16} />,
      label: tTabs("Interactions"),
      value: "interactions",
    },
    {
      content: (
        <Stack gap="lg">
          <ContactImportantDatesSection
            dates={importantDates}
            onDatesChange={onImportantDatesChange}
            onSave={handleSaveImportantDates}
            personFirstName={contact.firstName}
            savingField={savingField}
          />

          <ContactRelationshipsSection
            contactsHasMore={contactsHasMore}
            currentPerson={currentPersonPreview}
            isSubmitting={relationshipsSaving}
            onAddRelationship={onAddRelationship}
            onDeleteRelationship={onDeleteRelationship}
            onUpdateRelationship={onUpdateRelationship}
            relationships={relationships}
            selectablePeople={selectablePeople}
          />

          <ContactPreferenceSection
            contact={contact}
            handleBlur={handleContactFieldBlur}
            savingField={savingField}
          />

          <ContactAddressSection
            contact={contact}
            isSaving={savingField === "address"}
            onSave={handleSaveAddress}
          />
        </Stack>
      ),
      icon: <IconUserCircle size={16} />,
      label: tTabs("About"),
      value: "about",
    },
    {
      content: (
        <Stack gap="lg">
          <PersonTagsInput personId={personId} />

          <Stack gap="xs">
            <Text fw={500} size="sm">
              {tTabs("Groups")}
            </Text>
            <Group align="flex-start" gap="sm" wrap="wrap">
              {personGroups.map((group) => (
                <GroupCard
                  group={{
                    ...(group as GroupWithCount),
                    contactCount: 1,
                    previewContacts: [currentPersonPreview],
                  }}
                  interactive={true}
                  key={group.id}
                  onAddPeople={ignoreGroupCardMenuAction}
                  onClick={(groupId) => router.push(routeGroup(groupId))}
                  onDelete={ignoreGroupCardMenuAction}
                  onDuplicate={ignoreGroupCardMenuAction}
                  onEdit={ignoreGroupCardMenuAction}
                  shadow="none"
                  showMenu={false}
                  variant="small"
                />
              ))}

              <GroupCard
                actionLabel={tEditGroupsTitle}
                interactive
                onActionClick={openAddToGroupsModal}
                shadow="none"
                variant="action"
              />
            </Group>
          </Stack>
        </Stack>
      ),
      icon: <IconTags size={16} />,
      label: tTabs("Organize"),
      value: "organize",
    },
    {
      content: (
        <LinkedInTab
          education={linkedInData.education}
          enrichLabel={enrichLabel}
          linkedinBio={linkedInData.linkedinBio}
          onEnrich={onEnrich}
          syncedAt={linkedInData.syncedAt}
          workHistory={linkedInData.workHistory}
        />
      ),
      icon: <IconBrandLinkedin size={16} />,
      label: tTabs("LinkedIn"),
      value: "linkedin",
    },
  ];

  return <Tabs items={items} onChange={onTabChange} value={activeTab} />;
}
