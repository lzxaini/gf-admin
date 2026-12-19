import test from 'node:test'
import assert from 'node:assert/strict'
import { catalog, groups, createBlock, defaults } from './catalog.js'
import { copy, createPage, createTemplate, hydrateTemplate, previewUrl, validateDraft } from './model.js'
import { asset, containerStyle, hasReference, intersect, validateContent } from './design.js'

test('六个系统页及组件清单与 App 契约一致', () => {
  const draft = createTemplate()
  assert.deepEqual(draft.config.pages.map(page => page.code), ['my', 'home', 'device', 'operation', 'statistics', 'message'])
  const ids = Object.values(groups).flat()
  assert.equal(new Set(ids).size, 23)
  assert.deepEqual(ids.sort(), Object.keys(catalog).sort())
  draft.config.pages[0].components = ids.map(createBlock)
  assert.equal(validateDraft(draft), '')
  assert.equal(validateContent(draft.config, true), '')
  assert.deepEqual(hydrateTemplate(copy(draft)).config, draft.config)
})

test('兼容部分系统页和空底栏，保留额外字段', () => {
  const draft = createTemplate()
  draft.config.pages = [{ code: 'my', name: '我的', components: [], extra: true }]
  draft.config.tabBar = null
  const { config } = hydrateTemplate(draft)
  assert.equal(config.pages.length, 6)
  assert.equal(config.pages[0].extra, true)
  assert.equal(config.pages[0].navigationBar.hidden, false)
  assert.deepEqual(config.tabBar.items, [])
})

test('菜单多个列表项以及不同实例的属性独立', () => {
  const a = createBlock('MenuGrid').property
  const b = createBlock('MenuGrid').property
  a.list[0].badge.show = true
  assert.equal(a.list[1].badge.show, false)
  assert.equal(b.list[0].badge.show, false)
  assert.equal(containerStyle(a.style).paddingLeft, '8px')
  assert.equal(containerStyle(a.style).borderTopLeftRadius, '12px')
})

test('底栏保留个人中心，校验唯一页面与名称长度', () => {
  const draft = createTemplate()
  const tabs = draft.config.tabBar.items
  tabs.push({ key: 'home', text: '首页' })
  assert.match(validateDraft(draft), /2 至 5/)
  tabs.push({ key: 'device', text: '设备' })
  assert.match(validateDraft(draft), /个人中心/)
  tabs.push({ key: 'my', text: '我的' })
  assert.equal(validateDraft(draft), '')
  tabs.push({ key: 'my', text: '个人中心' })
  assert.match(validateDraft(draft), /重复/)
  tabs.pop()
  tabs[0].text = '太长'.repeat(6)
  assert.match(validateDraft(draft), /底栏文字/)
})

test('空自定义页可以保存，但未完成页面不可成为发布链接目标', () => {
  const { config } = createTemplate()
  config.pages.push(createPage('custom_services', '服务'))
  const button = createBlock('ActionButton')
  config.pages[0].components.push(button)
  button.property.url = 'gf://page/custom_services'
  assert.ok(hasReference(config, 'custom_services'))
  assert.equal(validateContent(config), '')
  assert.match(validateContent(config, true), /目标页/)
  config.tabBar.items.push({ key: 'my', text: '我的' }, { key: 'custom_services', text: '服务' })
  assert.match(validateContent(config, true), /底栏/)
  config.pages.at(-1).components.push(createBlock('GfScan'))
  assert.equal(validateContent(config, true), '')
  button.property.url = 'gf://page/custom_unknown'
  assert.match(validateContent(config), /选择链接/)
})

test('图片区域不允许越界，魔方格不能重叠', () => {
  const { config } = createTemplate()
  const cube = createBlock('MagicCube')
  config.pages[0].components.push(cube)
  const area = defaults(catalog.MagicCube.fields.list.fields)
  const second = { ...area, left: 2 }
  cube.property.list.push(area, second)
  assert.equal(intersect(area, second), false)
  assert.equal(validateContent(config), '')
  second.left = 1
  assert.match(validateContent(config), /重叠/)
  second.left = 3
  assert.match(validateContent(config), /超出/)
})

test('页面与内容边界', () => {
  const draft = createTemplate()
  draft.config.pages.push(createPage('custom_', '页面'))
  assert.match(validateDraft(draft), /编码/)
  draft.config.pages.pop()
  draft.config.pages[0].components = Array.from({ length: 101 }, () => createBlock('TextBlock'))
  assert.match(validateDraft(draft), /100/)
  draft.config.pages[0].components.length = 1
  draft.config.pages[0].components[0].property.content = '文'.repeat(350000)
  assert.match(validateDraft(draft), /1 MB/)
})

test('预览保留部署子目录，拦截非法地址', () => {
  assert.equal(previewUrl('https://example.org/app/', 'my', 'a+b'), 'https://example.org/app/#/pages/diy/page?code=my&previewToken=a%2Bb')
  assert.equal(previewUrl('javascript:alert(1)', 'my', 'pass'), '')
  assert.equal(previewUrl('https://a@example.org', 'my', 'pass'), '')
  assert.equal(asset('//external.test/a'), '')
  assert.equal(asset('/profile/a.png'), '/profile/a.png')
})

test('空素材和空列表可暂存，发布前必须有可显示的内容，空系统页保留原版', () => {
  const { config } = createTemplate()
  const page = config.pages[0]
  assert.equal(validateContent(config, true), '')
  for (const id of ['ImageBar', 'VideoPlayer', 'HotZone', 'Carousel', 'MagicCube', 'Popover']) {
    page.components = [createBlock(id)]
    assert.equal(validateContent(config), '')
    assert.match(validateContent(config, true), /个人中心.*没有可显示的内容/)
  }
  const carousel = createBlock('Carousel')
  carousel.property.items = [{ type: 'video', imgUrl: '/profile/poster.png' }]
  page.components = [carousel, { id: 'MenuGrid', property: { list: [] } }, { id: 'TextBlock', property: { content: '  ' } }]
  assert.match(validateContent(config, true), /没有可显示的内容/)
  carousel.property.items[0].videoUrl = '/profile/demo.mp4'
  assert.equal(validateContent(config, true), '')
})

test('分隔线与弹窗不能单独替代页面，配有正文时允许发布', () => {
  const { config } = createTemplate()
  const page = config.pages[0]
  const divider = createBlock('Divider')
  const popover = createBlock('Popover')
  popover.property.list[0].imgUrl = '/static/icon/my_menu_1.png'
  for (const blocks of [[createBlock('ImageBar'), divider], [popover], [divider, popover]]) {
    page.components = blocks
    assert.equal(validateContent(config), '')
    assert.match(validateContent(config, true), /分隔线和弹窗不能单独成页/)
  }
  page.components = [divider, popover, createBlock('TextBlock')]
  assert.equal(validateContent(config, true), '')
})
