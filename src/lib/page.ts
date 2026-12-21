import { getIssues, getSections, type IssueView, type SectionView } from './content';
import { monday, pragueNowIso, pragueToday } from './dates';
import { SITE_MARK_URL } from './staticContent';

export type Common = {
  sections: SectionView[];
  sectionMap: Record<string, SectionView>;
  issues: IssueView[];
  latestIssue: IssueView;
  markUrl: string;
  today: string;
  week: string;
  now: string;
};

export async function getCommon(): Promise<Common> {
  const sectionList = getSections();
  const issueList = await getIssues();
  const today = pragueToday();
  return {
    sections: sectionList,
    sectionMap: Object.fromEntries(sectionList.map((s) => [s.key, s])),
    issues: issueList,
    latestIssue: issueList[issueList.length - 1],
    markUrl: SITE_MARK_URL,
    today,
    week: monday(today),
    now: pragueNowIso(),
  };
}

export function redirectWithMessage(base: string, key: 'error' | 'saved' | 'ok', message: string): string {
  const sep = base.includes('?') ? '&' : '?';
  return `${base}${sep}${key}=${encodeURIComponent(message)}`;
}
