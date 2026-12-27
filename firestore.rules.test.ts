/**
 * Security Rule Contract Checklist for IDEAS WORLD ("Dirty Dozen" Verification).
 * Run with @firebase/rules-unit-testing against the Firebase Firestore Emulator.
 */

export const DIRTY_DOZEN_CASES = [
  { id: 1, name: 'Shadow admin role on profile create', path: 'profiles/u1', payload: { role: 'admin' }, expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Ghost field injection on idea create', path: 'ideas/i1', payload: { isVerified: true }, expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Cross-user spoofed authorId', path: 'ideas/i2', payload: { authorId: 'victim_uid' }, expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Unverified admin email spoof', path: 'reports', payload: { email: 'pm226903@gmail.com', email_verified: false }, expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'PII cross-user read on usersPrivate', path: 'usersPrivate/other_uid', payload: {}, expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'Poisoned 1500-char document ID', path: 'ideas/' + 'a'.repeat(1500), payload: {}, expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Unbounded tags array (> 6)', path: 'ideas/i3', payload: { tags: Array(20).fill('x') }, expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'Likes counter tampering (+99999)', path: 'ideas/i1', payload: { likesCount: 99999 }, expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Terminal state edit after status=removed', path: 'ideas/removed_1', payload: { title: 'Edited' }, expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'Client-forged chat timestamp', path: 'communityChat/m1', payload: { createdAt: '2020-01-01T00:00:00Z' }, expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Third-party conversation eavesdrop', path: 'conversations/u1_u2/messages/m1', payload: {}, expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Non-admin report list scrape', path: 'reports', payload: {}, expected: 'PERMISSION_DENIED' },
] as const;
