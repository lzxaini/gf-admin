import { linkGroups } from './catalog.js'

export function asset(value) {
  if (typeof value !== 'string' || /[\s"'\\]/.test(value) || value.includes('..')) return ''
  if (/^https:\/\/[^/]+/i.test(value)) return value
  return /^\/(?!\/)/.test(value) ? (import.meta.env?.VITE_APP_BASE_API || '') + value : ''
}

export function imageStyle(path, mode) {
  const url = asset(path)
  return url ? {
    backgroundImage: 'url("' + url + '")',
    backgroundPosition: 'top center',
    backgroundSize: mode === 'cover' ? 'cover' : mode === 'stretch' ? '100% 100%' : '100% auto',
    backgroundRepeat: mode === 'repeat' ? 'repeat' : 'no-repeat'
  } : {}
}

export function containerStyle(s = {}) {
  const css = s.bgType === 'img' ? imageStyle(s.bgImg) : { backgroundColor: s.bgColor }
  for (const key of ['margin', 'padding']) {
    for (const side of ['Top', 'Right', 'Bottom', 'Left']) css[key + side] = (s[key + side] ?? s[key] ?? 0) + 'px'
  }
  for (const corner of ['TopLeft', 'TopRight', 'BottomLeft', 'BottomRight']) {
    const prop = 'border' + corner + 'Radius'
    css[prop] = (s[prop] ?? s.borderRadius ?? 0) + 'px'
  }
  if (s.showShadow) css.boxShadow = [s.shadowX || 0, s.shadowY || 0, s.shadowBlur || 0, s.shadowSpread || 0].join('px ') + 'px ' + (s.shadowColor || '#dddddd')
  return css
}

export function hasReference(config, code) {
  return config.tabBar.items.some(item => item.key === code) ||
    config.pages.some(page => page.code !== code && JSON.stringify(page.components).includes('"gf://page/' + code + '"'))
}

export function intersect(a, b) {
  return a.left < b.left + b.width && a.top < b.top + b.height &&
    a.left + a.width > b.left && a.top + a.height > b.top
}

export function validateContent({ pages, tabBar }, publishing = false) {
  const destinations = Object.assign({}, ...Object.values(linkGroups(pages)))
  const empty = new Set(pages.filter(page => page.code.startsWith('custom_') && !page.components.length).map(page => page.code))
  if (publishing && tabBar.items.some(item => empty.has(item.key))) return '底栏指向空的自定义页，请先添加组件'
  function check(model) {
    for (const [key, value] of Object.entries(model)) {
      if (Array.isArray(value) && value.length > 100) return '每组最多 100 项'
      if (value && typeof value === 'object') {
        const error = check(value)
        if (error) return error
      }
      if (!value || !['url', 'logoutRedirectUrl', 'buttonUrl'].includes(key)) continue
      if (typeof value !== 'string') return '链接格式不正确'
      if (publishing && value.startsWith('gf://page/') && empty.has(value.slice(10))) return '请先为链接目标页添加组件'
      if (key === 'logoutRedirectUrl' && !value.startsWith('gf://page/')) return '退出后只能跳转到装修页面'
      if (!Object.hasOwn(destinations, value) && !/^https:\/\/[^/\s]+/i.test(value)) return '请从列表选择链接或填写 HTTPS 地址'
    }
    return ''
  }

  for (const page of pages) {
    for (const [index, block] of page.components.entries()) {
      const location = page.name + ' 第 ' + (index + 1) + ' 个组件，'
      const reason = check(block.property)
      if (reason) return location + reason
      const list = block.property.list || []
      if (block.id === 'MagicCube') {
        if (list.some((a, i) => a.left + a.width > 4 || a.top + a.height > 4 ||
          list.slice(i + 1).some(b => intersect(a, b)))) return location + '魔方格子重叠或超出范围'
      }
      if (block.id === 'HotZone' && list.some(item => item.left + item.width > 375)) return location + '热区超出了底图宽度'
    }
  }
  return ''
}
