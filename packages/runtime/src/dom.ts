let sidSeed = 0;

export interface MiniDataNode {
    sid: string;
    uid?: string;
    nn: string;
    cn?: MiniDataNode[];
    v?: string;
    cl?: string;
    st?: string;
    // Attribute hint used by WXML templates to avoid rendering empty component attrs.
    ha?: true | string;
    dataset?: Record<string, unknown>;
    [key: string]: unknown;
}

export interface MiniEventPayload {
    type: string;
    detail?: unknown;
    currentTarget?: { dataset?: { sid?: string } };
    target?: { dataset?: { sid?: string } };
}

export class TaroEvent {
    bubbles = true;
    cancelBubble = false;
    defaultPrevented = false;
    currentTarget: TaroElement | null = null;
    target: TaroElement | null;

    constructor(
        public type: string,
        init: { target?: TaroElement | null; detail?: unknown } = {}
    ) {
        this.target = init.target ?? null;
        this.detail = init.detail;
    }

    detail: unknown;

    stopPropagation() {
        this.cancelBubble = true;
    }

    preventDefault() {
        this.defaultPrevented = true;
    }
}

export type EventListener = (event: TaroEvent) => void;

export class TaroNode {
    readonly sid = `s${++sidSeed}`;
    parentNode: TaroElement | null = null;
    childNodes: TaroNode[] = [];
    ownerDocument: TaroDocument;

    constructor(ownerDocument: TaroDocument) {
        this.ownerDocument = ownerDocument;
        this.ownerDocument.register(this);
    }

    appendChild<T extends TaroNode>(node: T): T {
        return this.insertBefore(node, null);
    }

    insertBefore<T extends TaroNode>(node: T, marker: TaroNode | null): T {
        if (node.parentNode) node.parentNode.removeChild(node);
        const index = marker ? this.childNodes.indexOf(marker) : -1;
        if (index >= 0) this.childNodes.splice(index, 0, node);
        else this.childNodes.push(node);
        node.parentNode = this as unknown as TaroElement;
        if (index >= 0) this.markChildrenDirty();
        else this.markChildDirty(this.childNodes.length - 1, node);
        return node;
    }

    removeChild<T extends TaroNode>(node: T): T {
        const index = this.childNodes.indexOf(node);
        if (index >= 0) {
            this.childNodes.splice(index, 1);
            node.parentNode = null;
            this.markChildrenDirty();
        }
        return node;
    }

    replaceChild<T extends TaroNode>(node: T, oldNode: TaroNode): TaroNode {
        const index = this.childNodes.indexOf(oldNode);
        if (index < 0) return oldNode;
        if (node.parentNode) node.parentNode.removeChild(node);
        this.childNodes[index] = node;
        oldNode.parentNode = null;
        node.parentNode = this as unknown as TaroElement;
        this.markChildDirty(index, node);
        return oldNode;
    }

    replaceChildren(...nodes: TaroNode[]) {
        for (const child of [...this.childNodes]) this.removeChild(child);
        for (const node of nodes) this.appendChild(node);
    }

    get textContent(): string {
        return this.childNodes.map((child) => child.textContent).join("");
    }

    set textContent(value: string) {
        this.replaceChildren(this.ownerDocument.createTextNode(value));
    }

    protected markChildrenDirty() {
        this.markFieldDirty(
            "cn",
            this.childNodes.map((child) => child.toJSON())
        );
    }

    protected markChildDirty(index: number, child: TaroNode) {
        const root = findUpdateRoot(this);
        if (!root) return;
        const path = getNodeDataPath(root, this);
        if (!path) return;
        const childrenPath = `${path}.cn`;
        if (root.hasPatch(childrenPath)) {
            root.queuePatch(
                childrenPath,
                this.childNodes.map((item) => item.toJSON())
            );
            return;
        }
        root.queuePatch(`${childrenPath}[${index}]`, child.toJSON());
    }

    protected markFieldDirty(field: string, value: unknown) {
        const root = findUpdateRoot(this);
        if (!root) return;
        const path = getNodeDataPath(root, this);
        if (!path) return;
        root.queuePatch(`${path}.${field}`, value);
    }

    toJSON(): MiniDataNode {
        return {
            sid: this.sid,
            nn: "node",
            cn: this.childNodes.map((child) => child.toJSON())
        };
    }
}

