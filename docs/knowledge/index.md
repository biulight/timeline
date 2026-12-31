---
title: 知识库
slug: /knowledge
sidebar_position: 1
description: 跨项目复用的网络、TLS 证书、CI/CD、终端安全与前端工程实践指南。
---

# 知识库

这里整理跨项目适用的工程实践基线，覆盖私有网络、TLS 证书、CI/CD、终端安全与前端工程等高频主题。

<!--
维护提示：知识库沉淀可复用的通用工程基线（包括围绕 Biulight / Shine 工具链沉淀的跨项目实践），不充当开发任务记录，也不收录真实内网拓扑或凭据。
内容满足以下条件时进入这里：

- 帮助读者完成真实工程任务、理解关键心智模型或定位高频故障；
- 经过实际项目或权威资料验证，而非来自待实现计划；
- 私有环境参数与内部拓扑保留在内部文档仓的增量扩展中，与这里的通用基线分开维护。
-->

如果问题只和某个 Biulight 产品的命令、配置或界面有关，请优先查阅[产品手册](/products)。

## 网络与私有 DNS

- [使用 ZeroTier、CoreDNS 和 Shine 搭建异地私有域名网络](./zerotier-coredns-split-dns.md)：搭建自建 ZeroTier + CoreDNS Split-DNS，并按四层链路排查解析故障。
- [在 macOS 上通过 Bonjour 和 ZeroTier 发现并挂载 NAS](./macos-zerotier-bonjour-nas.md)：在访达中发现并挂载 NAS 的 SMB 共享，了解切网表现，并按需核对实际连接的服务器地址与接口。
- [终端代理误拦截 ZeroTier 私有域名的排查与修复](./terminal-proxy-no-proxy-zerotier.md)：厘清代理变量与 `NO_PROXY` 绕过规则，解决终端访问私网域名被本地代理拦截。

## TLS 与证书管理

- [使用 acme.sh 为 Nginx UI 管理的站点配置 HTTPS](./nginx-ui-https-certificate.md)：以 `acme.sh` DNS-01 签发公网证书并与 Nginx UI 解耦，包含备份、公钥核对与回滚。
- [使用 step-ca 为受控私网签发和自动续期证书](./step-ca-internal-certificate.md)：在受控私网部署私有 CA，通过 ACME / Certbot 或受控脚本自动签发并续期 HTTPS 证书。

## CI/CD 与自动化

- [设计可复用的 GitHub Actions 流程](./github-actions.md)：面向 Web 多机、CLI 与 Tauri 桌面 App 的可复用 CI、签名、发布与产物隔离架构。
- [在 WSL 中让 GitHub Actions self-hosted runner 随 Windows 登录启动](./wsl-github-actions-runner-autostart.md)：通过任务计划程序与 systemd 让 WSL 中的自托管 runner 自动恢复并排查代理继承问题。

## 终端、安全与 AI 工具

- [在 macOS 和 Windows 使用 YubiKey OpenPGP](./yubikey-openpgp.md)：在新设备接入已有 OpenPGP 私钥的 YubiKey，完成 GPG 与 Shine 密钥验证。
- [在 macOS 上用 Secure Enclave 和 YubiKey 分开管理 SSH 身份](./macos-hardware-ssh.md)：分别验证自动化、Touch ID 管理、跨设备登录和备用钥匙恢复。
- [让 Windows SSH 登录默认使用 PowerShell 7](./windows-ssh-powershell.md)：将 Windows OpenSSH Server 默认 Shell 切换为 PowerShell 7，附变更前快照与双分支回滚。
- [通过 CLIProxyAPI 让 Claude Code 使用 GPT](./claude-code-cliproxyapi-codex-login.md)：通过本机 CLIProxyAPI 代理接入 Codex OAuth 上游，梳理两层认证与排障边界。

## 前端工程

- [Vite 兼容低版本浏览器](./vite-legacy-browser-support.md)：拆解语法降级、运行时 polyfill 与框架下限，安全配置 `@vitejs/plugin-legacy`。
- [Temporal：现代日期、时间与时区 API](./javascript-temporal.md)：区分时刻、纯日期与带时区时间类型，建立现代 JavaScript 时间处理心智模型。
