// Start the editor from a link, so a web page can open it with words or a sample:
//   #text=Your%20words           -> a fresh sign with those words
//   #project=<base64url JSON>    -> an editable sample project (checked by readProject)
// The hash is read in the browser and never sent to a server.
import { validText } from './text-layout.js';
export const MAX_LINK_LENGTH = 16000;
function fromBase64Url(s) {
  if (!/^[A-Za-z0-9_-]+={0,2}$/.test(s)) throw Error('Invalid project link.');
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '').padEnd(Math.ceil(s.replace(/=+$/, '').length / 4) * 4, '='));
  return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(b, c => c.charCodeAt(0)));
}
export function toBase64Url(text) {
  const bytes = new TextEncoder().encode(text);
  let b = ''; for (const x of bytes) b += String.fromCharCode(x);
  return btoa(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
// Returns null, {text}, {project} (raw, not yet validated) or {error}.
export function readDeepLink(hash) {
  if (typeof hash !== 'string' || hash.length < 2 || hash[0] !== '#') return null;
  if (hash.length > MAX_LINK_LENGTH) return { error: 'This link is too long to open.' };
  let params;
  try { params = new URLSearchParams(hash.slice(1)); } catch { return null; }
  if (params.has('project')) {
    try { const project = JSON.parse(fromBase64Url(params.get('project'))); if (!project || typeof project !== 'object' || Array.isArray(project)) throw Error(); return { project }; }
    catch { return { error: 'This sample link could not be read.' }; }
  }
  if (params.has('text')) {
    const text = params.get('text').replace(/\r\n?/g, '\n').replace(/^[ \n]+|[ \n]+$/g, '');
    if (!text) return null;
    if (!validText(text)) return { error: 'Signs can have up to 24 characters and four lines. Shorten the words and try again.' };
    return { text };
  }
  return null;
}
export const hasDeepLink = (hash = location.hash) => !!readDeepLink(hash);
