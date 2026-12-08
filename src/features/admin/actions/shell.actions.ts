"use server";

import { requireAccess } from "@/features/auth/services/merchant-session.service";
import { getLiveFeed, type FeedItem } from "../services/live-feed.service";
import { getNotifications, searchEverything, type NotificationItem, type SearchHit } from "../services/shell.service";

export async function fetchNotifications(): Promise<NotificationItem[]> {
  const access = await requireAccess();
  return getNotifications(access.merchant.id, access.can);
}

export async function searchAction(text: string): Promise<SearchHit[]> {
  const access = await requireAccess();
  return searchEverything(access.merchant.id, text, access.can);
}

export async function fetchLiveFeed(): Promise<FeedItem[]> {
  const access = await requireAccess();
  return getLiveFeed(access.merchant.id, access.can);
}
