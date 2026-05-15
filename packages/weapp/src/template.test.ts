import { describe, expect, it } from 'vitest'
import { Template } from './template.js'

describe('WeApp template emitter', () => {
  it('emits common event bindings and component prop pass-through', () => {
    const base = new Template().buildBaseTemplate()

    expect(base).toContain('bindtap="eh"')
    expect(base).toContain('bindgetphonenumber="eh"')
    expect(base).toContain('bindscrolltolower="eh"')
    expect(base).toContain('open-type="{{i.openType}}"')
    expect(base).toContain('hover-stop-propagation="{{i.hoverStopPropagation}}"')
    expect(base).toContain('scroll-x="{{i.scrollX}}"')
    expect(base).toContain('refresher-triggered="{{i.refresherTriggered}}"')
    expect(base).toContain('placeholder-class="{{i.placeholderClass}}"')
    expect(base).toContain('show-menu-by-longpress="{{i.showMenuByLongpress}}"')
  })
})
