export function normalizeLanguageLabel(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ');
}

export function dedupeLanguages(languages: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of languages) {
    const clean = normalizeLanguageLabel(item);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(clean);
  }
  return result;
}

export function addUniqueLanguage(
  existing: string[],
  rawInput: string
): { languages: string[]; added: boolean; duplicate: boolean } {
  const clean = normalizeLanguageLabel(rawInput);
  const deduped = dedupeLanguages(existing);
  if (!clean) {
    return { languages: deduped, added: false, duplicate: false };
  }
  const key = clean.toLowerCase();
  if (deduped.some((lang) => lang.toLowerCase() === key)) {
    return { languages: deduped, added: false, duplicate: true };
  }
  return {
    languages: [...deduped, clean],
    added: true,
    duplicate: false,
  };
}

export function removeLanguageEntry(existing: string[], target: string): string[] {
  const targetKey = normalizeLanguageLabel(target).toLowerCase();
  return dedupeLanguages(existing).filter((lang) => lang.toLowerCase() !== targetKey);
}
