import { transformSync } from '@babel/core'
import { describe, expect, it } from 'vitest'

describe('Solid universal JSX transform', () => {
  it('emits universal reconciler calls and keeps ref assignment', () => {
    const result = transformSync(`
      import { Button } from '@tarojs/components'
      let node
      export default function Demo() {
        return <Button ref={node} onTap={() => 1}>ok</Button>
      }
    `, {
      filename: 'demo.tsx',
      babelrc: false,
      configFile: false,
      presets: [
        ['@babel/preset-typescript', { isTSX: true, allExtensions: true }],
        ['module:babel-plugin-transform-solid-jsx', {
          generate: 'universal',
          uniqueTransform: true,
          moduleName: '@taro-solid-weapp/solid/reconciler'
        }]
      ]
    })

    expect(result?.code).toContain("createElement as _$createElement")
    expect(result?.code).toContain('"button"')
    expect(result?.code).toContain('setProp')
    expect(result?.code).toContain('node =')
  })
})
