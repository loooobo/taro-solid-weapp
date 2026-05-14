import { describe, expect, it, vi } from 'vitest'
import { createEvent, document, eventHandler, TaroElement } from './index.js'

describe('mini runtime DOM/BOM subset', () => {
  it('creates elements, syncs attributes and serializes dataset', () => {
    const view = document.createElement('view')
    view.setAttribute('id', 'runtime-test')
    view.setAttribute('data-kind', 'demo')
    view.appendChild(document.createTextNode('hello'))

    expect(document.getElementById('runtime-test')).toBe(view)
    expect(view.dataset.kind).toBe('demo')
    expect(view.toJSON()).toMatchObject({
      nn: 'view',
      uid: 'runtime-test',
      dataset: { kind: 'demo' },
      cn: [{ nn: '#text', v: 'hello' }]
    })
  })

  it('dispatches events with bubbling and stopPropagation', () => {
    const parent = document.createElement('view')
    const child = document.createElement('button')
    parent.appendChild(child)
    const seen: string[] = []

    parent.addEventListener('tap', () => seen.push('parent'))
    child.addEventListener('tap', event => {
      seen.push('child')
      event.stopPropagation()
    })

    child.dispatchEvent(createEvent('tap'))
    expect(seen).toEqual(['child'])
  })

  it('bridges mini event payloads through sid lookup', () => {
    const button = document.createElement('button') as TaroElement
    const listener = vi.fn()
    button.addEventListener('tap', listener)

    eventHandler({
      type: 'tap',
      currentTarget: { dataset: { sid: button.sid } },
      target: { dataset: { sid: button.sid } },
      detail: { value: 1 }
    })

    expect(listener).toHaveBeenCalledOnce()
    expect(listener.mock.calls[0][0].detail).toEqual({ value: 1 })
  })
})
