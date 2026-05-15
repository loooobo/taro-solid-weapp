import { createSignal } from 'solid-js/dist/solid.js'
import { describe, expect, it, vi } from 'vitest'
import { createComponentConfig, createEvent, createPageConfig, document, eventHandler, getPageInstance } from '@taro-solid-weapp/runtime'
import { createSolidApp } from './runtime.js'
import { createComponent, createElement, insert, setProp } from './reconciler.js'

describe('Solid app and page bridge', () => {
  it('mounts a page, updates signal text and handles mini events', async () => {
    vi.stubGlobal('App', (config: any) => config)
    vi.stubGlobal('Page', (config: any) => config)

    createSolidApp(() => null, {})

    function PageComponent() {
      const [count, setCount] = createSignal(0)
      const button = createElement('button')
      setProp(button, 'onTap', () => setCount(count() + 1))
      insert(button, () => `count:${count()}`)
      return button
    }

    const page = createPageConfig(PageComponent, 'pages/index/index', { root: { cn: [] } }, {})
    const ctx = {
      data: {},
      setData: vi.fn(function (this: any, data: Record<string, unknown>, cb?: () => void) {
        this.data = { ...this.data, ...data }
        cb?.()
      })
    }

    page.onLoad.call(ctx, {})
    await flush()

    let button = findNode((ctx.data as any).root, 'button')
    expect(button?.cn?.[0]?.v).toBe('count:0')

    eventHandler({
      type: 'tap',
      currentTarget: { dataset: { sid: button?.sid } },
      target: { dataset: { sid: button?.sid } }
    })
    await flush()

    button = findNode((ctx.data as any).root, 'button')
    expect(button?.cn?.[0]?.v).toBe('count:1')
  })

  it('normalizes JSX props for class, style, dataset, boolean attrs and catch events', () => {
    const parent = createElement('view')
    const button = createElement('button')
    const childListener = vi.fn()
    const parentListener = vi.fn()
    parent.appendChild(button)

    setProp(button, 'className', 'primary')
    setProp(button, 'style', { backgroundColor: 'red' })
    setProp(button, 'dataset', { itemId: 7 })
    setProp(button, 'disabled', false)
    setProp(button, 'open-type', 'getPhoneNumber')
    setProp(parent, 'onTap', parentListener)
    setProp(button, 'onCatchTap', childListener)

    expect(button.toJSON()).toMatchObject({
      cl: 'primary',
      st: 'background-color:red',
      dataset: { itemId: 7 },
      openType: 'getPhoneNumber'
    })
    expect(button.toJSON().disabled).toBeUndefined()

    button.dispatchEvent(createEvent('tap'))
    expect(childListener).toHaveBeenCalledOnce()
    expect(parentListener).not.toHaveBeenCalled()
  })

  it('runs page lifecycle hooks around mount and unload', async () => {
    createSolidApp(() => null, {})

    const calls: string[] = []
    const lifecycle = {
      onLoad: vi.fn(() => calls.push('onLoad')),
      onReady: vi.fn(() => calls.push('onReady')),
      onShow: vi.fn(() => calls.push('onShow')),
      onHide: vi.fn(() => calls.push('onHide')),
      onUnload: vi.fn(() => calls.push('onUnload'))
    }

    function PageComponent() {
      const view = createElement('view')
      insert(view, 'life')
      return view
    }
    Object.assign(PageComponent, lifecycle)

    const page = createPageConfig(PageComponent, 'pages/lifecycle/index', { root: { cn: [] } }, {})
    const ctx = miniCtx()

    page.onLoad.call(ctx, { foo: 'bar' })
    page.onReady.call(ctx)
    expect(lifecycle.onReady).not.toHaveBeenCalled()

    await flush()
    expect(calls).toEqual(['onLoad', 'onReady'])
    expect(lifecycle.onLoad).toHaveBeenCalledWith(expect.objectContaining({ foo: 'bar' }))

    page.onShow.call(ctx, { scene: 1001 })
    await flush()
    page.onHide.call(ctx)

    const path = ctx.$taroPath
    expect(getPageInstance(path)).toBeTruthy()
    page.onUnload.call(ctx)

    expect(calls).toEqual(['onLoad', 'onReady', 'onShow', 'onHide', 'onUnload'])
    expect(lifecycle.onShow).toHaveBeenCalledWith({ scene: 1001 })
    expect(getPageInstance(path)).toBeUndefined()
  })

  it('mounts and unmounts a component config with its mini component instance', async () => {
    const app = createSolidApp(() => null, {})
    const unmount = vi.spyOn(app, 'unmount')

    function ComponentView() {
      const view = createElement('view')
      insert(view, 'component ready')
      return view
    }

    const component = createComponentConfig(ComponentView, 'components/card/card', { root: { cn: [] } })
    const ctx = miniCtx({
      getPageId: () => 'host-page'
    })

    component.attached.call(ctx)
    await flush()

    expect(ctx.$taroPath).toBe('components/card/card?id=host-page')
    expect(ctx.setData).toHaveBeenCalledWith(expect.objectContaining({ root: expect.any(Object) }), expect.any(Function))
    expect(collectText(ctx.data.root).join('')).toContain('component ready')

    component.detached.call(ctx)
    expect(unmount).toHaveBeenCalledWith(ctx.$taroPath)
  })

  it('renders a Solid component with signal props inside a page', async () => {
    createSolidApp(() => null, {})

    function Card(props: { label: () => string; onTap: () => void }) {
      const button = createElement('button')
      setProp(button, 'onTap', props.onTap)
      insert(button, props.label)
      return button
    }

    function PageComponent() {
      const [count, setCount] = createSignal(0)
      return createComponent(Card, {
        label: () => `solid card:${count()}`,
        onTap: () => setCount(count() + 1)
      })
    }

    const page = createPageConfig(PageComponent, 'pages/solid-component/index', { root: { cn: [] } }, {})
    const ctx = miniCtx()

    page.onLoad.call(ctx, {})
    await flush()

    let button = findNode(ctx.data.root, 'button')
    expect(collectText(button).join('')).toBe('solid card:0')

    tap(button)
    await flush()

    button = findNode(ctx.data.root, 'button')
    expect(collectText(button).join('')).toBe('solid card:1')
  })

  it('updates dynamic list text after append, remove and reorder', async () => {
    createSolidApp(() => null, {})

    function PageComponent() {
      const [items, setItems] = createSignal(['a', 'b', 'c'])
      let step = 0
      const root = createElement('view')
      const button = createElement('button')
      const list = createElement('view')

      setProp(button, 'onTap', () => {
        if (step === 0) setItems([...items(), 'd'])
        else if (step === 1) setItems(items().filter(item => item !== 'b'))
        else setItems(['c', 'a', 'd'])
        step += 1
      })

      insert(button, 'next')
      insert(list, () => items().map(item => {
        const text = createElement('text')
        insert(text, item)
        return text
      }))
      insert(root, [button, list])
      return root
    }

    const page = createPageConfig(PageComponent, 'pages/list/index', { root: { cn: [] } }, {})
    const ctx = miniCtx()

    page.onLoad.call(ctx, {})
    await flush()

    expect(textValues(ctx.data.root)).toEqual(['a', 'b', 'c'])

    const button = findNode(ctx.data.root, 'button')
    tap(button)
    await flush()
    expect(textValues(ctx.data.root)).toEqual(['a', 'b', 'c', 'd'])

    tap(button)
    await flush()
    expect(textValues(ctx.data.root)).toEqual(['a', 'c', 'd'])

    tap(button)
    await flush()
    expect(textValues(ctx.data.root)).toEqual(['c', 'a', 'd'])
  })

  it('stops writing page data after unload disposes the page root', async () => {
    createSolidApp(() => null, {})

    function PageComponent() {
      const [count, setCount] = createSignal(0)
      const button = createElement('button')
      setProp(button, 'onTap', () => setCount(count() + 1))
      insert(button, () => `count:${count()}`)
      return button
    }

    const page = createPageConfig(PageComponent, 'pages/dispose/index', { root: { cn: [] } }, {})
    const ctx = miniCtx()

    page.onLoad.call(ctx, {})
    await flush()

    const path = ctx.$taroPath
    const root = document.getElementById(path)
    const button = findNode(ctx.data.root, 'button')
    const callsAfterLoad = ctx.setData.mock.calls.length

    expect(root?.parentNode).toBeTruthy()
    page.onUnload.call(ctx)

    expect(getPageInstance(path)).toBeUndefined()
    expect(root?.parentNode).toBeNull()

    tap(button)
    await flush()

    expect(ctx.setData).toHaveBeenCalledTimes(callsAfterLoad)
  })
})

