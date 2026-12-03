# 数独练习室

本地生成、求解器校验唯一解的数独练习站点。中文界面，可在电脑和手机上使用。这是练习工具，不承诺提高智力或学习成绩。

生产地址发布后为 Cloudflare Pages 项目 `shudu-lianxi`。

## 本地预览

在本目录启动任意静态服务器，例如：

```bash
python3 -m http.server 4173
```

然后打开 http://127.0.0.1:4173/

## 目录

- `index.html` 入口
- `css/app.css` 样式
- `js/engine.js` 出题、求解与唯一解校验
- `js/app.js` 界面与对局
- `test/engine.test.mjs` 生成器测试

成绩默认保存在浏览器 `localStorage` 键 `shudu-lianxi-v1`，也可以生成同步码，在其他设备或舒尔特、掼蛋学堂站点输入同一组码后同步。
