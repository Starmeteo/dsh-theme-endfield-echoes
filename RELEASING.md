# 发布终末回响插件

插件包在 `plugin/`，包名是 `dsh-theme-endfield-echoes`，当前版本是 `0.8.3`。主要验证环境是 DSH NEXT 2.0.24-next，内置的 Harness 内核为 0.2.2-rc.5。[NEXT 发行说明](https://github.com/anywhere-labs/dsh-desktop/releases/tag/v2.0.24-next)

## 发布前检查

在项目根目录执行以下命令。打包清单应包含 `client.js`、`index.js`、`package.json`、`cordis.patch.yml` 以及素材说明。`dsh.bundle.patch` 指向包内的 `cordis.patch.yml`。将生成的 `plugin/client.js` 一起提交，Git 安装和本地安装均可直接加载它。[DSH 组合包打包指南](https://github.com/deepseek-ai/deepseek-harness/blob/9c2670d3bce5275e0d1610272958121af87787bb/docs/user/develop/basic/publish.zh.md)

```powershell
npm --prefix plugin run build
npm --prefix plugin test
npm --prefix plugin run check:pack
```

`npm pack` 会收录舞台图、人物卡、封面、五首配乐与开场素材。`check:pack` 从 npm 的实际打包清单检查预告片 `assets/intro/opening.mp4` 和彩帧 `assets/intro/color.webp`。暂存后用下方的 `git ls-files` 确认两份素材也在 Git 清单中。插件代码与素材的许可见说明。[素材与许可说明](plugin/NOTICE.md)

以后发布更新时，先在 `plugin/package.json` 提升版本号，再构建、测试和打对应标签。如果以后声明 `engines.dsh`，填写实测的 Harness 内核版本范围。[DSH 插件索引指南](https://github.com/deepseek-ai/deepseek-harness/blob/9c2670d3bce5275e0d1610272958121af87787bb/docs/user/guide/plugin-market.zh.md)

## 路线一，发布到 GitHub

1. 本项目的发布仓库是 [Starmeteo/dsh-theme-endfield-echoes](https://github.com/Starmeteo/dsh-theme-endfield-echoes)。从仓库克隆的目录已有 Git 和远程地址，可以跳过下方的 `git init` 与 `git remote add`。首次向其他仓库发布时替换 `origin` 地址。[GitHub 导入本地项目指南](https://docs.github.com/zh/migrations/importing-source-code/using-the-command-line-to-import-source-code/adding-locally-hosted-code-to-github)
2. 在项目根目录执行下方命令。确认暂存清单包含两份开场素材，再创建 `v0.8.3` 标签并推送。

```powershell
git init -b main
git add --dry-run .
git add .
git ls-files --error-unmatch plugin/assets/intro/opening.mp4 plugin/assets/intro/color.webp
git diff --cached --stat
git commit -m "Release Endfield Echoes 0.8.3"
git remote add origin https://github.com/Starmeteo/dsh-theme-endfield-echoes.git
git tag v0.8.3
git push -u origin main
git push origin v0.8.3
git rev-parse v0.8.3
```

3. 在 GitHub 的 Releases 页面用 `v0.8.3` 建立发行说明，写明适配版本和安装方式。发布后从公开链接重新下载附件，核对 SHA-256 与两份开场素材。[GitHub Release 指南](https://docs.github.com/zh/repositories/releasing-projects-on-github/managing-releases-in-a-repository)

用户可以下载项目并解压，把 `plugin/` 的绝对路径填入 NEXT 的「插件 → 添加插件」。也可以在同一个输入框放入下列 Git 地址。`COMMIT_SHA` 使用上一步得到的 40 位提交 ID。包在 `plugin/` 子目录，保留 `&path:/plugin`。在 NEXT 自带终端中也可使用下方命令。[DSH 插件管理器](https://github.com/deepseek-ai/deepseek-harness/blob/9c2670d3bce5275e0d1610272958121af87787bb/packages/client/ui-plugin-manager/README.zh.md)

```powershell
dsh plugin --profile desktop add 'git+https://github.com/Starmeteo/dsh-theme-endfield-echoes.git#COMMIT_SHA&path:/plugin'
```

如需给用户提供预构建包，在 `plugin/` 运行 `npm pack`，把生成的 `dsh-theme-endfield-echoes-0.8.3.tgz` 上传到 Release。Git 会忽略 `plugin/` 下的 `.tgz`，发行附件在 Releases 页面单独上传。用户从同一个「添加插件」入口选择下载的 `.tgz` 文件或填写它的下载直链。[DSH 组合包打包指南](https://github.com/deepseek-ai/deepseek-harness/blob/9c2670d3bce5275e0d1610272958121af87787bb/docs/user/develop/basic/publish.zh.md)

## 路线二，发布到 npm 并申请市场收录

1. 在 `plugin/package.json` 写入真实仓库信息。`repository.url` 指向公开的 GitHub 仓库，`repository.directory` 填 `plugin`。用 `npm view dsh-theme-endfield-echoes` 核对包名及已有版本。
2. 从 `plugin/` 执行 `npm pack --dry-run`，检查待发布清单。确认该版本可以公开后，执行 `npm login` 和 `npm publish --access public`，按 npm 提示完成验证。[npm 发布文档](https://docs.npmjs.com/creating-and-publishing-unscoped-public-packages/) · [npm 双因素认证说明](https://docs.npmjs.com/configuring-two-factor-authentication/)
3. npm 发布后，用户可在「插件 → 添加插件」填写 `dsh-theme-endfield-echoes@0.8.3`，或在 NEXT 自带终端执行下方命令。

```powershell
dsh plugin --profile desktop add dsh-theme-endfield-echoes@0.8.3
```

- **dshmarket 社区目录**。向 `awesome-dsh-plugin` 的 `data/plugins/` 提交 PR。当前项目位于子目录，文件名用 `<owner>__<repo>--plugin.yml`，`url` 指向仓库的 `tree/main/plugin`，`name` 用 `<owner>/<repo>#plugin`，分类填 `theme`，描述用一行英文。可以先投稿 GitHub 版本，并在支持的目录字段中填固定的 Release `.tgz`。[社区目录投稿规则](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/blob/main/contributing.md)
- **NEXT 的 DSH Community Market**。在某个已接入的目录源有条目后，自动安装需要条目能确定一个 npm 包名、官方 npm 的 `latest` 是稳定版本，并且包声明有效的 `dsh.bundle.patch`。[NEXT 社区市场文档](https://github.com/anywhere-labs/dsh-desktop/blob/v2.0.24-next/dsh-community-market/README.md#automatic-installation)
- **Harness 的自定义索引**。可以将格式 1 的索引放到 GitHub Pages，然后让用户在插件的「发现」页添加索引 URL。索引支持 npm 或固定提交的 Git 安装条目。[DSH 自定义索引指南](https://github.com/deepseek-ai/deepseek-harness/blob/9c2670d3bce5275e0d1610272958121af87787bb/docs/user/guide/plugin-market.zh.md)
