import type { APIRoute } from 'astro';
import { getPollCountsForCsv } from '../../../lib/adminSave';

function csvCell(value: string): string {
  const safe = /^[\s=+@-]/.test(value) ? `' ${value}` : value;
  return `"${safe.replaceAll('"', '""')}"`;
}

export const GET: APIRoute = async ({ locals }) => {
  if (!locals.user?.adminRole) return new Response('Forbidden', { status: 403 });
  const { pollRows, allOptions, counts } = await getPollCountsForCsv();
  const lines = ['Týden;Otázka;Odpověď;Hlasů'];
  for (const poll of pollRows) {
    for (const opt of allOptions.filter((o) => o.pollId === poll.id).sort((a, b) => a.position - b.position)) {
      const votes = counts.find((c) => c.pollId === poll.id && c.optionId === opt.id)?.votes ?? 0;
      lines.push([poll.weekStart, poll.title, opt.text, String(votes)].map(csvCell).join(';'));
    }
  }
  return new Response('\uFEFF' + lines.join('\r\n'), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="RTG-ankety.csv"',
    },
  });
};
