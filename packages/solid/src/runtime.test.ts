import { createSignal } from 'solid-js/dist/solid.js'
import { describe, expect, it, vi } from 'vitest'
import { createEvent, createPageConfig, eventHandler } from '@taro-solid-weapp/runtime'
import { createSolidApp } from './runtime.js'
import { createElement, insert, setProp } from './reconciler.js'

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

function flush() {
  return new Promise(resolve => setTimeout(resolve, 0))
}
