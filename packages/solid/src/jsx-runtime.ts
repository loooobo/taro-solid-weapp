import type { WeappIntrinsicElements } from "./jsx-types.js";

export function jsx(type: any, props: any) {
    return typeof type === "function" ? type(props) : null;
}

export const jsxs = jsx;
export const Fragment = (props: { children?: unknown }) => props.children;

export namespace JSX {
    export type Element = any;
    export interface ElementChildrenAttribute {
        children: {};
    }
    export interface IntrinsicElements extends WeappIntrinsicElements {}
}
