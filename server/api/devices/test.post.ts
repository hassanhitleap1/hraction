// Sends me a test notification: saved in the database (the bell) and pushed to all my devices.
// Waits for Firebase, so the page can show whether it really reached the devices.
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  if ((await getUserSession(event)).impersonator) {
    fail(403, 'forbidden')
  }
  return notifyAndWait([user.id], 'push_test', {}, '/notifications')
})
