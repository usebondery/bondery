import type { Metadata } from "next";
import { LoadingSwitcher } from "./_components/LoadingSwitcher";

export const metadata: Metadata = {
  robots: { follow: false, index: false },
};

export default function LoadingPage() {
  return <LoadingSwitcher />;
}
