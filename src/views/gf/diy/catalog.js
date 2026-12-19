import { copy, systemPages } from './model.js'

export const directLinks = {
  'gf://scan': '扫码', 'gf://login': '登录',
  '/pages/usage-guide/usage-guide': '使用指南',
  '/pages/privacy-agreement/privacy-agreement': '用户协议',
  '/pages/login/login': '登录页',
  '/pages/white-list/white-list': '白名单',
  '/pages/recharge/recharge': '能量充值',
  '/other/recharge-history/recharge-history': '充值记录',
  '/other/service-history/service-history': '服务记录',
  '/other/my-edit/my-edit': '个人资料',
  '/other/team-list/team-list': '团队管理',
  '/other/search-page/search-page': '搜索团队'
}

export function linkGroups(pages) {
  return {
    '装修页面': Object.fromEntries(pages.map(page => ['gf://page/' + page.code, page.name])),
    '原版页面': Object.fromEntries(Object.entries(systemPages).map(([code, name]) => ['gf://native/' + code, name])),
    '常用功能': directLinks
  }
}

const text = (label, value = '', kind = 'text') => ({ kind, label, value })
const image = (label = '图片') => text(label, '', 'image')
const url = (label = '跳转链接', value = '') => text(label, value, 'url')
const color = (label, value = '#333333') => text(label, value, 'color')
const number = (label, value, min = 0, max = 1000) => ({ label, value, kind: 'number', min, max })
const size = (label, value) => number(label, value, 8, 100)
const flag = (label, value = false) => ({ label, value, kind: 'flag' })
const choice = (label, options, value = Object.keys(options)[0]) => ({ label, value, kind: 'choice', options })
const group = (label, fields) => ({ label, fields, kind: 'group' })
const list = (label, fields, count = 1) => ({ label, fields, kind: 'list', count })
const align = { left: '左对齐', center: '居中', right: '右对齐' }
const weight = (label, value = 400) => number(label, value, 100, 900)
const bgType = choice('背景类型', { color: '纯色', img: '图片' })
const bgColor = color('背景色', '#ffffff')
const bgImg = image('背景图')
const title = text('标题', '标题')
const titleColor = color('标题颜色')
const subtitle = text('副标题')
const subtitleColor = color('副标题色', '#939bac')
const textColor = color('文字颜色')
const iconUrl = image('图标')
const badge = group('角标', {
  show: flag('显示角标'), text: text('角标内容', '新'),
  textColor: color('文字颜色', '#ffffff'), bgColor: color('背景颜色', '#ed604c')
})
const menuItem = { iconUrl, title, titleColor, subtitle, subtitleColor, url: url() }
const column = number('每行列数', 3, 1, 12)
const borderRadius = number('圆角', 12, 0, 200)
const videoUrl = text('视频', '', 'video')
const autoplay = flag('自动播放')
const media = { imgUrl: image(), url: url() }
const content = {
  title, titleColor, titleSize: size('标题字号', 16), subtitle, subtitleColor, subtitleSize: size('副标题字号', 13)
}

export const pageFields = {
  backgroundColor: color('页面背景', '#f5f6fa'),
  backgroundImage: bgImg,
  backgroundMode: choice('背景填充', { cover: '覆盖', original: '原比例', repeat: '平铺', stretch: '拉伸' })
}
export const navFields = {
  hidden: flag('隐藏导航'), title: text('导航标题'), bgColor, color: color('标题颜色')
}
export const tabFields = {
  height: number('底栏高度', 52, 36, 120), iconSize: number('图标大小', 23, 12, 60),
  textSize: size('文字大小', 12), color: color('默认颜色', '#727782'), activeColor: color('选中颜色', '#8361b0'),
  bgType, bgColor, bgImg
}
export const tabItemFields = {
  text: text('底栏文字'), iconUrl, activeIconUrl: image('选中图标')
}
const styleFields = {
  bgType, bgColor, bgImg,
  marginTop: number('上外边距', 0), marginRight: number('右外边距', 0),
  marginBottom: number('下外边距', 8), marginLeft: number('左外边距', 0),
  paddingTop: number('上内边距', 0), paddingRight: number('右内边距', 0),
  paddingBottom: number('下内边距', 0), paddingLeft: number('左内边距', 0),
  borderTopLeftRadius: number('左上圆角', 0), borderTopRightRadius: number('右上圆角', 0),
  borderBottomLeftRadius: number('左下圆角', 0), borderBottomRightRadius: number('右下圆角', 0),
  showShadow: flag('显示阴影'), shadowX: number('横向偏移', 0, -100, 100),
  shadowY: number('纵向偏移', 4, -100, 100), shadowBlur: number('模糊', 12, 0, 100),
  shadowSpread: number('扩展', 0, -100, 100), shadowColor: color('阴影颜色', 'rgba(0,0,0,0.12)')
}

function style(bg = '#ffffff', padding = 0, radius = 0) {
  return group('容器样式', {
    ...styleFields, bgColor: color('背景色', bg),
    padding: number('统一内边距', padding), borderRadius: number('统一圆角', radius),
    margin: number('统一外边距', 0)
  })
}

