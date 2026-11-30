# 终末回响 · 镌宇留声

为 **DSH NEXT 2.0.24-next** 制作的《明日方舟：终末地》演出主题插件。新会话里是五人同台的星空舞台，进入对话后换成低对比度的唱片底纹。打开右侧「篇章」，可以选人物、试听五首配乐，也可以随时重看开场。

## 安装与启动

从 GitHub Releases 下载 `.tgz`，在 NEXT 的「插件 → 添加插件」中选择下载的包并启用。源码也可安装，解压后选择含有 `package.json` 的 `plugin/` 目录。照常从 NEXT 图标启动，窗口先显示 **NEXT 自带的 HARNESS 启动页**。工作台就绪后，本地预告片段可用时，开场从佩丽卡近景切到五人剪影。启用人物选择时，公开安装包会进入静态选人舞台。可在「设置 → 终末回响」分别开关开场视频和人物选择，并按当前组合预演。[下载插件](https://github.com/Starmeteo/dsh-theme-endfield-echoes/releases) · [插件安装与使用](plugin/README.md) · [发布指南](RELEASING.md)

## 视觉与交互

- **人物开场**。本地预告片段从佩丽卡近景播到五人剪影。末帧接管时即可选人，剪影的发梢与衣饰轻动，光影掠过人物和轨道。悬停或键盘聚焦会让人物回彩、聚光，确认后舞台向声波收束并切换篇章。启用人物选择时，无本地视频会显示静态选人界面。[开场素材说明](plugin/README.md#正常启动与人物开场)
- **首页与会话**。宽屏和窄屏分别使用横、竖舞台原图。会话标题显示「工作区 / 会话名」，长会话使用实色输入框和代码块。左栏以铜金色切角按钮突出新建会话，以原型的金色指针和双轨标注当前会话。[深色长对话原型](prototype/previews/desktop-chat.png) · [浅色长对话原型](prototype/previews/desktop-light-chat.png)
- **篇章与配乐**。点击顶栏「篇章」打开独立右侧抽屉。桌面宽度为 384 px，窄屏随视口收缩。竖卡随鼠标轻微转向，点击后沿不规则裂纹碎开，翻面拼成专辑封面。专辑展开后，切章只换封面和曲目。抽屉关闭后可用顶栏音符键控制播放。

## 项目目录

| 位置 | 内容 |
| --- | --- |
| [plugin/](plugin/README.md) | 安装入口、主题源码、生成后的客户端和离线媒体。 |
| [prototype/](prototype/index.html) | 可直接在浏览器打开的交互原型。对话和工作区使用演示数据。[设计规格](prototype/DESIGN.md) |
| [references/echoes-2027/](references/echoes-2027/README.md) | 演出专题的舞台、唱片、人物卡与章标原图及出处。 |
| [references/resonantia/](references/resonantia/README.md) | 声音互动站的五张封面、配乐来源与素材清单。 |
| [archive/](archive/README.md) | 早期启动方案、未采用的视觉素材与交接记录。 |

主要适配目标为 NEXT 2.0.24-next，另保留 DSH Desktop 2.0.18 随附 Web 界面的兼容记录。本项目为非官方同人作品。代码采用 MIT 许可，演出原画与音乐权利归鹰角网络，Saira 字体采用 SIL Open Font License。[版本与验证范围](plugin/README.md#版本与验证范围) · [素材与许可](plugin/NOTICE.md)
