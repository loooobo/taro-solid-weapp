import fs from 'node:fs/promises'
import path from 'node:path'
import { Template } from '@taro-solid-weapp/weapp'
import type { MiniCompilerContext } from './context.js'

export async function emitMiniAssets(ctx: MiniCompilerContext) {
  const template = new Template()
  await fs.mkdir(ctx.outputRoot, { recursive: true })

  await fs.writeFile(path.join(ctx.outputRoot, 'base.wxml'), template.buildBaseTemplate())
  await fs.writeFile(path.join(ctx.outputRoot, 'utils.wxs'), template.buildUtilsWxs())
  await fs.writeFile(path.join(ctx.outputRoot, 'app.json'), JSON.stringify(ctx.appConfig, null, 2))

  for (const page of ctx.pages) {
    const dir = path.join(ctx.outputRoot, path.dirname(page))
    await fs.mkdir(dir, { recursive: true })
    const pageConfig = ctx.filesConfig.get(page) ?? {}
    await fs.writeFile(ctx.getTemplatePath(page), template.buildPageTemplate(relativeTemplatePath(page)))
    await fs.writeFile(ctx.getConfigPath(page), template.buildPageJson({ name: page }, pageConfig))
  }
}

function relativeTemplatePath(page: string) {
  const depth = page.split('/').length - 1
  return `${'../'.repeat(depth)}base.wxml`
}
