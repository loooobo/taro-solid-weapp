let sidSeed = 0

export interface MiniDataNode {
  sid: string
  uid?: string
  nn: string
  cn?: MiniDataNode[]
  v?: string
  cl?: string
  st?: string
  dataset?: Record<string, unknown>
  [key: string]: unknown
}

export class TaroEvent {
  bubbles = true
  cancelBubble = false
  defaultPrevented = false
  currentTarget: TaroElement | null = null
  target: TaroElement | null

  constructor(
    public type: string,
    init: { target?: TaroElement | null; detail?: unknown } = {}
  ) {
    this.target = init.target ?? null
    this.detail = init.detail
  }

  detail: unknown

  stopPropagation() {
    this.cancelBubble = true
  }

  preventDefault() {
    this.defaultPrevented = true
  }
}

export type EventListener = (event: TaroEvent) => void

export class TaroNode {
  readonly sid = `s${++sidSeed}`
  parentNode: TaroElement | null = null
  childNodes: TaroNode[] = []
  ownerDocument: TaroDocument

  constructor(ownerDocument: TaroDocument) {
    this.ownerDocument = ownerDocument
    this.ownerDocument.register(this)
  }

  appendChild<T extends TaroNode>(node: T): T {
    return this.insertBefore(node, null)
  }

  insertBefore<T extends TaroNode>(node: T, marker: TaroNode | null): T {
    if (node.parentNode) node.parentNode.removeChild(node)
    const index = marker ? this.childNodes.indexOf(marker) : -1
    if (index >= 0) this.childNodes.splice(index, 0, node)
    else this.childNodes.push(node)
    node.parentNode = this as unknown as TaroElement
    this.markDirty()
    return node
  }

  removeChild<T extends TaroNode>(node: T): T {
    const index = this.childNodes.indexOf(node)
    if (index >= 0) {
      this.childNodes.splice(index, 1)
      node.parentNode = null
      this.markDirty()
    }
    return node
  }

  replaceChildren(...nodes: TaroNode[]) {
    for (const child of [...this.childNodes]) this.removeChild(child)
    for (const node of nodes) this.appendChild(node)
  }

  get textContent(): string {
    return this.childNodes.map(child => child.textContent).join('')
  }

  set textContent(value: string) {
    this.replaceChildren(this.ownerDocument.createTextNode(value))
  }

  protected markDirty() {
    let node: TaroNode | null = this
    let root: TaroRootElement | null = null
    if (node instanceof TaroRootElement) root = node
    while (node.parentNode) node = node.parentNode
    let current: TaroNode | null = this
    while (current) {
      // Prefer the nearest page root with a mini-program ctx; the app root has
      // no setData target and should not swallow nested page updates.
      if (current instanceof TaroRootElement && current.ctx) root = current
      current = current.parentNode
    }
    root?.performUpdate()
  }

  toJSON(): MiniDataNode {
    return {
      sid: this.sid,
      nn: 'node',
      cn: this.childNodes.map(child => child.toJSON())
    }
  }
}

export class TaroText extends TaroNode {
  nodeName = '#text'

  constructor(ownerDocument: TaroDocument, public nodeValue: string) {
    super(ownerDocument)
  }

  override get textContent() {
    return this.nodeValue
  }

  override set textContent(value: string) {
    this.nodeValue = value
    this.markDirty()
  }

  override toJSON(): MiniDataNode {
    return {
      sid: this.sid,
      nn: '#text',
      v: this.nodeValue
    }
  }
}

export class TaroElement extends TaroNode {
  attributes: Record<string, unknown> = {}
  dataset: Record<string, unknown> = {}
  style: Record<string, string | number> = {}
  private styleText = ''
  private readonly listeners = new Map<string, Set<EventListener>>()

  constructor(ownerDocument: TaroDocument, public nodeName: string) {
    super(ownerDocument)
  }

  get id() {
    return String(this.attributes.id ?? '')
  }

  set id(value: string) {
    this.setAttribute('id', value)
  }

  get className() {
    return String(this.attributes.class ?? this.attributes.className ?? '')
  }

  set className(value: string) {
    this.setAttribute('class', value)
  }

  setAttribute(name: string, value: unknown) {
    if (name === 'className') name = 'class'
    if (value == null) {
      this.removeAttribute(name)
      return
    }
    if (name === 'style') {
      this.setStyle(value)
      return
    }
    if (name === 'dataset') {
      this.setDataset(value)
      return
    }
    name = normalizeAttributeName(name)
    this.attributes[name] = value
    if (name === 'id' && typeof value === 'string') this.ownerDocument.indexId(value, this)
    if (name.startsWith('data-')) this.dataset[toDatasetKey(name.slice(5))] = value
    this.markDirty()
  }

  getAttribute(name: string) {
    return this.attributes[name]
  }

  removeAttribute(name: string) {
    if (name === 'className') name = 'class'
    if (name === 'style') {
      this.style = {}
      this.styleText = ''
    }
    if (name === 'dataset') this.dataset = {}
    name = normalizeAttributeName(name)
    if (name.startsWith('data-')) delete this.dataset[toDatasetKey(name.slice(5))]
    delete this.attributes[name]
    this.markDirty()
  }

  setStyle(value: unknown) {
    if (typeof value === 'string') {
      this.style = {}
      this.styleText = value
    } else if (value && typeof value === 'object') {
      this.styleText = ''
      this.style = {}
      for (const [key, styleValue] of Object.entries(value as Record<string, unknown>)) {
        if (styleValue != null && styleValue !== false) this.style[key] = styleValue as string | number
      }
    } else {
      this.style = {}
      this.styleText = ''
    }
    this.markDirty()
  }

