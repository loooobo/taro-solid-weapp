import type { WeappIntrinsicElements } from "./jsx-types.js";

declare global {
    namespace JSX {
        type Element = any;
        interface ElementChildrenAttribute {
            children: {};
        }
        interface IntrinsicElements extends WeappIntrinsicElements {}
    }
}

export {};
