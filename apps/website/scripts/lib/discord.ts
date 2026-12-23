import type { PostMeta } from "@/app/blog/_lib/types";
import { getCategoryConfig } from "@/lib/blog/categories";

/** Discord embed color — Bondery brand primary (#a34bcb as decimal). */
const BRAND_COLOR = 0xa3_4b_cb;

const OG_IMAGE_TAG_RE = /<meta\b[^>]*\bproperty=["']og:image["'][^>]*>/iu;
const CONTENT_ATTRIBUTE_RE = /\bcontent=(?:"(?<double>[^"]*)"|'(?<single>[^']*)')/iu;
const AMP_ENTITY_RE = /&amp;/gu;

interface DiscordEmbed {
  color: number;
  description: string;
  image?: { url: string };
  title: string;
}

/**
 * The preview image URL a published page names in its `og:image` tag.
 *
 * The URL carries a content hash (`.../opengraph-image-1larz8?4cc1...`), so the script cannot
 * build it from the post slug. The page is the one source that always has the current URL.
 */
async function readOgImageUrl(pageUrl: string): Promise<string> {
  const response = await fetch(pageUrl);
  if (!response.ok) {
    throw new Error(`Cannot read the og:image of ${pageUrl}: HTTP ${response.status}`);
  }
  const tag = (await response.text()).match(OG_IMAGE_TAG_RE)?.[0];
  const groups = tag?.match(CONTENT_ATTRIBUTE_RE)?.groups;
  const content = groups?.["double"] ?? groups?.["single"];
  if (!content) {
    throw new Error(`${pageUrl} has no og:image tag with a content value`);
  }
  return new URL(content.replace(AMP_ENTITY_RE, "&"), pageUrl).href;
}

async function buildEmbed(post: PostMeta, postUrl: string, dryRun: boolean): Promise<DiscordEmbed> {
  let imageUrl: string | undefined;
  try {
    imageUrl = await readOgImageUrl(postUrl);
  } catch (error) {
    // A dry run may run before the post is live. A real run must not post a card with no image.
    if (!dryRun) {
      throw error;
    }
    console.log(`[Discord] Dry run: no og:image yet (${String(error)}).`);
  }
  return {
    color: BRAND_COLOR,
    description: post.description,
    ...(imageUrl ? { image: { url: imageUrl } } : {}),
    title: post.title,
  };
}

/**
 * Posts a rich embed to a Discord channel via webhook.
 *
 * @param post - The PostMeta object for the blog post to announce.
 * @param postUrl - The canonical URL of the published blog post.
 * @param webhookUrl - The Discord webhook URL (from BONDERY_OPS_DISCORD_WEBHOOK_URL secret).
 * @param dryRun - When true, logs the payload to stdout without sending.
 *
 */
export async function postDiscordAnnouncement(
  post: PostMeta,
  postUrl: string,
  webhookUrl: string,
  readingTime: number,
  dryRun = false,
): Promise<void> {
  const categoryConfig = getCategoryConfig(post.category);
  const emoji = categoryConfig?.emoji ?? "📝";
  const embed = await buildEmbed(post, postUrl, dryRun);

  const payload = {
    // applied_tags pins the thread under the matching forum tag.
    applied_tags: categoryConfig?.discordTagId ? [categoryConfig.discordTagId] : [],
    content: `${emoji} [${post.title}](${postUrl}) (${readingTime} min read)`,
    embeds: [embed],
    // thread_name is required when the webhook targets a Discord forum channel.
    thread_name: post.title,
  };

  if (dryRun) {
    console.log("[Discord] Dry run — would send:");
    console.log(JSON.stringify(payload, null, 2));
    return;
  }

  const response = await fetch(webhookUrl, {
    body: JSON.stringify(payload),
    headers: { "Content-Type": "application/json" },
    method: "POST",
  });

  if (!response.ok) {
    const body = await response.text().catch(() => "(no body)");
    throw new Error(`Discord webhook failed: ${response.status} ${response.statusText}\n${body}`);
  }

  console.log("[Discord] ✅ Announcement posted successfully.");
}
