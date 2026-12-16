import { z } from 'zod'

const schema = z.object({
  text: z.string().trim().min(1).max(1500),
})

// Proxies to the local Chatterbox server in tts-server/ (free, runs on this machine).
export default defineEventHandler(async (event) => {
  await requireUser(event)
  const { text } = schema.parse(await readBody(event))
  const baseUrl = useRuntimeConfig(event).localTtsUrl

  let response: Response
  try {
    response = await fetch(`${baseUrl}/tts`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text, language: 'ar' }),
      signal: AbortSignal.timeout(90_000),
    })
  }
  catch {
    throw createError({ statusCode: 503, statusMessage: 'Local TTS server is not running' })
  }
  if (!response.ok) {
    throw createError({ statusCode: 502, statusMessage: `Local TTS failed (${response.status})` })
  }

  setHeader(event, 'content-type', 'audio/wav')
  setHeader(event, 'cache-control', 'no-store')
  return Buffer.from(await response.arrayBuffer())
})
