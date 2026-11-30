# DSH NEXT 启动主题

这是与插件 0.3.3 配套验证过的历史实验。当前插件在原版 DSH 加载结束后进入人物开场，安装与开发说明见[项目首页](../../README.md)。

主题由 DSH 的主窗口在冷启动时显示。启用「终末回响」后，第一屏显示主题标题、金环和加载状态。工作台和所选人物的开场都准备好后，加载层在同一窗口交给人物动画。启动失败时由 DSH 的恢复界面处理。

## 应用桌面壳补丁

补丁基于 [DSH NEXT v2.0.24-next](https://github.com/anywhere-labs/dsh-desktop/releases/tag/v2.0.24-next) 的 `1224167a8b480cbdd143197051a60bcb9039d7d8` 提交。将[补丁文件](dsh-next-2.0.24-startup-theme.patch)放在源码目录外，从上游仓库根目录执行以下命令。将命令里的补丁路径换成自己的绝对路径。

```powershell
git switch --detach 1224167a8b480cbdd143197051a60bcb9039d7d8
git apply --check 'D:\path\dsh-next-2.0.24-startup-theme.patch'
git apply 'D:\path\dsh-next-2.0.24-startup-theme.patch'
git submodule update --init --recursive
corepack yarn install --immutable
corepack yarn check:next
```

使用上游的 NEXT 构建和打包流程分发桌面壳。已安装带此补丁的 NEXT 后，在「插件」中安装并启用 `plugin/` 即可。原版 NEXT 2.0.24 仍在 Host 加载完后才接入主题。

## 插件与桌面壳的约定

- 启用状态沿用 DSH 当前配置档。配置档恰有一个可用的启动主题时，桌面壳读取它的 `dsh.desktopStartupTheme` 声明。该声明包含版本、标题和三个十六进制颜色，由桌面壳绘制。
- 桌面壳在工作台就绪后等待主题发出的 `dsh-next:startup-theme-ready`。人物图像解码并完成布局后，插件发出此信号。用户关闭开场时，插件也会发送信号，直接显示工作台。
- 失效、停用或卸载的主题回到默认加载页。工作台就绪后如果三秒内没收到插件信号，桌面壳会让出画面，迟到的插件开场会跳过。

## 验证

- 补丁可应用于指定的上游提交。桌面壳构建、类型检查和 53 项相关测试均通过。插件的构建、基本功能检查和 npm 打包清单检查也通过。
- 在隔离的 Edge 页面中，用桌面壳源码生成首屏，并加载实际插件文件。验证了「自然之声」会在原加载层撤下后出现，并通过了悬停转彩、点击散开、Esc 跳过，以及停用、信号超时和启动失败的检查。
- 全量测试出现 13 项失败。用未修改的同版本源码重跑涉及的测试文件，复现了相同的 13 项失败。
- 原生 Windows 冷启动仍需在可运行的桌面测试包中验收。浏览器验证使用了模拟的 DSH 就绪信号。
