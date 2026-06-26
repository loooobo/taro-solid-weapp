import {
    createComponentConfig,
    createEvent,
    createPageConfig,
    document,
    eventHandler,
    getPageInstance
} from "@taro-solid-weapp/runtime";
import { createSignal, For, Show } from "solid-js/dist/solid.js";
import { describe, expect, it, vi } from "vitest";
import { createComponent, createElement, insert, setProp } from "./reconciler.js";
import { createSolidApp } from "./runtime.js";

describe("Solid app and page bridge", () => {
    it("mounts a page, updates signal text and handles mini events", async () => {
        vi.stubGlobal("App", (config: any) => config);
        vi.stubGlobal("Page", (config: any) => config);

        createSolidApp(() => null, {});

        function PageComponent() {
            const [count, setCount] = createSignal(0);
            const button = createElement("button");
            setProp(button, "onTap", () => setCount(count() + 1));
            insert(button, () => `count:${count()}`);
            return button;
        }

        const page = createPageConfig(PageComponent, "pages/index/index", { root: { cn: [] } }, {});
        const ctx = {
            data: {},
            setData: vi.fn(function (this: any, data: Record<string, unknown>, cb?: () => void) {
                applySetData(this.data, data);
                cb?.();
            })
        };

        page.onLoad.call(ctx, {});
        await flush();

        let button = findNode((ctx.data as any).root, "button");
        expect(button?.cn?.[0]?.v).toBe("count:0");

        eventHandler({
            type: "tap",
            currentTarget: { dataset: { sid: button?.sid } },
            target: { dataset: { sid: button?.sid } }
        });
        await flush();

        const update = ctx.setData.mock.calls.at(-1)?.[0];
        expect(update).not.toHaveProperty("root");
        expect(update).toHaveProperty("root.cn[0].cn[0]");
        button = findNode((ctx.data as any).root, "button");
        expect(button?.cn?.[0]?.v).toBe("count:1");
    });

    it("normalizes JSX props for class, style, dataset, element boolean attrs and catch events", () => {
        const parent = createElement("view");
        const button = createElement("button");
        const childListener = vi.fn();
        const parentListener = vi.fn();
        parent.appendChild(button);

        setProp(button, "className", "primary");
        setProp(button, "style", { backgroundColor: "red" });
        setProp(button, "dataset", { itemId: 7 });
        setProp(button, "disabled", false);
        setProp(button, "open-type", "getPhoneNumber");
        setProp(parent, "onTap", parentListener);
        setProp(button, "onCatchTap", childListener);

        expect(button.toJSON()).toMatchObject({
            cl: "primary",
            st: "background-color:red",
            dataset: { itemId: 7 },
            ha: "openType",
            openType: "getPhoneNumber"
        });
        expect(button.toJSON().disabled).toBeUndefined();

        button.dispatchEvent(createEvent("tap"));
        expect(childListener).toHaveBeenCalledOnce();
        expect(parentListener).not.toHaveBeenCalled();
    });

    it("only treats false props as boolean attrs on matching elements", () => {
        const view = createElement("view");
        const button = createElement("button");

        setProp(button, "disabled", false);
        setProp(view, "disabled", false);
        setProp(view, "hover-stop-propagation", false);

        expect(button.toJSON().disabled).toBeUndefined();
        expect(view.toJSON().disabled).toBe(false);
        expect(view.toJSON().hoverStopPropagation).toBeUndefined();
        expect(view.toJSON().ha).toBe("disabled");
        expect(button.toJSON().ha).toBeUndefined();
    });

    it("normalizes textarea props and removes false boolean attrs", () => {
        const textarea = createElement("textarea");

        setProp(textarea, "placeholder-class", "textarea-placeholder");
        setProp(textarea, "auto-height", true);
        setProp(textarea, "disable-default-padding", false);
        setProp(textarea, "confirm-type", "return");

        expect(textarea.toJSON()).toMatchObject({
            nn: "textarea",
            placeholderClass: "textarea-placeholder",
            autoHeight: true,
            confirmType: "return",
            ha: true
        });
        expect(textarea.toJSON().disableDefaultPadding).toBeUndefined();

        setProp(textarea, "auto-height", false);
        expect(textarea.toJSON().autoHeight).toBeUndefined();
    });

    it("runs page lifecycle hooks around mount and unload", async () => {
        createSolidApp(() => null, {});

        const calls: string[] = [];
        const lifecycle = {
            onLoad: vi.fn(() => calls.push("onLoad")),
            onReady: vi.fn(() => calls.push("onReady")),
            onShow: vi.fn(() => calls.push("onShow")),
            onHide: vi.fn(() => calls.push("onHide")),
            onUnload: vi.fn(() => calls.push("onUnload"))
        };

        function PageComponent() {
            const view = createElement("view");
            insert(view, "life");
            return view;
        }
        Object.assign(PageComponent, lifecycle);

        const page = createPageConfig(
            PageComponent,
            "pages/lifecycle/index",
            { root: { cn: [] } },
            {}
        );
        const ctx = miniCtx();

        page.onLoad.call(ctx, { foo: "bar" });
        page.onReady.call(ctx);
        expect(lifecycle.onReady).not.toHaveBeenCalled();

        await flush();
        expect(calls).toEqual(["onLoad", "onReady"]);
        expect(lifecycle.onLoad).toHaveBeenCalledWith(expect.objectContaining({ foo: "bar" }));

        page.onShow.call(ctx, { scene: 1001 });
        await flush();
        page.onHide.call(ctx);

        const path = ctx.$taroPath;
        expect(getPageInstance(path)).toBeTruthy();
        page.onUnload.call(ctx);

        expect(calls).toEqual(["onLoad", "onReady", "onShow", "onHide", "onUnload"]);
        expect(lifecycle.onShow).toHaveBeenCalledWith({ scene: 1001 });
        expect(getPageInstance(path)).toBeUndefined();
    });

    it("mounts and unmounts a component config with its mini component instance", async () => {
        const app = createSolidApp(() => null, {});
        const unmount = vi.spyOn(app, "unmount");

        function ComponentView() {
            const view = createElement("view");
            insert(view, "component ready");
            return view;
        }

        const component = createComponentConfig(ComponentView, "components/card/card", {
            root: { cn: [] }
        });
        const ctx = miniCtx({
            getPageId: () => "host-page"
        });

        component.attached.call(ctx);
        await flush();

        expect(ctx.$taroPath).toBe("components/card/card?id=host-page");
        expect(ctx.setData).toHaveBeenCalledWith(
            expect.objectContaining({ root: expect.any(Object) }),
            expect.any(Function)
        );
        expect(collectText(ctx.data.root).join("")).toContain("component ready");

        component.detached.call(ctx);
        expect(unmount).toHaveBeenCalledWith(ctx.$taroPath);
    });

    it("renders a Solid component with signal props inside a page", async () => {
        createSolidApp(() => null, {});

        function Card(props: { label: () => string; onTap: () => void }) {
            const button = createElement("button");
            setProp(button, "onTap", props.onTap);
            insert(button, props.label);
            return button;
        }

        function PageComponent() {
            const [count, setCount] = createSignal(0);
            return createComponent(Card, {
                label: () => `solid card:${count()}`,
                onTap: () => setCount(count() + 1)
            });
        }

        const page = createPageConfig(
            PageComponent,
            "pages/solid-component/index",
            { root: { cn: [] } },
            {}
        );
        const ctx = miniCtx();

        page.onLoad.call(ctx, {});
        await flush();

        let button = findNode(ctx.data.root, "button");
        expect(collectText(button).join("")).toBe("solid card:0");

        tap(button);
        await flush();

        button = findNode(ctx.data.root, "button");
        expect(collectText(button).join("")).toBe("solid card:1");
    });

    it("updates dynamic list text after append, remove and reorder", async () => {
        createSolidApp(() => null, {});

        function PageComponent() {
            const [items, setItems] = createSignal(["a", "b", "c"]);
            let step = 0;
            const root = createElement("view");
            const button = createElement("button");
            const list = createElement("view");

            setProp(button, "onTap", () => {
                if (step === 0) setItems([...items(), "d"]);
                else if (step === 1) setItems(items().filter((item) => item !== "b"));
                else setItems(["c", "a", "d"]);
                step += 1;
            });

            insert(button, "next");
            insert(list, () =>
                items().map((item) => {
                    const text = createElement("text");
                    insert(text, item);
                    return text;
                })
            );
            insert(root, [button, list]);
            return root;
        }

        const page = createPageConfig(PageComponent, "pages/list/index", { root: { cn: [] } }, {});
        const ctx = miniCtx();

        page.onLoad.call(ctx, {});
        await flush();

        expect(textValues(ctx.data.root)).toEqual(["a", "b", "c"]);

        const button = findNode(ctx.data.root, "button");
        tap(button);
        await flush();
        let update = ctx.setData.mock.calls.at(-1)?.[0];
        expect(update).not.toHaveProperty("root");
        expect(update).toHaveProperty("root.cn[0].cn[1].cn");
        expect(textValues(ctx.data.root)).toEqual(["a", "b", "c", "d"]);

        tap(button);
        await flush();
        update = ctx.setData.mock.calls.at(-1)?.[0];
        expect(update).not.toHaveProperty("root");
        expect(update).toHaveProperty("root.cn[0].cn[1].cn");
        expect(textValues(ctx.data.root)).toEqual(["a", "c", "d"]);

        tap(button);
        await flush();
        update = ctx.setData.mock.calls.at(-1)?.[0];
        expect(update).not.toHaveProperty("root");
        expect(update).toHaveProperty("root.cn[0].cn[1].cn");
        expect(textValues(ctx.data.root)).toEqual(["c", "a", "d"]);
    });

    it("appends For items without updating existing sibling item paths", async () => {
        createSolidApp(() => null, {});

        function PageComponent() {
            const [items, setItems] = createSignal(["a", "b"]);
            const root = createElement("view");
            const button = createElement("button");
            const list = createElement("view");

            setProp(button, "onTap", () => setItems([...items(), "c"]));
            insert(button, "append");
            insert(
                list,
                createComponent(For, {
                    get each() {
                        return items();
                    },
                    children(item: string) {
                        const text = createElement("text");
                        insert(text, item);
                        return text;
                    }
                })
            );
            insert(root, [button, list]);
            return root;
        }

        const page = createPageConfig(
            PageComponent,
            "pages/for-append/index",
            { root: { cn: [] } },
            {}
        );
        const ctx = miniCtx();

        page.onLoad.call(ctx, {});
        await flush();
        expect(textValues(ctx.data.root)).toEqual(["a", "b"]);
        ctx.setData.mockClear();

        tap(findNode(ctx.data.root, "button"));
        await flush();

        const update = ctx.setData.mock.calls.at(-1)?.[0];
        expect(update).toEqual({
            "root.cn[0].cn[1].cn[2]": expect.objectContaining({ nn: "text" })
        });
        expect(update).not.toHaveProperty("root");
        expect(update).not.toHaveProperty("root.cn[0].cn[1].cn");
        expect(update).not.toHaveProperty("root.cn[0].cn[1].cn[0]");
        expect(update).not.toHaveProperty("root.cn[0].cn[1].cn[1]");
        expect(textValues(ctx.data.root)).toEqual(["a", "b", "c"]);
    });

    it("removes For items by updating the parent child array path", async () => {
        createSolidApp(() => null, {});

        function PageComponent() {
            const [items, setItems] = createSignal(["a", "b", "c"]);
            const root = createElement("view");
            const button = createElement("button");
            const list = createElement("view");

            setProp(button, "onTap", () => setItems(items().filter((item) => item !== "b")));
            insert(button, "remove");
            insert(
                list,
                createComponent(For, {
                    get each() {
                        return items();
                    },
                    children(item: string) {
                        const text = createElement("text");
                        insert(text, item);
                        return text;
                    }
                })
            );
            insert(root, [button, list]);
            return root;
        }

        const page = createPageConfig(
            PageComponent,
            "pages/for-remove/index",
            { root: { cn: [] } },
            {}
        );
        const ctx = miniCtx();

        page.onLoad.call(ctx, {});
        await flush();
        expect(textValues(ctx.data.root)).toEqual(["a", "b", "c"]);
        ctx.setData.mockClear();

        tap(findNode(ctx.data.root, "button"));
        await flush();

        const update = ctx.setData.mock.calls.at(-1)?.[0];
        expect(update).toEqual({
            "root.cn[0].cn[1].cn": [
                expect.objectContaining({ nn: "text" }),
                expect.objectContaining({ nn: "text" })
            ]
        });
        expect(update).not.toHaveProperty("root");
        expect(update).not.toHaveProperty("root.cn[0].cn[1].cn[0]");
        expect(update).not.toHaveProperty("root.cn[0].cn[1].cn[2]");
        expect(textValues(ctx.data.root)).toEqual(["a", "c"]);
    });

    it("updates element attributes through exact mini data paths", async () => {
        createSolidApp(() => null, {});

        function PageComponent() {
            const view = createElement("view");
            insert(view, "attrs");
            return view;
        }

        const page = createPageConfig(PageComponent, "pages/attrs/index", { root: { cn: [] } }, {});
        const ctx = miniCtx();

        page.onLoad.call(ctx, {});
        await flush();
        ctx.setData.mockClear();

        const root = document.getElementById(ctx.$taroPath);
        const view = root?.childNodes[0] as any;
        setProp(view, "class", "active");
        setProp(view, "style", { color: "red" });
        setProp(view, "dataset", { itemId: 1 });
        await flush();

        const update = ctx.setData.mock.calls.at(-1)?.[0];
        expect(update).toEqual({
            "root.cn[0].cl": "active",
            "root.cn[0].st": "color:red",
            "root.cn[0].dataset": { itemId: 1 }
        });
        expect(ctx.data.root.cn[0]).toMatchObject({
            cl: "active",
            st: "color:red",
            dataset: { itemId: 1 }
        });
    });

    it("updates text node content through its value path", async () => {
        createSolidApp(() => null, {});

        function PageComponent() {
            const view = createElement("view");
            insert(view, "before");
            return view;
        }

        const page = createPageConfig(
            PageComponent,
            "pages/text-path/index",
            { root: { cn: [] } },
            {}
        );
        const ctx = miniCtx();

        page.onLoad.call(ctx, {});
        await flush();
        ctx.setData.mockClear();

        const root = document.getElementById(ctx.$taroPath);
        const text = root?.childNodes[0]?.childNodes[0];
        if (text) text.textContent = "after";
        await flush();

        const update = ctx.setData.mock.calls.at(-1)?.[0];
        expect(update).toEqual({ "root.cn[0].cn[0].v": "after" });
        expect(ctx.data.root.cn[0].cn[0].v).toBe("after");
    });

    it("toggles root Show content through a slot path instead of root children", async () => {
        createSolidApp(() => null, {});

        let setVisible: (value: boolean) => void = () => {};
        function PageComponent() {
            const [visible, set] = createSignal(false);
            setVisible = set;
            return createComponent(Show, {
                get when() {
                    return visible();
                },
                get children() {
                    const text = createElement("text");
                    insert(text, "shown");
                    return text;
                }
            });
        }

        const page = createPageConfig(PageComponent, "pages/show/index", { root: { cn: [] } }, {});
        const ctx = miniCtx();

        page.onLoad.call(ctx, {});
        await flush();
        expect(ctx.data.root.cn[0]).toMatchObject({ nn: "#text", v: "" });
        ctx.setData.mockClear();

        setVisible(true);
        await flush();
        let update = ctx.setData.mock.calls.at(-1)?.[0];
        expect(update).toEqual({
            "root.cn[0]": expect.objectContaining({ nn: "text" })
        });
        expect(update).not.toHaveProperty("root");
        expect(update).not.toHaveProperty("root.cn");
        expect(collectText(ctx.data.root).join("")).toBe("shown");

        ctx.setData.mockClear();
        setVisible(false);
        await flush();
        update = ctx.setData.mock.calls.at(-1)?.[0];
        expect(update).toEqual({
            "root.cn[0]": expect.objectContaining({ nn: "#text", v: "" })
        });
        expect(update).not.toHaveProperty("root");
        expect(update).not.toHaveProperty("root.cn");
        expect(collectText(ctx.data.root).join("")).toBe("");
    });

    it("stops writing page data after unload disposes the page root", async () => {
        createSolidApp(() => null, {});

        function PageComponent() {
            const [count, setCount] = createSignal(0);
            const button = createElement("button");
            setProp(button, "onTap", () => setCount(count() + 1));
            insert(button, () => `count:${count()}`);
            return button;
        }

        const page = createPageConfig(
            PageComponent,
            "pages/dispose/index",
            { root: { cn: [] } },
            {}
        );
        const ctx = miniCtx();

        page.onLoad.call(ctx, {});
        await flush();

        const path = ctx.$taroPath;
        const root = document.getElementById(path);
        const button = findNode(ctx.data.root, "button");
        const callsAfterLoad = ctx.setData.mock.calls.length;

        expect(root?.parentNode).toBeTruthy();
        page.onUnload.call(ctx);

        expect(getPageInstance(path)).toBeUndefined();
        expect(root?.parentNode).toBeNull();

        tap(button);
        await flush();

        expect(ctx.setData).toHaveBeenCalledTimes(callsAfterLoad);
    });
});

