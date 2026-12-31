---
title: 在 macOS 上用 Secure Enclave 和 YubiKey 分开管理 SSH 身份
description: 为自动化测试、日常管理、跨设备登录和应急恢复分别配置 SSH 密钥，核对签名策略并验证实际登录。
tags: [macos, ssh, yubikey, security]
sidebar_position: 8.5
---

# 在 macOS 上用 Secure Enclave 和 YubiKey 分开管理 SSH 身份

让 AI 工具自行登录测试机，管理服务器时由本人确认，换电脑后还能用备用钥匙登录。为每种用途单独创建身份，就能分别决定**如何确认签名**和**允许登录哪个账号**。只需配置用得到的身份：只用 YubiKey 可跳过第 2 步，只用本机可跳过第 3 步。

| SSH 别名 | 签名设备 | 预期交互 | 公钥登记位置 |
| --- | --- | --- | --- |
| `lab-test`（二选一） | 本机 Secure Enclave | 无人值守，绑定这台 Mac | 测试机的低权限账号 |
| `lab-test`（二选一） | YubiKey 专用凭据（无人值守） | 插入后可无人值守签名 | 测试机的低权限账号 |
| `ops-admin` | 本机 Secure Enclave | Touch ID | 管理账号 |
| `ops-portable` | 随身 YubiKey | FIDO2 PIN 和触摸 | 需要跨设备访问的账号 |
| `ops-recovery` | 备用 YubiKey | FIDO2 PIN 和触摸 | 需要应急恢复的账号 |
| `github.com`（可选） | 随身 YubiKey 上的独立凭据 | 通常只需触摸 | 日常开发用的 GitHub 账号 |

**触摸**只证明有人在场。非指纹款 YubiKey（如 YubiKey 5 系列）的金属触点不识别指纹，**FIDO2 PIN** 才用于验证操作者身份。**文件口令**（Passphrase）只加密保存在本机的密钥句柄文件（指向硬件内私钥的本地引用文件，私钥仍在硬件内），不改变硬件的验证要求。

:::warning 先保留原来的登录方式
迁移期间保持一个已登录的管理会话，另开终端验证新身份。备用钥匙有自己的公钥，必须事先登记。只备份 Mac 上的文件，无法在另一台电脑上使用原机的 Secure Enclave 私钥。
:::

## 1. 检查客户端和服务端

在 Mac 的终端运行：

```bash
ssh -V
type -a ssh ssh-keygen
printenv SSH_SK_PROVIDER
sc_auth list-ctk-identities
```

