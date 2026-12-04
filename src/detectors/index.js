// Detector registry. Order matters: earlier detectors "claim" tool calls so the same tokens are
// never counted as waste twice (a duplicate read is not also an oversized output).
import * as repeatedReads from './repeated-reads.js';
import * as retryLoops from './retry-loops.js';
import * as oversizedOutput from './oversized-output.js';
import * as cacheBreaks from './cache-breaks.js';
import * as contextFiles from './context-files.js';
import * as modelOverkill from './model-overkill.js';
import { thresholds } from './util.js';

export const DETECTORS = [repeatedReads, retryLoops, oversizedOutput, cacheBreaks, contextFiles, modelOverkill];

export function runDetectors(sessions, opts = {}) {
  const ctx = { thresholds: thresholds(opts.thresholds), claimed: new Set() };
  const only = opts.only ? new Set(opts.only) : null;
  const findings = [];
  for (const d of DETECTORS) {
    if (only && !only.has(d.id)) continue;
    for (const f of d.detect(sessions, ctx)) findings.push(f);
  }
  return findings.sort((a, b) => b.wastedUsd - a.wastedUsd);
}
