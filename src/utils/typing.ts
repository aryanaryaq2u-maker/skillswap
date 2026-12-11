export type TypingExpiryMap = Record<string, Record<string, number>>;

export const TYPING_TTL_MS = 4500;

export function setTypingUser(
  map: TypingExpiryMap,
  conversationId: string,
  userId: string,
  isTyping: boolean,
  nowMs = Date.now()
): TypingExpiryMap {
  if (!conversationId || !userId) return map;
  const existingConv = map[conversationId] ?? {};

  if (!isTyping) {
    if (!(userId in existingConv)) return map;
    const nextConv = { ...existingConv };
    delete nextConv[userId];
    const nextMap = { ...map };
    if (Object.keys(nextConv).length === 0) {
      delete nextMap[conversationId];
    } else {
      nextMap[conversationId] = nextConv;
    }
    return nextMap;
  }

  return {
    ...map,
    [conversationId]: {
      ...existingConv,
      [userId]: nowMs + TYPING_TTL_MS,
    },
  };
}

export function pruneExpiredTyping(
  map: TypingExpiryMap,
  nowMs = Date.now()
): TypingExpiryMap {
  let changed = false;
  const nextMap: TypingExpiryMap = {};

  for (const [convId, users] of Object.entries(map)) {
    const activeUsers: Record<string, number> = {};
    for (const [uid, expiresAt] of Object.entries(users)) {
      if (expiresAt > nowMs) {
        activeUsers[uid] = expiresAt;
      } else {
        changed = true;
      }
    }
    if (Object.keys(activeUsers).length > 0) {
      nextMap[convId] = activeUsers;
    } else if (Object.keys(users).length > 0) {
      changed = true;
    }
  }

  return changed ? nextMap : map;
}

export function isPartnerTypingInConversation(
  map: TypingExpiryMap,
  conversationId: string,
  partnerId?: string,
  nowMs = Date.now()
): boolean {
  if (!conversationId || !partnerId) return false;
  const convUsers = map[conversationId];
  if (!convUsers) return false;
  const expiresAt = convUsers[partnerId];
  return typeof expiresAt === 'number' && expiresAt > nowMs;
}