- **Mac** 需支持 Secure Enclave，使用生物识别前先启用 Touch ID。尚未创建过 CTK 身份时，`sc_auth list-ctk-identities` 无输出且不报错即表示支持。本文按 macOS 27.0.1 的 `sc_auth` 和 OpenSSH 10.3p1 编写，可用 `man sc_auth` 和 `man ssh-keychain` 核对本机支持。
- **使用 YubiKey 时**，OpenSSH 客户端需要内置 USB FIDO2 支持。macOS 自带的 `/usr/bin/ssh`（`ssh -V` 显示 `LibreSSL`）通常不含此功能；请用 `brew install openssh` 安装 [Homebrew OpenSSH](https://formulae.brew.sh/formula/openssh)，在 `~/.zshrc` 中加入 `export PATH="$(brew --prefix openssh)/bin:$PATH"`，再新开终端（或先执行 `source ~/.zshrc && rehash`）。确认 `type -a ssh ssh-keygen` 首项指向 Homebrew 路径、`ssh -V` 显示 `OpenSSL`，且 `printenv SSH_SK_PROVIDER` 为空（避免全局环境变量覆盖后文按主机区分的提供方）。自动化环境也要单独核对实际调用的 `ssh` 路径。
- **YubiKey** 需支持驻留凭据并已设置 FIDO2 PIN。新钥匙可用 `ykman fido access change-pin` 或 Yubico Authenticator 设置。不要连续猜错 PIN，重置 FIDO2 会清空该功能下的凭据和通行密钥。
- **自建服务器** 需支持 SK 公钥（OpenSSH 8.2 起）。客户端生成密钥或服务端配置公钥时，使用 [`verify-required`](https://www.openssh.org/txt/release-8.4) 的一端需 OpenSSH 8.4 或更高版本。`ssh -V` 只显示客户端版本，服务端请查软件包版本。确认你能管理目标账号的 `~/.ssh/authorized_keys`，并通过可信控制台取得主机指纹（如 `ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub`）。

## 2. 创建本机 Secure Enclave 身份

先拔出 YubiKey，已有对应身份可跳过创建。用 `sc_auth` 在本机创建不可导出的 P-256 密钥（`p-256-ne`）。`-t bio` 要求生物识别确认，适合管理身份。

```bash
sc_auth create-ctk-identity -l ssh-admin -k p-256-ne -t bio
```

**经常合盖办公？** MacBook 合盖后无法触摸内置传感器，`-t bio` 也不保证能改用登录密码。没有外接 Touch ID 时，可开盖确认，或改用已登记的 `ops-portable`。

如果测试任务固定在这台 Mac 上运行，可创建第二个身份。希望拔出钥匙就停止新签名时，跳过这条命令，改用第 3 步的 YubiKey 无人值守方案。

```bash
sc_auth create-ctk-identity -l ssh-test -k p-256-ne -t none
```

**两种无人值守方案都只适合独立的低权限测试账号。** 同一用户下的其他程序也可能调用密钥签名。请在测试机上限制账号能读写的目录和能执行的任务。

### 取回 OpenSSH 文件并核对指纹

用 Apple 的 `ssh-keychain.dylib` 在空目录中取回句柄。`-N ""` 留空文件口令，以免无人值守任务等待输入（若弹出 PIN 提示直接回车即可）。若目录已存在，另选空目录导出，核对后只移入新增文件。

```bash
mkdir -p -m 700 ~/.ssh
mkdir -m 700 ~/.ssh/secure-enclave && (
  cd ~/.ssh/secure-enclave || exit 1
  ssh-keygen -K -w /usr/lib/ssh-keychain.dylib -N ""
)
```

`-K` 会把提供方返回的全部身份写入当前目录，可能包含此前已有的 CTK 身份。带 `.pub` 的是公钥，不带后缀的是供客户端使用的密钥句柄文件，仍需原设备的 Secure Enclave 签名。**只分发公钥**。

逐个查看公钥文件名和指纹：

```bash
for key in ~/.ssh/secure-enclave/*.pub; do
  printf '%s\n' "$key"
  ssh-keygen -lf "$key"
done
```

各身份应显示不同的 SHA256 指纹，类型为 `ECDSA-SK`。如果直接把 `*.pub` 传给 `ssh-keygen -lf`，Shell 会把它展开为多个路径，导致 `Too many arguments`，循环能让每次调用只读一个文件。

### 先在本机测试签名

只测试已创建的身份。使用与日常 SSH 客户端配套的 `ssh-keygen`，将路径换成实际的句柄文件（不带 `.pub`）。

```bash
printf 'admin check\n' | ssh-keygen -Y sign -n local-check \
  -w /usr/lib/ssh-keychain.dylib -f ~/.ssh/secure-enclave/id_ecdsa_sk_rk_ssh-admin

printf 'automation check\n' | ssh-keygen -Y sign -n local-check \
  -w /usr/lib/ssh-keychain.dylib -f ~/.ssh/secure-enclave/id_ecdsa_sk_rk_ssh-test
```

管理身份应请求本人确认，测试身份应直接完成。成功时会输出以 `-----BEGIN SSH SIGNATURE-----` 开头的签名。此时还没有连接服务器。

若交互与预期不符，暂缓登记公钥，先核对文件名和创建时的 `-t` 选项。如需删除建错的身份，先运行 `sc_auth list-ctk-identities` 找到对应公钥哈希，再执行 `sc_auth delete-ctk-identity -h <哈希>` 单独移除后重建（不要运行 `delete-all-ctk-identities`，以免误删其他用途的 CTK 身份）。

## 3. 分别登记随身钥匙和备用钥匙

这里使用 YubiKey 的 FIDO2 功能，与 [YubiKey OpenPGP](./yubikey-openpgp.md) 分开管理。每次只插一把钥匙。按提示输入 FIDO2 PIN，等指示灯闪烁或终端提示后再触摸，以免误触发 OTP。下方带 `-O verify-required` 的两把管理钥匙已要求每次签名输入 PIN，看到 `Enter passphrase` 时通常回车留空即可，避免每次登录输入两道密码。

如果钥匙中已有要复用的驻留凭据，可按第 5 步的 `ssh-keygen -w internal -K` 取回句柄，并在第 4 步将 `IdentityFile` 指向取回后的实际路径。如果提示覆盖已有凭据或文件，先取消并核对用途。

插入随身钥匙：

```bash
ssh-keygen -w internal -t ed25519-sk -O resident -O verify-required \
  -O application=ssh:portable -f ~/.ssh/id_portable
ssh-keygen -lf ~/.ssh/id_portable.pub
```

拔出随身钥匙，插入备用钥匙：

```bash
ssh-keygen -w internal -t ed25519-sk -O resident -O verify-required \
  -O application=ssh:recovery -f ~/.ssh/id_recovery
ssh-keygen -lf ~/.ssh/id_recovery.pub
```

用 `resident` 存储驻留凭据，换电脑时可从钥匙取回句柄。`verify-required` 要求每次签名验证用户。为不同用途指定不同的 `application`，并记录公钥指纹，方便单独撤销。旧硬件不支持 Ed25519 时，先确认服务端支持再改用 `ecdsa-sk`。

### 可选：为日常开发创建仅触摸的凭据

只插入随身钥匙，另建一个身份，保留原有的 PIN + 触摸凭据用于管理。

```bash
ssh-keygen -w internal -t ed25519-sk -O resident \
  -O application=ssh:touch-only -f ~/.ssh/id_touch_only
ssh-keygen -lf ~/.ssh/id_touch_only.pub
```

省略 `-O verify-required` 后，日常签名通常只需触摸。创建和取回驻留凭据时通常仍需 PIN，设备或服务端也可能强制验证用户。若钥匙和未加密的句柄一起丢失，拿到两者的人可能直接签名；但给句柄加设文件口令后，在后文 `IdentityAgent none` 配置下每次 Git 操作都会提示输入口令。因此这里通常同样回车留空文件口令；需要更高保护的重要账号，建议直接改用带 PIN + 触摸的 `id_portable`。

### 可选：用 YubiKey 控制无人值守签名

可直接使用随身 YubiKey（拔走钥匙即停止新签名），或单独准备一把专用于测试的 YubiKey；登记时只插目标钥匙，单独创建凭据。`-O no-touch-required` 请求签名时免触摸，`-N ""` 留空本地文件口令。登记时仍可能要求 PIN 和触摸。

```bash
ssh-keygen -w internal -t ed25519-sk -O resident -O no-touch-required \
  -O application=ssh:unattended -N "" -f ~/.ssh/id_unattended
ssh-keygen -lf ~/.ssh/id_unattended.pub
```

保持钥匙插入，在本机试签。确认无需输入 PIN 或触摸就能输出签名，再继续配置。若仍需确认，先核对是否选错句柄、创建时是否误加 `-O verify-required`，以及钥匙是否开启了强制用户验证（`alwaysUv`）等设备策略。

```bash
printf 'unattended check\n' | ssh-keygen -Y sign -n local-check \
  -w internal -f ~/.ssh/id_unattended
```

:::warning 拔出钥匙只会阻止这把钥匙继续签名
插入期间，能访问钥匙和句柄的其他程序也可能签名。拔出不会自动断开已有会话或停止远端任务。要让新连接依赖这把钥匙，须禁用连接复用，并确保自动化工具没有其他可用的登录方式。
:::

## 4. 让每个别名只使用预定身份

把所选的服务器公钥逐行**追加**到对应账号的 `~/.ssh/authorized_keys`，不要覆盖原文件。新账号建议将 `~/.ssh` 权限设为 `700`，`authorized_keys` 设为 `600`。

- **管理账号**不要登记仅触摸（`id_touch_only.pub`）或无人值守测试公钥。要强制验证用户，可在 `ops-portable` 和 `ops-recovery` 的公钥行首加上 `verify-required` 和一个空格。
- **YubiKey 无人值守方案**仅在测试账号的 `authorized_keys` 中，给来自 `id_unattended.pub` 的那一行加上前缀 `restrict,no-touch-required` 和一个空格。OpenSSH 默认拒绝缺少用户在场标志的签名。`restrict` 禁用转发和伪终端等功能，仅允许执行远端命令（不提供交互终端）。若[服务端策略](https://man.openbsd.org/sshd_config#PubkeyAuthOptions)强制触摸或验证用户，请保留该策略，跳过此方案。

两种带选项的公钥条目格式示意（选项与公钥类型之间用空格分隔，多个选项之间用英文逗号连接且不留空格）：

```text
verify-required sk-ssh-ed25519@openssh.com AAAA... ssh:portable
restrict,no-touch-required sk-ssh-ed25519@openssh.com AAAA... ssh:unattended
```

修改本机 `~/.ssh/config` 前，先备份现有配置（若文件已存在）：

```bash
[ -f ~/.ssh/config ] && cp ~/.ssh/config ~/.ssh/config.bak
```

将下列配置放在 `~/.ssh/config` 现有的 `Host *` 之前，按实际情况调整域名、账号、端口和路径。示例中的 `lab-test` 使用 Secure Enclave。

**改用 YubiKey 无人值守方案**时，把 `lab-test` 的身份和提供方两行改为 `IdentityFile ~/.ssh/id_unattended` 和 `SecurityKeyProvider internal`，不要追加第二把密钥。保留 `ControlPath none`，避免复用已有连接。

```text
Host lab-test
    HostName lab.example.org
    User tester
    IdentityFile ~/.ssh/secure-enclave/id_ecdsa_sk_rk_ssh-test
    SecurityKeyProvider /usr/lib/ssh-keychain.dylib
    BatchMode yes
    ControlMaster no
    ControlPath none

Host ops-admin
    IdentityFile ~/.ssh/secure-enclave/id_ecdsa_sk_rk_ssh-admin
    SecurityKeyProvider /usr/lib/ssh-keychain.dylib

Host ops-portable
    IdentityFile ~/.ssh/id_portable
    SecurityKeyProvider internal

Host ops-recovery
    IdentityFile ~/.ssh/id_recovery
    SecurityKeyProvider internal

Host ops-admin ops-portable ops-recovery
    HostName ops.example.org
    User operator

Host lab-test ops-admin ops-portable ops-recovery
    IdentityAgent none
    IdentitiesOnly yes
    PreferredAuthentications publickey
    ForwardAgent no
```

`IdentityAgent none` 禁用本地 SSH 代理，`ForwardAgent no` 关闭代理转发。`ops-admin` 的 Touch ID 要求来自创建密钥时的 `-t bio`。

先在本地预览生效配置，不发起连接：

```bash
for host in lab-test ops-admin ops-portable ops-recovery; do
  printf '=== %s ===\n' "$host"
  ssh -G "$host" | grep -E '^(hostname|user|identityfile|securitykeyprovider|batchmode|controlmaster|controlpath) '
done
```

每个别名应只有一个预期的 `identityfile`（`lab-test` 还应确认 `controlmaster no` 且 `controlpath none`）。多个匹配块中的 `IdentityFile` 会累加，即使启用 `IdentitiesOnly yes` 也要检查通用配置。`ssh -G` 只展开配置，不能验证硬件签名。

:::tip 进阶：不想记住多个管理别名？
如果你希望同一台服务器只用一个别名，按当前是否插着钥匙自动选身份，可在多个服务间用 `Include` 共用规则，再通过互斥的 `Match originalhost … exec …` 条件按设备检测结果选择一组 `IdentityFile` 和 `SecurityKeyProvider`。注意：提供方在认证前就已确定，签名失败不会自动切换；`lab-test` 也不应参与这类回退。
:::

### 可选：用随身钥匙访问 GitHub

把 `id_touch_only.pub` 添加为 [GitHub 认证密钥](https://github.com/settings/keys)。若账号有重要仓库的写权限，建议改用 `id_portable.pub`，并同步调整下例中的 `IdentityFile`。在 `~/.ssh/config` 中同样放在 `Host *` 之前；已有 `Host github.com` 时请合并配置，并用 `ssh -G github.com` 核对生效项。

```text
Host github.com
    User git
    IdentityFile ~/.ssh/id_touch_only
    SecurityKeyProvider internal
    IdentityAgent none
    IdentitiesOnly yes
```

默认连接 `github.com:22`。若端口受限，可在该块中添加 `HostName ssh.github.com` 和 `Port 443`，改用 [GitHub 的 443 端口](https://docs.github.com/en/authentication/troubleshooting-ssh/using-ssh-over-the-https-port)。

运行 `ssh -S none -T git@github.com`，首次连接时[核对主机指纹](https://docs.github.com/en/authentication/connecting-to-github-with-ssh/testing-your-ssh-connection)。看到预期用户名和认证成功提示即可。GitHub 不提供交互式 Shell，测试成功时退出码为 `1`。若 IDE 或图形化 Git 客户端仍调用系统 `/usr/bin/ssh` 导致失败，可运行 `git config --global core.sshCommand "$(brew --prefix openssh)/bin/ssh"` 指定 Homebrew OpenSSH。

## 5. 用新连接验证，再演练恢复

首次由本人连接测试机，临时允许 SSH 显示主机确认提示。指纹与可信记录一致后再接受；若指纹不符，停下来核实主机身份。

```bash
ssh -S none -o BatchMode=no lab-test whoami
```

接着在实际执行自动化任务的环境中运行第一条命令，在本人终端依次运行其余三条。`ops-admin` 首次连接管理机时同样会提示核对主机指纹。测试两把 YubiKey 时分别只插对应的那一把。

```bash
ssh -S none lab-test whoami
ssh -S none ops-admin whoami
ssh -S none ops-portable whoami
ssh -S none ops-recovery whoami
```

`-S none` 避免复用已认证的连接。测试机应无提示返回 `tester`，管理机应在完成各自的确认后返回 `operator`。若自动化工具运行在沙箱内，还需确认工具能读取配置、访问提供方并连接目标主机。

**验证 YubiKey 无人值守方案**时，在实际自动化环境中按「插入 → 拔出 → 重新插入」各运行一次 `ssh lab-test whoami`，预期依次为无提示返回 `tester`、认证失败、再次成功。若拔出后仍成功，用 `ssh -S none lab-test whoami` 复查。仅加上 `-S none` 后才失败，说明可能复用了连接。若仍成功，检查其他可用身份。

在另一台可信且 OpenSSH 支持内置 USB FIDO2 的电脑上（若同样是 macOS，也需使用 Homebrew OpenSSH 而非系统 `/usr/bin/ssh`），只插备用钥匙，在新空目录中取回句柄并核对指纹。

```bash
mkdir -m 700 ~/ssh-recovery && (
  cd ~/ssh-recovery || exit 1
  ssh-keygen -w internal -K
  for key in *.pub; do
    printf '%s\n' "$key"
    ssh-keygen -lf "$key"
  done
)
```

按 SHA256 指纹找到匹配的 `.pub` 文件，去掉 `.pub` 后缀即为下方 `-i` 使用的句柄文件。`-F none` 忽略已有配置，请替换文件名、账号和主机，必要时用 `-p` 指定端口。首次连接仍需核对主机指纹。

```bash
ssh -S none -F none -i ~/ssh-recovery/id_ed25519_sk_rk_recovery \
  -o SecurityKeyProvider=internal -o IdentitiesOnly=yes -o IdentityAgent=none \
  -o PreferredAuthentications=publickey operator@ops.example.org whoami
```

长期备用机可将句柄移入 `~/.ssh` 并配置 `ops-recovery`。临时演练后请清理本次取回的文件。**从空目录取回凭据并成功登录**，才说明失去原 Mac 后仍有可用的恢复途径。此时再逐台撤销已停用的旧公钥。

## 登录失败时怎么判断

| 现象 | 下一步 |
| --- | --- |
| `No FIDO SecurityKeyProvider specified` 或无法加载 `internal` | 当前通常调用了不含内置 USB FIDO2 的 `/usr/bin/ssh`。按第 1 步确认 `type -a ssh ssh-keygen` 首项为 Homebrew 路径、`ssh -V` 显示 `OpenSSL`，且 `printenv SSH_SK_PROVIDER` 为空；IDE 或图形化 Git 需另核对 `core.sshCommand`。 |
| `Key enrollment failed` | 结合前一条报错检查算法与驻留凭据支持、PIN 状态和同名凭据冲突。不要反复猜 PIN 或直接重置钥匙。 |
| 登记或签名时提示 PIN 未设置或验证失败 | 用 `ykman fido access change-pin` 或 Yubico Authenticator 确认已设置正确的 FIDO2 PIN，避免连续试错导致锁定或被迫重置。 |
| `Host key verification failed` | 客户端尚未确认服务器身份。检查任务账号的 `known_hosts`。首次连接按第 5 步核对，已有指纹发生变化时先查明原因。 |
| 测试任务仍弹出系统认证窗口 | 检查句柄是否选错、导出时是否设置了文件口令，以及提供方的授权策略。`BatchMode` 无法控制系统弹窗。 |
| 本地签名成功，远端报 `Permission denied (publickey)` | 服务端未接受用户身份。以测试机为例，用 `ssh -v -S none lab-test whoami` 核对提交的指纹，再查目标账号的 `authorized_keys`、权限和服务端日志。YubiKey 无人值守方案还要核对该公钥行首是否加上了 `no-touch-required`，以及服务端是否强制要求触摸。 |
| 备用钥匙能取回文件却无法登录 | 将取回的指纹与目标账号登记的公钥逐一对照。两把钥匙互相独立，登记随身钥匙不会同时授权备用钥匙。 |

回滚前先确认旧入口可用，再从服务器或 GitHub 撤下本次新增的公钥，用备份恢复客户端配置；如需移除本机新建的 Secure Enclave 身份，参照第 2 步按哈希单独删除。若钥匙遗失，应从所有授权账号撤销对应指纹的公钥，仅删除本地句柄无法撤销远端权限。

## 参考资料

- [OpenSSH 的密钥生成与驻留凭据说明](https://man.openbsd.org/ssh-keygen#FIDO_AUTHENTICATOR)
- [OpenSSH 客户端配置](https://man.openbsd.org/ssh_config) 与 [服务端公钥授权规则](https://man.openbsd.org/sshd#AUTHORIZED_KEYS_FILE_FORMAT)
- [Yubico 的 SSH 与 FIDO2 配置指南](https://developers.yubico.com/SSH/Securing_SSH_with_FIDO2.html)
