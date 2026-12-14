---
title: age-plugin-phone
slug: /products/age-plugin-phone
sidebar_position: 2
description: 配合手机端 Lumekey，在电脑上用 age 加密文件，解密时通过手机生物识别逐次确认。查看支持范围与首次试用指南。
---

# age-plugin-phone

电脑端使用 `age-plugin-phone`，手机端使用 **Lumekey**，无需账号或云端服务。配对后，即使手机离线也能在电脑上用 `age` 加密文件；每次解密都需要你在手机上核对请求并完成新的生物识别确认，文件在电脑上解密，长期私钥始终留在手机的安全硬件中。

:::warning 当前为技术测试版，仅供测试
请只用丢失也无妨的测试文件，不要用测试版保护真实秘密。首次试用时，加密同一份文件要同时加入手机和独立恢复密钥的收件人地址，再验证只用恢复密钥也能打开文件。
:::

## 第一次试用

首次配对需要一部 Android 手机，以及一台 Windows 11（或更新版本）x64 电脑或实验性的 Apple Silicon Mac，两台设备均需满足安全硬件要求。iPhone 暂无公开安装包。

1. [检查我的电脑和手机是否支持](https://biulight.github.io/age-plugin-phone/zh-Hans/support)。
2. 按电脑系统安装：[Windows 安装指南](https://biulight.github.io/age-plugin-phone/zh-Hans/installation/windows) 或 [macOS 安装指南](https://biulight.github.io/age-plugin-phone/zh-Hans/installation/macos)。
3. [第一次加密与解密](https://biulight.github.io/age-plugin-phone/zh-Hans/quick-start)会带你通过局域网 Wi-Fi 或开发者 USB 配对手机，再用手机和恢复密钥分别打开同一份测试文件。

已经配对过，要升级或更换设备？先读[升级、撤销与恢复](https://biulight.github.io/age-plugin-phone/zh-Hans/guides/recovery)；想了解其他连接方式（含二维码）或接入 Shine，见[选择连接方式](https://biulight.github.io/age-plugin-phone/zh-Hans/guides/transports)与[日常使用与应用接入](https://biulight.github.io/age-plugin-phone/zh-Hans/guides/applications)。

[简体中文手册](https://biulight.github.io/age-plugin-phone/zh-Hans/) · [English manual](https://biulight.github.io/age-plugin-phone/) · [版本与已知限制](https://biulight.github.io/age-plugin-phone/zh-Hans/reference/releases) · [发布版本与下载](https://github.com/biulight/age-plugin-phone/releases) · [GitHub 仓库](https://github.com/biulight/age-plugin-phone)
