// Files opened inside the Android / iOS app. Plugins are loaded only when used (never in a browser).
import { cachedFileName } from '#shared/business/native'

const FOLDER = 'opened-files'

const toBase64 = (blob: Blob) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader()
  reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '')
  reader.onerror = () => reject(reader.error)
  reader.readAsDataURL(blob)
})

export async function openInPhoneViewer(url: string, name: string): Promise<void> {
  const response = await fetch(url, { credentials: 'same-origin' })
  if (!response.ok) throw new Error(`Download failed (${response.status})`)

  const { Directory, Filesystem } = await import('@capacitor/filesystem')
  const { FileViewer } = await import('@capacitor/file-viewer')
  const { uri } = await Filesystem.writeFile({
    path: `${FOLDER}/${cachedFileName(name)}`,
    data: await toBase64(await response.blob()),
    directory: Directory.Cache,
    recursive: true,
  })
  await FileViewer.openDocumentFromLocalPath({ path: uri })
}

/** Removes downloaded documents from the phone (on logout). */
export async function clearOpenedFiles(): Promise<void> {
  try {
    const { Directory, Filesystem } = await import('@capacitor/filesystem')
    await Filesystem.rmdir({ path: FOLDER, directory: Directory.Cache, recursive: true })
  }
  catch {
    // nothing was opened
  }
}
