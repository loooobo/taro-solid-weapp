import {
    document,
    normalizeEventName,
    TaroElement,
    TaroEvent,
    TaroNode
} from "@taro-solid-weapp/runtime";
import {
    batch,
    createEffect,
    createMemo,
    createRenderEffect,
    createRoot,
    mergeProps as solidMergeProps,
    untrack
} from "solid-js/dist/solid.js";

type Accessor<T = unknown> = () => T;

const disposers = new WeakMap<TaroNode, () => void>();
const currentValues = new WeakMap<TaroElement, TaroNode[]>();
const eventProps = new WeakMap<TaroElement, Map<string, EventListenerRecord>>();
const dynamicPlaceholders = new WeakSet<TaroNode>();

interface EventListenerRecord {
    type: string;
    listener: (event: TaroEvent) => void;
}

export function createElement(name: string) {
    return document.createElement(name);
}

export function createTextNode(value: string) {
    return document.createTextNode(value);
}

export function insertNode(parent: TaroElement, node: TaroNode, marker?: TaroNode | null) {
    parent.insertBefore(node, marker ?? null);
    return node;
}

export function insert(parent: TaroElement, value: unknown, marker?: TaroNode | null) {
    if (typeof value === "function") {
        // Universal JSX passes dynamic children as accessors. createRenderEffect is
        // used instead of createEffect so the first mini data tree is produced sync.
        createRenderEffect(() => {
            setDynamic(parent, (value as Accessor)(), marker ?? null);
        });
    } else {
        setDynamic(parent, value, marker ?? null);
    }
}

export function setProp(node: TaroElement, name: string, value: unknown) {
    if (name === "ref") {
        use(value as any, node);
        return value;
    }

    const event = parseEventProp(name);
    if (event) {
        setEventProp(node, name, event.type, value, event.catch);
        return value;
    }

    if (name === "className") name = "class";
    if (name === "class" || name === "style" || name === "dataset" || name.startsWith("data-")) {
        node.setAttribute(name, value);
        return value;
    }

    if (isEmptyValue(value) || (value === false && isBooleanProp(node, name))) {
        node.removeAttribute(name);
        return value;
    }

    node.setAttribute(name, value);
    return value;
}

export function spread(node: TaroElement, props: Record<string, unknown>, _hasChildren = false) {
    for (const key of Object.keys(props)) setProp(node, key, props[key]);
}

export function use(fn: ((node: TaroNode) => void) | undefined, node: TaroNode) {
    if (typeof fn === "function") fn(node);
}

export function createComponent<T>(Component: (props: T) => unknown, props: T) {
    return untrack(() => Component(props));
}

export function mergeProps(...sources: any[]) {
    return solidMergeProps(...sources);
}

export function effect<T>(fn: (prev?: T) => T, value?: T) {
    createEffect<T>(fn, value as T);
}

export function memo<T>(fn: () => T) {
    return createMemo(fn);
}

export function render(code: () => unknown, root: TaroElement) {
    const dispose = createRoot((dispose: () => void) => {
        insert(root, untrack(code));
        return dispose;
    });
    disposers.set(root, dispose);
    return dispose;
}

export function dispose(root: TaroNode) {
    disposers.get(root)?.();
    disposers.delete(root);
}

export { batch };

function setEventProp(
    node: TaroElement,
    propName: string,
    type: string,
    value: unknown,
    catchEvent: boolean
) {
    const props = eventProps.get(node) ?? new Map<string, EventListenerRecord>();
    const previous = props.get(propName);
    if (previous) node.removeEventListener(previous.type, previous.listener);

    if (typeof value === "function") {
        const listener = (event: TaroEvent) => {
            (value as (event: TaroEvent) => void)(event);
            if (catchEvent) event.stopPropagation();
        };
        node.addEventListener(type, listener);
        props.set(propName, { type, listener });
        eventProps.set(node, props);
    } else {
        props.delete(propName);
    }
}

function parseEventProp(name: string) {
    if (/^(on|bind|catch)/.test(name)) {
        return {
            type: normalizeEventName(name),
            catch: /^catch/.test(name) || /^onCatch/.test(name)
        };
    }
    return null;
}