export class TaroText extends TaroNode {
    nodeName = "#text";

    constructor(
        ownerDocument: TaroDocument,
        public nodeValue: string
    ) {
        super(ownerDocument);
    }

    override get textContent() {
        return this.nodeValue;
    }

    override set textContent(value: string) {
        this.nodeValue = value;
        this.markFieldDirty("v", this.nodeValue);
    }

    override toJSON(): MiniDataNode {
        return {
            sid: this.sid,
            nn: "#text",
            v: this.nodeValue
        };
    }
}

export class TaroElement extends TaroNode {
    attributes: Record<string, unknown> = {};
    dataset: Record<string, unknown> = {};
    style: Record<string, string | number> = {};
    private styleText = "";
    private readonly listeners = new Map<string, Set<EventListener>>();

    constructor(
        ownerDocument: TaroDocument,
        public nodeName: string
    ) {
        super(ownerDocument);
    }

    get id() {
        return String(this.attributes.id ?? "");
    }

    set id(value: string) {
        this.setAttribute("id", value);
    }

    get className() {
        return String(this.attributes.class ?? this.attributes.className ?? "");
    }

    set className(value: string) {
        this.setAttribute("class", value);
    }

    setAttribute(name: string, value: unknown) {
        if (name === "className") name = "class";
        if (value == null) {
            this.removeAttribute(name);
            return;
        }
        if (name === "style") {
            this.setStyle(value);
            return;
        }
        if (name === "dataset") {
            this.setDataset(value);
            return;
        }
        name = normalizeAttributeName(name);
        this.attributes[name] = value;
        if (name === "id" && typeof value === "string") this.ownerDocument.indexId(value, this);
        if (name.startsWith("data-")) this.dataset[toDatasetKey(name.slice(5))] = value;
        this.markAttributeDirty(name);
    }

    getAttribute(name: string) {
        return this.attributes[name];
    }

    removeAttribute(name: string) {
        if (name === "className") name = "class";
        if (name === "style") {
            this.style = {};
            this.styleText = "";
            delete this.attributes.style;
            this.markFieldDirty("st", undefined);
            return;
        }
        if (name === "dataset") {
            this.dataset = {};
            delete this.attributes.dataset;
            this.markFieldDirty("dataset", undefined);
            return;
        }
        name = normalizeAttributeName(name);
        if (name.startsWith("data-")) delete this.dataset[toDatasetKey(name.slice(5))];
        delete this.attributes[name];
        this.markRemovedAttributeDirty(name);
    }

    setStyle(value: unknown) {
        if (typeof value === "string") {
            this.style = {};
            this.styleText = value;
        } else if (value && typeof value === "object") {
            this.styleText = "";
            this.style = {};
            for (const [key, styleValue] of Object.entries(value as Record<string, unknown>)) {
                if (styleValue != null && styleValue !== false)
                    this.style[key] = styleValue as string | number;
            }
        } else {
            this.style = {};
            this.styleText = "";
        }
        this.markFieldDirty("st", this.serializedStyle());
    }

    setDataset(value: unknown) {
        this.dataset = {};
        if (value && typeof value === "object") {
            for (const [key, datasetValue] of Object.entries(value as Record<string, unknown>)) {
                if (datasetValue != null) this.dataset[toDatasetKey(key)] = datasetValue;
            }
        }
        this.markFieldDirty("dataset", this.serializedDataset());
    }

    addEventListener(type: string, listener: EventListener) {
        const name = normalizeEventName(type);
        const list = this.listeners.get(name) ?? new Set<EventListener>();
        list.add(listener);
        this.listeners.set(name, list);
    }

    removeEventListener(type: string, listener: EventListener) {
        this.listeners.get(normalizeEventName(type))?.delete(listener);
    }

    dispatchEvent(event: TaroEvent) {
        if (!event.target) event.target = this;
        event.currentTarget = this;
        const list = this.listeners.get(normalizeEventName(event.type));
        if (list) {
            for (const listener of [...list]) listener(event);
        }
        if (event.bubbles && !event.cancelBubble && this.parentNode) {
            this.parentNode.dispatchEvent(event);
        }
        return !event.defaultPrevented;
    }

