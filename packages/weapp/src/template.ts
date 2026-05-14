export interface PageTemplateConfig {
  name: string
  usingComponents?: Record<string, string>
}

export class Template {
  readonly Adapter = {
    if: 'wx:if',
    else: 'wx:else',
    elseif: 'wx:elif',
    for: 'wx:for',
    forItem: 'wx:for-item',
    forIndex: 'wx:for-index',
    key: 'wx:key',
    xs: 'wxs',
    type: 'weapp'
  }

  readonly supportXS = true
  readonly components = ['view', 'text', 'button', 'input', 'image', 'scroll-view']
  // WeChat WXML does not reliably expand self-recursive templates. Generate a
  // finite stack of node_N templates, matching Taro's non-recursive direction.
  readonly maxTemplateDepth = 16

  buildXsTemplate(filePath = './utils') {
    return `<wxs module="xs" src="${filePath}.wxs" />`
  }

  buildBaseTemplate() {
    const templates = Array.from({ length: this.maxTemplateDepth }, (_, depth) => {
      const current = `node_${depth}`
      const next = depth + 1 < this.maxTemplateDepth ? `node_${depth + 1}` : ''
      return this.buildNodeTemplate(current, next)
    }).join('\n')

    return `<template name="taro_tmpl">
  <block wx:for="{{root.cn}}" wx:key="sid">
    <template is="node_0" data="{{i:item}}" />
  </block>
</template>

${templates}
`
  }

  buildPageTemplate(baseTempPath: string) {
    return `<import src="${baseTempPath}"/>
<template is="taro_tmpl" data="{{root:root}}" />
`
  }

  buildUtilsWxs() {
    return `function noop(v) { return v }
module.exports = { noop: noop }
`
  }

  buildPageJson(page: PageTemplateConfig, config: Record<string, unknown>) {
    return JSON.stringify({
      usingComponents: page.usingComponents ?? {},
      ...config
    }, null, 2)
  }

  private buildNodeTemplate(templateName: string, nextTemplateName: string) {
    const cases = this.components.map(name => this.buildComponentTemplate(name, nextTemplateName)).join('\n')
    return `<template name="${templateName}">
  <block wx:if="{{i.nn === '#text'}}">{{i.v}}</block>
${cases}
  <view wx:else id="{{i.uid || i.sid}}" data-sid="{{i.sid}}" class="{{i.cl}}" style="{{i.st}}" bindtap="eh" bindinput="eh" bindchange="eh">
${this.buildChildren(nextTemplateName)}
  </view>
</template>`
  }

  private buildComponentTemplate(name: string, nextTemplateName: string) {
    const attrs = [
      'id="{{i.uid || i.sid}}"',
      'data-sid="{{i.sid}}"',
      'class="{{i.cl}}"',
      'style="{{i.st}}"',
      'bindtap="eh"',
      'bindinput="eh"',
      'bindchange="eh"'
    ].join(' ')

    if (name === 'text') {
      return `  <text wx:elif="{{i.nn === 'text'}}" ${attrs}>
${this.buildChildren(nextTemplateName)}
  </text>`
    }

    if (name === 'input' || name === 'image') {
      return `  <${name} wx:elif="{{i.nn === '${name}'}}" ${attrs} value="{{i.value}}" src="{{i.src}}" />`
    }

    return `  <${name} wx:elif="{{i.nn === '${name}'}}" ${attrs}>
${this.buildChildren(nextTemplateName)}
  </${name}>`
  }

  private buildChildren(nextTemplateName: string) {
    if (!nextTemplateName) return '    <block wx:for="{{i.cn}}" wx:key="sid"></block>'
    return `    <block wx:for="{{i.cn}}" wx:key="sid">
      <template is="${nextTemplateName}" data="{{i:item}}" />
    </block>`
  }
}
