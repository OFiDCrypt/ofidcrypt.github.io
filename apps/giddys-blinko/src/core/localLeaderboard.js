/**
 * The leaderboard for a guest or an app with no rankings yet: this device's own saved rounds, best first.
 * A host with a real leaderboard passes options.leaderboard and this is not used.
 */
(function (GB) {
  'use strict';

  const WEEK_MS = 7 * 24 * 3600 * 1000;

  /**
   * results = [{ points, elapsed, won, at }], query = { metric: 'points' | 'time', period: 'all' | 'week' }.
   * Top points counts every round; top time counts wins only (fastest first). Rows are { rank, name, value, isYou }.
   */
  GB.localLeaderboard = (results, { metric, period }, name = 'You', now = Date.now()) => {
    let list = (results || []).filter(r => r && Number.isFinite(r.points) && Number.isFinite(r.elapsed));
    if (period === 'week') list = list.filter(r => now - r.at <= WEEK_MS);
    if (metric === 'time') list = list.filter(r => r.won).sort((a, b) => a.elapsed - b.elapsed);
    else list = list.sort((a, b) => b.points - a.points);
    return list.map((r, i) => ({ rank: i + 1, name, value: metric === 'time' ? r.elapsed : r.points, isYou: true }));
  };
})(globalThis.GBlinko = globalThis.GBlinko || {});
