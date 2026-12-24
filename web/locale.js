// Keep camera, scene, mix, search aliases and gamepad focus intact on a language change.
// Only the interface has two languages. Place names follow the campus signs.
const pairs = [
  ['正在准备地形','Preparing terrain'],['正在读取校园测绘','Reading the survey'],
  ['正在准备树木与池岸','Planting the shoreline'],['正在投下树影','Casting shadows'],
  ['正在准备环境倒影','Preparing reflections'],['正在铺设步道','Laying paths'],
  ['正在准备十月的下午','Lighting an October afternoon'],['正在准备十二月的校园','Preparing December'],
  ['校园已就绪','Ready to walk'],['加载失败','Could not load the campus'],
  ['自动漫游 T','Guided walk · T'],['自动漫游','Guided walk'],['结束漫游','End walk'],
  ['校园地图','Campus map'],['校园地图 M','Campus map · M'],['地图','Map'],['地标','Places'],
  ['打开声音','Sound on'],['漫游设置','Settings'],['快走保持','Keep pace'],['保持快走 Q','Keep pace · Q'],
  ['光明夜','Winter night'],['进入光明夜 L','Winter night · L'],['回到十月 L','October · L'],
  ['回到十月','October'],['取消切换 L','Cancel · L'],['正在回到十月','Returning to October'],
  ['正在准备十二月的校园，仍可行走','Preparing December. You can keep walking.'],
  ['十二月 · 光明夜　冬夜氛围创作','December · An imagined winter evening'],['十月 · 下午','October · Afternoon'],
  ['暂时无法切换，已保留当前校园','Could not change seasons. You can keep walking.'],
  ['学园石','Entrance stone'],['画质','Quality'],['高画质','High'],['流畅','Balanced'],
  ['步速','Pace'],['从容 · 原速','Stroll'],['轻快','Walk'],['赶路','Hurry'],['键鼠步行起伏','Head bob on keyboard'],
  ['手柄','Gamepad'],['轻按手柄任意键连接','Press any button to connect'],['转向','Turning'],
  ['慢速','Slow'],['柔和','Gentle'],['灵敏','Fast'],['分段 · 30°','Snap · 30°'],
  ['摇杆死区','Dead zone'],['小 · 13%','Small · 13%'],['标准 · 19%','Standard · 19%'],
  ['大 · 26%','Large · 26%'],['最大 · 34%','Max · 34%'],
  ['摇杆偏移量，松手后圆点应落在内圈','At rest the dots should be inside the inner circles.'],['左','Left'],['右','Right'],
  ['左摇杆行走，右摇杆环视。按下右摇杆回到水平视角。手柄行走时关闭镜头起伏。','Left stick to walk, right to look. Press the right stick to level the view. Head bob stays off.'],
  ['RT / R2 快走，按下左摇杆切换保持。','RT / R2 for a brisk walk. Press the left stick to keep pace.'],
  ['LB / L1 自动漫游，RB / R1 声音。','LB / L1 for a tour, RB / R1 for sound.'],
  ['Y / △ 地图，X / □ 地标，菜单键设置。','Y / △ map, X / □ places, Menu for settings.'],
  ['方向键选择和调整，A / × 确认，B / ○ 返回。','D-pad to select and adjust, A / × to confirm, B / ○ to go back.'],
  ['视图键隐藏或恢复界面。','View hides or restores the interface.'],
  ['松手时圆点应留在内圈，若漂移可调大死区。重连时松开按键，让两个摇杆回到中央。','Increase the dead zone if the dots drift outside the inner circles. Release all buttons and center both sticks after reconnecting.'],
  ['此浏览器暂时无法读取手柄','Gamepad access is unavailable'],['未识别布局，请切换到标准手柄模式','Choose standard gamepad mode'],
  ['请松开按键，让摇杆回中','Release buttons and center the sticks'],['手柄已就绪','Gamepad ready'],
  ['手柄已断开，可继续使用键鼠','Disconnected. Keyboard and mouse still work.'],
  ['松开按键，让摇杆回中','Release all buttons and center both sticks'],
  ['手柄已断开 · 可继续使用键鼠','Gamepad disconnected · Keyboard and mouse available'],
  ['手柄就绪 · 菜单键查看操作','Gamepad connected · Menu for controls'],
  ['轻点一次画面或按空格，即可开启声音','Click the scene or press Space to hear sound.'],
  ['浏览器全屏请按 F 或点击全屏','Press F or choose Full screen.'],
  ['恢复步行 Q','Return to walking · Q'],['保持快走 Q 或长按 Shift 3 秒 · 仍需控制方向','Keep pace with Q or hold Shift for 3 seconds. Steer to move.'],
  ['重试声音','Retry sound'],['静音','Mute'],['部分声音未能载入，可点击声音按钮重试','Sound unavailable. Select the speaker to retry.'],
  ['配乐','Music'],['环境','Ambience'],['脚步','Steps'],['整点钟声','Hourly chime'],
  ['声音来源','Sound credits'],['原创配乐','Original score'],['《沿西岸回去》','The West Steps'],['《雪落在窗外》','Snow Beyond the Glass'],
  ['回到池边　R','Chapel Pond　R'],['全屏　F','Full screen　F'],['隐藏界面　H','Hide controls　H'],
  ['按 Esc 释放鼠标，按 H 恢复界面','Esc releases the pointer. H restores controls.'],
  ['行走　拖动环视','Walk　Drag to look'],['快走 · 长按 3 秒保持','Brisk · hold 3s to keep'],['切换','Toggle pace'],['日夜','Season'],['隐藏','Hide'],
  ['左摇杆行走　右摇杆环视','Left to walk　Right to look'],['快走','Brisk'],['保持','Keep'],['设置','Options'],
  ['上下选择　左右调整','Up/down to select　Left/right to adjust'],['确认','Select'],['返回','Back'],
  ['展开校园地图','Expand map'],['打开地图 M　收起小地图 N','Map · M　Hide mini-map · N'],
  ['搜索主要地标 · 中英文','Find a landmark'],['搜索地标','Search places'],
  ['直线距离','Direct distance'],['可跳转的地标','Destinations'],['行走时显示小地图','Show mini-map'],
  ['校园地标图。拖动平移，滚轮缩放，点击地标前往','Drag to pan, scroll to zoom, choose a pin to travel.'],
  ['回到当前位置','Center on me'],['全校','All'],['查看全校','Fit the entire campus'],['放大','Zoom in'],['缩小','Zoom out'],
  ['拖动平移　滚轮缩放　点击地标前往','Drag to pan　Scroll to zoom　Choose a pin to travel'],
  ['关闭地图','Close map'],['关闭地图 Esc','Close map · Esc'],['此处','Here'],
  ['没有找到地标，请换个名称试试。','No matches. Try another place name.'],
  ['独立历史复原 · 非校方作品','Independent historical reconstruction · Unofficial'],
  ['语言','Language'],['中文界面','Switch to Chinese'],['英文界面','Switch to English']
]
const en = new Map(pairs), zh = new Map(pairs.map(([cn,us])=>[us,cn]))
const url = new URL(location.href)
const requested = url.searchParams.get('lang')
export let english = requested === 'en' || (requested !== 'zh' && !/^zh\b/i.test(navigator.language))
export function text(s) {
  return (english ? en : zh).get(s) ?? s
}
function translate(s) {
  const key = s.trim()
  const translated = text(key)
  if (key !== translated) return s.replace(key, translated)
  return s
}
function refresh() {
  document.documentElement.lang = english ? 'en' : 'zh-Hans'
  for (const root of document.querySelectorAll('#ui,#loading,#atlas')) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const value = translate(n.data)
      if (n.data !== value) n.data = value
    }
    for (const el of root.querySelectorAll('[title],[aria-label],[placeholder]')) {
      for (const attr of ['title','aria-label','placeholder']) {
        const value = el.getAttribute(attr)
        if (value) el.setAttribute(attr,translate(value))
      }
    }
  }
  const toggle = document.getElementById('language')
  toggle.textContent = english ? '中文' : 'English'
  toggle.title = english ? 'Switch to Chinese' : '切换到英文'
}
export function localize() {
  refresh()
  document.getElementById('language').onclick = () => {
    english = !english
    const here = new URL(location.href)
    here.searchParams.set('lang', english ? 'en' : 'zh')
    history.replaceState(null,'',here)
    refresh()
    document.dispatchEvent(new Event('campuslanguage'))
  }
}
