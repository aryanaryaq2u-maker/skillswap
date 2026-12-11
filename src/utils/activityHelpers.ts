import type { ActivityNotification, ChatMessage, Conversation } from '../types/skillswap';

export function sanitizePhotoUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('data:image/')) {
    // Allow base64 encoded raster data URIs up to ~200KB
    if (
      /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(trimmed) &&
      trimmed.length <= 280_000
    ) {
      return trimmed;
    }
    return '';
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

export function markConversationMessagesRead(
  messages: ChatMessage[],
  conversationId: string,
  userId: string
): { messages: ChatMessage[]; markedCount: number } {
  if (!userId || !conversationId) {
    return { messages, markedCount: 0 };
  }
  let markedCount = 0;
  const nextMessages = messages.map((msg) => {
    if (
      msg.conversationId === conversationId &&
      msg.senderId !== userId &&
      !msg.readBy.includes(userId)
    ) {
      markedCount += 1;
      return {
        ...msg,
        readBy: [...msg.readBy, userId],
      };
    }
    return msg;
  });
  return { messages: nextMessages, markedCount };
}

export function countUnreadForUser(
  messages: ChatMessage[],
  conversations: Conversation[],
  userId: string
): number {
  if (!userId) return 0;
  const participantConvIds = new Set(
    conversations.filter((c) => c.participantIds.includes(userId)).map((c) => c.id)
  );
  return messages.filter(
    (m) =>
      participantConvIds.has(m.conversationId) &&
      m.senderId !== userId &&
      !m.readBy.includes(userId)
  ).length;
}

export function countUnreadForConversation(
  messages: ChatMessage[],
  conversationId: string,
  userId: string
): number {
  if (!userId || !conversationId) return 0;
  return messages.filter(
    (m) =>
      m.conversationId === conversationId &&
      m.senderId !== userId &&
      !m.readBy.includes(userId)
  ).length;
}

export function upsertById<T extends { id: string }>(list: T[], item: T, prepend = true): T[] {
  const idx = list.findIndex((existing) => existing.id === item.id);
  if (idx >= 0) {
    return list.map((existing, i) => (i === idx ? item : existing));
  }
  return prepend ? [item, ...list] : [...list, item];
}

export function markMatchingNotificationsRead(
  notifications: ActivityNotification[],
  userId: string,
  opts: { notificationId?: string; conversationId?: string }
): ActivityNotification[] {
  return notifications.map((n) => {
    if (n.userId !== userId || n.read) return n;
    if (opts.notificationId && n.id === opts.notificationId) {
      return { ...n, read: true };
    }
    if (opts.conversationId && n.type === 'message' && n.entityId === opts.conversationId) {
      return { ...n, read: true };
    }
    if (!opts.notificationId && !opts.conversationId) {
      return { ...n, read: true };
    }
    return n;
  });
}
