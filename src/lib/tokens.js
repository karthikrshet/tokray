// Token estimation for text we only see as characters (tool results, instruction files).
// ~4 characters per token is the usual rule of thumb for English and code.

export const CHARS_PER_TOKEN = 4;

export function estimateTokens(text) {
  if (text == null) return 0;
  const s = typeof text === 'string' ? text : JSON.stringify(text);
  return Math.ceil(s.length / CHARS_PER_TOKEN);
}

/** Flatten Anthropic-style content (string | [{type:'text', text}] | nested tool_result) to text. */
export function contentText(content) {
  if (content == null) return '';
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) return content.map(contentText).join('\n');
  if (typeof content === 'object') {
    if (typeof content.text === 'string') return content.text;
    if (content.type === 'image') return '[image]'.padEnd(6000, ' '); // images cost ~1.5k tokens
    if (content.content !== undefined) return contentText(content.content);
  }
  return '';
}
