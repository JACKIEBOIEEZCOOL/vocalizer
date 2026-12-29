// The static asset handler returned 200 for range requests. Browsers need 206
// to jump to the README chapters before the entire MP4 is buffered.
export async function walkthrough(request: Request, assets: Pick<Fetcher, 'fetch'>) {
  if (request.method !== 'GET' && request.method !== 'HEAD')
    return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } })

  const url = new URL(request.url)
  url.search = ''
  const file = await assets.fetch(url.toString())
  if (file.status !== 200) return file
  const headers = new Headers(file.headers)
  headers.set('Accept-Ranges', 'bytes')
  const range = request.headers.get('Range')
  const validator = request.headers.get('If-Range')
  const match = range && /^bytes=(\d*)-(\d*)$/i.exec(range.trim())
  if (request.method === 'HEAD' || !match || (!match[1] && !match[2]) ||
      (validator && validator !== headers.get('ETag'))) {
    return new Response(request.method === 'HEAD' ? null : file.body, { headers })
  }

  // Only the small, bundled walkthrough is served here. No user uploads.
  const bytes = await file.arrayBuffer()
  const size = bytes.byteLength
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]))
  const end = match[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1
  headers.delete('Content-Length')
  if (start > end || start >= size) {
    headers.set('Content-Range', `bytes */${size}`)
    return new Response(null, { status: 416, headers })
  }
  headers.set('Content-Range', `bytes ${start}-${end}/${size}`)
  return new Response(new Uint8Array(bytes, start, end - start + 1), { status: 206, headers })
}
