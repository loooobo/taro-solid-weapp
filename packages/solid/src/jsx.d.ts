declare namespace JSX {
  type Element = import('@taro-solid-weapp/runtime').TaroNode
  interface IntrinsicElements {
    [name: string]: any
  }
}
