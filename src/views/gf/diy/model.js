export const systemPages = {
  my: '个人中心', home: '首页菜单', device: '我的设备',
  operation: '运营管理', statistics: '统计数据', message: '消息通知'
}

export function copy(value) {
  return JSON.parse(JSON.stringify(value))
}

export function createPage(code, name) {
  return {
    code, name,
    page: { backgroundColor: '#f5f6fa', backgroundImage: '', backgroundMode: 'cover' },
    navigationBar: { title: '', bgColor: '#ffffff', color: '#202334', hidden: false },
    components: []
  }
}

export function createTemplate() {
  return {
    name: '新建装修模板',
    config: {
      schemaVersion: 1,
      tabBar: {
        items: [],
        style: {
          height: 52, iconSize: 23, textSize: 12, bgType: 'color', bgColor: '#ffffff',
          bgImg: '', color: '#727782', activeColor: '#8361b0'
        }
      },
      pages: Object.entries(systemPages).map(([code, name]) => createPage(code, name))
    }
  }
}

// 兼容只存了部分页面的草稿，缺失的系统页使用原版业务。
export function hydrateTemplate({ id, version, name, config }) {
  const defaults = createTemplate().config
  const pages = config.pages.map(item => {
    const base = createPage(item.code, item.name)
    return {
      ...base, ...item,
      page: { ...base.page, ...item.page },
      navigationBar: { ...base.navigationBar, ...item.navigationBar }
    }
  })
  defaults.pages.forEach(page => {
    if (pages.length < 50 && !pages.some(p => p.code === page.code)) pages.push(page)
  })
  const tabBar = {
    ...defaults.tabBar, ...config.tabBar,
    style: { ...defaults.tabBar.style, ...config.tabBar?.style }
  }
  return { id, version, name, config: { ...config, tabBar, pages } }
}

export function validateDraft({ name, config }) {
  if (!name?.trim() || name.length > 60) return '请输入 1 至 60 个字符的模板名称'
  if (config.schemaVersion !== 1) return '当前编辑器无法保存此版本的模板'
  const pages = config.pages
  if (!pages.length || pages.length > 50) return '每套模板可包含 1 至 50 个页面'
  const codes = new Set(Object.keys(systemPages))
  const defined = new Set()
  for (const page of pages) {
    if (!page.name?.trim() || page.name.length > 60) return '请填写页面名称，最多 60 个字符'
    if (!Object.hasOwn(systemPages, page.code) && !/^custom_[a-zA-Z0-9_]{1,40}$/.test(page.code)) return '页面编码无效'
    if (defined.has(page.code)) return '页面编码重复'
    defined.add(page.code)
    codes.add(page.code)
    if (page.components.length > 100) return page.name + ' 最多可添加 100 个组件'
  }
  const tabs = config.tabBar.items
  if (tabs.length) {
    if (tabs.length < 2 || tabs.length > 5) return '底栏需要 2 至 5 个导航项，或清空全部导航项'
    if (!tabs.some(tab => tab.key === 'my')) return '请在底栏保留个人中心'
    if (new Set(tabs.map(tab => tab.key)).size !== tabs.length) return '底栏页面不能重复'
    if (tabs.some(tab => !codes.has(tab.key))) return '请选择有效的底栏页面'
    if (tabs.some(tab => !tab.text?.trim() || tab.text.length > 10)) return '底栏文字应为 1 至 10 个字符'
  }
  if (new TextEncoder().encode(JSON.stringify(config)).length > 1048576) return '配置超过 1 MB，请精简页面或组件'
  return ''
}

// 预览令牌只放在 H5 hash 内，避免出现在 Web 服务器的请求路径。
export function previewUrl(base, code, token) {
  try {
    const parsed = new URL(base)
    if (!['https:', 'http:'].includes(parsed.protocol) || parsed.username || parsed.password || parsed.search || parsed.hash) return ''
    const query = new URLSearchParams({ code, previewToken: token })
    return parsed.origin + parsed.pathname.replace(/\/+$/, '') + '/#/pages/diy/page?' + query.toString()
  } catch {
    return ''
  }
}
