import { Current } from './current.js'
import { eventHandler } from './dom.js'
import { hooks } from './hooks.js'
import { PAGE_INIT, perf } from './perf.js'

const globalInstancesKey = '__solidWeappPageInstances'
const globalIdKey = '__solidWeappIdSeed'
const shared = globalThis as typeof globalThis & {
  [globalInstancesKey]?: Map<string, any>
  [globalIdKey]?: number
}
const instances = shared[globalInstancesKey] ??= new Map<string, any>()
shared[globalIdKey] ??= 0

// Instance ids must advance globally because app/page/component entries can be
// evaluated independently in the mini-program runtime.
function nextId() {
  shared[globalIdKey] = (shared[globalIdKey] ?? 0) + 1
  return shared[globalIdKey]
}

export function injectPageInstance(inst: any, id: string) {
  const prev = instances.get(id)
  hooks.call('mergePageInstance', prev, inst)
  instances.set(id, inst)
}

export function getPageInstance(id: string) {
  return instances.get(id)
}

export function removePageInstance(id: string) {
  instances.delete(id)
}

export function stringify(obj?: Record<string, unknown>) {
  if (!obj) return ''
  const value = Object.keys(obj).map(key => `${key}=${obj[key]}`).join('&')
  return value ? `?${value}` : ''
}

export function getPath(id: string, options?: Record<string, unknown>) {
  const idx = id.indexOf('?')
  return `${idx > -1 ? id.slice(0, idx) : id}${stringify(options)}`
}

export function safeExecute(path: string, lifecycle: string, ...args: unknown[]) {
  const instance = instances.get(path)
  const func = hooks.call('getLifecycle', instance, lifecycle)
  if (Array.isArray(func)) return func.map(fn => fn.apply(instance, args))[0]
  if (typeof func === 'function') return func.apply(instance, args)
  return undefined
}

export function createPageConfig(component: any, pageName = `page_${nextId()}`, data = { root: { cn: [] } }, pageConfig = {}) {
  const [ONLOAD, ONUNLOAD, ONREADY, ONSHOW, ONHIDE, LIFECYCLES, SIDE_EFFECT_LIFECYCLES] = hooks.call('getMiniLifecycleImpl').page
  let loaded = Promise.resolve()
  let resolveLoaded = () => {}

  const config: any = {
    data,
    config: pageConfig,
    [ONLOAD](options: Record<string, unknown> = {}, cb?: () => void) {
      loaded = new Promise<void>(resolve => {
        resolveLoaded = resolve
      })
      perf.start(PAGE_INIT)
      Current.page = this
      this.config = pageConfig
      const uniqueOptions = { ...options, $taroTimestamp: Date.now() }
      this.$taroPath = getPath(pageName, uniqueOptions)
      this.$taroParams = uniqueOptions
      Current.router = { params: uniqueOptions, path: `/${pageName}`, $taroPath: this.$taroPath }
      // createSolidApp owns the actual Solid render root; page config only
      // supplies the mini page ctx so root.performUpdate can call setData.
      Current.app?.mount?.(component, this.$taroPath, () => {
        const inst = getPageInstance(this.$taroPath)
        if (inst) Object.assign(inst, component)
        safeExecute(this.$taroPath, 'onLoad', uniqueOptions)
        resolveLoaded()
        perf.stop(PAGE_INIT)
        cb?.()
      }, this)
    },
    [ONUNLOAD]() {
      const path = this.$taroPath
      safeExecute(path, 'onUnload')
      Current.app?.unmount?.(path, () => removePageInstance(path))
    },
    [ONREADY]() {
      loaded.then(() => safeExecute(this.$taroPath, 'onReady'))
    },
    [ONSHOW](options = {}) {
      loaded.then(() => {
        Current.page = this
        safeExecute(this.$taroPath, 'onShow', options)
      })
    },
    [ONHIDE]() {
      safeExecute(this.$taroPath, 'onHide')
      if (Current.page === this) Current.page = null
    },
    eh: eventHandler
  }

  for (const lifecycle of LIFECYCLES as string[]) {
    config[lifecycle] = function (...args: unknown[]) {
      return safeExecute(this.$taroPath, lifecycle, ...args)
    }
  }

  for (const lifecycle of SIDE_EFFECT_LIFECYCLES as string[]) {
    if (component?.[lifecycle] || pageConfig?.[lifecycle.replace(/^on/, 'enable') as keyof typeof pageConfig]) {
      config[lifecycle] = function (...args: unknown[]) {
        return safeExecute(this.$taroPath, lifecycle, ...args)
      }
    }
  }

  hooks.call('modifyPageObject', config)
  return config
}

export function createComponentConfig(component: any, componentName = `component_${nextId()}`, data = { root: { cn: [] } }) {
  const [ATTACHED, DETACHED] = hooks.call('getMiniLifecycleImpl').component
  return {
    data,
    [ATTACHED](this: any) {
      const path = getPath(componentName, { id: this.getPageId?.() ?? nextId() })
      this.$taroPath = path
      Current.app?.mount?.(component, path, undefined, this)
    },
    [DETACHED](this: any) {
      Current.app?.unmount?.(this.$taroPath ?? componentName)
    },
    methods: { eh: eventHandler }
  }
}
