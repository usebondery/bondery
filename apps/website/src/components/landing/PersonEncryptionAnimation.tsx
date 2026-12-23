"use client";

import { Avatar } from "@mantine/core";
import { IconCalendarEvent, IconMessageCircle, IconPhone } from "@tabler/icons-react";
import { motion } from "motion/react";
import { useWebsiteLandingVisualsTranslations } from "@/lib/i18n/generated/hooks";

/** Sample contact for the encryption demo. Name and phone are fixture data. */
const DEMO_NAME = "Sarah Jenkins";
const DEMO_PHONE = "+1 (555) 123-4567";

export function PersonEncryptionAnimation() {
  const t = useWebsiteLandingVisualsTranslations("Encryption");

  return (
    <div
      className="border-line bg-surface-demo relative mx-auto w-full max-w-125 overflow-hidden rounded-2xl border p-8 shadow-xl"
      style={{
        alignItems: "center",
        aspectRatio: "4/3",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
      }}
    >
      <div className="from-canvas to-canvas-strong absolute inset-0 -z-10 bg-linear-to-br" />

      <div className="border-subtle-line bg-surface relative z-10 w-full max-w-xs rounded-xl border p-3 shadow-sm sm:p-4">
        <div className="border-subtle-line flex flex-col items-center gap-3 border-b pb-4">
          <motion.div animate={{ scale: 1 }} transition={{ duration: 0.4 }}>
            <Avatar
              bd="4px solid light-dark(var(--mantine-color-white), var(--mantine-color-dark-6))"
              radius={120}
              size={104}
              src="/images/persons/person_birthday.jpg"
              style={{ boxShadow: "var(--mantine-shadow-md)" }}
            />
          </motion.div>
          <div className="text-center">
            <p className="m-0 text-base font-semibold sm:text-lg">{DEMO_NAME}</p>
            <p className="text-dimmed m-0 mt-1 text-sm">{DEMO_PHONE}</p>
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-3">
          <div className="flex items-center gap-2 text-sm">
            <IconCalendarEvent color="var(--mantine-color-dimmed)" size={18} stroke={1.5} />
            <span>{t("Birthday")}</span>
          </div>
          <div className="flex items-center gap-2 text-sm">
            <IconPhone color="var(--mantine-color-dimmed)" size={18} stroke={1.5} />
            <span>{DEMO_PHONE}</span>
          </div>
          <div className="flex items-start gap-2 text-sm">
            <IconMessageCircle color="var(--mantine-color-dimmed)" size={18} stroke={1.5} />
            <span className="text-dimmed">{t("Note")}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