function findNode(root: any, name: string): any {
  if (!root) return null
  if (root.nn === name) return root
  for (const child of root.cn ?? []) {
    const found = findNode(child, name)
    if (found) return found
  }
  return null
}

function collectText(root: any): string[] {
  if (!root) return []
  const own = root.nn === '#text' ? [String(root.v)] : []
  return own.concat(...(root.cn ?? []).map(collectText))
}

function findNodes(root: any, name: string): any[] {
  if (!root) return []
  const own = root.nn === name ? [root] : []
  return own.concat(...(root.cn ?? []).map((child: any) => findNodes(child, name)))
}

function textValues(root: any) {
  return findNodes(root, 'text')
    .map(node => collectText(node).join(''))
    .filter(value => value !== 'next')
}

function tap(node: any) {
  eventHandler({
    type: 'tap',
    currentTarget: { dataset: { sid: node?.sid } },
    target: { dataset: { sid: node?.sid } }
  })
}

function miniCtx(extra: Record<string, unknown> = {}) {
  return {
    data: {} as Record<string, unknown>,
    setData: vi.fn(function (this: any, data: Record<string, unknown>, cb?: () => void) {
      this.data = { ...this.data, ...data }
      cb?.()
    }),
    ...extra
  } as any
}

function flush() {
  return new Promise(resolve => setTimeout(resolve, 0))
}
