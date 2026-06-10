import fs from 'node:fs/promises'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import rspack, {
  Compilation,
  DefinePlugin,
  type Asset,
  type Compiler,
  type Configuration,
  type RspackPluginInstance,
  type Stats,
  type StatsChunk,
  type Watching
} from '@rspack/core'
import { getLoaderMeta } from '@taro-solid-weapp/solid/runtime'
import { WeappTailwindcss } from 'weapp-tailwindcss/webpack'
import { emitMiniAssets } from './emit.js'
import type { MiniCompilerContext } from './context.js'

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const appLoader = path.join(packageRoot, 'loaders', 'app.cjs')
const pageLoader = path.join(packageRoot, 'loaders', 'page.cjs')

export async function runRspack(ctx: MiniCompilerContext, watch = false): Promise<void | Watching> {
  const loaderMeta = getLoaderMeta()
  const appStyleEntry = path.join(ctx.sourceRoot, 'app.css')
  const tailwindConfig = findTailwindConfig(ctx.cwd)
  const plugins: Configuration['plugins'] = [
    new DefinePlugin({
      'process.env.TARO_PLATFORM': JSON.stringify('mini'),
      'process.env.TARO_ENV': JSON.stringify('weapp'),
      'process.env.NODE_ENV': JSON.stringify('development')
    })
  ]

  if (existsSync(appStyleEntry) && tailwindConfig) {
    plugins.push(new WeappTailwindcss({
      appType: 'native',
      tailwindcssBasedir: ctx.cwd,
      tailwindcss: {
        cwd: ctx.cwd,
        config: tailwindConfig
      },
      // This lite runner has no separate Taro PostCSS stage. Feed every
      // Tailwind candidate to the v5 generator so standard and escaped
      // utilities are emitted by the same weapp-tailwindcss pipeline.
      tailwindcssPatcherOptions: {
        filter: () => true
      },
      rem2rpx: false,
      cssEntries: [appStyleEntry]
    }) as unknown as RspackPluginInstance)
    if (watch) plugins.push(tailwindWatchDependenciesPlugin(ctx.sourceRoot, tailwindConfig))
  }

  const entries: Record<string, string> = {
    app: `${ctx.appEntry}?solid-weapp-app`
  }

  for (const page of ctx.pages) {
    entries[page] = `${path.join(ctx.sourceRoot, `${page}.tsx`)}?solid-weapp-page`
  }

  const config: Configuration = {
    context: ctx.cwd,
    mode: 'development',
    devtool: false,
    target: ['web', 'es2017'],
    experiments: {
      css: true
    },
    entry: entries,
    output: {
      path: ctx.outputRoot,
      filename: '[name].js',
      chunkFilename: '[name].js',
      cssFilename: '[name].wxss',
      cssChunkFilename: '[name].wxss',
      // Taro mini chunks are registered through webpackJsonp. Keeping this shape
      // lets WeChat DevTools reload changed page chunks without Rspack hot-update files.
      chunkLoadingGlobal: 'webpackJsonp',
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
            reuseExistingChunk: true,
            // Mini programs load app/page WXSS by filename. Keep styles on
            // their owning entry instead of extracting an unloaded common.wxss.
            test: (module: { type?: unknown }) => !String(module.type).startsWith('css')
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
        },
        {
          test: /\.css$/i,
          type: 'css'
        }
      ]
    },
    plugins
  }

  const compiler = rspack.rspack(config)

  if (watch) {
    await emitMiniAssets(ctx)
    return compiler.watch({}, (error, stats) => {
      const failed = report(error, stats)
      Promise.resolve()
        .then(async () => {
          if (!failed) {
            recordCommonChunks(ctx, stats)
            await flushWatchStyleAssets(ctx, stats)
            await patchMiniChunks(ctx)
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
  await patchMiniChunks(ctx)
  await emitMiniAssets(ctx)
}

function babelRule() {
  return {
    loader: 'babel-loader',
    options: {
      babelrc: false,
      configFile: false,
      presets: [
        ['@babel/preset-typescript', { isTSX: true, allExtensions: true }]
      ],
      plugins: [
        // Use the upstream JSX DOM Expressions plugin directly and target our
        // universal reconciler package.
        ['babel-plugin-jsx-dom-expressions', {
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

function report(error: Error | null | undefined, stats: Stats | undefined) {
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

function recordCommonChunks(ctx: MiniCompilerContext, stats: Stats | undefined) {
  if (!stats) return

  const entryNames = new Set(['app', ...ctx.pages])
  const info = stats.toJson({ all: false, chunks: true })
  const chunks: StatsChunk[] = info.chunks ?? []
  const commonChunks = new Set<string>()

  for (const chunk of chunks) {
    const names = (chunk.names ?? []).map(String).filter(Boolean)
    if (names.some((name: string) => entryNames.has(name))) continue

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

async function patchMiniChunks(ctx: MiniCompilerContext) {
  const chunks = ctx.commonChunks.filter(chunk => chunk !== 'runtime')

  // Mini programs only reliably collect literal require() dependencies from entry files.
  // Preload runtime/common from each app/page entry, then let webpackJsonp register modules.
  await Promise.all(['app', ...ctx.pages].map(entry => patchEntryChunkPreloads(ctx, entry, chunks)))
  if (ctx.hot) await patchMiniHmrRuntime(ctx)
}

async function patchMiniHmrRuntime(ctx: MiniCompilerContext) {
  const file = ctx.getScriptPath('runtime')
  const code = await fs.readFile(file, 'utf8')
  if (code.includes('miniHMRCallback')) return

  const marker = 'chunkLoadingGlobal.push = __rspack_jsonp.bind(null, chunkLoadingGlobal.push.bind(chunkLoadingGlobal));'
  if (!code.includes(marker)) return

  // Port of TaroMiniHMRPlugin's tiny mini-program HMR hook: when DevTools pushes
  // an already-installed chunk, drop that chunk and its module cache before replaying it.
  // Do not enable Rspack's HotModuleReplacementPlugin here; its hot-update assets
  // make WeChat DevTools treat page edits like a full app update.
  const miniHmr = `${marker}
var miniHMRCallback = function(parentChunkLoadingFunction, data) {
  var chunkIds = data[0];
  var moreModules = data[1];
  if (chunkIds.some(function(id) { return installedChunks[id] === 0 })) {
    chunkIds.forEach(function(id) {
      delete installedChunks[id];
    });
    Object.keys(moreModules).forEach(function(id) {
      delete __webpack_module_cache__[id];
    });
  }
  if (parentChunkLoadingFunction) parentChunkLoadingFunction(data);
}
chunkLoadingGlobal.push = miniHMRCallback.bind(null, chunkLoadingGlobal.push.bind(chunkLoadingGlobal));`

  await fs.writeFile(file, code.replace(marker, miniHmr))
}

async function patchEntryChunkPreloads(ctx: MiniCompilerContext, entry: string, chunks: string[]) {
  const file = ctx.getScriptPath(entry)
  const code = await fs.readFile(file, 'utf8')
  if (code.includes('__solidWeappStaticChunkPreload')) return

  const entryDir = path.dirname(file)
  const preloadChunks = ['runtime', ...chunks]
  const preloads = preloadChunks.map(chunk => {
    const chunkFile = path.join(ctx.outputRoot, `${chunk}.js`)
    return `require(${JSON.stringify(relativeRequire(entryDir, chunkFile))});`
  })

  await fs.writeFile(file, `// __solidWeappStaticChunkPreload: WeChat DevTools only collects static require() calls.
${preloads.join('\n')}
${code}`)
}

function relativeRequire(fromDir: string, file: string) {
  const relative = path.relative(fromDir, file).replaceAll(path.sep, '/')
  return relative.startsWith('.') ? relative : `./${relative}`
}

function findTailwindConfig(cwd: string) {
  for (const file of ['tailwind.config.js', 'tailwind.config.cjs', 'tailwind.config.mjs', 'tailwind.config.ts']) {
    const candidate = path.join(cwd, file)
    if (existsSync(candidate)) return candidate
  }
  return undefined
}

export async function flushWatchStyleAssets(ctx: MiniCompilerContext, stats: Stats | undefined) {
  if (!stats) return

  const styleAssets: Asset[] = stats.compilation.getAssets()
    .filter((asset: Asset) => asset.name.endsWith(ctx.fileType.style))

  await Promise.all(styleAssets.map(async (asset: Asset) => {
    const file = path.join(ctx.outputRoot, asset.name)
    await fs.mkdir(path.dirname(file), { recursive: true })
    await fs.writeFile(file, asset.source.source())
  }))
}

function tailwindWatchDependenciesPlugin(sourceRoot: string, tailwindConfig: string) {
  return {
    apply(compiler: Compiler) {
      compiler.hooks.thisCompilation.tap('SolidWeappTailwindWatchDependenciesPlugin', (compilation: Compilation) => {
        compilation.fileDependencies.add(tailwindConfig)
        compilation.contextDependencies.add(sourceRoot)
      })
    }
  }
}
