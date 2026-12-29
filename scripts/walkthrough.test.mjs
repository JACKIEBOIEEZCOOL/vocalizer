import assert from 'node:assert/strict'
import test from 'node:test'
import { walkthrough } from '../cloudflare/walkthrough.ts'

const url = 'https://example.org/walkthrough.mp4'
const assets = { fetch: async () => new Response('abcdefghij', { headers: {
  'Content-Type': 'video/mp4', ETag: '"current"', 'Content-Length': '10',
} }) }
function get(range, headers = {}, method = 'GET') {
  return walkthrough(new Request(url, { method, headers: range ? { Range: range, ...headers } : headers }), assets)
}

test('Video seeking supports closed, open and suffix byte ranges', async () => {
  for (const [range, content, span] of [
    ['0-0', 'a', '0-0'], ['4-7', 'efgh', '4-7'], ['7-', 'hij', '7-9'],
    ['8-100', 'ij', '8-9'], ['-3', 'hij', '7-9'], ['-25', 'abcdefghij', '0-9'],
  ]) {
    const response = await get('bytes=' + range)
    assert.equal(response.status, 206)
    assert.equal(response.headers.get('content-range'), 'bytes ' + span + '/10')
    assert.equal(response.headers.get('content-type'), 'video/mp4')
    assert.equal(await response.text(), content)
  }
})

test('Invalid offsets cannot read outside the video, old validators get a full copy', async () => {
  for (const range of ['10-', '20-25', '4-1', '-0']) {
    const response = await get('bytes=' + range)
    assert.equal(response.status, 416)
    assert.equal(response.headers.get('content-range'), 'bytes */10')
    assert.equal(response.body, null)
  }
  for (const response of [await get(), await get('bytes=0-2,6-8'), await get('bytes=2-', {'If-Range':'"old"'})]) {
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('accept-ranges'), 'bytes')
    assert.equal(await response.text(), 'abcdefghij')
  }
  assert.equal((await get('', {}, 'HEAD')).body, null)
  assert.equal((await get('', {}, 'POST')).status, 405)
})
