import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { DigestRow, DigestStatus, NightDigest, ReadNight } from './types.js';

type RunRecord = {
  at: string;
  job: string;
  status: DigestStatus;
  owner: string | null;
  error: string | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isRunRecord(value: unknown): value is RunRecord {
  if (!isRecord(value)) return false;

  const owner = value.owner;
  const error = value.error;
  return (
    typeof value.at === 'string' &&
    value.at.length > 0 &&
    typeof value.job === 'string' &&
    value.job.length > 0 &&
    (value.status === 'ok' || value.status === 'retry' || value.status === 'fail') &&
    (owner === undefined || owner === null || typeof owner === 'string') &&
    (error === undefined || error === null || typeof error === 'string')
  );
}

function parseRunRecord(line: string): RunRecord | null {
  try {
    const value: unknown = JSON.parse(line);
    if (!isRunRecord(value)) return null;

    return {
      at: value.at,
      job: value.job,
      status: value.status,
      owner: value.owner ?? null,
      error: value.error ?? null,
    };
  } catch {
    return null;
  }
}

export const readNight: ReadNight = (runsDir, night): NightDigest => {
  const contents = readFileSync(join(runsDir, `${night}.jsonl`), 'utf8');
  const rowsByJob = new Map<string, DigestRow>();
  let malformedLines = 0;
  const lines = contents.split(/\r?\n/);

  for (const [index, line] of lines.entries()) {
    if (line === '' && (contents.length === 0 || (index === lines.length - 1 && contents.endsWith('\n')))) {
      continue;
    }

    const run = parseRunRecord(line);
    if (run === null) {
      malformedLines += 1;
      continue;
    }

    const existing = rowsByJob.get(run.job);
    if (existing === undefined) {
      rowsByJob.set(run.job, {
        job: run.job,
        owner: run.owner,
        runs: 1,
        retries: run.status === 'retry' ? 1 : 0,
        lastStatus: run.status,
        lastError: run.error,
        firstAt: run.at,
        lastAt: run.at,
      });
      continue;
    }

    existing.owner = run.owner;
    existing.runs += 1;
    if (run.status === 'retry') existing.retries += 1;
    existing.lastStatus = run.status;
    existing.lastAt = run.at;
    if (run.error !== null) existing.lastError = run.error;
  }

  return { rows: [...rowsByJob.values()], malformedLines };
};
