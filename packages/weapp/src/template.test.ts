import { describe, expect, it } from "vitest";
import { Template } from "./template.js";

describe("WeApp template emitter", () => {
    it("emits common event bindings and component prop pass-through", () => {
        const base = new Template().buildBaseTemplate();

        expect(base).toContain('bindtap="eh"');
        expect(base).toContain('bindgetphonenumber="eh"');
        expect(base).toContain('bindscrolltolower="eh"');
        expect(base).toContain('bindlinechange="eh"');
        expect(base).toContain('open-type="{{i.openType}}"');
        expect(base).toContain('hover-stop-propagation="{{i.hoverStopPropagation}}"');
        expect(base).toContain('scroll-x="{{i.scrollX}}"');
        expect(base).toContain('refresher-triggered="{{i.refresherTriggered}}"');
        expect(base).toContain('placeholder-class="{{i.placeholderClass}}"');
        expect(base).toContain('disable-default-padding="{{i.disableDefaultPadding}}"');
        expect(base).toContain('adjust-keyboard-to="{{i.adjustKeyboardTo}}"');
        expect(base).toContain('show-menu-by-longpress="{{i.showMenuByLongpress}}"');
    });

    it("emits clean branches for nodes without component attrs", () => {
        const base = new Template().buildBaseTemplate();

        expect(base).toContain(
            `<view wx:elif="{{i.nn === 'view' && !i.ha}}" id="{{i.uid || i.sid}}" data-sid="{{i.sid}}" class="{{i.cl}}" style="{{i.st}}" bindtap="eh"`
        );
        expect(base).toContain(
            `<button wx:elif="{{i.nn === 'button' && !i.ha}}" id="{{i.uid || i.sid}}" data-sid="{{i.sid}}" class="{{i.cl}}" style="{{i.st}}" bindtap="eh"`
        );
        expect(base).toContain(
            `<button wx:elif="{{i.nn === 'button' && i.ha === 'openType'}}" id="{{i.uid || i.sid}}" data-sid="{{i.sid}}" class="{{i.cl}}" style="{{i.st}}" open-type="{{i.openType}}" bindtap="eh"`
        );
        expect(base).toContain(
            `<button wx:elif="{{i.nn === 'button'}}" id="{{i.uid || i.sid}}" data-sid="{{i.sid}}" class="{{i.cl}}" style="{{i.st}}" hidden="{{i.hidden}}" size="{{i.size}}"`
        );
        expect(base).toContain(
            `<textarea wx:elif="{{i.nn === 'textarea' && !i.ha}}" id="{{i.uid || i.sid}}" data-sid="{{i.sid}}" class="{{i.cl}}" style="{{i.st}}" bindtap="eh"`
        );
        expect(base).toContain(
            `<textarea wx:elif="{{i.nn === 'textarea' && i.ha === 'autoHeight'}}" id="{{i.uid || i.sid}}" data-sid="{{i.sid}}" class="{{i.cl}}" style="{{i.st}}" auto-height="{{i.autoHeight}}"`
        );
        expect(base).toMatch(/<textarea wx:elif="\{\{i\.nn === 'textarea' && !i\.ha\}\}"[^>]*\/>/);
    });
});
