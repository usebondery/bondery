import { notFound } from "next/navigation";

/** Any address below `/app` that no page has. It opens `not-found.tsx` inside the app shell. */
export default function UnknownAppPage() {
  notFound();
}
