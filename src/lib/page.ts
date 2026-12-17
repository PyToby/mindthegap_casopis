import { getIssues, getSections, getSettings, type IssueView, type SectionView } from './content';
import { monday, pragueNowIso, pragueToday } from './dates';

export type Common = {
  sections: SectionView[];
  sectionMap: Record<string, SectionView>;
  settings: Record<string, string>;
  issues: IssueView[];
  latestIssue: IssueView;
  markUrl: string;
  today: string;
  week: string;
  now: string;
};

export async function getCommon(): Promise<Common> {
  const [sectionList, settings, issueList] = await Promise.all([
    getSections(),
    getSettings(),
    getIssues(),
  ]);
  const today = pragueToday();
  return {
    sections: sectionList,
    sectionMap: Object.fromEntries(sectionList.map((s) => [s.key, s])),
    settings,
    issues: issueList,
    latestIssue: issueList[issueList.length - 1],
    markUrl: settings.mark_url || '/favicon.svg',
    today,
    week: monday(today),
    now: pragueNowIso(),
  };
}

export function redirectWithMessage(base: string, key: 'error' | 'saved' | 'ok', message: string): string {
  const sep = base.includes('?') ? '&' : '?';
  return `${base}${sep}${key}=${encodeURIComponent(message)}`;
}
