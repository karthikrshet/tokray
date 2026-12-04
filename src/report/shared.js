export const AGENT_LABEL = { 'claude-code': 'Claude Code', codex: 'Codex CLI', 'gemini-cli': 'Gemini CLI', opencode: 'OpenCode' };

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function shortDate(ms) {
  if (!ms) return '?';
  const d = new Date(ms);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
}

export function dateRange(range) {
  if (!range || !range.from) return 'no dates';
  const a = shortDate(range.from);
  const b = shortDate(range.to);
  return a === b ? a : `${a} → ${b}`;
}
