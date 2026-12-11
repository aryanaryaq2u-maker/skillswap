import test from 'node:test';
import assert from 'node:assert/strict';
import type { ActivityNotification, ChatMessage, Conversation } from '../types/skillswap';
import {
  countUnreadForConversation,
  countUnreadForUser,
  markConversationMessagesRead,
  markMatchingNotificationsRead,
  sanitizePhotoUrl,
  upsertById,
} from './activityHelpers';

test('sanitizePhotoUrl allows https and valid image data URIs while blocking unsafe schemes', () => {
  assert.equal(sanitizePhotoUrl('https://example.com/avatar.png'), 'https://example.com/avatar.png');
  assert.equal(
    sanitizePhotoUrl('data:image/jpeg;base64,/9j/4AAQSkZJRg=='),
    'data:image/jpeg;base64,/9j/4AAQSkZJRg=='
  );
  assert.equal(sanitizePhotoUrl('javascript:alert(1)'), '');
  assert.equal(sanitizePhotoUrl('data:text/html;base64,PHNjcmlwdD4='), '');
});

test('markConversationMessagesRead marks incoming messages read and drops unread count to 0', () => {
  const conversations: Conversation[] = [
    {
      id: 'c1',
      tradeId: 't1',
      participantIds: ['u1', 'u2'],
      lastMessage: 'Hi!',
      lastMessageAt: '2026-01-01T10:00:00Z',
    },
    {
      id: 'c2',
      tradeId: 't2',
      participantIds: ['u1', 'u3'],
      lastMessage: 'Hello',
      lastMessageAt: '2026-01-01T09:00:00Z',
    },
  ];

  const messages: ChatMessage[] = [
    {
      id: 'm1',
      conversationId: 'c1',
      senderId: 'u2',
      text: 'Incoming 1',
      messageType: 'text',
      readBy: ['u2'],
      createdAt: '2026-01-01T10:00:00Z',
    },
    {
      id: 'm2',
      conversationId: 'c2',
      senderId: 'u3',
      text: 'Other thread',
      messageType: 'text',
      readBy: ['u3'],
      createdAt: '2026-01-01T09:00:00Z',
    },
  ];

  assert.equal(countUnreadForUser(messages, conversations, 'u1'), 2);
  assert.equal(countUnreadForConversation(messages, 'c1', 'u1'), 1);

  const res = markConversationMessagesRead(messages, 'c1', 'u1');
  assert.equal(res.markedCount, 1);
  assert.equal(countUnreadForConversation(res.messages, 'c1', 'u1'), 0);
  assert.equal(countUnreadForUser(res.messages, conversations, 'u1'), 1);
  assert.deepEqual(res.messages[0].readBy, ['u2', 'u1']);
});

test('upsertById updates existing items without creating duplicates', () => {
  const initial = [
    { id: 't1', status: 'pending' },
    { id: 't2', status: 'accepted' },
  ];
  const updated = upsertById(initial, { id: 't1', status: 'accepted' });
  assert.equal(updated.length, 2);
  assert.equal(updated[0].status, 'accepted');

  const added = upsertById(updated, { id: 't3', status: 'pending' });
  assert.equal(added.length, 3);
  assert.equal(added[0].id, 't3');
});

test('markMatchingNotificationsRead clears conversation message notifications or all', () => {
  const notifs: ActivityNotification[] = [
    {
      id: 'n1',
      userId: 'u1',
      type: 'message',
      title: 'New message',
      body: 'Hey',
      entityId: 'c1',
      read: false,
      createdAt: '2026-01-01T10:00:00Z',
    },
    {
      id: 'n2',
      userId: 'u1',
      type: 'trade_accepted',
      title: 'Trade accepted',
      body: 'Ready',
      entityId: 't1',
      read: false,
      createdAt: '2026-01-01T10:01:00Z',
    },
  ];

  const afterConv = markMatchingNotificationsRead(notifs, 'u1', { conversationId: 'c1' });
  assert.equal(afterConv[0].read, true);
  assert.equal(afterConv[1].read, false);

  const afterAll = markMatchingNotificationsRead(afterConv, 'u1', {});
  assert.equal(afterAll[1].read, true);
});
