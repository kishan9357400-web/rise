/**
 * Security Rule Verification Harness for Rise Firestore Rules.
 * Maps each of the 12 Dirty Dozen adversarial payloads in security_spec.md
 * to expected PERMISSION_DENIED outcomes under DRAFT_firestore.rules / firestore.rules.
 */
export const DIRTY_DOZEN_CASES = [
  { name: 'Identity Spoofing on Post', path: '/posts/p_evil', operation: 'create', expected: 'PERMISSION_DENIED' },
  { name: 'Shadow Field Injection on Profile', path: '/users/attacker', operation: 'create', expected: 'PERMISSION_DENIED' },
  { name: 'Self-Verification Escalation', path: '/users/attacker', operation: 'update', expected: 'PERMISSION_DENIED' },
  { name: 'PII Blanket Scrape', path: '/users/victim/private/info', operation: 'get', expected: 'PERMISSION_DENIED' },
  { name: 'Unverified Email Write', path: '/posts/p_unverified', operation: 'create', expected: 'PERMISSION_DENIED' },
  { name: 'ID Poisoning', path: '/posts/invalid..id', operation: 'create', expected: 'PERMISSION_DENIED' },
  { name: 'Timestamp Forgery', path: '/posts/p_backdated', operation: 'create', expected: 'PERMISSION_DENIED' },
  { name: 'Orphaned Comment', path: '/posts/missing_post/comments/c_1', operation: 'create', expected: 'PERMISSION_DENIED' },
  { name: 'Like Count Tampering', path: '/posts/p_1', operation: 'update', expected: 'PERMISSION_DENIED' },
  { name: 'DM Eavesdropping', path: '/conversations/conv_1/messages/m_1', operation: 'get', expected: 'PERMISSION_DENIED' },
  { name: 'Unbounded Array Exhaustion', path: '/conversations/conv_bad', operation: 'create', expected: 'PERMISSION_DENIED' },
  { name: 'Notification Spoofing', path: '/notifications', operation: 'list', expected: 'PERMISSION_DENIED' },
] as const;
