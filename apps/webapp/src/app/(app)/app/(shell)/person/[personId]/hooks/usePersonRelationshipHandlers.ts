"use client";

import { getUserFacingError } from "@bondery/helpers/api";
import { errorNotificationTemplate } from "@bondery/mantine-next";
import type { RelationshipType } from "@bondery/schemas";
import type { TranslateFn } from "@bondery/translations";
import { notifications } from "@mantine/notifications";
import { useState } from "react";
import type {
  useCreateContactRelationshipMutation,
  useDeleteContactRelationshipMutation,
  useUpdateContactRelationshipMutation,
} from "@/lib/query/hooks/useContactMutations";

type CreateRelationshipMutation = ReturnType<typeof useCreateContactRelationshipMutation>;
type UpdateRelationshipMutation = ReturnType<typeof useUpdateContactRelationshipMutation>;
type DeleteRelationshipMutation = ReturnType<typeof useDeleteContactRelationshipMutation>;

interface UsePersonRelationshipHandlersOptions {
  createRelationshipMutation: CreateRelationshipMutation;
  deleteRelationshipMutation: DeleteRelationshipMutation;
  tCommon: TranslateFn<"common">;
  tRelationships: TranslateFn<"PersonRelationships">;
  updateRelationshipMutation: UpdateRelationshipMutation;
}

export function usePersonRelationshipHandlers({
  tCommon,
  createRelationshipMutation,
  deleteRelationshipMutation,
  updateRelationshipMutation,
}: UsePersonRelationshipHandlersOptions) {
  const [relationshipsSaving, setRelationshipsSaving] = useState(false);

  const handleAddRelationship = async (
    relationshipType: RelationshipType,
    relatedPersonId: string,
  ): Promise<boolean> => {
    setRelationshipsSaving(true);

    try {
      await createRelationshipMutation.mutateAsync({ relatedPersonId, relationshipType });
      return true;
    } catch (error) {
      notifications.show(
        errorNotificationTemplate({
          description: getUserFacingError(error, tCommon),
          title: tCommon("feedback.couldNotSave"),
        }),
      );
      return false;
    } finally {
      setRelationshipsSaving(false);
    }
  };

  const handleDeleteRelationship = async (relationshipId: string) => {
    setRelationshipsSaving(true);

    try {
      await deleteRelationshipMutation.mutateAsync(relationshipId);
    } catch (error) {
      notifications.show(
        errorNotificationTemplate({
          description: getUserFacingError(error, tCommon),
          title: tCommon("feedback.couldNotSave"),
        }),
      );
    } finally {
      setRelationshipsSaving(false);
    }
  };

  const handleUpdateRelationship = async (
    relationshipId: string,
    relationshipType: RelationshipType,
    relatedPersonId: string,
  ) => {
    setRelationshipsSaving(true);

    try {
      await updateRelationshipMutation.mutateAsync({
        input: {
          relatedPersonId,
          relationshipType,
        },
        relationshipId,
      });
    } catch (error) {
      notifications.show(
        errorNotificationTemplate({
          description: getUserFacingError(error, tCommon),
          title: tCommon("feedback.couldNotSave"),
        }),
      );
    } finally {
      setRelationshipsSaving(false);
    }
  };

  return {
    handleAddRelationship,
    handleDeleteRelationship,
    handleUpdateRelationship,
    relationshipsSaving,
  };
}
