---
title: 使用 ZeroTier、CoreDNS 和 Shine 搭建异地私有域名网络
description: 使用自建 ZeroTier、CoreDNS 和 Shine Split-DNS 搭建异地私有域名网络，并按四层链路排查解析故障。
tags: [zerotier, coredns, dns, networking, shine]
sidebar_position: 2
---

# 使用 ZeroTier、CoreDNS 和 Shine 搭建异地私有域名网络

本指南把不同地点的设备加入一张自建 ZeroTier 网络，并让 macOS、Ubuntu 和 Windows
只把私有域名交给 CoreDNS。完成后，可以使用
`nas.home.example.internal` 访问异地服务，同时继续使用原来的 DNS 解析互联网域名。

本文使用自建 `zerotier-planet`，而不是 ZeroTier 官方托管的根服务器。示例中的网络 ID、
地址和路径都是占位值，执行前必须替换。

这里有一个关键限制：本文使用的自建 ZeroTier 控制器不能为网络成员配置和下发 DNS。
控制器可以授权成员、分配 ZeroTier 地址，但部署 CoreDNS 后，客户端并不会自动使用它。
因此还需要在每台客户端执行 `shine sys apply split-dns`，把私有域名后缀定向到 CoreDNS；
这正是本文引入 Shine 的原因。

## 方案如何工作

一次私有域名访问经过以下链路：

1. Shine 在客户端创建的 Split-DNS 规则匹配 `home.example.internal`。
2. 系统把查询发给 ZeroTier 地址 `<DNS_ZEROTIER_IP>`，其他域名仍使用原 DNS。
3. CoreDNS 返回目标设备的 ZeroTier 地址，例如 `<NAS_ZEROTIER_IP>`。
4. 客户端通过 ZeroTier 加密网络访问目标服务。

各组件的职责彼此独立：

- `zerotier-planet` 提供自建 Planet 和网络控制器，但不向成员下发 DNS；
- ZeroTier 给跨地点设备建立三层可达的私网；
- CoreDNS 保存私有域名记录；
- Shine 补上控制器缺失的 DNS 配置能力，在客户端安全地创建、重应用和移除
  Split-DNS 规则。

Split-DNS 匹配的是域名后缀。`nas` 不会自动匹配
`home.example.internal`，后续测试和应用配置都应使用完整域名
`nas.home.example.internal`。

## 前置条件和示例值

- 一台具有固定公网 IP 的 Linux 服务器，用于运行 `zerotier-planet`；
- 已安装 Docker、Docker Compose 插件和 Git；
- 一台已加入 ZeroTier 网络的 Linux 主机，用于运行 CoreDNS；
- 客户端已安装 Shine；本文中的命令与配置按 2.7.2 核对；
- 可以控制 Planet 服务器和 DNS 主机的防火墙。

先规划并记录这些值：

| 占位符 | 含义 | 示例 |
| --- | --- | --- |
| `<PLANET_SERVER_IP>` | Planet 服务器的公网 IP | `203.0.113.10` |
| `<ZEROTIER_NETWORK_ID>` | 控制台创建的 16 位网络 ID | `0123456789abcdef` |
| `<ZEROTIER_CIDR>` | 分配给成员的 ZeroTier 网段 | `10.147.0.0/16` |
| `<DNS_ZEROTIER_IP>` | CoreDNS 主机的 ZeroTier 地址 | `10.147.0.10` |
| `<NAS_ZEROTIER_IP>` | 示例 NAS 的 ZeroTier 地址 | `10.147.0.20` |

不要直接复制示例网络 ID。私有域统一使用 `home.example.internal`；如果改成自己的域名，
必须同步修改 CoreDNS 区域文件和 Shine 环境变量。

## 部署自建 zerotier-planet

