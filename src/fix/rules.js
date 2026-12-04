// A short, paste-ready rules block built only from what tokray actually found.
// Kept deliberately tiny: these lines are loaded on every call, so each one has to earn its place.

const RULES = {
  'repeated-reads': 'Do not re-read a file that is already in context unless it changed; reference what you read earlier.',
  'oversized-output': 'Read line ranges or Grep for symbols instead of whole large files; trim command output with tail/head or quiet flags.',
  'retry-loops': 'If the same command fails twice, stop and explain the error before trying again.',
  'cache-breaks': 'Do not edit CLAUDE.md, AGENTS.md or agent settings mid-task; suggest the change and let me apply it at the end.',
};

export function rulesBlock(findings) {
  const present = new Set(findings.map((f) => f.detector));
  const lines = Object.entries(RULES)
    .filter(([id]) => present.has(id))
    .map(([, rule]) => `- ${rule}`);
  if (!lines.length) return '';
  return ['## Token hygiene (from tokray)', '', ...lines, ''].join('\n');
}
