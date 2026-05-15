import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import rspack from '@rspack/core'
import { getLoaderMeta } from '@taro-solid-weapp/solid/runtime'
import { emitMiniAssets } from './emit.js'
import type { MiniCompilerContext } from './context.js'

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const appLoader = path.join(packageRoot, 'loaders', 'app.cjs')
const pageLoader = path.join(packageRoot, 'loaders', 'page.cjs')

export async function runRspack(ctx: MiniCompilerContext, watch = false) {
  const loaderMeta = getLoaderMeta()
  const entries: Record<string, string> = {
    app: `${ctx.appEntry}?solid-weapp-app`
  }

  for (const page of ctx.pages) {
    entries[page] = `${path.join(ctx.sourceRoot, `${page}.tsx`)}?solid-weapp-page`
  }

  const config: rspack.Configuration = {
    context: ctx.cwd,
    mode: 'development',
    devtool: false,
    target: ['web', 'es2017'],
    entry: entries,
    output: {
      path: ctx.outputRoot,
      filename: '[name].js',
      chunkFilename: '[name].js',
      chunkLoading: 'require',
      chunkFormat: 'commonjs',
      globalObject: 'wx',
      // DevTools often locks dist on Windows; overwrite files instead of
      // deleting the directory before each build.
      clean: false
    },
    optimization: {
      runtimeChunk: { name: 'runtime' },
      splitChunks: {
        chunks: 'all',
        minSize: 0,
        cacheGroups: {
          default: false,
          defaultVendors: false,
          common: {
            name: 'common',
            chunks: 'all',
            minChunks: 2,
            enforce: true,
            reuseExistingChunk: true
          }
        }
      }
    },
    resolve: {
      extensions: ['.tsx', '.ts', '.jsx', '.js', '.json'],
      alias: {
        // Force client Solid semantics in mini builds; the default package
        // export can resolve to a server variant under Node-like conditions.
        'solid-js$': 'solid-js/dist/solid.js',
        // Keep store on the same non-dev client runtime as solid-js. In
        // development mode the package export resolves to store/dist/dev.js,
        // which expects solid-js/dist/dev.js and crashes when DEV is undefined.
        'solid-js/store$': 'solid-js/store/dist/store.js'
      }
    },
    module: {
      rules: [
        {
          resourceQuery: /solid-weapp-app/,
          use: [
            {
              loader: appLoader,
              options: {
                config: ctx.appConfig,
                loaderMeta,
                runtimePath: ['@taro-solid-weapp/weapp/runtime']
              }
            },
            babelRule()
          ]
        },
        {
          resourceQuery: /solid-weapp-page/,
          use: [
            {
              loader: pageLoader,
              options: {
                pages: Object.fromEntries([...ctx.filesConfig.entries()]),
                loaderMeta
              }
            },
            babelRule()
          ]
        },
        {
          test: /\.[cm]?[jt]sx?$/,
          exclude: /node_modules/,
          use: [babelRule()]
        }
      ]
    },
    plugins: [
      new rspack.DefinePlugin({
        'process.env.TARO_PLATFORM': JSON.stringify('mini'),
        'process.env.TARO_ENV': JSON.stringify('weapp'),
        'process.env.NODE_ENV': JSON.stringify('development')
      })
    ]
  }

  const compiler = rspack.rspack(config)

  if (watch) {
    await emitMiniAssets(ctx)
    compiler.watch({}, (error, stats) => {
      const failed = report(error, stats)
      Promise.resolve()
        .then(async () => {
          if (!failed) {
            recordCommonChunks(ctx, stats)
            await patchMiniChunkRequires(ctx)
          }
          await emitMiniAssets(ctx)
        })
        .catch(err => console.error(err))
    })
    return
  }

  await new Promise<void>((resolve, reject) => {
    compiler.run((error, stats) => {
      const failed = report(error, stats)
      if (!failed) recordCommonChunks(ctx, stats)
      compiler.close(() => undefined)
      failed ? reject(failed) : resolve()
    })
  })
  await patchMiniChunkRequires(ctx)
  await emitMiniAssets(ctx)
}

