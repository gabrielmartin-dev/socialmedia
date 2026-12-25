// Text helpers: HTML stripping, summaries. normalize / truncate / escapeRegex live in
// public/norm.js, tokens / jaccard in public/similar.js (shared with the browser).

import { normalize } from '../../public/norm.js';
export { normalize, escapeRegex, truncate } from '../../public/norm.js';
export { tokens, jaccard } from '../../public/similar.js';

const ENTITIES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', hellip: '…', ndash: '–', mdash: '—',
  laquo: '«', raquo: '»', eacute: 'é', egrave: 'è', ecirc: 'ê', agrave: 'à', acirc: 'â',
  ccedil: 'ç', ocirc: 'ô', icirc: 'î', ucirc: 'û', ugrave: 'ù', euml: 'ë', iuml: 'ï',
};

export function decodeEntities(s) {
  return String(s ?? '').replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, code) => {
    if (code[0] === '#') {
      const n = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : m;
    }
    return ENTITIES[code.toLowerCase()] ?? m;
  });
}

export function stripHtml(html) {
  const noTags = String(html ?? '')
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<[^>]+>/g, ' ');
  return decodeEntities(noTags).replace(/[ \t\r\f\v]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();
}

// Endings that feeds append to every summary: WordPress / SPIP notices and « read more » links.
const TRAILERS = [
  /\s*The post\s.{1,300}?\sappeared first on\s.{1,200}$/is,
  /\s*(?:L['’]article|Cet article|Le billet)\s.{1,300}?\s(?:est apparu en premier sur|a été publié en premier sur|est paru en premier sur)\s.{1,200}$/is,
  // Only after the end of a sentence, and only a short tail: « Lire la suite des événements… » stays.
  /(?<=[.…!?»)\]])\s*(?:Lire la suite|Lire l['’]article(?: complet)?|Lire plus|La suite|Continuer la lecture|Continue reading|Read more|Read the full (?:story|article)|Keep reading)\b[^\n]{0,40}$/i,
];

/**
 * A feed's summary without its boilerplate: « The post … appeared first on … », « Lire la
 * suite », « […] », the title repeated at the start, or Hacker News' « Article URL: … Points: … ».
 * '' when nothing remains (or when the summary is only the title).
 */
export function cleanSummary(text, title = '') {
  let t = String(text ?? '').trim();
  if (!t) return '';
  if (/^Article URL:\s*\S+/i.test(t) && /Comments URL:/i.test(t)) return '';
  let prev;
  do {
    prev = t;
    for (const re of TRAILERS) t = t.replace(re, '');
    t = t.replace(/\s*(?:\[(?:…|\.\.\.)\]|\((?:…|\.\.\.)\)|\[\s*\]|→|>>)\s*$/u, (m) => (/[….]/.test(m) ? '…' : '')).trim();
  } while (t !== prev);
  const ti = String(title ?? '').trim();
  if (ti) {
    if (normalize(t) === normalize(ti)) return '';
    if (normalize(t).startsWith(normalize(ti)) && t.length > ti.length + 20) t = t.slice(ti.length).replace(/^[\s:.\-–—|]+/, '');
  }
  return t === '…' ? '' : t;
}
