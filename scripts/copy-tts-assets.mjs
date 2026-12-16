import { cp, mkdir, readdir } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const onnxDist = join(root, 'node_modules', 'onnxruntime-web', 'dist')
const onnxTarget = join(root, 'public', 'tts', 'onnx')
const piperBuild = join(root, 'node_modules', '@diffusionstudio', 'piper-wasm', 'build')
const piperTarget = join(root, 'public', 'tts', 'piper')

await mkdir(onnxTarget, { recursive: true })
await mkdir(piperTarget, { recursive: true })

const onnxAssets = (await readdir(onnxDist))
  .filter(name => /^ort-wasm.*\.(mjs|wasm)$/.test(name))
if (!onnxAssets.some(name => name.endsWith('.mjs')) || !onnxAssets.some(name => name.endsWith('.wasm'))) {
  throw new Error('ONNX Runtime browser WASM assets were not found.')
}

await Promise.all(onnxAssets.map(name => cp(join(onnxDist, name), join(onnxTarget, name))))
await Promise.all(['piper_phonemize.data', 'piper_phonemize.wasm'].map(name =>
  cp(join(piperBuild, name), join(piperTarget, name)),
))

console.info(`Copied ${onnxAssets.length + 2} local TTS runtime assets into public/tts.`)
