export default defineEventHandler(async (event) => {
  // The app sends its push token, so this phone stops receiving notifications
  const body = await readBody(event).catch(() => null)
  if (typeof body?.deviceToken === 'string') {
    await prisma.deviceToken.deleteMany({ where: { token: body.deviceToken } })
      .catch(e => console.error('Could not remove the device token:', e))
  }
  await clearUserSession(event)
  return { ok: true }
})
