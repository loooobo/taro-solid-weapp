export type HookCallback = (...args: any[]) => any

class Hooks {
  private readonly taps = new Map<string, HookCallback[]>()

  tap(name: string, cb: HookCallback) {
    const list = this.taps.get(name) ?? []
    list.push(cb)
    this.taps.set(name, list)
  }

  call(name: string, ...args: any[]) {
    const list = this.taps.get(name)
    if (!list?.length) return undefined
    let result: any
    for (const cb of list) {
      const next = cb(...args)
      if (next !== undefined) result = next
    }
    return result
  }

  clear() {
    this.taps.clear()
  }
}

const globalKey = '__solidWeappHooks'
const shared = globalThis as typeof globalThis & { [globalKey]?: Hooks }

// Hooks must be shared by app.js and page.js bundles; otherwise page loaders
// would not see lifecycle hooks registered during app startup.
export const hooks = shared[globalKey] ??= new Hooks()

hooks.tap('getMiniLifecycleImpl', () => ({
  app: ['onLaunch', 'onShow', 'onHide'],
  page: ['onLoad', 'onUnload', 'onReady', 'onShow', 'onHide', [], ['onShareAppMessage', 'onShareTimeline']],
  component: ['attached', 'detached']
}))

hooks.tap('getLifecycle', (instance, lifecycle: string) => instance?.[lifecycle])