function isEmptyValue(value: unknown) {
    return value == null;
}

function isBooleanProp(node: TaroElement, name: string) {
    const normalizedName = normalizePropName(name);
    const props = booleanPropsByElement.get(node.nodeName);
    return !!props && props.has(normalizedName);
}

function normalizePropName(name: string) {
    if (name.startsWith("data-")) return name;
    return name.replace(/-([a-z])/g, (_, char: string) => char.toUpperCase());
}

const commonBooleanProps = ["hidden", "animation"];

const booleanPropsByElement = createBooleanPropsMap({
    view: ["hoverStopPropagation"],
    text: ["selectable", "userSelect", "decode"],
    button: ["plain", "disabled", "loading", "hoverStopPropagation", "showMessageCard"],
    input: [
        "password",
        "disabled",
        "autoFocus",
        "focus",
        "confirmHold",
        "adjustPosition",
        "holdKeyboard",
        "alwaysEmbed"
    ],
    textarea: [
        "disabled",
        "autoFocus",
        "focus",
        "autoHeight",
        "fixed",
        "showConfirmBar",
        "adjustPosition",
        "holdKeyboard",
        "disableDefaultPadding",
        "confirmHold"
    ],
    image: ["webp", "lazyLoad", "showMenuByLongpress"],
    "scroll-view": [
        "scrollX",
        "scrollY",
        "scrollWithAnimation",
        "enableBackToTop",
        "enableFlex",
        "scrollAnchoring",
        "refresherEnabled",
        "refresherTriggered",
        "enhanced",
        "bounces",
        "showScrollbar",
        "pagingEnabled",
        "fastDeceleration",
        "reverse",
        "usingSticky"
    ]
});

function createBooleanPropsMap(propsByElement: Record<string, string[]>) {
    return new Map(
        Object.entries(propsByElement).map(([element, props]) => [
            element,
            new Set([...commonBooleanProps, ...props].map(normalizePropName))
        ])
    );
}

function setDynamic(parent: TaroElement, value: unknown, marker: TaroNode | null) {
    // Keep the previous dynamic range per parent. This is enough for the current
    // mini subset; keyed reconciliation can replace this later.
    const previous = currentValues.get(parent) ?? [];
    const normalized = normalize(value);
    const next = normalized.length ? normalized : [createPlaceholder()];
    const previousLogical = logicalNodes(previous);

    if (previous.length === 1 && next.length === 1) {
        parent.replaceChild(next[0], previous[0]);
        currentValues.set(parent, next);
        return;
    }

    if (!marker && isPrefix(previousLogical, normalized)) {
        const added = normalized.slice(previousLogical.length);
        for (const node of added) parent.insertBefore(node, null);
        currentValues.set(parent, previous.concat(added));
        return;
    }

    for (const node of previous) parent.removeChild(node);
    currentValues.set(parent, next);
    for (const node of next) parent.insertBefore(node, marker);
}

function logicalNodes(nodes: TaroNode[]) {
    return nodes.filter((node) => !isPlaceholder(node));
}

function isPrefix(previous: TaroNode[], next: TaroNode[]) {
    if (!previous.length || previous.length >= next.length) return false;
    return previous.every((node, index) => node === next[index]);
}

function createPlaceholder() {
    const node = document.createTextNode("");
    dynamicPlaceholders.add(node);
    return node;
}

function isPlaceholder(node: TaroNode) {
    return dynamicPlaceholders.has(node);
}

function normalize(value: unknown): TaroNode[] {
    if (typeof value === "function") return normalize((value as Accessor)());
    if (value == null || value === false || value === true) return [];
    if (Array.isArray(value)) return value.flatMap(normalize);
    if (isTaroNode(value)) return [value];
    return [document.createTextNode(String(value))];
}

function isTaroNode(value: unknown): value is TaroNode {
    // App/page bundles can load different copies of the class constructors, so
    // instanceof is too fragile here.
    return (
        !!value &&
        typeof value === "object" &&
        "sid" in value &&
        "childNodes" in value &&
        "ownerDocument" in value
    );
}
