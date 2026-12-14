# 序进 · XUJIN 图标

图标基于用户提供的「序进 XUJIN 液态玻璃进阶图标」。使用内置 ImageGen 提取蓝紫液态玻璃方块及阶梯上扬的图形，去掉白底和文字，保留透明边缘。图标母版：`xujin-icon.png`。浏览器标签页的 `public/favicon.svg` 采用高对比的小尺寸简化图形。

```sh
npx --no-install tauri icon assets/branding/xujin-icon.png -o /tmp/xujin-icons
for size in 192 512; do
  sips -z "$size" "$size" assets/branding/xujin-icon.png --out "public/pwa-${size}x${size}.png"
done
```

取生成目录中的 `icon.icns`、`icon.png` 放入 `src-tauri/icons/`。PWA 图标文件名保持不变以兼容现有入口。