以下流程来自
[Jonnyan404/zerotier-planet](https://github.com/Jonnyan404/zerotier-planet)。该项目当前要求
开放 TCP `4000`、`9993`、`3180` 和 UDP `9993`。`9993/udp` 是 ZeroTier 数据通道；
控制台和文件下载端口不应长期暴露给任意来源，优先通过防火墙限制管理 IP，或放在带认证的
HTTPS 反向代理后。

```bash
git clone https://github.com/Jonnyan404/zerotier-planet.git
cd zerotier-planet
```

按项目 README 修改 `docker-compose.yml` 中的公网 IP 为 `<PLANET_SERVER_IP>`，然后启动：

```bash
docker compose up -d
docker cp mkmoonworld-x86_64 ztncui:/tmp
docker cp patch.sh ztncui:/tmp
docker exec -it ztncui bash /tmp/patch.sh
docker restart ztncui
docker compose ps
```

打开 `http://<PLANET_SERVER_IP>:4000` 进入控制台。使用上游 README 标明的初始凭据首次
登录后，立即修改管理员密码。再打开 `http://<PLANET_SERVER_IP>:3180` 下载生成的
`planet` 文件；也可以从项目的 `ztncui/etc/myfs/` 目录取得。

在控制台新建网络，规划 `<ZEROTIER_CIDR>` 地址池，并记下
`<ZEROTIER_NETWORK_ID>`。成员加入后还需要在控制台勾选 `Authorized`，否则客户端即使
显示已加入，也不会获得可用地址。

这个控制台没有可供网络成员使用的 DNS 下发配置。不要预期成员授权后会自动解析
`home.example.internal`；控制台只完成组网，DNS 服务和客户端 Split-DNS 将在后续步骤
分别配置。

自建 Planet 会替换客户端信任的根服务器集合。升级 ZeroTier 或这个第三方项目之前，应先
备份控制器数据和当前 `planet` 文件，并阅读双方的兼容性说明。商业使用还应核对 ZeroTier
当前许可要求。

## 让设备加入自建网络

先从 [ZeroTier 下载页](https://www.zerotier.com/download/)安装适合当前平台的客户端，
再把刚下载的 `planet` 文件复制到各平台的数据目录。覆盖前保留原文件，以便回退。下面的 `cp -n` 不覆盖已有备份；首次执行须确认备份成功，重跑时须先确认已有 `planet.backup` 确实是要保留的原件，不确定时使用另一个备份文件名，再继续替换。

### Ubuntu

```bash
sudo cp -n /var/lib/zerotier-one/planet /var/lib/zerotier-one/planet.backup
sudo cp <DOWNLOADED_PLANET_PATH> /var/lib/zerotier-one/planet
sudo systemctl restart zerotier-one
sudo zerotier-cli join <ZEROTIER_NETWORK_ID>
```

### macOS

```bash
sudo cp -n "/Library/Application Support/ZeroTier/One/planet" \
  "/Library/Application Support/ZeroTier/One/planet.backup"
sudo cp <DOWNLOADED_PLANET_PATH> \
  "/Library/Application Support/ZeroTier/One/planet"
sudo kill "$(cat '/Library/Application Support/ZeroTier/One/zerotier-one.pid')"
sudo zerotier-cli join <ZEROTIER_NETWORK_ID>
```

ZeroTier 的 macOS 服务会重新拉起。若安装包没有把 `zerotier-cli` 加入当前 `PATH`，请从
ZeroTier 菜单栏应用执行加入操作，或使用安装包提供的命令路径。

### Windows

以管理员身份打开 PowerShell。先在“服务”中停止 `ZeroTier One`，备份并替换
`C:\ProgramData\ZeroTier\One\planet`，再启动该服务，然后运行：

```powershell
zerotier-cli.bat join <ZEROTIER_NETWORK_ID>
```

三种平台都加入后，在自建控制台授权成员并分配地址。随后检查：

```bash
zerotier-cli peers
zerotier-cli listnetworks
```

Windows 使用管理员终端中的 `zerotier-cli.bat`。macOS/Linux 若提示无法读取 `authtoken.secret`，请使用 `sudo zerotier-cli peers` 和 `sudo zerotier-cli listnetworks`，不要修改认证文件权限。`peers` 应出现角色为 `PLANET` 的自建节点；
`listnetworks` 中目标网络应为 `OK`，并显示分配到的 ZeroTier 地址。最后从客户端测试 DNS
主机的地址：

```bash
ping <DNS_ZEROTIER_IP>
```

部分主机禁用 ICMP；此时 ping 失败不能单独证明网络不可用，还要继续测试 DNS 的 TCP 和
UDP 53 端口。

## 使用 Docker Compose 部署 CoreDNS

CoreDNS 可以和 Planet 位于同一台主机，也可以位于任意已加入该 ZeroTier 网络的 Linux
主机。以下示例把宿主机端口 53 只绑定到 `<DNS_ZEROTIER_IP>`。

创建目录并准备三个文件：

```text
coredns/
├── .env
├── config/
│   ├── Corefile
│   └── db.home.example.internal
└── docker-compose.yml
```

`.env`：

```dotenv title=".env"
DNS_ZEROTIER_IP=<DNS_ZEROTIER_IP>
```

`docker-compose.yml`：

```yaml title="docker-compose.yml"
services:
  coredns:
    image: coredns/coredns:1.14.4
    container_name: coredns
    command: -conf /etc/coredns/Corefile
    restart: unless-stopped
    ports:
      - "${DNS_ZEROTIER_IP:?set DNS_ZEROTIER_IP}:53:53/udp"
      - "${DNS_ZEROTIER_IP:?set DNS_ZEROTIER_IP}:53:53/tcp"
    volumes:
      - ./config:/etc/coredns:ro
```

固定镜像版本可以避免一次普通重启意外拉取不兼容版本。`container_name` 让后续查看日志时更
直观，但不是功能必需项；如果同一台 Docker 主机要运行多套此配置，可以删除它，让 Compose
自动生成不冲突的名称。端口映射中的 `${DNS_ZEROTIER_IP}` 不要省略：写成 `53:53` 会绑定
宿主机所有网络接口，可能把递归 DNS 暴露到公网或物理局域网。这里的 `:?` 还会在 `.env` 遗漏该变量或值为空时直接报错，避免空值展开成全接口绑定。

`Corefile`：

```text title="Corefile"
home.example.internal:53 {
    errors
    log
    file /etc/coredns/db.home.example.internal home.example.internal {
        reload 30s
    }
}

.:53 {
    errors
    log
    cache 30
    forward . 1.1.1.1 1.0.0.1
}
```

第一个区块权威解析私有区域。第二个区块定义有人直接向 CoreDNS 查询非私有域名时的处理
方式；Split-DNS 客户端通常不会把这类查询发送到这里。若不需要递归解析，可以删除第二个
区块，让非私有查询直接失败。

`db.home.example.internal`：

```dns-zone title="db.home.example.internal"
$ORIGIN home.example.internal.
$TTL 60
@ IN SOA dns.home.example.internal. admin.home.example.internal. (
    2026070501 3600 600 86400 60
)
  IN NS dns.home.example.internal.

dns IN A <DNS_ZEROTIER_IP>
nas IN A <NAS_ZEROTIER_IP>
```

修改记录时递增 SOA 序列号。启动前检查宿主机的 53 端口没有被其他容器或服务占用：

```bash
sudo ss -lntup | grep ':53 '
docker compose config
docker compose up -d
docker compose logs --tail=50 coredns
```

容器日志不应出现区域文件解析或端口绑定错误。直接查询私有记录：

```bash
dig @<DNS_ZEROTIER_IP> nas.home.example.internal A
dig +tcp @<DNS_ZEROTIER_IP> nas.home.example.internal A
```

UDP 和 TCP 查询都应返回 `<NAS_ZEROTIER_IP>`。

### 限制 DNS 的访问范围

端口绑定只控制监听地址，仍需限制来源。Docker 发布的容器端口可能绕过 UFW 的普通入站
规则；仅添加 `ufw allow from ...` 不能证明其他来源已被拒绝。应按 Docker 当前使用的
防火墙后端配置转发过滤：iptables 后端使用 `DOCKER-USER`，nftables 后端采用对应规则。
具体配置见 [Docker 防火墙说明](https://docs.docker.com/engine/network/packet-filtering-firewalls/)。

保持端口只绑定 DNS 主机的 ZeroTier 地址，并根据网络策略仅允许 `<ZEROTIER_CIDR>` 中的
客户端查询。从允许和不允许的来源分别验证 UDP/TCP 53；若主机同时有公网地址，还应从
公网侧验证该地址的 53 端口不可达，避免成为开放递归 DNS。

## 使用 Shine 应用 Split-DNS

CoreDNS 此时已经能回答私有域名，但自建 ZeroTier 控制器不会把它下发给客户端。下面的
Shine 命令会在当前操作系统创建按域名后缀路由的 DNS 规则：只有
`home.example.internal` 交给 `<DNS_ZEROTIER_IP>`，其他域名仍沿用系统原来的 DNS。

### 通过私有 Overlay 同步配置

多台设备共用同一张 ZeroTier 网络时，推荐把域名和 DNS 地址放在一个私有 Git overlay
仓库。它们通常不是认证凭据，但会暴露内部域名和网络拓扑，因此不应提交到公开仓库。

在 overlay 仓库根目录创建不带 `[env]` 表头的 `shine.env.toml`：

```toml title="shine.env.toml"
PRIVATE_DNS_DOMAIN = { value = "home.example.internal", description = "ZeroTier 私有 DNS 后缀" }
PRIVATE_DNS_SERVERS = { value = "<DNS_ZEROTIER_IP>", description = "ZeroTier 网络中的 CoreDNS 地址" }
```

在每台客户端的 Shine 项目目录之外，克隆这个私有仓库并关联全局 overlay：

```bash
git clone <PRIVATE_OVERLAY_REPOSITORY> <LOCAL_OVERLAY_PATH>
shine preset overlay link <LOCAL_OVERLAY_PATH>
shine preset overlay info
shine env explain PRIVATE_DNS_DOMAIN
shine env explain PRIVATE_DNS_SERVERS
shine sys info split-dns
shine sys apply split-dns --dry-run
shine sys apply split-dns
shine sys status
```

以后在一台设备修改并推送 `shine.env.toml`，其他设备执行以下命令即可同步并重新应用：

```bash
shine preset pull
shine sys apply split-dns --dry-run
shine sys apply split-dns
```

Shine 会在每次新命令启动时重新读取 overlay 的 `shine.env.toml`。没有更高层的同名配置时，
`shine preset pull` 后即可使用共享值。如果 overlay 仓库还有其他预设，`shine preset pull`
会一起进行 fast-forward 更新；仓库存在本地改动时会拒绝拉取，避免覆盖未提交内容。
这里使用的是手动关联的本地仓库；`overlay link --git` 创建的受管镜像会跟随远端覆盖更新，
应在上游仓库维护内容，不要直接编辑镜像。

### 只配置当前设备

不需要跨设备同步时，也可以把值写入当前设备的 Shine 全局配置：

```bash
shine env set PRIVATE_DNS_DOMAIN home.example.internal --global
shine env set PRIVATE_DNS_SERVERS <DNS_ZEROTIER_IP> --global
shine env explain PRIVATE_DNS_DOMAIN
shine env explain PRIVATE_DNS_SERVERS
shine sys info split-dns
shine sys apply split-dns --dry-run
shine sys apply split-dns
shine sys status
```

`PRIVATE_DNS_SERVERS` 支持用逗号、空格或换行分隔多个 IP，可以部署第二台 CoreDNS 后增加
冗余。Shine 不接受主机名作为 DNS 服务器地址。`--global` 明确写入本机全局配置，
即使当前目录属于 Shine 项目也不会改写项目配置。

同名值的优先级从低到高为：内置默认值、overlay、全局配置、全局 `shine.env.toml`、项目配置、
项目 `shine.env.toml`。因此，本机全局值会覆盖 overlay 共享基线。用 `shine env explain`
检查实际来源；需要重新采用共享值时，先检查并删除不再需要的本机或项目同名项。
完整的分层与写入规则见[环境变量与密钥](https://biulight.github.io/shine/zh-Hans/guides/environment)。

Shine 在不同平台创建的资源不同：

- macOS：写入 `/etc/resolver/home.example.internal`；
- Ubuntu：写入 `/etc/systemd/resolved.conf.d/shine-split-dns-split-dns.conf`，设置
  `DNS=` 和路由域 `Domains=~home.example.internal`，然后重启 `systemd-resolved`；
- Windows：创建命名空间 `.home.example.internal` 的 NRPT 规则。

变更前会展示操作计划，确认后按需请求管理员权限。Shine 会检查安装记录、所有权与当前内容；
遇到非受管资源或手工修改时，会停止并提示处理。修改域名或 DNS 地址后，先预览再重新运行
`shine sys apply split-dns` 更新。

Ubuntu 需要应用通过 `systemd-resolved` 的 `127.0.0.53` stub 查询。若提示 stub 被关闭，
先恢复 `DNSStubListener` 并检查本机解析链路，再应用规则。

不再需要这条规则时先预览，再安全移除：

```bash
shine sys uninstall split-dns --dry-run
shine sys uninstall split-dns
```

卸载前会核对安装记录、所有权和当前内容；资源被手工修改时需要先处理冲突。
卸载不会删除 CoreDNS 数据或退出 ZeroTier 网络。

## 分层验证

按层排查可以避免把 DNS 问题误判成 ZeroTier 问题。

### 1. ZeroTier 网络

```bash
zerotier-cli peers
zerotier-cli listnetworks
ping <DNS_ZEROTIER_IP>
```

确认自建 Planet、网络状态和成员地址都正确。

### 2. 直接查询 CoreDNS

```bash
dig @<DNS_ZEROTIER_IP> nas.home.example.internal A
dig +tcp @<DNS_ZEROTIER_IP> nas.home.example.internal A
```

Windows 没有 `dig` 时可运行：

```powershell
Resolve-DnsName nas.home.example.internal -Server <DNS_ZEROTIER_IP>
```

### 3. 通过系统解析器

使用当前系统的解析入口检查。macOS：

```bash
dscacheutil -q host -a name nas.home.example.internal
scutil --dns
```

Ubuntu：

```bash
resolvectl query nas.home.example.internal
resolvectl status
```

Windows：

```powershell
Resolve-DnsName nas.home.example.internal
Get-DnsClientNrptPolicy -Effective
```

确认域名对应的 resolver 或路由域指向 CoreDNS。macOS 的 `dig` 不使用系统的域名专属
resolver，检查 `/etc/resolver/` 规则是否生效时应使用上述系统查询。

### 4. 访问实际服务

```bash
curl -I http://nas.home.example.internal:<SERVICE_PORT>/
```

DNS 成功但应用失败时，检查目标主机是否监听 ZeroTier 地址、服务端口防火墙以及 URL 的
协议和端口，不要继续修改 DNS。

## 故障排查

### `peers` 中没有自建 `PLANET`

- 确认替换的是当前 ZeroTier 实例实际使用的数据目录；
- 比较客户端上的 `planet` 与下载文件，随后重启 ZeroTier 服务；
- 检查 Planet 公网服务器的 UDP `9993` 和 TCP `9993`；
- 检查生成 Planet 后是否执行了容器重启。

### 已加入网络但没有地址或无法互通

- 在自建控制台确认成员已勾选 `Authorized`；
- 检查地址池包含可分配地址，且不同地点的物理局域网没有使用相同网段；
- 使用 `zerotier-cli listnetworks` 确认状态为 `OK`。

### 直接查询 CoreDNS 超时

- 检查 `docker compose ps` 和 `docker compose logs coredns`；
- 确认 `.env` 中绑定的是 DNS 主机自己的 ZeroTier 地址；
- 同时检查 UDP 和 TCP 53，防火墙需要允许两者；
- 检查云防火墙没有错误地把 DNS 暴露到公网。

### 直接查询成功，系统查询失败

- 确认 `PRIVATE_DNS_DOMAIN` 不包含协议、端口或通配符；
- 重新运行 `shine sys apply split-dns --dry-run` 和正式应用；
- macOS 检查 `scutil --dns`，Ubuntu 检查 `resolvectl status`，Windows 检查有效 NRPT；
- 清理系统 DNS 缓存，或断开并重新连接网络后再试。在 macOS 上，`dscacheutil -flushcache` 有时不足以清掉 `mDNSResponder` 对新记录的负缓存（NXDOMAIN），必要时可执行 `sudo killall -HUP mDNSResponder` 重新触发解析。

### 浏览器或代理软件仍然解析失败

部分浏览器的安全 DNS、代理客户端和 VPN 会绕过或接管系统解析器。先用系统命令确认
Split-DNS 正常，再让代理软件对 `home.example.internal` 使用系统 DNS 或配置同等的私有域
规则（例如 Proxifier 需同时留意 `Resolve/ExclusionList` 与 `RuleList/Targets` 的作用域差异）。终端命令命中本地代理时，见[终端代理误拦截 ZeroTier 私有域名的排查与修复](./terminal-proxy-no-proxy-zerotier.md)。不要把私有记录发布到公共 DNS 来规避客户端配置。

## 参考资料

- [CoreDNS 新增记录在 macOS 仍报 NXDOMAIN 排障复盘](/blog/coredns-new-record-mdnsresponder-cache)
- [使用 step-ca 为受控私网签发和自动续期证书](./step-ca-internal-certificate.md)
- [终端代理误拦截 ZeroTier 私有域名的排查与修复](./terminal-proxy-no-proxy-zerotier.md)
- [Jonnyan404/zerotier-planet](https://github.com/Jonnyan404/zerotier-planet)
- [zerotier-planet 客户端配置说明](https://github.com/Jonnyan404/zerotier-planet/blob/main/%E5%AE%A2%E6%88%B7%E7%AB%AF%E4%BD%BF%E7%94%A8%E6%96%B9%E6%B3%95.md)
- [CoreDNS file 插件](https://coredns.io/plugins/file/)
- [CoreDNS forward 插件](https://coredns.io/plugins/forward/)
- [Shine 初始化与管理系统](https://biulight.github.io/shine/zh-Hans/guides/system-init)
