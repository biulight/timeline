---
title: 在 macOS 上通过 Bonjour 和 ZeroTier 发现并挂载 NAS
description: 在 macOS 访达中通过 Bonjour 和 ZeroTier 发现并挂载 NAS 的 SMB 共享，了解切换网络时的连接表现，并按需核对实际使用的服务器地址与发现接口。
tags: [macos, zerotier, bonjour, smb, nas, networking]
sidebar_position: 2.5
---

# 在 macOS 上通过 Bonjour 和 ZeroTier 发现并挂载 NAS

如果你的 Mac 和 NAS 都已加入同一个 ZeroTier 网络，并且只想在访达里打开共享文件夹，通常不必先部署私有 DNS，可以直接通过 Bonjour 发现并挂载 SMB 共享。

在家连家庭 Wi-Fi 和出门切到手机热点时，访达都能发现并打开同一台 NAS 的共享；但**切换网络后，原共享可能会断开，不会自动无缝续传**。切网前应先保存并关闭文件，切网后在访达里重新打开一次共享即可。

如果只想尽快用上共享，按第 1–3 节操作即可；如果想确认当前连接走的是局域网地址还是 ZeroTier 地址，或排查为何访达找不到 NAS，再查看第 4 节。

## 前置条件

- Mac 和 NAS **本身**都已加入同一个受信任的 ZeroTier 网络。如果只有家里的路由器加入了网络，本文的 Bonjour 服务发现条件可能不成立。
- NAS 已开启 SMB，且账号有权读取目标共享。
- NAS 已在文件服务设置中启用 Bonjour 服务发现（SMB 广播），且网络允许广播/多播 DNS（mDNS）流量。ZeroTier 支持多播，但加入网络本身无法保证一定能收到通告。
- 日常挂载只需 macOS 自带的访达。如果还需要核对实际连接地址或排查发现接口，需提前从 NAS 管理界面和 ZeroTier 控制器记下 **NAS 的局域网地址和 ZeroTier 地址**；进阶接口核对另需 `python3` 和 ZeroTier 客户端提供的 `zerotier-cli`。本文在 macOS 27.0.1 上核对了命令选项。

## 1. 在访达中发现并挂载共享

1. 确认 Mac 已连网且 ZeroTier 正在运行，打开访达（Finder），在边栏的「位置」下点按「网络」。
2. 双击目标 NAS（确认设备名无误），按需点按「连接身份」，使用有权访问共享的 NAS 账号登录。若系统询问，可在自己的 Mac 上选择将密码存入钥匙串。
3. 点进具体要使用的共享文件夹并确认能浏览文件。**注意**：只看到服务器名称时，共享通常还没有真正挂载，必须打开具体的共享文件夹才会挂载到本地。

## 2. 切换网络时的表现与使用建议

从家庭 Wi-Fi 切到手机热点（或反过来）时，建议按以下顺序操作，避免传输中断或访达卡住：

1. 先保存并关闭共享中打开的文件，等复制和备份结束。
2. 切换网络并保持 ZeroTier 运行。如果原共享已从挂载列表消失或无法打开，在访达的「网络」中重新点开同一个共享即可。

### 实测表现

在家庭 Wi-Fi 与手机蜂窝热点之间切换时，使用第 4 节命令观察到的连接变化如下：

| 检查时点 | 共享挂载情况 | SMB 会话的 `server ip` |
| --- | --- | --- |
| 家庭 Wi-Fi 下 | 已挂载 | NAS 的局域网地址 |
| 切到热点后，尚未重新打开共享 | 挂载列表为空 | 无会话记录 |
| 热点下，手动重新打开共享 | 挂载路径与在家时相同 | NAS 的 ZeroTier 地址 |

切到热点且尚未重新打开共享时，Mac 已能通过 ZeroTier 接口收到 NAS 的 Bonjour 通告；手动重新打开后，虽然本地挂载路径不变，但底层的 SMB 会话是重新建立的（在第 4 节的 `smbutil` 输出中可见 `Setup Time` 更新）。

**使用边界**：本次切网后到手动打开共享前，没有观察到自动重新挂载，因此不要依赖切网无缝续传。同时，两次连接的结果也无法证明在局域网和 ZeroTier 地址同时可用时，macOS 永远优先选择局域网地址；如果在家里感觉传输偏慢，可按第 4 节核对实际连接地址。

## 3. 可选：登录 Mac 时自动打开共享

如果希望开机登录后直接挂载共享，先在第 1 步完成挂载并把密码存入钥匙串，再按以下步骤设置：

1. 打开「系统设置」→「通用」→「登录项与扩展」。
2. 在「登录时打开」列表下点按「+」，选择已挂载的共享宗卷并添加。要取消，选中该项并点按「−」。

使用这项设置时，需留意以下几点：

- 未在钥匙串保存 NAS 密码时，登录仍会弹出认证窗口。
- 若登录时 ZeroTier 尚未连通，系统可能会提示无法连接服务器；等 ZeroTier 就绪后再在访达中打开共享即可。
- 登录项只在登录时触发。本次测试没有验证登录自动挂载，也没有验证睡眠唤醒后的恢复；如果唤醒或切网后共享不可访问，在访达中推出残留挂载并重新打开即可。

## 4. 进阶：核对连接地址与 Bonjour 发现接口

