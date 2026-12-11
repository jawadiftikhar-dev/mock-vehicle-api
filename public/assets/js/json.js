/* Minimal JSON syntax highlighter. Escapes text nodes, keeps it injection-safe. */

const escapeText = value => String(value).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

export function highlightJSON(value) {
  const json = typeof value === 'string' ? value : JSON.stringify(value, null, 2);
  if (!json) return '';
  const pattern = /("(?:\\u[a-fA-F0-9]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(?:true|false)\b|\bnull\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g;
  let out = '';
  let last = 0;
  let match;
  while ((match = pattern.exec(json)) !== null) {
    out += escapeText(json.slice(last, match.index));
    const token = match[0];
    let cls = 'tok-num';
    if (token.startsWith('"')) cls = /:\s*$/.test(token) ? 'tok-key' : 'tok-str';
    else if (token === 'true' || token === 'false') cls = 'tok-bool';
    else if (token === 'null') cls = 'tok-null';
    out += `<span class="${cls}">${escapeText(token)}</span>`;
    last = pattern.lastIndex;
  }
  out += escapeText(json.slice(last));
  return out;
}
