import type {
  ColorSchemePreference,
  DateFormatPreference,
  TimeFormatPreference,
} from "#entities/settings/types.js";
import type { SupportedLocale } from "#locale/supported-locale/types.js";

export interface UserSessionData {
  avatarUrl: string | null;
  colorScheme: ColorSchemePreference;
  dateFormat: DateFormatPreference;
  displayName: string;
  isPlatformAdmin: boolean;
  language: SupportedLocale;
  onboardingCompletedAt: string | null;
  timeFormat: TimeFormatPreference;
  timezone: string;
}

export interface UserSessionResponse {
  data: UserSessionData;
  success: true;
}
