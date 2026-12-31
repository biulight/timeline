---
title: 使用 ZeroTier、CoreDNS 和 Shine 搭建异地私有域名网络
description: 使用自建 ZeroTier 与 CoreDNS 搭建异地私有域名网络，支持通过 ZeroTier 控制器下发 DNS 或使用 Shine Split-DNS 配置客户端，并按四层链路排查解析故障。
tags: [zerotier, coredns, dns, networking, shine]
sidebar_position: 2
---

# 使用 ZeroTier、CoreDNS 和 Shine 搭建异地私有域名网络

本指南把不同地点的设备加入一张自建 ZeroTier 网络，并让 macOS、Ubuntu 和 Windows
只把私有域名交给 CoreDNS。完成后，可以使用
`nas.home.example.internal` 访问异地服务，同时继续使用原来的 DNS 解析互联网域名。

如果 Mac 和 NAS 已加入同一个 ZeroTier 网络，只想在访达里打开共享文件夹，可以先试试
[通过 Bonjour 和 ZeroTier 发现并挂载 NAS](./macos-zerotier-bonjour-nas.md)。
只要能发现并连接 SMB 共享，就无需为此部署 CoreDNS。需要让多台设备通过统一的私有域名访问服务时，再继续本文。

本文使用自建 `zerotier-planet`，而不是 ZeroTier 官方托管的根服务器。示例中的网络 ID、
地址和路径都是占位值，执行前必须替换。

在客户端接入 CoreDNS 时，有两种 Split-DNS 配置方式，按需二选一即可：

- **通过自建 ZeroTier 控制器下发 DNS**：在 `ztncui` 控制台为网络配置 `Domain` 和
  `Servers`，并在客户端打开 `Allow DNS Configuration`（命令行对应 `allowDNS=1`）。
  macOS、Windows 等支持 ZeroTier 托管 DNS 的客户端会自动接收并应用该规则，无需额外工具。
- **使用 Shine 应用客户端 Split-DNS**：通过 `shine sys apply split-dns` 直接管理本机
  Split-DNS 规则。适合标准 Linux 节点（`zerotier-one` 默认不会自动改写系统解析器），或需要
  跨 macOS、Ubuntu 和 Windows 统一预览、同步与受管卸载规则的场景。

## 方案如何工作

一次私有域名访问经过以下链路：

1. 客户端生效的 Split-DNS 规则（由 ZeroTier 控制器下发并在客户端开启
   `Allow DNS Configuration`，或由 Shine 创建）匹配 `home.example.internal`。
2. 系统把查询发给 ZeroTier 地址 `<DNS_ZEROTIER_IP>`，其他域名仍使用原 DNS。
3. CoreDNS 返回目标设备的 ZeroTier 地址，例如 `<NAS_ZEROTIER_IP>`。
4. 客户端通过 ZeroTier 加密网络访问目标服务。

各组件的职责彼此独立：

- `zerotier-planet` 提供自建 Planet 和网络控制器（`ztncui`），支持授权成员、分配地址，
  以及配置并向成员下发 DNS；
- ZeroTier 给跨地点设备建立三层可达的私网，并在客户端开启 `Allow DNS Configuration`
  时应用控制器下发的 DNS 配置；
- CoreDNS 保存私有域名记录；
- Shine（可选）用于在客户端以声明式方式创建、同步、重应用和移除 Split-DNS 规则，
  适合需要跨平台统一管理或不依赖 ZeroTier 托管 DNS 的场景。

Split-DNS 匹配的是域名后缀。`nas` 不会自动匹配
`home.example.internal`，后续测试和应用配置都应使用完整域名
`nas.home.example.internal`。

## 前置条件和示例值

