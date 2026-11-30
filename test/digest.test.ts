import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { readNight } from '../src/digest/read-night.js';

const runsDir = resolve(dirname(fileURLToPath(import.meta.url)), '../runs');

describe('readNight', () => {
  it('aggregates the fixture jobs and counts its malformed line', () => {
    const digest = readNight(runsDir, '2026-10-28');
    const rows = new Map(digest.rows.map((row) => [row.job, row]));

    expect(digest.rows).toHaveLength(5);
    expect(digest.malformedLines).toBe(1);
    expect(rows.get('lane/sync')).toMatchObject({
      runs: 8,
      retries: 1,
      lastStatus: 'ok',
      firstAt: '2026-10-28T23:00:06+01:00',
      lastAt: '2026-10-29T05:00:04+01:00',
    });
    expect(rows.get('fixtures/refresh')).toMatchObject({
      runs: 4,
      retries: 3,
      lastStatus: 'ok',
      lastError: 'upstream 503',
      firstAt: '2026-10-29T01:30:00+01:00',
      lastAt: '2026-10-29T01:37:00+01:00',
    });
    expect(rows.get('digest/render')).toMatchObject({
      owner: null,
      runs: 1,
      lastStatus: 'ok',
    });
  });

  it('counts invalid JSON records without losing valid rows', () => {
    const tempRunsDir = mkdtempSync(resolve(tmpdir(), 'rig-digest-'));

    try {
      writeFileSync(
        resolve(tempRunsDir, 'test-night.jsonl'),
        [
          JSON.stringify({ at: '2026-10-29T00:00:00+01:00', job: 'valid', status: 'ok', owner: null }),
          '{bad json',
          JSON.stringify({ at: '2026-10-29T00:01:00+01:00', job: 'invalid', status: 'unknown' }),
        ].join('\n'),
      );

      expect(readNight(tempRunsDir, 'test-night')).toEqual({
        rows: [
          {
            job: 'valid',
            owner: null,
            runs: 1,
            retries: 0,
            lastStatus: 'ok',
            lastError: null,
            firstAt: '2026-10-29T00:00:00+01:00',
            lastAt: '2026-10-29T00:00:00+01:00',
          },
        ],
        malformedLines: 2,
      });
    } finally {
      rmSync(tempRunsDir, { recursive: true, force: true });
    }
  });
});
