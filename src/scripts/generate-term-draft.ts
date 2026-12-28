import { closeDb } from '../db';
import { generateTermDraft } from '../lib/termDraft';

/**
 * Create one AI draft term (návrh pojmu) for the glossary.
 *
 *   npm run term:draft             save a new pending draft
 *   npm run term:draft -- --dry-run  only print the generated term
 */
async function main(): Promise<void> {
  const dryRun = process.argv.slice(2).includes('--dry-run');
  const draft = await generateTermDraft({ dryRun });
  if (dryRun) {
    console.log(`Návrh (dry-run): ${draft.title} · ${draft.area}`);
    console.log(`Definice: ${draft.lead}`);
    console.log(`Příklad: ${draft.example}`);
    return;
  }
  console.log(`Návrh pojmu je uložený: ${draft.title} · ${draft.area} (návrh #${draft.id}).`);
  console.log(`Definice: ${draft.lead}`);
  console.log(`Příklad: ${draft.example}`);
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => closeDb().catch(() => {}));