- 一台具有固定公网 IP 的 Linux 服务器，用于运行 `zerotier-planet`；
- 已安装 Docker、Docker Compose 插件和 Git；
- 一台已加入 ZeroTier 网络的 Linux 主机，用于运行 CoreDNS；
- （可选，仅采用 Shine 管理客户端 Split-DNS 或 CoreDNS 配置时）已安装 Shine；本文中的命令与配置按 3.0.0 核对；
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
必须同步修改 CoreDNS 区域文件，以及 ZeroTier 控制器 DNS 配置或 Shine 环境变量。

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

`ztncui` 控制台支持在网络详情页的 `dns` 区域配置 `Domain` 和 `Servers` 并下发给成员。
先完成组网和 CoreDNS 部署、确认 `<DNS_ZEROTIER_IP>` 可达后，再在后续步骤配置控制器
DNS 下发或客户端 Split-DNS。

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
    reload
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

第一个区块权威解析私有区域，并启用 `reload` 插件：CoreDNS 会定期检查整个 `Corefile`
的变更（默认每 30 秒）并自动热重载，无需手动重启容器；前提是像上面的 `docker-compose.yml`
一样以目录方式挂载 `./config:/etc/coredns:ro`（而非单文件挂载），避免替换文件后出现
inode 漂移。第二个区块定义有人直接向 CoreDNS 查询非私有域名时的处理方式；Split-DNS
客户端通常不会把这类查询发送到这里。若不需要递归解析，可以删除第二个区块，让非私有查询
直接失败。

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

### 可选：使用 Shine 私有 Overlay 管理整套 CoreDNS 配置

如果你已经在用 Shine 和私有 Git overlay 仓库，可以把整套 CoreDNS 配置封装为自定义
App preset（例如 `app/docker-coredns/`），方便版本管理、迁移和多台 CoreDNS 同步：

```text
app/docker-coredns/
├── shine.toml
├── .env
├── docker-compose.yml
└── config/
    ├── Corefile
    └── db.home.example.internal
```

`docker-compose.yml` 与 `config/` 沿用上文内容，`.env` 使用模板变量：

```dotenv title="app/docker-coredns/.env"
DNS_ZEROTIER_IP=@@DNS_ZEROTIER_IP@@
```

`shine.toml`：

```toml title="app/docker-coredns/shine.toml"
metadata_schema_version = 2
description = "CoreDNS Docker Compose stack"
dest = { linux = "/opt/coredns" }

[permissions]
schema_version = 1
administrator = true

[[files]]
source = ".env"
transforms = ["template"]
requires_admin = true
restart_hint = "执行 docker compose up -d 使 .env 变更生效。"

[[files]]
source = "docker-compose.yml"
requires_admin = true
restart_hint = "审阅变更后执行 docker compose up -d 启动或重建 CoreDNS 容器。"

[[files]]
source = "config/Corefile"
requires_admin = true

[[files]]
source = "config/db.home.example.internal"
requires_admin = true
```

在服务器配置私有仓库的只读拉取凭据（如只读 Deploy Key）后，首次部署或迁移执行：

```bash
shine preset overlay link --git <PRIVATE_OVERLAY_REPOSITORY>
shine preset pull
shine env set DNS_ZEROTIER_IP <DNS_ZEROTIER_IP> --global
shine app install docker-coredns --dry-run
shine app install docker-coredns
cd /opt/coredns && docker compose up -d
```

单台 CoreDNS 也可直接把 `DNS_ZEROTIER_IP` 写入 overlay 的 `shine.env.toml`；多台
CoreDNS 时，各主机用 `--global` 分别指定本机 ZeroTier 地址即可共用同一份 preset。

后续在本地修改 overlay 并推送，到服务器执行：

```bash
shine update app/docker-coredns --pull --diff
shine upgrade app/docker-coredns --pull
```

