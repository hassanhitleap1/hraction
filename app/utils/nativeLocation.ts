// The phone's location for check in / check out, from the app's own Android plugin
// (android/app/src/main/java/com/actiongroup/hr/HrLocationPlugin.java). Never used in a browser.

export interface PhonePosition {
  latitude: number
  longitude: number
  accuracy: number | null
  /** True when a mock-location (fake GPS) app is supplying the location */
  isMock: boolean
}

interface HrLocationPlugin {
  checkPermissions(): Promise<{ location: 'prompt' | 'prompt-with-rationale' | 'granted' | 'denied' }>
  requestPermissions(): Promise<{ location: 'prompt' | 'prompt-with-rationale' | 'granted' | 'denied' }>
  getCurrentPosition(): Promise<PhonePosition>
}

/** Error codes the page translates: attendance.locationErrors.<code> */
export type PhoneLocationError = 'PERMISSION_DENIED' | 'LOCATION_DISABLED' | 'NO_LOCATION' | 'UPDATE_APP'

export class PhoneLocationFailure extends Error {
  constructor(public code: PhoneLocationError) {
    super(code)
  }
}

export async function phonePosition(): Promise<PhonePosition> {
  const { Capacitor, registerPlugin } = await import('@capacitor/core')
  // Installed before attendance existed: the plugin is missing until the app is updated
  if (!Capacitor.isPluginAvailable('HrLocation')) throw new PhoneLocationFailure('UPDATE_APP')
  const HrLocation = registerPlugin<HrLocationPlugin>('HrLocation')
  try {
    let { location } = await HrLocation.checkPermissions()
    if (location === 'prompt' || location === 'prompt-with-rationale') {
      ;({ location } = await HrLocation.requestPermissions())
    }
    if (location !== 'granted') throw new PhoneLocationFailure('PERMISSION_DENIED')
    return await HrLocation.getCurrentPosition()
  }
  catch (e) {
    if (e instanceof PhoneLocationFailure) throw e
    const code = (e as { code?: string })?.code
    throw new PhoneLocationFailure(code === 'PERMISSION_DENIED' || code === 'LOCATION_DISABLED' ? code : 'NO_LOCATION')
  }
}
