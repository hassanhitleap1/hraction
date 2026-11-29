import { fitWithin } from '#shared/business/native'

const KEEP_BELOW = 1024 * 1024 // 1 MB
const MAX_SIDE = 1024

/** Camera photos are often larger than the server's limit, so shrink big ones before uploading. */
export async function shrinkPhoto(file: File): Promise<File> {
  if (file.size <= KEEP_BELOW) return file
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
    const { width, height } = fitWithin(bitmap.width, bitmap.height, MAX_SIDE)
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')!
    context.fillStyle = '#fff' // transparent PNGs would turn black as JPEG
    context.fillRect(0, 0, width, height)
    context.drawImage(bitmap, 0, 0, width, height)
    bitmap.close()
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.85))
    return blob ? new File([blob], 'photo.jpg', { type: 'image/jpeg' }) : file
  }
  catch {
    return file // let the server decide
  }
}
