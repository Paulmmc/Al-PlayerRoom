/** 相同代次共享读取。写入使未完成的读取失效，其调用者等待新结果。 */
export function latestSuccess<T>(options: {
  revision: () => number
  load: () => Promise<T>
  commit: (value: T) => void
  fail: (error: unknown) => void
}): () => Promise<boolean> {
  let latest: { revision: number; result: Promise<boolean>; pending: boolean } | undefined

  return function read(): Promise<boolean> {
    const revision = options.revision()
    if (latest?.pending && latest.revision === revision) return latest.result

    const request = { revision, result: Promise.resolve(false), pending: true }
    latest = request
    function superseded() {
      if (latest?.revision !== options.revision()) return read()
      if (latest !== request) return latest.result
    }
    request.result = (async () => {
      try {
        const value = await options.load()
        const replacement = superseded()
        if (replacement) return replacement
        options.commit(value)
        return true
      } catch (error) {
        const replacement = superseded()
        if (replacement) return replacement
        options.fail(error)
        return false
      } finally {
        request.pending = false
      }
    })()
    return request.result
  }
}
