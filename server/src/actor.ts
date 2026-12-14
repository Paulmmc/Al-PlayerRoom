export function currentUser() {
  const id = process.env.PLAYERROOM_USER?.trim()
  return id || 'p-me'
}
