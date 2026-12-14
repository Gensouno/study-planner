# 序进 · XUJIN 图标

以用户选定的黑白阶梯趋势标志为准。矢量源为 `public/favicon.svg`：1024 × 1024 画布，居中放置 824 × 824 的单层圆角浅色底与黑色标志。底图外透明，无外描边或外阴影，macOS 使用同一比例的 ICNS。

在项目根目录用 macOS 自带的 `sips` 和项目 Tauri CLI 更新派生文件：

```sh
sips -s format png public/favicon.svg --out assets/branding/xujin-icon.png
icons=$(mktemp -d)
npx --no-install tauri icon assets/branding/xujin-icon.png -o "$icons"
cp "$icons/icon.icns" "$icons/icon.png" src-tauri/icons/
for size in 192 512; do
  sips -z "$size" "$size" assets/branding/xujin-icon.png --out "public/pwa-${size}x${size}.png"
done
cp public/pwa-192x192.png docs/images/xujin.png
```