改 `config/Corefile` 或区域文件时，CoreDNS 会自动热重载；改 `docker-compose.yml`
或 `.env` 时，按提示执行 `docker compose up -d` 即可。更多写法与权限选项见
[Shine 自定义预设](https://biulight.github.io/shine/zh-Hans/guides/custom-presets)。

## 通过 ZeroTier 控制器下发 DNS

CoreDNS 此时已经能回答私有域名。自建 ZeroTier 控制器（`ztncui`）可以直接把私有域名和
DNS 地址下发给网络成员；客户端只需开启 `Allow DNS Configuration` 即可接收并应用，无需
额外配置 Shine。

### 1. 在 `ztncui` 控制台配置网络 DNS

打开 `http://<PLANET_SERVER_IP>:4000`，进入目标网络 `<ZEROTIER_NETWORK_ID>` 的 `dns`
设置页（`Change DNS configuration`），填写以下两项并点击 `Submit`：

- `Domain`：`home.example.internal`
- `Servers`：`<DNS_ZEROTIER_IP>`（如有多台 CoreDNS，可按行填写多个地址）

### 2. 在客户端打开 `Allow DNS Configuration`

ZeroTier 客户端默认不会启用控制器下发的 DNS 配置，需要为目标网络单独打开：

- **macOS / Windows 图形界面**：点击菜单栏或系统托盘中的 ZeroTier 图标，找到目标网络并勾选
  `Allow DNS Configuration`。控制器下发成功后，网络信息中会显示
  `DNS Domain: home.example.internal`。
- **命令行**（macOS / Linux 加 `sudo`，Windows 在管理员终端使用 `zerotier-cli.bat`）：

```bash
sudo zerotier-cli set <ZEROTIER_NETWORK_ID> allowDNS=1
```

检查客户端是否已开启并收到控制器下发的 DNS 配置：

```bash
sudo zerotier-cli -j listnetworks
```

在目标网络条目中确认 `"allowDNS": true`，且 `dns` 字段包含 `home.example.internal` 与
`<DNS_ZEROTIER_IP>`。

- **平台差异**：macOS 和 Windows 启用后会自动配置按域 Split-DNS（Windows 若受域控 GPO
  限制，需检查 NRPT 策略）；标准 Linux 下的 `zerotier-one` 不会自动改写 `/etc/resolv.conf`
  或 `systemd-resolved`，需配合 `zerotier-systemd-manager` 等工具，或改用下一节的 Shine
  Split-DNS。
- **不要重复配置**：已启用 `Allow DNS Configuration` 的设备，不要再对同一域名运行
  `shine sys apply split-dns`。

## 使用 Shine 应用 Split-DNS

需要在 macOS、Ubuntu（原生 `systemd-resolved`）和 Windows 上统一管理本机 Split-DNS
规则，或在 Linux 上替代 ZeroTier DNS 下发时，使用本方案并保持 ZeroTier 客户端的
`Allow DNS Configuration` 关闭。下面的 Shine 命令只把 `home.example.internal` 交给
`<DNS_ZEROTIER_IP>`，其他域名仍沿用系统原 DNS。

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
resolver，检查系统按域解析规则（无论是 ZeroTier 下发还是 `/etc/resolver/`）是否生效时应使用上述系统查询。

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

- 若使用 ZeroTier 控制器下发 DNS：确认 `ztncui` 网络的 `dns` 已填写正确的 `Domain` 和
  `Servers`，且客户端已打开 `Allow DNS Configuration`（用 `zerotier-cli -j listnetworks`
  确认 `"allowDNS": true` 与 `dns` 字段）；Linux 端标准 `zerotier-one` 不会自动写入系统
  解析器，需配合辅助工具或改用 Shine Split-DNS；
- 若使用 Shine Split-DNS：确认 `PRIVATE_DNS_DOMAIN` 不包含协议、端口或通配符，并重新运行
  `shine sys apply split-dns --dry-run` 和正式应用；
- 确认没有对同一域名同时启用 ZeroTier `Allow DNS Configuration` 和 Shine Split-DNS；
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
- [CoreDNS reload 插件](https://coredns.io/plugins/reload/)
- [Shine 使用 Overlay 自定义预设](https://biulight.github.io/shine/zh-Hans/guides/custom-presets)
- [Shine 初始化与管理系统](https://biulight.github.io/shine/zh-Hans/guides/system-init)