const plain = style('transparent')
const block = (name, icon, fields, container = style()) => ({
  name, icon, fields: { ...fields, style: container }
})

// 字段定义同时用于初始化、列表新增和属性面板。页面只保存实际值，不带编辑器元数据。
export const catalog = {
  GfProfile: block('个人信息', 'Avatar', { title: text('标题'), url: url('点击头像') }, plain),
  GfDepartment: block('当前机构', 'OfficeBuilding', { title: text('标题', '所属机构'), url: url() }),
  GfMenu: block('快捷菜单', 'Menu', { title: text('标题', '常用功能') }),
  GfScan: block('扫码入口', 'FullScreen', { title: text('标题', '扫一扫') }, plain),
  GfBusiness: block('原版入口', 'Position', { title: text('标题', '打开原页面'), url: url('默认打开原版') }),
  SearchBar: block('搜索框', 'Search', {
    placeholder: text('提示语', '搜索功能'),
    hotKeywords: { kind: 'keywords', label: '搜索热词', value: [] },
    placeholderPosition: choice('文字位置', { left: '靠左', center: '居中' }),
    showScan: flag('显示扫码'), height: number('搜索框高度', 32, 20, 100), borderRadius,
    backgroundColor: color('输入框底色', '#f0f2f5'), textColor: color('提示色', '#969799')
  }, style('#ffffff', 8)),
  NoticeBar: block('公告栏', 'Bell', {
    contents: list('公告', { text: text('公告内容', '欢迎使用'), url: url() }),
    iconUrl, backgroundColor: bgColor, textColor
  }),
  MenuSwiper: block('滑动菜单', 'Grid', {
    list: list('菜单', { iconUrl, title, titleColor, url: url(), badge }, 3),
    layout: choice('显示模式', { iconText: '图文', icon: '仅图标' }),
    row: number('每页行数', 1, 1, 12), column, iconSize: size('图标大小', 32)
  }),
  MenuGrid: block('宫格导航', 'Grid', {
    list: list('菜单', { ...menuItem, badge }, 3), showTitle: flag('显示标题'), title, titleColor, column,
    iconSize: size('图标大小', 24)
  }, style('#ffffff', 8, 12)),
  MenuList: block('列表导航', 'List', {
    list: list('菜单', menuItem), iconSize: size('图标大小', 20), titleSize: size('标题字号', 16),
    subtitleSize: size('副标题字号', 12), dividerWidth: number('分割线宽', 1, 0, 20), dividerColor: color('分割线色', '#eeeeee')
  }),
  IconCard: block('图标卡片', 'Postcard', {
    list: list('卡片', { iconUrl, title, titleColor, bgColor, url: url() }, 3), column,
    gap: number('卡片间隔', 10, 0, 80), height: number('卡片高度', 110, 20), borderRadius,
    iconSize: size('图标大小', 36), titleSize: size('标题字号', 16), titleWeight: weight('标题字重'),
    cardShadow: group('卡片阴影', {
      enabled: flag('启用阴影', true), x: number('横向偏移', 0, -100, 100),
      y: number('纵向偏移', 8, -100, 100), blur: number('模糊', 20),
      spread: number('扩展', 0, -100, 100), color: color('阴影颜色', 'rgba(50,80,70,0.08)')
    })
  }, style('transparent', 12)),
  ActionButton: block('操作按钮', 'SwitchButton', {
    text: text('按钮文字', '立即查看'), actionType: choice('操作', { link: '跳转链接', login: '登录', logout: '退出登录' }),
    url: url(), logoutRedirectUrl: url('退出后前往', 'gf://page/my'), loginOnly: flag('仅登录后展示'),
    confirmEnabled: flag('退出确认', true), confirmText: text('确认文案', '确认退出账号？'),
    width: number('宽度 (%)', 100, 1, 100), height: number('按钮高度', 46, 20),
    align: choice('对齐', align, 'center'), fontSize: size('字号', 16), fontWeight: weight('字重', 500),
    textColor: color('文字颜色', '#ffffff'), backgroundColor: color('填充色', '#8361b0'),
    borderRadius, borderWidth: number('边框宽度', 0, 0, 20), borderColor: color('边框颜色', '#eeeeee'), showShadow: flag('按钮阴影')
  }, plain),
  TitleBar: block('标题栏', 'CollectionTag', {
    title, description: text('副标题'), titleSize: size('标题字号', 16), descriptionSize: size('副标题字号', 12),
    titleWeight: weight('标题字重', 600), descriptionWeight: weight('副标题字重'), titleColor, descriptionColor: subtitleColor,
    marginLeft: number('左侧间距', 12), height: number('标题高度', 48, 16),
    textAlign: choice('文字对齐', align), bgImgUrl: bgImg,
    more: group('更多入口', {
      show: flag('显示更多'), type: choice('样式', { text: '文字', icon: '图标', all: '文字与图标' }),
      text: text('更多文案', '查看更多'), url: url()
    })
  }),
  TextBlock: block('文本', 'EditPen', {
    content: text('文本内容', '请输入文本内容', 'textarea'), color: textColor,
    fontSize: size('字号', 14), fontWeight: weight('字重'), lineHeight: number('行高', 24, 8, 300),
    textAlign: choice('文字对齐', align)
  }, style('#ffffff', 12)),
  IconTextCard: block('图文卡片', 'Tickets', {
    ...content, title: text('标题', '能量充值'), titleColor: color('标题颜色', '#ffffff'), subtitle: text('副标题', '查看充值方案'),
    subtitleColor: color('副标题色', '#e5ddf0'), iconUrl, iconSize: size('图标大小', 48),
    buttonText: text('按钮文字', '立即充值'), buttonUrl: url('按钮跳转', '/pages/recharge/recharge'),
    buttonFontSize: size('按钮字号', 14), buttonTextColor: color('按钮文字色', '#5c4079'),
    buttonBgColor: color('按钮底色', '#ffffff'), buttonWidth: number('按钮宽度', 84, 20),
    buttonHeight: number('按钮高度', 38, 16), buttonBorderRadius: number('按钮圆角', 20)
  }, style('#675189', 16, 16)),
  ImageBar: block('单张图片', 'Picture', media),
  Carousel: block('图片轮播', 'PictureFilled', {
    items: list('轮播项', { type: choice('素材类型', { img: '图片', video: '视频' }), ...media, videoUrl }),
    type: choice('轮播样式', { default: '默认', card: '卡片' }),
    indicator: choice('指示器', { dot: '圆点', number: '数字' }), autoplay, interval: number('间隔 (秒)', 3, 1, 3600),
    height: number('轮播高度', 174, 24)
  }),
  VideoPlayer: block('视频', 'VideoPlay', { videoUrl, posterUrl: image('封面'), autoplay },
    group('容器样式', { height: number('视频高度', 210, 32), ...style().fields })),
  Divider: block('分割线', 'Minus', {
    height: number('区域高度', 24, 1), lineWidth: number('线宽', 1, 1, 20),
    paddingType: choice('两侧留白', { none: '无', horizontal: '留白' }),
    lineColor: color('线条颜色', '#dcdfe6'), borderType: choice('样式', { solid: '实线', dashed: '虚线', dotted: '点线', none: '空白' })
  }, plain),
  MagicCube: block('图片魔方', 'Memo', {
    list: list('图片区域', { ...media, left: number('左起格', 0, 0, 3), top: number('上起格', 0, 0, 3),
      width: number('宽度 (格)', 2, 1, 4), height: number('高度 (格)', 2, 1, 4) }, 0),
    space: number('间距', 4, 0, 80), borderRadiusTop: number('上圆角', 0), borderRadiusBottom: number('下圆角', 0)
  }),
  HotZone: block('图片热区', 'Aim', {
    imgUrl: image('底图'),
    list: list('热区', { name: text('区域名称', '热区'), url: url(), left: number('左侧位置', 0, 0, 374),
      top: number('顶部位置', 0, 0, 10000), width: number('宽度', 100, 1, 375), height: number('高度', 60, 1, 10000) }, 0)
  }),
  Popover: block('弹窗广告', 'Notification', {
    list: list('广告', { ...media, showType: choice('出现频率', { once: '仅一次', always: '每次启动' }) })
  }, plain),
  FloatingActionButton: block('悬浮按钮', 'Pointer', {
    list: list('按钮', { ...media, text: text('文字', '查看'), textColor: color('文字颜色', '#ffffff') }),
    horizontal: choice('水平位置', { right: '靠右', left: '靠左' }), vertical: choice('垂直位置', { bottom: '靠下', top: '靠上' }),
    offsetX: number('水平偏移', 20), offsetY: number('垂直偏移', 60),
    direction: choice('展开方向', { vertical: '垂直', horizontal: '水平' }), showText: flag('显示文字', true)
  }, plain)
}

export const groups = {
  'GF 业务': ['GfProfile', 'GfDepartment', 'GfMenu', 'GfScan', 'GfBusiness'],
  '导航与操作': ['SearchBar', 'NoticeBar', 'MenuSwiper', 'MenuGrid', 'MenuList', 'IconCard', 'ActionButton'],
  '文字与图片': ['TitleBar', 'TextBlock', 'IconTextCard', 'ImageBar', 'Carousel', 'VideoPlayer', 'Divider', 'MagicCube', 'HotZone'],
  '悬浮展示': ['Popover', 'FloatingActionButton']
}

export function defaults(fields) {
  const result = {}
  for (const [key, field] of Object.entries(fields)) {
    if (field.kind === 'group') result[key] = defaults(field.fields)
    else if (field.kind === 'list') result[key] = Array.from({ length: field.count }, () => defaults(field.fields))
    else result[key] = copy(field.value)
  }
  return result
}

export function createBlock(id) {
  const property = defaults(catalog[id].fields)
  const style = property.style
  for (const key of Object.keys(style)) {
    if (key.startsWith('padding')) style[key] = style.padding
    if (/^border.+Radius$/.test(key)) style[key] = style.borderRadius
  }
  return { id, property }
}
