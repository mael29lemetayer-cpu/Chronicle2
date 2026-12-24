import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Static & invariant verification of firestore.rules + firebase-blueprint.json
 * covering all "Dirty Dozen" adversarial checks without requiring a local Java emulator.
 */
const RULES_PATH = path.resolve(process.cwd(), 'firestore.rules');
const DRAFT_PATH = path.resolve(process.cwd(), 'DRAFT_firestore.rules');
const BLUEPRINT_PATH = path.resolve(process.cwd(), 'firebase-blueprint.json');

function loadRulesText(): string {
  const p = fs.existsSync(RULES_PATH) ? RULES_PATH : DRAFT_PATH;
  return fs.readFileSync(p, 'utf8');
}

test('firestore rules start with rules_version 2 and default-deny safety net', () => {
  const rules = loadRulesText();
  assert.match(rules, /^rules_version\s*=\s*'2';/);
  assert.match(rules, /match\s+\/\{document=\*\*\}\s*\{\s*allow read, write:\s*if false;\s*\}/);
});

test('every blueprint collection has an explicit match block in rules', () => {
  const rules = loadRulesText();
  const bp = JSON.parse(fs.readFileSync(BLUEPRINT_PATH, 'utf8')) as {
    firestore: Record<string, unknown>;
  };
  assert.ok(bp.firestore['/users/{userId}/private/syncMeta']);
  assert.ok(bp.firestore['/users/{userId}/private/workspace']);
  assert.ok(bp.firestore['/users/{userId}/stories/{storyId}']);
  assert.ok(bp.firestore['/users/{userId}/stories/{storyId}/chunks/{chunkId}']);

  assert.match(rules, /match\s+\/users\/\{userId\}\/private\/syncMeta/);
  assert.match(rules, /match\s+\/users\/\{userId\}\/private\/workspace/);
  assert.match(rules, /match\s+\/users\/\{userId\}\/stories\/\{storyId\}/);
  assert.match(rules, /match\s+\/chunks\/\{chunkId\}/);
});

test('Dirty Dozen guards: verified email, strict keys, immutable fields, server timestamps, ID regex, Master Gate, and scoped list queries', () => {
  const rules = loadRulesText();
  // Verified email enforcement on writes
  assert.match(rules, /request\.auth\.token\.email_verified\s*==\s*true/);
  // ID poisoning guard
  assert.match(rules, /id\.matches\('\^\[a-zA-Z0-9_\\\\-\]\+\$'\)/);
  assert.match(rules, /id\.size\(\)\s*<=\s*128/);
  // Master Gate parent lookup on subcollection chunks
  assert.match(rules, /exists\(parentPath\)\s*&&\s*get\(parentPath\)\.data\.ownerId\s*==\s*request\.auth\.uid/);
  // Shadow field prevention on create & update
  assert.match(rules, /data\.keys\(\)\.hasOnly\(/);
  assert.match(rules, /incoming\(\)\.diff\(existing\(\)\)\.affectedKeys\(\)\.hasOnly\(/);
  // Server timestamps
  assert.match(rules, /incoming\(\)\.createdAt\s*==\s*request\.time/);
  assert.match(rules, /incoming\(\)\.updatedAt\s*==\s*request\.time/);
  assert.match(rules, /incoming\(\)\.createdAt\s*==\s*existing\(\)\.createdAt/);
  // Secure list queries enforce resource.data.ownerId
  assert.match(rules, /allow list:[\s\S]*resource\.data\.ownerId\s*==\s*request\.auth\.uid/);
  // Verified email enforcement on reads too (zero unverified reads)
  assert.doesNotMatch(rules, /allow\s+(read|get|list):\s*if\s+isOwner\(/);
  assert.doesNotMatch(rules, /allow\s+(read|get|list):\s*if\s+isSignedIn\(\)\s*;/);
  // Strict integer validation, map key caps, chunkId-to-bucket/index binding, and bounded syncRevision step
  assert.match(rules, /data\.syncRevision\s+is\s+int/);
  assert.match(rules, /data\.chunkIndex\s+is\s+int/);
  assert.match(rules, /data\.chunkId\s*==\s*data\.bucket\s*\+\s*'_'\s*\+\s*string\(data\.chunkIndex\)/);
  assert.match(rules, /data\.settings\.size\(\)\s*<=\s*100/);
  assert.match(rules, /data\.story\.size\(\)\s*<=\s*60/);
  assert.match(rules, /incoming\(\)\.syncRevision\s*<=\s*existing\(\)\.syncRevision\s*\+\s*10/);
});
