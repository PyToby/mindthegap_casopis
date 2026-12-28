import { aiChat } from './ai';
import { ALLOWED_AREAS, cleanText, normalizeArea, parseJsonObject } from './termDraft';

export const DEFINE_MODEL = '@cf/google/gemma-4-26b-a4b-it';
export const DEFINE_MAX_LENGTH = 400;

export type GeneratedDefinition = {
  definition: string;
  area: string;
  example: string;
};

function cleanDefinition(raw: string): string {
  let text = String(raw || '');
  text = text.replace(/<think>[\s\S]*?<\/think>/gi, ' ');
  text = text.replace(/^```[a-z]*\s*|\s*```$/gi, '');
  text = text.replace(/^#+\s*/gm, '');
  text = text.replace(/\*\*([^*]+)\*\*/g, '$1').replace(/`([^`]+)`/g, '$1');
  text = text.replace(/^\s*(?:definice|vysvětlení|vysvetleni)\s*:\s*/i, '');
  text = text.replace(/\s+/g, ' ').trim();
  text = text.replace(/^["„“']+|["“”']+$/g, '').trim();
  if (text.length > DEFINE_MAX_LENGTH) {
    const cut = text.slice(0, DEFINE_MAX_LENGTH);
    const space = cut.lastIndexOf(' ');
    text = (space > DEFINE_MAX_LENGTH * 0.6 ? cut.slice(0, space) : cut).replace(/[,;:.\s]+$/, '') + '…';
  }
  return text;
}

/**
 * Generate a short Czech definition of a term with Cloudflare Workers AI.
 * Also returns the glossary area and a practical example so the term can be offered as a draft.
 */
export async function generateDefinitionDetails(term: string, context = ''): Promise<GeneratedDefinition> {
  const raw = await aiChat(
    [
      {
        role: 'system',
        content:
          'Jsi redaktor českého ekonomického týdeníku MIND THE GAP. Vysvětluješ odborné pojmy běžným čtenářům jasně, krátce a bez žargonu.',
      },
      {
        role: 'user',
        content:
          `Pojem: ${term}\n` +
          (context ? `Kontext z článku: ${context}\n` : '') +
          '\nNapiš krátkou výstižnou definici pojmu v češtině. Použij 1 až 2 věty, nejvýše 240 znaků. ' +
          'Přidej oblast pojmu a jeden krátký praktický příklad z praxe (1 věta, max. 240 znaků).\n\n' +
          'Vrať jen jeden JSON objekt bez markdownu a bez dalšího textu, přesně v tomto tvaru:\n' +
          '{"definition":"definice pojmu v češtině",' +
          `"area":"jedna z hodnot: ${ALLOWED_AREAS.join(', ')}",` +
          '"example":"konkrétní praktický příklad v češtině"}',
      },
    ],
    { maxTokens: 600, temperature: 0.35 },
  );
  const obj = parseJsonObject(raw);
  const definition = cleanDefinition(
    obj ? String(obj.definition ?? obj.lead ?? '') : raw,
  );
  if (!definition) throw new Error('Model nevrátil žádnou definici. Zkus to znovu.');
  const example = cleanText(obj?.example ?? '', 400);
  const area = normalizeArea(cleanText(obj?.area ?? '', 60));
  return { definition, area, example };
}

/** Generate a short Czech definition of a term with Cloudflare Workers AI. */
export async function generateDefinition(term: string, context = ''): Promise<string> {
  return (await generateDefinitionDetails(term, context)).definition;
}
