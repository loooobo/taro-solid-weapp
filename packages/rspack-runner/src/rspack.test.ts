import fs from 'node:fs/promises'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { build } from './index.js'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
const require = createRequire(import.meta.url)
const tempRoots: string[] = []

describe('Rspack mini chunks', () => {
  afterEach(async () => {
    vi.unstubAllGlobals()
    resetRuntimeGlobals()

    await Promise.all(tempRoots.splice(0).map(root => fs.rm(root, { recursive: true, force: true })))
  })

  it('extracts app/page shared modules into mini require chunks', async () => {
    resetRuntimeGlobals()
    const cwd = await createTempProject()
    const ctx = await build({ cwd })
    const dist = path.join(cwd, 'dist')

    await expectDistFiles(dist, [
      'app.js',
      'app.json',
      'runtime.js',
      'common.js',
      'base.wxml',
      'utils.wxs',
      'pages/index/index.js',
      'pages/index/index.json',
      'pages/index/index.wxml'
    ])
    expect(ctx.commonChunks).toEqual(['runtime', 'common'])

    const appJs = await fs.readFile(path.join(dist, 'app.js'), 'utf8')
    const appJson = JSON.parse(await fs.readFile(path.join(dist, 'app.json'), 'utf8'))
    const pageJs = await fs.readFile(path.join(dist, 'pages/index/index.js'), 'utf8')
    const pageJson = JSON.parse(await fs.readFile(path.join(dist, 'pages/index/index.json'), 'utf8'))
    const pageWxml = await fs.readFile(path.join(dist, 'pages/index/index.wxml'), 'utf8')
    const runtimeJs = await fs.readFile(path.join(dist, 'runtime.js'), 'utf8')
    const commonJs = await fs.readFile(path.join(dist, 'common.js'), 'utf8')
    const baseWxml = await fs.readFile(path.join(dist, 'base.wxml'), 'utf8')
    const utilsWxs = await fs.readFile(path.join(dist, 'utils.wxs'), 'utf8')

    expect(appJson.pages).toEqual(['pages/index/index'])
    expect(pageJson).toMatchObject({
      usingComponents: {},
      navigationBarTitleText: 'Hello Solid'
    })
    expect(pageWxml).toContain('<import src="../../base.wxml"/>')
    expect(pageWxml).toContain('<template is="taro_tmpl" data="{{root:root}}" />')
    expect(baseWxml).toContain('<template name="taro_tmpl">')
    expect(utilsWxs).toContain('module.exports')
    expect(appJs).toContain('require("./runtime.js")')
    expect(appJs).toContain('__webpack_require__.C(require("./common.js"));')
    expect(pageJs).toContain('require("../../runtime.js")')
    expect(pageJs).toContain('__webpack_require__.C(require("../../common.js"));')
    expect(runtimeJs).toContain('require("./common.js")')
    expect(runtimeJs).not.toContain('require("./" + __webpack_require__.u(chunkId))')
    expect(appJs).not.toContain('node_modules/solid-js/dist/solid.js"(')
    expect(pageJs).not.toContain('node_modules/solid-js/dist/solid.js"(')
    expect(commonJs).toContain('node_modules/solid-js/dist/solid.js"(')
    expect(commonJs).toContain('packages/runtime/dist/dom.js"(')

    const appConfigs: any[] = []
    const pageConfigs: any[] = []
    vi.stubGlobal('wx', globalThis)
    vi.stubGlobal('App', (config: any) => {
      appConfigs.push(config)
      return config
    })
    vi.stubGlobal('Page', (config: any) => {
      pageConfigs.push(config)
      return config
    })

    require(path.join(dist, 'app.js'))
    require(path.join(dist, 'pages/index/index.js'))

    expect(appConfigs).toHaveLength(1)
    expect(pageConfigs).toHaveLength(1)

    let latestRoot: any
    const pageCtx = {
      setData: vi.fn((data: Record<string, unknown>, cb?: () => void) => {
        latestRoot = data.root
        cb?.()
      })
    }

    pageConfigs[0].onLoad.call(pageCtx, {})
    await flush()
    expect(collectText(latestRoot).join('')).toContain('Hello Solid WeApp')
    expect(collectText(latestRoot).join('')).toContain('count: 0')
    expect(collectText(latestRoot)).toEqual(expect.arrayContaining(['signal', 'event', 'ref']))

    const button = findNode(latestRoot, 'button')
    expect(button?.sid).toBeTruthy()

    const domModuleId = commonJs.match(/"([^"]*packages\/runtime\/dist\/dom\.js)"/)?.[1]
    expect(domModuleId).toBeTruthy()

    const webpackRequire = require(path.join(dist, 'runtime.js'))
    const { eventHandler } = webpackRequire(domModuleId) as {
      eventHandler: (event: unknown) => void
    }

    eventHandler({
      type: 'tap',
      currentTarget: { dataset: { sid: button.sid } },
      target: { dataset: { sid: button.sid } }
    })
    await flush()

    expect(collectText(latestRoot).join('')).toContain('count: 1')
  })
})

