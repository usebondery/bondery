import { prisma } from "@bondery/db";

/**
 * Find a user's email by their ID.
 * Returns null when the user does not exist.
 */
export async function findUserEmailById(userId: string): Promise<string | null> {
  const user = await prisma.user.findUnique({
    select: { email: true },
    where: { id: userId },
  });

  return user?.email ?? null;
}
