import { getTeamById } from '../constants/teams';
import { CompetitionId, GameFixture } from '../types';
import { applyTeamMatching } from '../utils/teamMatcher';

function makeRelativeTipOff(
  now: Date,
  dayOffset: number,
  hour: number,
  minute: number
): string {
  const d = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + dayOffset,
    hour,
    minute,
    0,
    0
  );
  return d.toISOString();
}

/**
 * Generates a realistic 14-day Demo / Sample basketball schedule relative to today's date,
 * covering LKL, EuroLeague, EuroCup, BCL, and FIBA National Teams so users can explore the UI
 * and test local game-day notifications completely offline.
 */
export function buildDemoSchedule(
  selectedTeamIds: string[],
  customKeywords: string[],
  now: Date = new Date()
): GameFixture[] {
  // Ensure today's highlight games are upcoming later today when possible
  const todayEveningHour = now.getHours() < 18 ? 19 : Math.min(22, now.getHours() + 1);
  const todayLateHour = Math.min(23, todayEveningHour + 1);

  const baseFixtures: Omit<GameFixture, 'matchedTeamIds' | 'matchedKeywords'>[] = [
    // TODAY — Playing Today highlights
    {
      id: 'demo-today-el-zalgiris',
      competition: 'EUROLEAGUE',
      homeTeam: 'Žalgiris Kaunas',
      awayTeam: 'Real Madrid',
      homeAbbr: 'ŽAL',
      awayAbbr: 'RMB',
      tipOffIso: makeRelativeTipOff(now, 0, todayEveningHour, 0),
      venue: 'Žalgirio Arena, Kaunas',
      round: 'Regular Season · Round 17',
      broadcast: 'LRT / EuroLeague TV',
      source: 'demo',
      sourceName: 'Demo Schedule',
      rawSummary: 'EuroLeague: Žalgiris Kaunas vs Real Madrid',
    },
    {
      id: 'demo-today-lkl-rytas',
      competition: 'LKL',
      homeTeam: 'Rytas Vilnius',
      awayTeam: 'Wolves Twinsbet Vilnius',
      homeAbbr: 'RYT',
      awayAbbr: 'WOL',
      tipOffIso: makeRelativeTipOff(now, 0, todayLateHour, 15),
      venue: 'Twinsbet Arena, Vilnius',
      round: 'Betsafe-LKL · Vilnius Derby',
      broadcast: 'BTV / Go3',
      source: 'demo',
      sourceName: 'Demo Schedule',
      rawSummary: 'LKL: Rytas Vilnius vs Wolves Twinsbet Vilnius',
    },
    // TOMORROW (+1 day)
    {
      id: 'demo-d1-bcl-rytas',
      competition: 'BCL',
      homeTeam: 'Unicaja Málaga',
      awayTeam: 'Rytas Vilnius',
      homeAbbr: 'UNI',
      awayAbbr: 'RYT',
      tipOffIso: makeRelativeTipOff(now, 1, 21, 30),
      venue: 'Palacio de Deportes Martín Carpena',
      round: 'BCL Round of 16',
      broadcast: 'Courtside 1891',
      source: 'demo',
      sourceName: 'Demo Schedule',
      rawSummary: 'BCL: Unicaja Málaga vs Rytas Vilnius',
    },
    {
      id: 'demo-d1-ec-lietkabelis',
      competition: 'EUROCUP',
      homeTeam: '7bet-Lietkabelis Panevėžys',
      awayTeam: 'Valencia Basket',
      homeAbbr: 'LIE',
      awayAbbr: 'VAL',
      tipOffIso: makeRelativeTipOff(now, 1, 19, 0),
      venue: 'Kalnapilio Arena, Panevėžys',
      round: 'BKT EuroCup · Round 12',
      broadcast: 'Go3 / EuroLeague TV',
      source: 'demo',
      sourceName: 'Demo Schedule',
      rawSummary: 'EuroCup: 7bet-Lietkabelis Panevėžys vs Valencia Basket',
    },
    // +2 days
    {
      id: 'demo-d2-lkl-neptunas',
      competition: 'LKL',
      homeTeam: 'Neptūnas Klaipėda',
      awayTeam: 'Žalgiris Kaunas',
      homeAbbr: 'NEP',
      awayAbbr: 'ŽAL',
      tipOffIso: makeRelativeTipOff(now, 2, 17, 20),
      venue: 'Švyturio Arena, Klaipėda',
      round: 'Betsafe-LKL · Regular Season',
      broadcast: 'BTV / Go3',
      source: 'demo',
      sourceName: 'Demo Schedule',
      rawSummary: 'LKL: Neptūnas Klaipėda vs Žalgiris Kaunas',
    },
    // +3 days
    {
      id: 'demo-d3-fiba-ltu',
      competition: 'FIBA',
      homeTeam: 'Lithuania National Team',
      awayTeam: 'Latvia National Team',
      homeAbbr: 'LTU',
      awayAbbr: 'LAT',
      tipOffIso: makeRelativeTipOff(now, 3, 19, 30),
      venue: 'Twinsbet Arena, Vilnius',
      round: 'FIBA World Cup Qualifiers · Window 2',
      broadcast: 'TV3 / Courtside 1891',
      source: 'demo',
      sourceName: 'Demo Schedule',
      rawSummary: 'FIBA World Cup Qualifiers: Lithuania vs Latvia',
    },
    // +4 days
    {
      id: 'demo-d4-el-pao',
      competition: 'EUROLEAGUE',
      homeTeam: 'Panathinaikos AKTOR',
      awayTeam: 'Žalgiris Kaunas',
      homeAbbr: 'PAO',
      awayAbbr: 'ŽAL',
      tipOffIso: makeRelativeTipOff(now, 4, 21, 15),
      venue: 'OAKA Altion, Athens',
      round: 'Regular Season · Round 18',
      broadcast: 'LRT / EuroLeague TV',
      source: 'demo',
      sourceName: 'Demo Schedule',
      rawSummary: 'EuroLeague: Panathinaikos AKTOR vs Žalgiris Kaunas',
    },
    {
      id: 'demo-d4-lkl-juv',
      competition: 'LKL',
      homeTeam: 'Uniclub Bet-Juventus Utena',
      awayTeam: '7bet-Lietkabelis Panevėžys',
      homeAbbr: 'JUV',
      awayAbbr: 'LIE',
      tipOffIso: makeRelativeTipOff(now, 4, 18, 30),
      venue: 'Utenos Arena, Utena',
      round: 'Betsafe-LKL · Regular Season',
      source: 'demo',
      sourceName: 'Demo Schedule',
      rawSummary: 'LKL: Uniclub Bet-Juventus Utena vs 7bet-Lietkabelis Panevėžys',
    },
    // +6 days
    {
      id: 'demo-d6-ec-wolves',
      competition: 'EUROCUP',
      homeTeam: 'Dreamland Gran Canaria',
      awayTeam: 'Wolves Twinsbet Vilnius',
      homeAbbr: 'GCA',
      awayAbbr: 'WOL',
      tipOffIso: makeRelativeTipOff(now, 6, 22, 0),
      venue: 'Gran Canaria Arena, Las Palmas',
      round: 'BKT EuroCup · Round 13',
      source: 'demo',
      sourceName: 'Demo Schedule',
      rawSummary: 'EuroCup: Dreamland Gran Canaria vs Wolves Twinsbet Vilnius',
    },
    {
      id: 'demo-d6-fiba-ltu-away',
      competition: 'FIBA',
      homeTeam: 'Serbia National Team',
      awayTeam: 'Lithuania National Team',
      homeAbbr: 'SRB',
      awayAbbr: 'LTU',
      tipOffIso: makeRelativeTipOff(now, 6, 20, 0),
      venue: 'Belgrade Arena, Belgrade',
      round: 'FIBA EuroBasket Preparation Friendly',
      broadcast: 'TV3 / Courtside 1891',
      source: 'demo',
      sourceName: 'Demo Schedule',
      rawSummary: 'FIBA Friendly: Serbia vs Lithuania',
    },
    // +8 days
    {
      id: 'demo-d8-bcl-rytas-home',
      competition: 'BCL',
      homeTeam: 'Rytas Vilnius',
      awayTeam: 'La Laguna Tenerife',
      homeAbbr: 'RYT',
      awayAbbr: 'TEN',
      tipOffIso: makeRelativeTipOff(now, 8, 19, 30),
      venue: 'Twinsbet Arena, Vilnius',
      round: 'BCL Round of 16',
      broadcast: 'Courtside 1891',
      source: 'demo',
      sourceName: 'Demo Schedule',
      rawSummary: 'BCL: Rytas Vilnius vs La Laguna Tenerife',
    },
    // +10 days
    {
      id: 'demo-d10-lkl-derby',
      competition: 'LKL',
      homeTeam: 'Žalgiris Kaunas',
      awayTeam: 'Rytas Vilnius',
      homeAbbr: 'ŽAL',
      awayAbbr: 'RYT',
      tipOffIso: makeRelativeTipOff(now, 10, 17, 20),
      venue: 'Žalgirio Arena, Kaunas',
      round: 'Betsafe-LKL · Classic Derby',
      broadcast: 'BTV / Go3',
      source: 'demo',
      sourceName: 'Demo Schedule',
      rawSummary: 'LKL: Žalgiris Kaunas vs Rytas Vilnius',
    },
    // +11 days
    {
      id: 'demo-d11-el-oly',
      competition: 'EUROLEAGUE',
      homeTeam: 'Olympiacos Piraeus',
      awayTeam: 'FC Barcelona',
      homeAbbr: 'OLY',
      awayAbbr: 'BAR',
      tipOffIso: makeRelativeTipOff(now, 11, 21, 15),
      venue: 'Peace and Friendship Stadium',
      round: 'Regular Season · Round 19',
      source: 'demo',
      sourceName: 'Demo Schedule',
      rawSummary: 'EuroLeague: Olympiacos Piraeus vs FC Barcelona',
    },
    // +12 days
    {
      id: 'demo-d12-lkl-sia',
      competition: 'LKL',
      homeTeam: 'Šiauliai',
      awayTeam: 'Nevėžis-Optibet Kėdainiai',
      homeAbbr: 'ŠIA',
      awayAbbr: 'NEV',
      tipOffIso: makeRelativeTipOff(now, 12, 18, 0),
      venue: 'Šiaulių Arena, Šiauliai',
      round: 'Betsafe-LKL · Regular Season',
      source: 'demo',
      sourceName: 'Demo Schedule',
      rawSummary: 'LKL: Šiauliai vs Nevėžis-Optibet Kėdainiai',
    },
  ];

  const allFixtures: GameFixture[] = baseFixtures.map((f) => ({
    ...f,
    matchedTeamIds: [],
    matchedKeywords: [],
  }));

  // If user selected teams not already represented in the base list, synthesize 1 realistic game per team
  let matched = allFixtures
    .map((f) => applyTeamMatching(f, selectedTeamIds, customKeywords))
    .filter((f): f is GameFixture => f !== null);

  const representedTeamIds = new Set(matched.flatMap((g) => g.matchedTeamIds));
  const missingTeamIds = selectedTeamIds.filter((id) => !representedTeamIds.has(id));

  missingTeamIds.forEach((teamId, idx) => {
    const team = getTeamById(teamId);
    if (!team) return;
    const opponentByComp: Record<CompetitionId, { name: string; abbr: string }> = {
      LKL: { name: 'Žalgiris Kaunas', abbr: 'ŽAL' },
      EUROLEAGUE: { name: 'Fenerbahçe Beko', abbr: 'FBB' },
      EUROCUP: { name: 'Valencia Basket', abbr: 'VAL' },
      BCL: { name: 'AEK Athens', abbr: 'AEK' },
      FIBA: { name: 'Spain National Team', abbr: 'ESP' },
    };
    const opp = opponentByComp[team.primaryCompetition];
    const synthetic: GameFixture = {
      id: `demo-selected-${team.id}`,
      competition: team.primaryCompetition,
      homeTeam: team.name,
      awayTeam: opp.name === team.name ? 'AS Monaco' : opp.name,
      homeAbbr: team.abbreviation,
      awayAbbr: opp.name === team.name ? 'MCO' : opp.abbr,
      tipOffIso: makeRelativeTipOff(now, Math.min(13, 2 + idx * 2), 19, 30),
      round: 'Demo Fixture',
      source: 'demo',
      sourceName: 'Demo Schedule',
      matchedTeamIds: [team.id],
      matchedKeywords: [],
      rawSummary: `${team.name} vs ${opp.name}`,
    };
    matched.push(synthetic);
  });

  // Also ensure any custom keyword without a match gets a sample demo fixture when in Demo Mode
  const representedKw = new Set(matched.flatMap((g) => g.matchedKeywords.map((k) => k.toLowerCase())));
  customKeywords.forEach((kw, idx) => {
    const trimmed = kw.trim();
    if (!trimmed || representedKw.has(trimmed.toLowerCase())) return;
    matched.push({
      id: `demo-kw-${idx}-${trimmed.toLowerCase().replace(/\s+/g, '-')}`,
      competition: 'LKL',
      homeTeam: trimmed,
      awayTeam: 'CBet Jonava',
      tipOffIso: makeRelativeTipOff(now, Math.min(12, 3 + idx), 18, 45),
      round: 'Custom Keyword Demo Match',
      source: 'demo',
      sourceName: 'Demo Schedule',
      matchedTeamIds: [],
      matchedKeywords: [trimmed],
      rawSummary: `${trimmed} vs CBet Jonava`,
    });
  });

  // If the user has deselected all teams AND keywords, still show the curated demo list so screen isn't blank in Demo Mode
  if (selectedTeamIds.length === 0 && customKeywords.length === 0) {
    matched = allFixtures;
  }

  return matched.sort(
    (a, b) => new Date(a.tipOffIso).getTime() - new Date(b.tipOffIso).getTime()
  );
}
