export function jsx(type: any, props: any) {
  return typeof type === 'function' ? type(props) : null
}

export const jsxs = jsx
export const Fragment = (props: { children?: unknown }) => props.children

export namespace JSX {
  export type Element = import('@taro-solid-weapp/runtime').TaroNode | string | number | boolean | null | undefined
  export interface IntrinsicElements {
    [name: string]: any
  }
}