仅凭访达里的设备名称，无法判断 Mac 连的是 NAS 的局域网地址还是 ZeroTier 地址。需要核对实际链路或排查服务发现时，可执行以下只读命令。

### 核对当前 SMB 会话的服务器地址

假设 NAS 的局域网地址是 `192.168.1.20`，ZeroTier 地址是 `10.147.0.20`（请替换为你自己的地址和共享名）。在终端运行：

```bash
mount -t smbfs
smbutil multichannel -a
```

按以下方式核对输出：

- 在 `mount -t smbfs` 输出中找到目标共享对应的本地路径，例如 `/Volumes/Photos`。
- `smbutil multichannel -a` 输出较长，按同一挂载路径找到对应的 `Session` 区块，查看 `session active` 行的 `server ip`，与上面的两个地址比对；如果有多条活动连接，逐条比对。即使输出里显示 `Multichannel ON: no`，仍能看到活动会话和 `server ip`。
- 若想确认切网重连后会话是否重新建立，可对比同一 `Session` 区块中的 `Setup Time`。

如果要分享命令输出，先隐去用户名、设备名、网络 ID 和地址。

### 确认 Bonjour 是否从 ZeroTier 接口发现 NAS

如果需要确认在外部网络下（例如断开家庭 Wi-Fi 与有线局域网、改连手机蜂窝热点并保持 ZeroTier 运行），Mac 确实是从 ZeroTier 网卡收到了 NAS 的 Bonjour 通告，先不要打开共享，按下面步骤检查：

1. 用 DNS-SD 浏览当前收到的 SMB 通告：

   ```bash
   dns-sd -B _smb._tcp local.
   ```

   找到目标 NAS 的 `Add` 行，记下 `if` 列的接口编号（若同一服务出现在多个接口上，分别记录）。命令会持续显示服务的加入和移除，按 `Control + C` 结束。

2. 将接口编号转换为系统网卡名。运行下面命令后，在 `if:` 提示处输入刚才的编号并回车（如果 Mac 尚未安装命令行开发者工具，首次运行 `python3` 可能会提示安装）：

   ```bash
   python3 -c 'import socket; print(socket.if_indextoname(int(input("if: "))))'
   ```

3. 查看 Mac 加入的 ZeroTier 网络及其虚拟网卡名：

   ```bash
   zerotier-cli listnetworks
   ```

   - 如果提示权限不足，改用 `sudo zerotier-cli listnetworks`。
   - 如果提示找不到命令，请使用安装包提供的路径，例如 `/usr/local/bin/zerotier-cli` 或 `/Library/Application Support/ZeroTier/One/zerotier-cli`。
   - 找到目标网络所在行，确认状态为 `OK`，将 `dev` 列与上一步得到的网卡名比较。两者一致，说明 Bonjour 正是在这个 ZeroTier 接口上发现了服务。这里显示的分配地址属于 **Mac**，比对 SMB 会话时应使用 **NAS** 的地址。

## 故障排查

- **访达找不到 NAS。** 在访达按 `Command + K`（或选「前往」→「连接服务器」），输入 NAS 的 ZeroTier 地址，例如 `smb://10.147.0.20`。如果能打开共享，说明按地址连接 SMB 可用，可回头检查 NAS 在虚拟网卡上的 Bonjour 通告和 ZeroTier 网络的多播规则。手动指定地址的结果不能用来判断访达自动浏览时会选哪个地址。
- **按地址也连不上。** 先核对两端的 ZeroTier 成员状态（状态为 `OK` 且已在控制器授权）和 NAS 地址，再检查 NAS 是否允许从该网络访问 SMB。若已出现登录提示但打不开共享，核对账号和共享权限。
- **切网或唤醒后共享卡住、无法读写。** 先保存或关闭占用该共享中文件的应用，在访达边栏点按对应共享旁的推出图标，再重新打开共享。
- **在家里查出实际连到了 ZeroTier 地址。** 如果核对 `server ip` 发现身处同一局域网却走了 ZeroTier，可先推出当前共享，再在访达按 `Command + K` 直接使用局域网地址连接，例如 `smb://192.168.1.20`。
- **访达能看到 NAS，`smbutil` 却没有输出。** 先用 `mount -t smbfs` 确认目标共享是否已真正挂载（仅点击服务器名不会挂载共享）。挂载后，即使显示 `Multichannel ON: no`，仍能看到活动会话和 `server ip`。

如果还需要让其他系统或应用通过固定域名访问 NAS，可继续阅读
[使用 ZeroTier、CoreDNS 和 Shine 搭建异地私有域名网络](./zerotier-coredns-split-dns.md)。
该指南按域名后缀选择 DNS 服务器，示例记录返回 NAS 的 ZeroTier 地址，不会根据 Mac 所在的 Wi-Fi 自动切换记录。

## 参考资料

- [Apple：将 Mac 连接到共享的电脑和服务器](https://support.apple.com/zh-cn/guide/mac-help/mchlp1140/mac)
- [Apple：在 Mac 上登录时自动打开项目](https://support.apple.com/zh-cn/guide/mac-help/mh15189/mac)
- [Apple：Bonjour 的工作方式与信任边界](https://support.apple.com/zh-cn/101889)
- [ZeroTier：虚拟网络的多播机制](https://docs.zerotier.com/protocol/)
- [ZeroTier：命令行与网络状态](https://docs.zerotier.com/cli/)
