import { getContactAddressTypeEmoji, getContactChannelTypeEmoji } from "@bondery/helpers";
import type { ContactAddressType, ContactType, PhoneType } from "@bondery/schemas";
import { IconStarFilled } from "@tabler/icons-react-native";
import { View } from "react-native";
import {
  useContactAddressTranslations,
  useContactInfoTranslations,
} from "@/lib/i18n/generated/hooks";
import { Text } from "../../../components/ui/Text";
import { useMobileThemeColors } from "../../../theme/useMobileThemeColors";
import { contactDetailStyles } from "./contactDetailStyles";

interface ContactChannelBadgesProps {
  isPreferred?: boolean;
  type: ContactType | PhoneType | ContactAddressType;
  typeNamespace?: "ContactInfo" | "ContactAddress";
}

export function ContactChannelBadges({
  type,
  typeNamespace = "ContactInfo",
  isPreferred = false,
}: ContactChannelBadgesProps) {
  const tContactAddress = useContactAddressTranslations();
  const tContactInfo = useContactInfoTranslations();
  const colors = useMobileThemeColors();

  const resolveTypeLabel = () => {
    if (type === "mobile") {
      return tContactInfo("TypeMobile");
    }
    if (type === "work") {
      if (typeNamespace === "ContactAddress") {
        return tContactAddress("TypeWork");
      }
      return tContactInfo("TypeWork");
    }
    if (type === "other") {
      return tContactAddress("TypeOther");
    }
    if (typeNamespace === "ContactAddress") {
      return tContactAddress("TypeHome");
    }
    return tContactInfo("TypeHome");
  };
  const typeLabel = resolveTypeLabel();

  const typeEmoji =
    typeNamespace === "ContactAddress"
      ? getContactAddressTypeEmoji(type as ContactAddressType)
      : getContactChannelTypeEmoji(type as ContactType | PhoneType);

  return (
    <View style={contactDetailStyles.badgeRow}>
      {isPreferred ? (
        <View
          style={[
            contactDetailStyles.badge,
            contactDetailStyles.preferredBadge,
            { backgroundColor: colors.selectionBackground },
          ]}
        >
          <IconStarFilled fill={colors.primary} size={12} stroke={colors.primary} />
          <Text c="brand" className="text-2xs" fw={600} size={null}>
            {tContactInfo("Preferred")}
          </Text>
        </View>
      ) : null}
      <View style={[contactDetailStyles.badge, { backgroundColor: colors.border }]}>
        <Text style={contactDetailStyles.typeEmoji}>{typeEmoji}</Text>
        <Text c="secondary" className="text-2xs" fw={600} size={null}>
          {typeLabel}
        </Text>
      </View>
    </View>
  );
}