function findNode(root: any, name: string): any {
    if (!root) return null;
    if (root.nn === name) return root;
    for (const child of root.cn ?? []) {
        const found = findNode(child, name);
        if (found) return found;
    }
    return null;
}

function collectText(root: any): string[] {
    if (!root) return [];
    const own = root.nn === "#text" ? [String(root.v)] : [];
    return own.concat(...(root.cn ?? []).map(collectText));
}

function findNodes(root: any, name: string): any[] {
    if (!root) return [];
    const own = root.nn === name ? [root] : [];
    return own.concat(...(root.cn ?? []).map((child: any) => findNodes(child, name)));
}

function textValues(root: any) {
    return findNodes(root, "text")
        .map((node) => collectText(node).join(""))
        .filter((value) => value !== "next");
}

function tap(node: any) {
    eventHandler({
        type: "tap",
        currentTarget: { dataset: { sid: node?.sid } },
        target: { dataset: { sid: node?.sid } }
    });
}

function miniCtx(extra: Record<string, unknown> = {}) {
    return {
        data: {} as Record<string, unknown>,
        setData: vi.fn(function (this: any, data: Record<string, unknown>, cb?: () => void) {
            applySetData(this.data, data);
            cb?.();
        }),
        ...extra
    } as any;
}

function flush() {
    return new Promise((resolve) => setTimeout(resolve, 0));
}

function applySetData(target: Record<string, unknown>, data: Record<string, unknown>) {
    for (const [path, value] of Object.entries(data)) {
        const tokens = parseDataPath(path);
        if (tokens.length <= 1) {
            target[path] = value;
            continue;
        }

        let current: any = target;
        for (let index = 0; index < tokens.length - 1; index += 1) {
            const token = tokens[index];
            const nextToken = tokens[index + 1];
            current[token] ??= typeof nextToken === "number" ? [] : {};
            current = current[token];
        }
        current[tokens[tokens.length - 1]] = value;
    }
}

function parseDataPath(path: string) {
    const tokens: Array<string | number> = [];
    path.replace(
        /([^[.\]]+)|\[(\d+)\]/g,
        (_match, key: string | undefined, index: string | undefined) => {
            tokens.push(index == null ? key! : Number(index));
            return "";
        }
    );
    return tokens;
}
