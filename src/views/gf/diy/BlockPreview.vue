<template>
  <div class="preview" :style="containerStyle(p.style)">
    <div v-if="id === 'GfProfile'" class="profile row">
      <el-avatar :size="52" icon="UserFilled" />
      <div class="grow"><strong>{{ p.title || '点击登录' }}</strong><small>暂无角色</small></div>
      <el-icon><ArrowRight /></el-icon>
    </div>
    <div v-else-if="id === 'GfMenu'" class="gf-menu">
      <b v-if="p.title">{{ p.title }}</b>
      <div class="row">
        <div v-for="(label, icon) in shortcuts" :key="label" class="tile grow">
          <el-icon :size="22"><component :is="icon" /></el-icon><span>{{ label }}</span>
        </div>
      </div>
    </div>
    <div v-else-if="id === 'GfDepartment'" style="padding: 16px">
      <strong>{{ p.title || '所属机构' }}</strong>
      <div class="row" style="margin-top: 11px"><small class="grow">暂未登录</small><span style="color: #9574b9">立即登录</span></div>
    </div>
    <div v-else-if="id.startsWith('Gf')" class="entry row" :class="{ scan: id === 'GfScan' }">
      <el-icon v-if="id === 'GfScan'" :size="20"><FullScreen /></el-icon>
      <b>{{ p.title || catalog[id]?.name }}</b>
      <span class="grow"></span>
      <el-icon v-if="id !== 'GfScan'"><ArrowRight /></el-icon>
    </div>
    <div v-else-if="id === 'SearchBar'" class="search row"
      :style="{ color: p.textColor, backgroundColor: p.backgroundColor, height: px(p.height), borderRadius: px(p.borderRadius) }">
      <el-icon><Search /></el-icon>
      <span class="grow" :style="{ textAlign: p.placeholderPosition }">{{ p.placeholder }}</span>
      <small v-for="word in p.hotKeywords" :key="word">{{ word }}</small>
      <el-icon v-if="p.showScan"><FullScreen /></el-icon>
    </div>
    <div v-else-if="id === 'NoticeBar'" class="notice row" :style="{ color: p.textColor, backgroundColor: p.backgroundColor }">
      <img v-if="asset(p.iconUrl)" :src="asset(p.iconUrl)" height="20" />
      <span class="grow">{{ p.contents?.[0]?.text || '公告内容' }}</span>
      <el-icon v-if="p.contents?.[0]?.url"><ArrowRight /></el-icon>
    </div>
    <div v-else-if="id === 'MenuList'">
      <div v-for="(item, i) in list" :key="i" class="entry row"
        :style="{ borderBottom: i + 1 === list.length ? '' : px(p.dividerWidth) + ' solid ' + p.dividerColor }">
        <img v-if="asset(item.iconUrl)" :src="asset(item.iconUrl)" :style="iconSize" />
        <span class="grow" :style="{ color: item.titleColor, fontSize: px(p.titleSize) }">{{ item.title }}</span>
        <small :style="{ color: item.subtitleColor, fontSize: px(p.subtitleSize) }">{{ item.subtitle }}</small>
        <el-icon><ArrowRight /></el-icon>
      </div>
    </div>
    <template v-else-if="['MenuGrid', 'MenuSwiper', 'IconCard'].includes(id)">
      <div v-if="p.showTitle" class="grid-title" :style="{ color: p.titleColor }">{{ p.title }}</div>
      <div class="grid" :style="{ gridTemplateColumns: 'repeat(' + (p.column || 3) + ',minmax(0,1fr))', gap: px(p.gap) }">
        <div v-for="(item, i) in visibleItems" :key="i" class="tile"
          :style="{ height: px(p.height), backgroundColor: item.bgColor, boxShadow: shadow, borderRadius: px(p.borderRadius) }">
          <img v-if="asset(item.iconUrl)" :src="asset(item.iconUrl)" :style="iconSize" />
          <span v-if="p.layout !== 'icon'" :style="{ color: item.titleColor, fontSize: px(p.titleSize), fontWeight: p.titleWeight }">{{ item.title }}</span>
          <small v-if="item.subtitle" :style="{ color: item.subtitleColor }">{{ item.subtitle }}</small>
          <sup v-if="item.badge?.show" :style="{ backgroundColor: item.badge.bgColor, color: item.badge.textColor }">{{ item.badge.text }}</sup>
        </div>
      </div>
      <div v-if="visibleItems.length < list.length" class="dots">● ○</div>
    </template>
    <div v-else-if="id === 'TitleBar'" class="row" :style="{ height: px(p.height), ...imageStyle(p.bgImgUrl, 'stretch') }">
      <div class="grow" :style="{ marginLeft: px(p.marginLeft), textAlign: p.textAlign }">
        <div :style="{ color: p.titleColor, fontSize: px(p.titleSize), fontWeight: p.titleWeight }">{{ p.title }}</div>
        <div :style="{ color: p.descriptionColor, fontSize: px(p.descriptionSize), fontWeight: p.descriptionWeight }">{{ p.description }}</div>
      </div>
      <small v-if="p.more?.show" :style="{ color: p.descriptionColor, marginRight: '10px' }">
        {{ p.more.type === 'icon' ? '' : p.more.text }} {{ p.more.type === 'text' ? '' : '›' }}
      </small>
    </div>
    <div v-else-if="id === 'TextBlock'" class="copy" :style="{ color: p.color, fontSize: px(p.fontSize), textAlign: p.textAlign,
      lineHeight: px(p.lineHeight), fontWeight: p.fontWeight }">{{ p.content }}</div>
    <div v-else-if="id === 'IconTextCard'" class="row" style="min-height: 72px">
      <img v-if="asset(p.iconUrl)" :src="asset(p.iconUrl)" :style="iconSize" />
      <div class="grow">
        <b :style="{ color: p.titleColor, fontSize: px(p.titleSize) }">{{ p.title }}</b>
        <small :style="{ color: p.subtitleColor, fontSize: px(p.subtitleSize) }">{{ p.subtitle }}</small>
      </div>
      <span class="center" :style="{ backgroundColor: p.buttonBgColor, color: p.buttonTextColor,
        fontSize: px(p.buttonFontSize), width: px(p.buttonWidth), height: px(p.buttonHeight), borderRadius: px(p.buttonBorderRadius) }">{{ p.buttonText }}</span>
    </div>
    <div v-else-if="id === 'ActionButton'" :style="{ textAlign: p.align }">
      <span class="action" :style="{ backgroundColor: p.backgroundColor, color: p.textColor, borderRadius: px(p.borderRadius),
        border: px(p.borderWidth) + ' solid ' + p.borderColor, fontSize: px(p.fontSize), fontWeight: p.fontWeight,
        boxShadow: p.showShadow ? '0 6px 16px #0002' : '', width: p.width + '%', height: px(p.height) }">{{ p.text }}</span>
    </div>
    <div v-else-if="id === 'Divider'" class="center" :style="{ height: px(p.height), padding: p.paddingType === 'horizontal' ? '0 16px' : '0' }">
      <div style="width: 100%" :style="{ borderTop: px(p.lineWidth) + ' ' + p.borderType + ' ' + p.lineColor }"></div>
    </div>
    <template v-else-if="id === 'ImageBar' || id === 'HotZone'">
      <div v-if="asset(p.imgUrl)" class="source">
        <img class="full" :src="asset(p.imgUrl)" @load="measure" />
        <template v-if="id === 'HotZone'">
          <span v-for="(item, i) in list" :key="i" class="zone center" :style="rect(item, 375, imageHeight)">{{ i + 1 }}</span>
        </template>
      </div>
      <div v-else class="empty center"><el-icon><Picture /></el-icon> 请选择图片</div>
    </template>
    <div v-else-if="id === 'MagicCube'" class="source" :style="{ aspectRatio: '4 / ' + cubeRows }">
      <div v-for="(item, i) in list" :key="i" class="cell" :style="{ ...rect(item, 4, cubeRows), padding: px(p.space / 2) }">
        <div class="empty center" :style="{ height: '100%', borderRadius: [p.borderRadiusTop, p.borderRadiusTop, p.borderRadiusBottom, p.borderRadiusBottom].join('px ') + 'px', ...imageStyle(item.imgUrl, 'cover') }">{{ item.imgUrl ? '' : i + 1 }}</div>
      </div>
      <div v-if="!list.length" class="empty center">请在右侧框选区域</div>
    </div>
    <div v-else-if="id === 'VideoPlayer'" class="video center" :style="{ height: px(p.style?.height || 210), ...imageStyle(p.posterUrl, 'cover') }">
      <el-icon :size="38"><VideoPlay /></el-icon>
    </div>
    <div v-else-if="id === 'Carousel'" class="source" :style="{ margin: p.type === 'card' ? '0 16px' : '' }">
      <el-carousel :height="px(p.height)" :interval="p.interval * 1000" :autoplay="!!p.autoplay" arrow="never"
        :indicator-position="p.indicator === 'number' ? 'none' : ''" @change="index => slide = index">
        <el-carousel-item v-for="(item, i) in p.items" :key="i">
          <div class="empty center" :style="{ height: '100%', ...imageStyle(item.imgUrl, 'cover') }">
            <el-icon v-if="item.type === 'video'" :size="32"><VideoPlay /></el-icon>
            <span v-else-if="!item.imgUrl">轮播图 {{ i + 1 }}</span>
          </div>
        </el-carousel-item>
      </el-carousel>
      <span v-if="p.indicator === 'number'" class="count">{{ slide + 1 }} / {{ p.items?.length }}</span>
    </div>
    <div v-else-if="id === 'Popover'" class="center popup">
      <img v-if="asset(list[0]?.imgUrl)" :src="asset(list[0]?.imgUrl)" />
      <span v-else>弹窗广告 · {{ list.length }} 张</span>
    </div>
    <div v-else-if="id === 'FloatingActionButton'" class="float row" :style="{ justifyContent: p.horizontal === 'left' ? 'flex-start' : 'flex-end' }">
      <div class="row" :style="{ flexDirection: p.direction === 'horizontal' ? 'row' : 'column' }">
        <div v-for="(item, i) in list" :key="i" class="bubble center" :style="{ color: item.textColor, ...imageStyle(item.imgUrl, 'cover') }">{{ p.showText ? item.text : '' }}</div>
      </div>
    </div>
    <div v-else class="empty center">{{ catalog[id]?.name || id }}</div>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { asset, containerStyle, imageStyle } from './design'
