/**
 * Click handler for links to protected files (PDF, Word, images).
 * In a browser the link works as usual. The app downloads the file with the login cookie
 * and opens it in the phone's viewer, because an external browser would not be logged in.
 */
export function useOpenFile() {
  const native = useNativeApp()
  const { t } = useI18n()
  let busy = false

  return async (event: MouseEvent, url: string, name: string) => {
    if (!native) return
    event.preventDefault()
    if (busy) return
    busy = true
    try {
      await openInPhoneViewer(url, name)
    }
    catch (e) {
      console.warn('Could not open the file', e)
      alert(t('common.openFileError'))
    }
    finally {
      busy = false
    }
  }
}
