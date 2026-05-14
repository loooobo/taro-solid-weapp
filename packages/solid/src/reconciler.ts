import {
  batch,
  createEffect,
  createMemo,
  createRenderEffect,
  createRoot,
  mergeProps as solidMergeProps,
  untrack
} from 'solid-js/dist/solid.js'
import { document, TaroElement, TaroNode } from '@taro-solid-weapp/runtime'

type Accessor<T = unknown> = () => T

const disposers = new WeakMap<TaroNode, () => void>()
const currentValues = new WeakMap<TaroElement, TaroNode[]>()

export function createElement(name: string) {
  return document.createElement(name)
}

export function createTextNode(value: string) {
  return document.createTextNode(value)
}

export function insertNode(parent: TaroElement, node: TaroNode, marker?: TaroNode | null) {
  parent.insertBefore(node, marker ?? null)
  return node
}

export function insert(parent: TaroElement, value: unknown, marker?: TaroNode | null) {
  if (typeof value === 'function') {
    // Universal JSX passes dynamic children as accessors. createRenderEffect is
    // used instead of createEffect so the first mini data tree is produced sync.
    createRenderEffect(() => {
      setDynamic(parent, (value as Accessor)(), marker ?? null)
    })
  } else {
    setDynamic(parent, value, marker ?? null)
  }
}

export function setProp(node: TaroElement, name: string, value: unknown) {
  if (name === 'className') name = 'class'
  if (name === 'ref') {
    use(value as any, node)
    return value
  }
  if (name.startsWith('on') && typeof value === 'function') {
    node.addEventListener(name.slice(2).toLowerCase(), value as any)
    return value
  }
  if (name === 'style' && value && typeof value === 'object') {
    Object.assign(node.style, value)
    return value
  }
  if (name === 'dataset' && value && typeof value === 'object') {
    Object.assign(node.dataset, value)
    return value
  }
  node.setAttribute(name, value)
  return value
}

export function spread(node: TaroElement, props: Record<string, unknown>, _hasChildren = false) {
  for (const key of Object.keys(props)) setProp(node, key, props[key])
}

export function use(fn: ((node: TaroNode) => void) | undefined, node: TaroNode) {
  if (typeof fn === 'function') fn(node)
}

export function createComponent<T>(Component: (props: T) => unknown, props: T) {
  return untrack(() => Component(props))
}

export function mergeProps(...sources: any[]) {
  return solidMergeProps(...sources)
}

export function effect<T>(fn: (prev?: T) => T, value?: T) {
  createEffect<T>(fn, value as T)
}

export function memo<T>(fn: () => T) {
  return createMemo(fn)
}

export function render(code: () => unknown, root: TaroElement) {
  const dispose = createRoot((dispose: () => void) => {
    insert(root, code)
    return dispose
  })
  disposers.set(root, dispose)
  return dispose
}

export function dispose(root: TaroNode) {
  disposers.get(root)?.()
  disposers.delete(root)
}

export { batch }

function setDynamic(parent: TaroElement, value: unknown, marker: TaroNode | null) {
  // Keep the previous dynamic range per parent. This is enough for the current
  // mini subset; keyed reconciliation can replace this later.
  const previous = currentValues.get(parent) ?? []
  for (const node of previous) parent.removeChild(node)
  const next = normalize(value)
  currentValues.set(parent, next)
  for (const node of next) parent.insertBefore(node, marker)
}

function normalize(value: unknown): TaroNode[] {
  if (value == null || value === false || value === true) return []
  if (Array.isArray(value)) return value.flatMap(normalize)
  if (isTaroNode(value)) return [value]
  return [document.createTextNode(String(value))]
}

function isTaroNode(value: unknown): value is TaroNode {
  // App/page bundles can load different copies of the class constructors, so
  // instanceof is too fragile here.
  return !!value && typeof value === 'object' && 'sid' in value && 'childNodes' in value && 'ownerDocument' in value
}