  setDataset(value: unknown) {
    this.dataset = {}
    if (value && typeof value === 'object') {
      for (const [key, datasetValue] of Object.entries(value as Record<string, unknown>)) {
        if (datasetValue != null) this.dataset[toDatasetKey(key)] = datasetValue
      }
    }
    this.markDirty()
  }

  addEventListener(type: string, listener: EventListener) {
    const name = normalizeEventName(type)
    const list = this.listeners.get(name) ?? new Set<EventListener>()
    list.add(listener)
    this.listeners.set(name, list)
  }

  removeEventListener(type: string, listener: EventListener) {
    this.listeners.get(normalizeEventName(type))?.delete(listener)
  }

  dispatchEvent(event: TaroEvent) {
    if (!event.target) event.target = this
    event.currentTarget = this
    const list = this.listeners.get(normalizeEventName(event.type))
    if (list) {
      for (const listener of [...list]) listener(event)
    }
    if (event.bubbles && !event.cancelBubble && this.parentNode) {
      this.parentNode.dispatchEvent(event)
    }
    return !event.defaultPrevented
  }

  override toJSON(): MiniDataNode {
    const data: MiniDataNode = {
      sid: this.sid,
      uid: this.id || this.sid,
      nn: this.nodeName,
      cn: this.childNodes.map(child => child.toJSON())
    }

    if (this.className) data.cl = this.className
    const style = this.styleText || stringifyStyle(this.style)
    if (style) data.st = style
    if (Object.keys(this.dataset).length) data.dataset = { ...this.dataset }

    for (const [key, value] of Object.entries(this.attributes)) {
      if (key === 'id' || key === 'class' || key === 'className' || key === 'style' || key === 'dataset') continue
      data[key] = value
    }

    return data
  }
}

export class TaroRootElement extends TaroElement {
  ctx: { setData?: (data: Record<string, unknown>, cb?: () => void) => void } | null = null
  private pending = false

  constructor(ownerDocument: TaroDocument, id: string) {
    super(ownerDocument, 'root')
    this.id = id
  }

  performUpdate(force = false, cb?: () => void) {
    if (!this.ctx?.setData) {
      cb?.()
      return
    }

    const commit = () => {
      this.pending = false
      this.ctx?.setData?.({ root: this.toJSON() }, cb)
    }

    if (force) {
      commit()
      return
    }

    if (!this.pending) {
      this.pending = true
      queueMicrotask(commit)
    }
  }
}

export class TaroDocument {
  private readonly ids = new Map<string, TaroElement>()
  private readonly sids = new Map<string, TaroNode>()
  readonly documentElement: TaroRootElement

  constructor() {
    this.documentElement = new TaroRootElement(this, 'app')
  }

  createElement(name: string) {
    if (name === 'root') return new TaroRootElement(this, `root-${sidSeed + 1}`)
    return new TaroElement(this, name)
  }

  createTextNode(text: string) {
    return new TaroText(this, text)
  }

  getElementById<T extends TaroElement = TaroElement>(id: string): T | null {
    return (this.ids.get(id) as T | undefined) ?? null
  }

  getElementBySid<T extends TaroNode = TaroNode>(sid: string): T | null {
    return (this.sids.get(sid) as T | undefined) ?? null
  }

  register(node: TaroNode) {
    this.sids.set(node.sid, node)
  }

  indexId(id: string, el: TaroElement) {
    this.ids.set(id, el)
  }
}

const globalDocumentKey = '__solidWeappDocument'
const sharedDocument = globalThis as typeof globalThis & { [globalDocumentKey]?: TaroDocument }

// Shared document keeps sid/id lookup stable when app and page code are loaded
// from different entry bundles.
export const document = sharedDocument[globalDocumentKey] ??= new TaroDocument()

export function createEvent(type: string, init?: { target?: TaroElement | null; detail?: unknown }) {
  return new TaroEvent(type, init)
}

export const eventSource = {
  document,
  get(sid: string) {
    return document.getElementBySid(sid)
  }
}

export function eventHandler(mpEvent: any) {
  // WXML events only give us data-sid, so bridge back to the in-memory node
  // before dispatching through the DOM-style bubbling path.
  const sid = mpEvent?.currentTarget?.dataset?.sid ?? mpEvent?.target?.dataset?.sid
  const targetSid = mpEvent?.target?.dataset?.sid ?? sid
  if (sid && targetSid && sid !== targetSid) return
  const current = targetSid ? document.getElementBySid<TaroElement>(targetSid) : sid ? document.getElementBySid<TaroElement>(sid) : null
  const target = targetSid ? document.getElementBySid<TaroElement>(targetSid) : current
  if (!current) return
  const event = createEvent(mpEvent.type, { target, detail: mpEvent.detail })
  current.dispatchEvent(event)
}

export function normalizeEventName(type: string) {
  return type
    .replace(/^(on|bind|catch):?/i, '')
    .replace(/^catch/i, '')
    .toLowerCase()
}

function normalizeAttributeName(name: string) {
  if (name.startsWith('data-')) return name
  return name.replace(/-([a-z])/g, (_, char: string) => char.toUpperCase())
}

function toDatasetKey(value: string) {
  return value.replace(/-([a-z])/g, (_, char: string) => char.toUpperCase())
}

function stringifyStyle(style: Record<string, string | number>) {
  return Object.entries(style)
    .map(([key, value]) => `${key.replace(/[A-Z]/g, char => `-${char.toLowerCase()}`)}:${value}`)
    .join(';')
}