function babelRule() {
  return {
    loader: 'babel-loader',
    options: {
      babelrc: false,
      configFile: false,
      presets: [
        ['@babel/preset-typescript', { isTSX: true, allExtensions: true }],
        // Taro's Solid JSX package is named like a plugin but exposes a Babel
        // preset wrapper. The universal branch targets our reconciler package.
        ['module:babel-plugin-transform-solid-jsx', {
          generate: 'universal',
          uniqueTransform: true,
          moduleName: '@taro-solid-weapp/solid/reconciler',
          contextToCustomElements: true,
          wrapConditionals: true,
          builtIns: ['For', 'Show', 'Switch', 'Match', 'Index']
        }]
      ]
    }
  }
}

function report(error: Error | null | undefined, stats: rspack.Stats | undefined) {
  if (error) {
    console.error(error)
    return error
  }
  if (!stats) return undefined
  const info = stats.toJson({ all: false, errors: true, warnings: true })
  for (const warning of info.warnings ?? []) console.warn(warning.message)
  if (stats.hasErrors()) {
    for (const err of info.errors ?? []) console.error(err.message)
    return new Error('Rspack build failed')
  }
  return undefined
}

function recordCommonChunks(ctx: MiniCompilerContext, stats: rspack.Stats | undefined) {
  if (!stats) return

  const entryNames = new Set(['app', ...ctx.pages])
  const info = stats.toJson({ all: false, chunks: true })
  const chunks = info.chunks ?? []
  const commonChunks = new Set<string>()

  for (const chunk of chunks) {
    const names = (chunk.names ?? []).map(String).filter(Boolean)
    if (names.some(name => entryNames.has(name))) continue

    if (names.length) {
      for (const name of names) commonChunks.add(name)
      continue
    }

    for (const file of chunk.files ?? []) {
      if (file.endsWith('.js')) commonChunks.add(path.basename(file, '.js'))
    }
  }

  ctx.commonChunks = [...commonChunks].sort((left, right) => {
    if (left === 'runtime') return -1
    if (right === 'runtime') return 1
    return left.localeCompare(right)
  })
}

async function patchMiniChunkRequires(ctx: MiniCompilerContext) {
  const chunks = ctx.commonChunks.filter(chunk => chunk !== 'runtime')
  if (!chunks.length) return

  await patchRuntimeChunkLoader(ctx, chunks)
  await Promise.all(['app', ...ctx.pages].map(entry => patchEntryChunkPreloads(ctx, entry, chunks)))
}

async function patchRuntimeChunkLoader(ctx: MiniCompilerContext, chunks: string[]) {
  const file = ctx.getScriptPath('runtime')
  const code = await fs.readFile(file, 'utf8')
  const dynamicRequire = 'installChunk(require("./" + __webpack_require__.u(chunkId)));'
  if (!code.includes(dynamicRequire)) return

  const staticRequire = chunks
    .map(chunk => {
      return `if (${JSON.stringify(chunk)} === chunkId) {
			installChunk(require(${JSON.stringify(`./${chunk}.js`)}));
			return;
		}`
    })
    .join(' else ')

  await fs.writeFile(file, code.replace(dynamicRequire, `${staticRequire}
		throw new Error("Unknown mini chunk: " + chunkId);`))
}

async function patchEntryChunkPreloads(ctx: MiniCompilerContext, entry: string, chunks: string[]) {
  const file = ctx.getScriptPath(entry)
  const code = await fs.readFile(file, 'utf8')
  const marker = '__webpack_require__.C(exports)'
  if (!code.includes(marker) || code.includes('__solidWeappStaticChunkPreload')) return

  const entryDir = path.dirname(file)
  const preloads = chunks.map(chunk => {
    const chunkFile = path.join(ctx.outputRoot, `${chunk}.js`)
    return `__webpack_require__.C(require(${JSON.stringify(relativeRequire(entryDir, chunkFile))}));`
  })

  await fs.writeFile(file, code.replace(marker, `${marker}
// __solidWeappStaticChunkPreload: WeChat DevTools only collects static require() calls.
${preloads.join('\n')}`))
}

function relativeRequire(fromDir: string, file: string) {
  const relative = path.relative(fromDir, file).replaceAll(path.sep, '/')
  return relative.startsWith('.') ? relative : `./${relative}`
}
