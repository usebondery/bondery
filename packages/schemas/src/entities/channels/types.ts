import type { ChannelType, PhoneType } from "#primitives/channel/types.js";

export type ContactType = ChannelType;

export interface PhoneEntry {
  id: string;
  preferred: boolean;
  prefix: string;
  type: PhoneType;
  value: string;
}

export interface EmailEntry {
  id: string;
  preferred: boolean;
  type: ChannelType;
  value: string;
}

export interface PhoneEntryInput {
  id: string;
  preferred: boolean;
  prefix: string;
  type: PhoneType;
  value: string;
}

export interface EmailEntryInput {
  id: string;
  preferred: boolean;
  type: ChannelType;
  value: string;
}

export interface ShareContactEmailInput {
  message?: string;
  recipients: string[];
}
