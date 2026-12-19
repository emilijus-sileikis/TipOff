import { TEAM_CATALOG } from '../constants/teams';
import {
  CompetitionId,
  GameFixture,
  TeamCompetitionPrefs,
  TeamOption,
} from '../types';

/**
 * Strips diacritics (e.g. Žalgiris -> zalgiris, Neptūnas -> neptunas, Šiauliai -> siauliai)
 * and normalizes whitespace/punctuation for resilient cross-feed matching.
 */
export function normalizeMatchText(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function matchesAlias(normalizedHaystack: string, alias: string): boolean {
  const normAlias = normalizeMatchText(alias);
  if (!normAlias) return false;

  // Short aliases (2-3 chars like ZAL, RYT, LTU, USA) require whole-word boundaries
  // so they don't false-match unrelated team names.
  if (normAlias.length <= 3) {
    const regex = new RegExp(`(?:^|\\s|-)${escapeRegex(normAlias)}(?:$|\\s|-)`, 'i');
    return regex.test(normalizedHaystack);
  }

  return normalizedHaystack.includes(normAlias);
}

/**
 * Returns the active competitions enabled for a given team.
 * If no custom subset is saved, all competitions the team participates in are active.
 */
export function getEnabledCompetitionsForTeam(
  team: TeamOption,
  teamCompetitions: TeamCompetitionPrefs
): CompetitionId[] {
  const saved = teamCompetitions[team.id];
  if (!Array.isArray(saved) || saved.length === 0) {
    return team.competitions;
  }
  const valid = saved.filter((c) => team.competitions.includes(c));
  return valid.length > 0 ? valid : team.competitions;
}

export function matchTextAgainstTeamsAndKeywords(
  texts: (string | undefined)[],
  selectedTeamIds: string[],
  customKeywords: string[],
  competition?: CompetitionId,
  teamCompetitions: TeamCompetitionPrefs = {}
): { matchedTeamIds: string[]; matchedKeywords: string[] } {
  const combined = normalizeMatchText(texts.filter(Boolean).join(' '));
  if (!combined) {
    return { matchedTeamIds: [], matchedKeywords: [] };
  }

  const selectedSet = new Set(selectedTeamIds);
  const selectedTeams: TeamOption[] = TEAM_CATALOG.filter((t) => selectedSet.has(t.id));

  const matchedTeamIds: string[] = [];
  for (const team of selectedTeams) {
    // Respect per-team competition filters (e.g. EuroLeague-only for Žalgiris)
    if (competition) {
      const allowedComps = getEnabledCompetitionsForTeam(team, teamCompetitions);
      if (!allowedComps.includes(competition)) {
        continue;
      }
    }

    const candidates = [team.name, team.shortName, team.abbreviation, ...team.aliases];
    if (candidates.some((alias) => matchesAlias(combined, alias))) {
      matchedTeamIds.push(team.id);
    }
  }

  const matchedKeywords: string[] = [];
  for (const rawKw of customKeywords) {
    const kw = rawKw.trim();
    if (!kw) continue;
    if (matchesAlias(combined, kw)) {
      matchedKeywords.push(kw);
    }
  }

  return { matchedTeamIds, matchedKeywords };
}

export function applyTeamMatching(
  fixture: GameFixture,
  selectedTeamIds: string[],
  customKeywords: string[],
  teamCompetitions: TeamCompetitionPrefs = {}
): GameFixture | null {
  const { matchedTeamIds, matchedKeywords } = matchTextAgainstTeamsAndKeywords(
    [
      fixture.homeTeam,
      fixture.awayTeam,
      fixture.homeAbbr,
      fixture.awayAbbr,
      fixture.rawSummary,
    ],
    selectedTeamIds,
    customKeywords,
    fixture.competition,
    teamCompetitions
  );

  if (matchedTeamIds.length === 0 && matchedKeywords.length === 0) {
    return null;
  }

  return {
    ...fixture,
    matchedTeamIds,
    matchedKeywords,
  };
}
