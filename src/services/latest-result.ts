/** 多次读取只提交最新一次的成功结果。更早的调用等待这次结果，不把失效当成成功。 */

export function latestSuccess<T>(options: {
  load: () => Promise<T>
  commit: (value: T) => void
  fail: (error: unknown) => void
}): () => Promise<boolean> {
  let seq = 0
  let tail: Promise<boolean> = Promise.resolve(false)
  return function read(): Promise<boolean> {
    const mine = ++seq
    const box: { run?: Promise<boolean> } = {}
    const run = (async () => {
      try {
        const value = await options.load()
        if (mine !== seq) return tail === box.run ? false : tail
        options.commit(value)
        return true
      } catch (error) {
        if (mine !== seq) return tail === box.run ? false : tail
        options.fail(error)
        return false
      }
    })()
    box.run = run
    tail = run
    return run
  }
}