    override toJSON(): MiniDataNode {
        const data: MiniDataNode = {
            sid: this.sid,
            uid: this.id || this.sid,
            nn: this.nodeName,
            cn: this.childNodes.map((child) => child.toJSON())
        };

        if (this.className) data.cl = this.className;
        const style = this.styleText || stringifyStyle(this.style);
        if (style) data.st = style;
        if (Object.keys(this.dataset).length) data.dataset = { ...this.dataset };
        // WXML cannot conditionally spread attributes, so template selection needs
        // a compact hint: undefined = clean branch, string = single-attr branch,
        // true = fallback branch with all known component attrs.
        const attrHint = this.getAttrHint();
        if (attrHint) data.ha = attrHint;

        for (const [key, value] of Object.entries(this.attributes)) {
            if (
                key === "id" ||
                key === "class" ||
                key === "className" ||
                key === "style" ||
                key === "dataset"
            )
                continue;
            data[key] = value;
        }

        return data;
    }

    private markAttributeDirty(name: string) {
        if (name === "id") {
            this.markFieldDirty("uid", this.id || this.sid);
            return;
        }
        if (name === "class" || name === "className") {
            this.markFieldDirty("cl", this.className || undefined);
            return;
        }
        if (name.startsWith("data-")) {
            this.markFieldDirty("dataset", this.serializedDataset());
            return;
        }
        this.markFieldDirty(name, this.attributes[name]);
        // Keep template branch selection in sync when component attrs are patched
        // after the initial full-tree setData.
        this.markFieldDirty("ha", this.getAttrHint());
    }

    private markRemovedAttributeDirty(name: string) {
        if (name === "id") {
            this.markFieldDirty("uid", this.sid);
            return;
        }
        if (name === "class" || name === "className") {
            this.markFieldDirty("cl", undefined);
            return;
        }
        if (name.startsWith("data-")) {
            this.markFieldDirty("dataset", this.serializedDataset());
            return;
        }
        this.markFieldDirty(name, undefined);
        // Removing the last component attr should move the node back to the clean
        // branch so DevTools does not show empty hover/open-type/etc. props.
        this.markFieldDirty("ha", this.getAttrHint());
    }

    private getAttrHint() {
        const attrs = Object.keys(this.attributes).filter(
            (key) =>
                key !== "id" &&
                key !== "class" &&
                key !== "className" &&
                key !== "style" &&
                key !== "dataset"
        );
        if (attrs.length === 0) return undefined;
        return attrs.length === 1 ? attrs[0] : true;
    }

    private serializedStyle() {
        return this.styleText || stringifyStyle(this.style) || undefined;
    }

    private serializedDataset() {
        return Object.keys(this.dataset).length ? { ...this.dataset } : undefined;
    }
}

export class TaroRootElement extends TaroElement {
    ctx: { setData?: (data: Record<string, unknown>, cb?: () => void) => void } | null = null;
    private pending = false;
    private readonly pendingPatches = new Map<string, unknown>();
    private readonly pendingCallbacks: Array<() => void> = [];

    constructor(ownerDocument: TaroDocument, id: string) {
        super(ownerDocument, "root");
        this.id = id;
    }

    queuePatch(path: string, value: unknown) {
        for (const existing of [...this.pendingPatches.keys()]) {
            if (existing === path) continue;
            if (isAncestorPath(existing, path)) return;
            if (isAncestorPath(path, existing)) this.pendingPatches.delete(existing);
        }
        this.pendingPatches.set(path, value);
        this.performUpdate();
    }

    hasPatch(path: string) {
        return this.pendingPatches.has(path);
    }

    performUpdate(force = false, cb?: () => void) {
        if (!this.ctx?.setData) {
            cb?.();
            return;
        }

        if (cb) this.pendingCallbacks.push(cb);

        const commit = () => {
            this.pending = false;
            const callbacks = this.pendingCallbacks.splice(0);
            const done = () => {
                for (const callback of callbacks) callback();
            };

            if (force) {
                this.pendingPatches.clear();
                this.ctx?.setData?.({ root: this.toJSON() }, done);
                return;
            }

            if (!this.pendingPatches.size) {
                done();
                return;
            }

            const data = Object.fromEntries(this.pendingPatches);
            this.pendingPatches.clear();
            this.ctx?.setData?.(data, done);
        };

        if (force) {
            commit();
            return;
        }

        if (!this.pending) {
            this.pending = true;
            queueMicrotask(commit);
        }
    }
}

