export { Current, getCurrentInstance } from './current.js'
export type { CurrentRouter, CurrentState, MiniInstance, RuntimeApp, RuntimeComponent } from './current.js'
export {
  createEvent,
  document,
  eventHandler,
  eventSource,
  normalizeEventName,
  TaroElement,
  TaroEvent,
  TaroNode,
  TaroRootElement,
  TaroText
} from './dom.js'
export type { MiniDataNode, MiniEventPayload } from './dom.js'
export {
  createComponentConfig,
  createPageConfig,
  getPageInstance,
  getPath,
  injectPageInstance,
  removePageInstance,
  safeExecute,
  stringify
} from './dsl.js'
export { hooks } from './hooks.js'
export { nextTick } from './next-tick.js'
export { PAGE_INIT, perf } from './perf.js'
export { taroWindowProvider, window } from './window.js'