async function createTempProject() {
  const cwd = await fs.mkdtemp(path.join(repoRoot, '.tmp-rspack-test-'))
  tempRoots.push(cwd)

  await fs.mkdir(path.join(cwd, 'src/pages/index'), { recursive: true })
  await fs.writeFile(path.join(cwd, 'package.json'), '{"type":"commonjs"}\n')
  await fs.writeFile(
    path.join(cwd, 'src/app.config.js'),
    `module.exports = {
  pages: ['pages/index/index']
}
`
  )
  await fs.writeFile(
    path.join(cwd, 'src/app.tsx'),
    `export default function App() {
  return null
}
`
  )
  await fs.writeFile(
    path.join(cwd, 'src/pages/index/index.tsx'),
    `import { createSignal } from 'solid-js'
import type { TaroElement } from '@taro-solid-weapp/runtime'

export default function Index() {
  const [count, setCount] = createSignal(0)
  let boxRef: TaroElement | undefined

  const touchRef = () => {
    boxRef?.setAttribute('data-ref-ready', 'yes')
    setCount(count() + 1)
  }

  return (
    <view class="page" ref={boxRef}>
      <text>Hello Solid WeApp</text>
      <button onTap={touchRef}>count: {count()}</button>
      <view>
        {['signal', 'event', 'ref'].map((item) => <text>{item}</text>)}
      </view>
    </view>
  )
}
`
  )
  await fs.writeFile(
    path.join(cwd, 'src/pages/index/index.config.js'),
    `module.exports = {
  navigationBarTitleText: 'Hello Solid'
}
`
  )

  return cwd
}

async function expectDistFiles(dist: string, files: string[]) {
  await Promise.all(files.map(async file => {
    await expect(fileExists(path.join(dist, file)), file).resolves.toBe(true)
  }))
}

async function fileExists(file: string) {
  try {
    await fs.access(file)
    return true
  } catch {
    return false
  }
}

function collectText(root: any): string[] {
  if (!root) return []
  const own = root.nn === '#text' ? [String(root.v)] : []
  return own.concat(...(root.cn ?? []).map(collectText))
}

function findNode(root: any, name: string): any {
  if (!root) return null
  if (root.nn === name) return root
  for (const child of root.cn ?? []) {
    const found = findNode(child, name)
    if (found) return found
  }
  return null
}

function flush() {
  return new Promise(resolve => setTimeout(resolve, 0))
}

function resetRuntimeGlobals() {
  for (const key of [
    '__solidWeappCurrent',
    '__solidWeappDocument',
    '__solidWeappHooks',
    '__solidWeappPageInstances',
    '__solidWeappIdSeed'
  ]) {
    delete (globalThis as Record<string, unknown>)[key]
  }
}
