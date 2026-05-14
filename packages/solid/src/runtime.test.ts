import { createSignal } from 'solid-js/dist/solid.js'
import { describe, expect, it, vi } from 'vitest'
import { createPageConfig, eventHandler } from '@taro-solid-weapp/runtime'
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
