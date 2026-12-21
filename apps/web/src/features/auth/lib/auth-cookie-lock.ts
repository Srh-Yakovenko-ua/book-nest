const AUTH_COOKIE_LOCK = "booknest-auth-refresh";

let lastWrite: Promise<unknown> = Promise.resolve();

export async function runWithAuthCookieLock<T>(write: () => Promise<T>) {
  if (typeof navigator !== "undefined" && navigator.locks != null) {
    return navigator.locks.request(AUTH_COOKIE_LOCK, write);
  }

  const currentWrite = lastWrite.then(write);
  lastWrite = currentWrite.catch(() => undefined);
  return currentWrite;
}
