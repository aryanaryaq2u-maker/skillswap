import assert from 'node:assert/strict';
import test from 'node:test';
import {
  addUniqueLanguage,
  dedupeLanguages,
  removeLanguageEntry,
} from './profileFields.ts';

test('dedupeLanguages removes case-insensitive duplicates and trims whitespace', () => {
  assert.deepEqual(dedupeLanguages([' English ', 'english', 'Hindi', 'HINDI', '']), [
    'English',
    'Hindi',
  ]);
});

test('addUniqueLanguage prevents duplicate languages regardless of casing or extra spaces', () => {
  const first = addUniqueLanguage([], '  English  ');
  assert.equal(first.added, true);
  assert.equal(first.duplicate, false);
  assert.deepEqual(first.languages, ['English']);

  const dup = addUniqueLanguage(first.languages, 'english');
  assert.equal(dup.added, false);
  assert.equal(dup.duplicate, true);
  assert.deepEqual(dup.languages, ['English']);

  const second = addUniqueLanguage(dup.languages, 'Spanish');
  assert.equal(second.added, true);
  assert.deepEqual(second.languages, ['English', 'Spanish']);
});

test('removeLanguageEntry removes the target language case-insensitively', () => {
  const after = removeLanguageEntry(['English', 'Spanish', 'Hindi'], 'spanish');
  assert.deepEqual(after, ['English', 'Hindi']);
});
