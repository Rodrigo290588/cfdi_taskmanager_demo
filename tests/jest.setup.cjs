const path = require('node:path')
const dotenv = require('dotenv')
const { ReadableStream } = require('node:stream/web')
const { TextDecoder, TextEncoder } = require('node:util')
const { MessageChannel, MessagePort } = require('node:worker_threads')

// Always use the isolated test database, even if the terminal exports a dev URL.
dotenv.config({ path: path.resolve(__dirname, '../.env.test'), override: true })

Object.assign(globalThis, {
  TextDecoder,
  TextEncoder,
  ReadableStream,
  MessageChannel,
  MessagePort,
})

const { Headers, Request, Response } = require('undici')

Object.assign(globalThis, {
  Headers,
  Request,
  Response,
})
