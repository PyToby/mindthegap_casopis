import type { APIRoute } from 'astro';
import { DEFINE_MAX_LENGTH, generateDefinitionDetails } from '../../../lib/define';
import { findExistingTermDefinition, saveAiTermDraft } from '../../../lib/termDraft';

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });
}

/** Generate a short definition for a term highlighted in the article editor and save a term draft. */
export const POST: APIRoute = async ({ request, locals }) => {
  if (!locals.user?.adminRole) return json({ error: 'Chybí oprávnění.' }, 403);
  let body: { term?: unknown; context?: unknown };
  try {
    body = (await request.json()) as { term?: unknown; context?: unknown };
  } catch {
    return json({ error: 'Neplatný požadavek.' }, 400);
  }
  const term = typeof body.term === 'string' ? body.term.replace(/\s+/g, ' ').trim().slice(0, 140) : '';
  const context =
    typeof body.context === 'string' ? body.context.replace(/\s+/g, ' ').trim().slice(0, 800) : '';
  if (!term) return json({ error: 'Nejdřív zvýrazni pojem v textu.' }, 400);
  try {
    const existing = await findExistingTermDefinition(term);
    if (existing && existing.lead.trim()) {
      return json({
        definition: existing.lead.trim().slice(0, DEFINE_MAX_LENGTH),
        draftCreated: false,
        existing: existing.source,
      });
    }
    const { definition, area, example } = await generateDefinitionDetails(term, context);
    let draftCreated = false;
    try {
      const draft = await saveAiTermDraft({ title: term, area, lead: definition, example });
      draftCreated = draft.created;
    } catch (err) {
      console.error('Term draft from definition failed:', err instanceof Error ? err.message : err);
    }
    return json({ definition: definition.slice(0, DEFINE_MAX_LENGTH), draftCreated });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Definici se nepodařilo vygenerovat.';
    return json({ error: message }, 502);
  }
};
