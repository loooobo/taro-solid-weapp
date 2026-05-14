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
      globalObject: 'wx',
      // DevTools often locks dist on Windows; overwrite files instead of
      // deleting the directory before each build.
      clean: false
    },
    optimization: {
      splitChunks: false,
      runtimeChunk: false
    },
    resolve: {
      extensions: ['.tsx', '.ts', '.jsx', '.js', '.json'],
      alias: {
        // Force client Solid semantics in mini builds; the default package
        // export can resolve to a server variant under Node-like conditions.
        'solid-js$': 'solid-js/dist/solid.js'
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
        'process.env.NODE_ENV': JSON.stringify(process.env.NODE_ENV ?? 'development')
      })
    ]
  }

  const compiler = rspack.rspack(config)

  if (watch) {
    await emitMiniAssets(ctx)
    compiler.watch({}, (error, stats) => {
      report(error, stats)
      emitMiniAssets(ctx).catch(err => console.error(err))
    })
    return
  }

  await new Promise<void>((resolve, reject) => {
    compiler.run((error, stats) => {
      const failed = report(error, stats)
      compiler.close(() => undefined)
      failed ? reject(failed) : resolve()
    })
  })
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