import { catalog } from './catalog'

const props = defineProps({ id: String, p: Object })
const slide = ref(0)
const imageHeight = ref(375)
const shortcuts = { User: '我的团队', Coin: '充值记录', Tickets: '服务记录', Setting: '设置' }
const px = value => value == null ? '' : value + 'px'
const list = computed(() => props.p.list || [])
const iconSize = computed(() => ({ width: px(props.p.iconSize), height: px(props.p.iconSize) }))
const visibleItems = computed(() => props.id === 'MenuSwiper' ? list.value.slice(0, props.p.column * props.p.row) : list.value)
const shadow = computed(() => {
  const s = props.p.cardShadow
  return s?.enabled ? [s.x, s.y, s.blur, s.spread].join('px ') + 'px ' + s.color : ''
})
const cubeRows = computed(() => Math.max(1, ...list.value.map(item => item.top + item.height)))
function rect(item, width, height) {
  return { left: item.left / width * 100 + '%', top: item.top / height * 100 + '%',
    width: item.width / width * 100 + '%', height: item.height / height * 100 + '%' }
}
function measure(event) {
  const image = event.target
  imageHeight.value = 375 * image.naturalHeight / image.naturalWidth
}
</script>

<style scoped>
.preview { overflow: hidden; pointer-events: none; font-size: 14px; color: #262939; line-height: 1.45; min-height: 8px; }
.row, .center, .tile, .action { display: flex; align-items: center; }
.center, .tile, .action { justify-content: center; }
.action { display: inline-flex; }
.row { gap: 10px; }
.grow { min-width: 0; flex: 1; }
.preview small { display: block; color: #8790a1; }
.preview img { object-fit: contain; }
.profile { padding: 16px; }
.profile strong { font-size: 18px; }
.profile :deep(.el-avatar) { background: #a389c2; }
.gf-menu { padding: 16px 10px; }
.gf-menu .tile { gap: 8px; }
.gf-menu .el-icon { color: #9574b9; }
.entry { min-height: 48px; padding: 8px 14px; }
.entry .grow { text-align: right; }
.entry span:first-child { text-align: left; }
.scan { background: #9574b9; color: #fff; justify-content: center; }
.scan .grow { display: none; }
.search, .notice { padding: 4px 8px; overflow: hidden; }
.notice { min-height: 32px; font-size: 12px; }
.grid { display: grid; }
.grid-title { margin: 8px; font-weight: 600; }
.tile { flex-direction: column; position: relative; min-height: 64px; font-size: 12px; gap: 5px; }
.tile sup { position: absolute; top: 4px; right: 4px; border-radius: 16px; padding: 2px 5px; line-height: 1; }
.dots { text-align: center; font-size: 10px; color: #9574b9; }
.copy { white-space: pre-wrap; overflow-wrap: anywhere; }
.source { position: relative; }
.full { width: 100%; display: block; }
.zone, .cell { position: absolute; }
.zone { border: 1px dashed #2673dd; color: #1263cb; background: #409eff2b; font-size: 12px; }
.empty { min-height: 84px; gap: 7px; background-color: #e8edf6; color: #7e8aa4; }
.cell .empty { min-height: 0; }
.video { background-color: #31374a; color: white; }
.count { position: absolute; right: 12px; bottom: 10px; padding: 1px 8px; color: white; background: #0006; border-radius: 12px; z-index: 2; font-size: 12px; }
.popup { background-color: #0005; min-height: 100px; color: white; padding: 20px; }
.popup img { width: 70%; max-height: 300px; }
.float { padding: 10px 18px; }
.bubble { width: 46px; height: 46px; border-radius: 50%; font-size: 12px; background-color: #8c71b1; }
</style>
