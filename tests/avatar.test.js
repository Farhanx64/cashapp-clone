import test from 'node:test'
import assert from 'node:assert/strict'
import { extractAvatar } from '../cashapp-avatar.js'
const image = 'https://franklin-assets.s3.amazonaws.com/apps/imgs/example.jpeg'
test('reads nested profile JSON and handles braces and escaped quotes in names', () => {
  assert.equal(extractAvatar('var profile = ' + JSON.stringify({display_name: 'A } "B', avatar: {image_url: image}}) + ';'), image)
})
test('missing, malformed, or untrusted avatar URLs return null', () => {
  for (const s of ['', 'var profile = {', 'var profile = {}', 'var profile = {bad}', 'var profile = {"avatar":{"image_url":"http://localhost/a"}}']) assert.equal(extractAvatar(s), null)
})
