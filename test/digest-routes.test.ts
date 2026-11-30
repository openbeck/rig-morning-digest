import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import type { RigConfig } from '../src/config.js';
import type { NightDigest } from '../src/digest/types.js';

const night = '2026-10-29';

function withRunsDir(run: (runsDir: string, config: RigConfig) => Promise<void>) {
  const runsDir = mkdtempSync(join(tmpdir(), 'rig-digest-routes-'));
  const config: RigConfig = {
    adapter: 'shim',
    installed: '2026-10-29T14:06:00+01:00',
    beatEverySeconds: 60,
    runsDir,
  };

  return run(runsDir, config).finally(() => {
    rmSync(runsDir, { recursive: true, force: true });
  });
}

function writeNight(runsDir: string, contents: string) {
  writeFileSync(join(runsDir, `${night}.jsonl`), contents);
}

const successfulNight = [
  JSON.stringify({ at: '2026-10-29T00:00:00+01:00', job: 'zeta/sweep', status: 'ok', owner: 'Zed' }),
  JSON.stringify({ at: '2026-10-29T00:01:00+01:00', job: 'alpha/check', status: 'retry', owner: null, error: 'upstream 503' }),
  JSON.stringify({ at: '2026-10-29T00:02:00+01:00', job: 'alpha/check', status: 'retry', owner: null, error: 'upstream 503' }),
  JSON.stringify({ at: '2026-10-29T00:03:00+01:00', job: 'alpha/check', status: 'retry', owner: null, error: 'upstream 503' }),
  JSON.stringify({ at: '2026-10-29T00:04:00+01:00', job: 'beta/build', status: 'fail', owner: 'Bea', error: 'compile failed' }),
].join('\n');

describe('digest routes', () => {
  it('renders a successful night in job order and returns its NightDigest as JSON', async () => {
    await withRunsDir(async (runsDir, config) => {
      writeNight(runsDir, successfulNight);
      const app = createApp(config);

      const page = await app.request(`/digest/${night}`);
      const html = await page.text();
      expect(page.status).toBe(200);
      expect(html).toContain('alpha/check');
      expect(html).toContain('beta/build');
      expect(html).toContain('zeta/sweep');
      expect(html.indexOf('alpha/check')).toBeLessThan(html.indexOf('beta/build'));
      expect(html.indexOf('beta/build')).toBeLessThan(html.indexOf('zeta/sweep'));

      const api = await app.request(`/api/digest/${night}`);
      const digest = (await api.json()) as NightDigest;
      expect(api.status).toBe(200);
      expect(digest).toEqual({
        rows: [
          {
            job: 'alpha/check',
            owner: null,
            runs: 3,
            retries: 3,
            lastStatus: 'retry',
            lastError: 'upstream 503',
            firstAt: '2026-10-29T00:01:00+01:00',
            lastAt: '2026-10-29T00:03:00+01:00',
          },
          {
            job: 'beta/build',
            owner: 'Bea',
            runs: 1,
            retries: 0,
            lastStatus: 'fail',
            lastError: 'compile failed',
            firstAt: '2026-10-29T00:04:00+01:00',
            lastAt: '2026-10-29T00:04:00+01:00',
          },
          {
            job: 'zeta/sweep',
            owner: 'Zed',
            runs: 1,
            retries: 0,
            lastStatus: 'ok',
            lastError: null,
            firstAt: '2026-10-29T00:00:00+01:00',
            lastAt: '2026-10-29T00:00:00+01:00',
          },
        ],
        malformedLines: 0,
      });
    });
  });

  it('returns 404 from both routes when the night file is missing', async () => {
    await withRunsDir(async (_runsDir, config) => {
      const app = createApp(config);

      expect((await app.request(`/digest/${night}`)).status).toBe(404);
      expect((await app.request(`/api/digest/${night}`)).status).toBe(404);
    });
  });

  it('renders an empty night and returns an empty NightDigest', async () => {
    await withRunsDir(async (runsDir, config) => {
      writeNight(runsDir, '');
      const app = createApp(config);

      const page = await app.request(`/digest/${night}`);
      expect(page.status).toBe(200);
      expect(await page.text()).toContain('nothing ran');

      const api = await app.request(`/api/digest/${night}`);
      expect(api.status).toBe(200);
      expect(await api.json()).toEqual({ rows: [], malformedLines: 0 });
    });
  });

  it('keeps serving a night when one line is malformed', async () => {
    await withRunsDir(async (runsDir, config) => {
      writeNight(
        runsDir,
        [
          JSON.stringify({ at: '2026-10-29T00:00:00+01:00', job: 'valid/job', status: 'ok', owner: null }),
          '{bad json',
        ].join('\n'),
      );
      const app = createApp(config);

      const page = await app.request(`/digest/${night}`);
      expect(page.status).toBe(200);
      expect(await page.text()).toContain('valid/job');

      const api = await app.request(`/api/digest/${night}`);
      expect(api.status).toBe(200);
      expect(await api.json()).toEqual({
        rows: [
          {
            job: 'valid/job',
            owner: null,
            runs: 1,
            retries: 0,
            lastStatus: 'ok',
            lastError: null,
            firstAt: '2026-10-29T00:00:00+01:00',
            lastAt: '2026-10-29T00:00:00+01:00',
          },
        ],
        malformedLines: 1,
      });
    });
  });
});
