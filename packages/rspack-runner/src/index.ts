import { createMiniCompilerContext } from './context.js'
import { loadPageConfig, loadUserConfig } from './config.js'
import { runRspack } from './rspack.js'

export interface BuildOptions {
  cwd?: string
  config?: string
  sourceRoot?: string
  outputRoot?: string
  watch?: boolean
}

export async function build(options: BuildOptions = {}) {
  const cwd = options.cwd ?? process.cwd()
  const appConfig = await loadUserConfig(cwd, options.config ?? 'src/app.config.js')
  const ctx = createMiniCompilerContext({
    cwd,
    sourceRoot: options.sourceRoot,
    outputRoot: options.outputRoot,
    appConfig
  })

  for (const page of ctx.pages) {
    ctx.filesConfig.set(page, await loadPageConfig(ctx.sourceRoot, page))
  }

  await runRspack(ctx, options.watch)
  return ctx
}

export { createMiniCompilerContext } from './context.js'
