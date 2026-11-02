import { createServer } from 'node:http'
import { readFileSync, statSync } from 'node:fs'
import { resolve } from 'node:path'

const file = resolve('public/media/qingmingshanghetu')
const size = statSync(file).size
const data = readFileSync(file)

/** Serve the demo track under different header combinations for diagnosis. */
const server = createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost')
  const mode = url.searchParams.get('mode') ?? 'plain'
  const range = req.headers.range

  const headers = {
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'public, max-age=3600',
  }
  if (mode === 'octet') headers['Content-Type'] = 'application/octet-stream'
  else if (mode === 'octet-nosniff') {
    headers['Content-Type'] = 'application/octet-stream'
    headers['X-Content-Type-Options'] = 'nosniff'
  } else if (mode === 'audio') headers['Content-Type'] = 'audio/mpeg'
  else if (mode === 'mp3-nosniff') {
    headers['Content-Type'] = 'audio/mpeg'
    headers['X-Content-Type-Options'] = 'nosniff'
  }

  if (range) {
    const match = /bytes=(\d+)-(\d*)/.exec(range)
    const start = Number(match?.[1] ?? 0)
    const end = match?.[2] ? Number(match[2]) : size - 1
    headers['Content-Range'] = `bytes ${start}-${end}/${size}`
    headers['Content-Length'] = String(end - start + 1)
    res.writeHead(206, headers)
    res.end(data.subarray(start, end + 1))
    return
  }

  headers['Content-Length'] = String(size)
  res.writeHead(200, headers)
  res.end(data)
})

server.listen(4322, '127.0.0.1', () => console.log('diag server on 4322'))
