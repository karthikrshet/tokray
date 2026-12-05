// Best-effort hint: does this machine sign in to Claude Code with a subscription (claude.ai login)
// rather than an API key? Only used to suggest `--plan subscription`; it never changes numbers.
import path from 'node:path';
import { readText, homeDir } from './fsutil.js';

export function detectPlan() {
  if (process.env.ANTHROPIC_API_KEY) return 'api';
  const text = readText(path.join(homeDir(), '.claude.json'));
  if (!text) return 'unknown';
  try {
    const cfg = JSON.parse(text);
    if (cfg.oauthAccount && !cfg.primaryApiKey) return 'subscription';
    if (cfg.primaryApiKey) return 'api';
  } catch {
    /* ignore */
  }
  return 'unknown';
}
