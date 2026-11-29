import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isChatter } from '../public/bskypost.js';

const post = (text, extra = {}) => ({ platform: 'bluesky', kind: 'post', text, ...extra });

test('isChatter: contact requests and short @mentions are chatter', () => {
  assert.ok(isChatter(post('@julianmischi.bsky.social Bonjour, pourriez-vous me suivre pour contact en DM ? Merci.')));
  assert.ok(isChatter(post('@a.bsky.social @b.bsky.social merci beaucoup !')));
  assert.ok(isChatter(post('Bonjour, pouvez-vous m\'écrire en MP ? Merci')));
  assert.ok(isChatter(post('@x.bsky.social Bravo !')));
});

test('isChatter: informative posts are kept', () => {
  assert.ok(!isChatter(post('Grève reconduite demain à la SNCF, la CGT appelle à manifester.')));
  assert.ok(!isChatter(post('@x.bsky.social ' + 'Le gouvernement vient de dégainer le 49.3 sur le budget de la Sécu, '.repeat(4))));
  assert.ok(!isChatter(post('@x.bsky.social regardez', { external: { uri: 'https://example.org' } })));
  assert.ok(!isChatter(post('@x.bsky.social regardez', { images: [{ thumb: 't' }] })));
  assert.ok(!isChatter(post('@x.bsky.social', { kind: 'video', video: { type: 'hls' } })));
  assert.ok(!isChatter({ platform: 'rss', kind: 'article', text: '@x me suivre' }));
});
