/**
 * Security Rules Unit Specification (Dirty Dozen Verification)
 * Verifies identity, integrity, and state-transition invariants against DRAFT_firestore.rules.
 */
export const dirtyDozenCases = [
  { name: 'Unauthenticated read on /products', expected: 'PERMISSION_DENIED' },
  { name: 'Self-privilege escalation on /users', expected: 'PERMISSION_DENIED' },
  { name: 'Role tampering on /users update', expected: 'PERMISSION_DENIED' },
  { name: 'Shadow field injection on /products', expected: 'PERMISSION_DENIED' },
  { name: 'OwnerId spoofing on /products', expected: 'PERMISSION_DENIED' },
  { name: 'Invalid document ID poisoning', expected: 'PERMISSION_DENIED' },
  { name: 'Orphan subcollection write under /transactions', expected: 'PERMISSION_DENIED' },
  { name: 'Blanket list query scraping across owners', expected: 'PERMISSION_DENIED' },
  { name: 'Terminal state mutation on closed shift', expected: 'PERMISSION_DENIED' },
  { name: 'Client timestamp forgery on /shifts', expected: 'PERMISSION_DENIED' },
  { name: 'Cross-user PII read on /users', expected: 'PERMISSION_DENIED' },
  { name: 'Unverified email write attempt', expected: 'PERMISSION_DENIED' },
];