function findUpdateRoot(node: TaroNode) {
    let current: TaroNode | null = node;
    while (current) {
        // Prefer the nearest page root with a mini-program ctx; the app root has
        // no setData target and should not swallow nested page updates.
        if (current instanceof TaroRootElement && current.ctx?.setData) return current;
        current = current.parentNode;
    }
    return null;
}

function getNodeDataPath(root: TaroRootElement, node: TaroNode) {
    if (node === root) return "root";
    const segments: string[] = [];
    let current: TaroNode | null = node;

    while (current && current !== root) {
        const parent: TaroElement | null = current.parentNode;
        if (!parent) return null;
        const index = parent.childNodes.indexOf(current);
        if (index < 0) return null;
        segments.unshift(`cn[${index}]`);
        current = parent;
    }

    if (current !== root) return null;
    return `root.${segments.join(".")}`;
}

function isAncestorPath(parent: string, child: string) {
    return child.startsWith(`${parent}.`) || child.startsWith(`${parent}[`);
}

export class TaroDocument {
    private readonly ids = new Map<string, TaroElement>();
    private readonly sids = new Map<string, TaroNode>();
    readonly documentElement: TaroRootElement;

    constructor() {
        this.documentElement = new TaroRootElement(this, "app");
    }

    createElement(name: string) {
        if (name === "root") return new TaroRootElement(this, `root-${sidSeed + 1}`);
        return new TaroElement(this, name);
    }

    createTextNode(text: string) {
        return new TaroText(this, text);
    }

    getElementById<T extends TaroElement = TaroElement>(id: string): T | null {
        return (this.ids.get(id) as T | undefined) ?? null;
    }

    getElementBySid<T extends TaroNode = TaroNode>(sid: string): T | null {
        return (this.sids.get(sid) as T | undefined) ?? null;
    }

    register(node: TaroNode) {
        this.sids.set(node.sid, node);
    }

    indexId(id: string, el: TaroElement) {
        this.ids.set(id, el);
    }
}

const globalDocumentKey = "__solidWeappDocument";
const sharedDocument = globalThis as typeof globalThis & { [globalDocumentKey]?: TaroDocument };

// Shared document keeps sid/id lookup stable when app and page code are loaded
// from different entry bundles.
export const document = (sharedDocument[globalDocumentKey] ??= new TaroDocument());

export function createEvent(
    type: string,
    init?: { target?: TaroElement | null; detail?: unknown }
) {
    return new TaroEvent(type, init);
}

export const eventSource = {
    document,
    get(sid: string) {
        return document.getElementBySid(sid);
    }
};

export function eventHandler(mpEvent: MiniEventPayload) {
    // WXML events only give us data-sid, so bridge back to the in-memory node
    // before dispatching through the DOM-style bubbling path.
    const sid = mpEvent?.currentTarget?.dataset?.sid ?? mpEvent?.target?.dataset?.sid;
    const targetSid = mpEvent?.target?.dataset?.sid ?? sid;
    if (sid && targetSid && sid !== targetSid) return;
    const current = targetSid
        ? document.getElementBySid<TaroElement>(targetSid)
        : sid
          ? document.getElementBySid<TaroElement>(sid)
          : null;
    const target = targetSid ? document.getElementBySid<TaroElement>(targetSid) : current;
    if (!current) return;
    const event = createEvent(mpEvent.type, { target, detail: mpEvent.detail });
    current.dispatchEvent(event);
}

export function normalizeEventName(type: string) {
    return type
        .replace(/^(on|bind|catch):?/i, "")
        .replace(/^catch/i, "")
        .toLowerCase();
}

function normalizeAttributeName(name: string) {
    if (name.startsWith("data-")) return name;
    return name.replace(/-([a-z])/g, (_, char: string) => char.toUpperCase());
}

function toDatasetKey(value: string) {
    return value.replace(/-([a-z])/g, (_, char: string) => char.toUpperCase());
}

function stringifyStyle(style: Record<string, string | number>) {
    return Object.entries(style)
        .map(
            ([key, value]) =>
                `${key.replace(/[A-Z]/g, (char) => `-${char.toLowerCase()}`)}:${value}`
        )
        .join(";");
}
