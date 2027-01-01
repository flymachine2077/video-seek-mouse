<div align="center">

  <h1>Video-Seek-Mouse</h1>
  <img src="store/logo-128.png" width="50" alt="图标">

  [![License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
  [![Install](https://img.shields.io/badge/install-Edge%20%2F%20Chrome-4285F4.svg)](https://github.com/flymachine2077/video-seek-mouse/releases)

  <p>用鼠标侧键控制网页视频：短按快进/快退，长按倍速或连续倒带。支持 Edge 和 Chrome。</p>

  <img src="store/screenshots/01-side-buttons.png" width="860" alt="预览">


## 安装
</div>

### 从Edge / Chrome商店安装

扩展上架后，可在 Edge / Chrome 应用商店 搜索「`鼠标侧键倍速`」安装。
[![Edge](https://img.shields.io/badge/Edge-%E5%BA%94%E7%94%A8%E5%95%86%E5%BA%97-green.svg)](https://microsoftedge.microsoft.com/addons/detail/%E9%BC%A0%E6%A0%87%E4%BE%A7%E9%94%AE%E5%80%8D%E9%80%9F/dlbebanjcadmlopdjiliccobpjoggfhh)
[![Chrome](https://img.shields.io/badge/Chrome-%E5%BA%94%E7%94%A8%E5%95%86%E5%BA%97-red.svg)]([https://microsoftedge.microsoft.com/addons/detail/%E9%BC%A0%E6%A0%87%E4%BE%A7%E9%94%AE%E5%80%8D%E9%80%9F/dlbebanjcadmlopdjiliccobpjoggfhh](https://chromewebstore.google.com/detail/%E9%BC%A0%E6%A0%87%E4%BE%A7%E9%94%AE%E5%80%8D%E9%80%9F/bkghkcjkcgknlaenlkanjjkmoingikem))

## 手动安装
### Edge / Chrome 扩展 (推荐)

1. 下载 Release 中的 `video-seek-mouse-browserplugin-1.0.1.zip` 并解压，或获取本项目源码。
2. 打开 `edge://extensions` 或 `chrome://extensions`，开启「开发人员模式」。
3. 点击「加载已解压的扩展程序」：
   - 使用 Release 包：选择解压后包含 `manifest.json` 的文件夹；
   - 使用源码：选择仓库中的 `extension` 文件夹。
4. 打开包含视频的网页即可使用；点击工具栏的扩展图标打开设置。
5. 更新后，在扩展管理页点击「重新加载」，再刷新已打开的视频页（`Ctrl+F5`）。

使用 `file://` 本地视频时，需要在扩展详情页开启「`允许访问文件 URL`」。

### Tampermonkey脚本
1. 在 Edge 或 Chrome 中安装 Tampermonkey 扩展。
2. 点击浏览器工具栏的 Tampermonkey 图标 → 管理面板 / Dashboard。
3. 点击 `添加新脚本 / Create a new script`。
4. 删除编辑器里的默认模板，把 `video-seek-mouse-tampermonkey-1.0.1.js` 的全部内容（包括开头的 // ==UserScript== 元数据）粘贴进去。
5. 按 Ctrl+S 保存。
6. 打开包含视频的网页并刷新页面，脚本会自动生效。


也可以直接把 .user.js 文件拖进 Tampermonkey 管理面板，或者用管理面板里的“导入文件”功能导入。

### 注意！Tampermonkey版暂时没有设置界面

<div align="center">


## 使用

</div>

- **前进侧键（鼠标 button 4）**：
  - 短按：快进设定的秒数；
  - 长按：进入倍速，`滚动滚轮可调速`；
  - 长按倍速期间按`鼠标左键`：锁定倍速，松开侧键后仍保持；
  - 再次长按前侧键：解锁倍速。
- **后退侧键（鼠标 button 3）**：
  - 短按：快退设定的秒数；
  - 长按：连续倒带，松手停止。
- **指针不在视频上或页面没有视频**：侧键保持浏览器默认的前进/后退。
- **设置**：点击工具栏扩展图标打开设置，修改后自动保存并立即生效。
  - 「全局设置」：跳转秒数、长按判定、倒带参数、倍速范围、toast、动画、视频判定与调试日志。
  - 「单独网站设置」：禁用当前网站的扩展、启用本站独立配置、单独保存本站 toast 位置与大小、清除本站记住的倍速。
  - 最高倍速为`10倍`（默认为5倍），最低倍速为`0.3倍`。
- **恢复默认**：点击设置底部的「恢复默认」，会同时清空网站独立配置和记忆倍速。
---
<div align="center">


# 了解更多

</div>

## 实现原理

- `extension/content.js` 作为 Manifest V3 content script，在 `document_start` 注入所有页面及 iframe。
- 监听鼠标 `button 3` / `button 4` 的 `mousedown`、`mouseup`、`auxclick`。指针下有视频或页面有主播放器时接管操作，否则不拦截浏览器默认的前进/后退。
- 通过修改 `HTMLVideoElement.currentTime` 和 `playbackRate` 实现跳转、倒带和倍速；监听 `ratechange`、`seeked` 等事件，防止站点播放器把倍速写回。
- 播放器锁定 `currentTime` 时，可以回退发送 `←` / `→` 方向键。
- 提示层使用 Shadow DOM 与 Popover Top Layer，全屏视频上也能显示；画中画使用原生字幕轨显示倍速提示。
- 设置保存在 `chrome.storage.local`，通过 `storage.onChanged` 热更新，已打开的视频页立即生效。
- 扩展不加载远程代码、不发起网络请求、不收集用户数据。

## 常见问题

### 为什么按侧键还是浏览器前进/后退？

- 指针没有放在视频画面上，或页面没有视频；
- 旧的油猴脚本或 AutoHotkey 脚本仍在运行，请先禁用；
- 安装或更新扩展后，没有重新加载扩展或刷新视频页；
- 鼠标驱动或浏览器手势占用了侧键，请在对应软件中放行。

### 为什么设置修改后不生效？

设置会自动保存。若当前网站启用了「本站独立配置」，站点配置会覆盖全局设置；另外更新扩展后需要在扩展管理页重新加载，并刷新已打开的视频页。

### 为什么打开视频会自动变成 2×？

默认不会自动应用记住的倍速。请检查「打开视频时自动应用记住的倍速」是否开启；也可以在「单独网站设置」中清除本站记住的倍速。

### 为什么长按没有进入倍速？

请确认使用的是前进侧键（`button 4`），并按住超过「长按判定」时间；可在「基础控制」中调低长按判定毫秒数。

### 为什么视频不能快进或快退？

部分 DRM 或受限播放器会拒绝修改 `currentTime`。可保持「站点锁 currentTime 时回退 ←/→」开启，让扩展改为发送方向键。

### `file://` 本地视频无法控制？

在扩展详情页开启「允许访问文件 URL」。

### 扩展会收集数据吗？

不会。设置和每站记忆仅保存在浏览器本地，不发起网络请求。需要访问所有网站是为了在视频页面注入脚本并监听侧键。

## 隐私政策

[查看隐私政策](PRIVACY.md)

## 故障上报

请在项目的 GitHub Issues 页面提交问题，并附上：

- 浏览器名称与版本、扩展版本；
- 出问题的网站地址或视频页面（可公开的链接）；
- 复现步骤、预期结果和实际结果；
- 是否启用了该网站的独立配置，以及相关设置；
- 开启「调试日志」后，控制台中的 `[sidebtn]` 日志和错误截图。
