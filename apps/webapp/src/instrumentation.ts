export async function register() {
  if (process.env["NEXT_RUNTIME"] !== "nodejs") {
    return;
  }

  const { startWebapp } = await import("@/lib/platform/validateWebappStartup.node");
  await startWebapp();
}
