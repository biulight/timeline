---
title: 在 macOS 上用 Secure Enclave 和 YubiKey 分开管理 SSH 身份
description: 为自动化测试、日常管理、跨设备登录和应急恢复分别配置 SSH 密钥，核对签名策略并验证实际登录。
tags: [macos, ssh, yubikey, security]
sidebar_position: 8.5
---

# 在 macOS 上用 Secure Enclave 和 YubiKey 分开管理 SSH 身份

你希望 AI 工具能自己登录测试机跑任务，管理服务器时却要亲自按下 Touch ID。把这两种用途拆成两个不可导出的硬件 SSH 身份，就能分别决定**谁来确认签名**和**公钥能登录哪个账号**（这不同于 `ssh-add --apple-use-keychain`：后者只是把普通私钥的口令存进钥匙串，私钥文件仍可被复制）。

再考虑一个问题：如果这台 Mac 明天无法开机，你还能登录服务器吗？可以提前登记两把独立的 YubiKey，一把随身携带，另一把分开保管。下面以四个 SSH 别名为例，按实际需要裁剪即可：只用本机 Mac 可跳过第 3 步并删去 `ops-portable`、`ops-recovery`；不需要无人值守测试可跳过 `lab-test`；只有一把 YubiKey 可只保留 `ops-portable`。

| SSH 别名 | 签名设备 | 预期交互 | 公钥登记位置 |
| --- | --- | --- | --- |
| `lab-test` | 本机 Secure Enclave | 无人值守 | 测试机的低权限账号 |
| `ops-admin` | 本机 Secure Enclave | Touch ID | 管理账号 |
| `ops-portable` | 随身 YubiKey | FIDO2 PIN 和触摸 | 需要跨设备访问的账号 |
| `ops-recovery` | 备用 YubiKey | FIDO2 PIN 和触摸 | 需要应急恢复的账号 |

:::warning 先保留原来的登录方式
迁移期间保持一个已登录的管理会话，另开终端验证新身份。备用钥匙有自己的公钥，必须事先登记。只备份 Mac 上的文件，无法在另一台电脑上使用原机的 Secure Enclave 私钥。
:::

## 1. 检查客户端和服务端

在 Mac 的终端运行：

```bash
ssh -V
type -a ssh ssh-keygen
sc_auth list-ctk-identities
```

- **Mac 与系统工具**：Mac 需支持 Secure Enclave，使用生物识别时先启用 Touch ID。尚未创建过 CTK 身份时，`sc_auth list-ctk-identities` 可能没有输出，只要不报错即表示当前系统支持。本文按 macOS 27.0.1 的 `sc_auth` 和 OpenSSH 10.3p1 命令接口编写，可用 `man sc_auth` 和 `man ssh-keychain` 核对本机支持。
- **YubiKey 与 OpenSSH 客户端**：macOS 自带的 `/usr/bin/ssh` 和 `/usr/bin/ssh-keygen`（`ssh -V` 显示 `LibreSSL`）默认不含内置 USB FIDO2 支持，直接执行第 3 步的 YubiKey 登记或第 4 步的 `SecurityKeyProvider internal` 会报 `No FIDO SecurityKeyProvider specified`。需要配置 YubiKey 时，先安装 [Homebrew OpenSSH](https://formulae.brew.sh/formula/openssh)（`brew install openssh`），将 `$(brew --prefix openssh)/bin` 放到 `PATH` 前面，并在 Zsh 中执行 `rehash`（或新开终端）清除旧命令缓存；随后确认 `type -a ssh ssh-keygen` 首项指向 Homebrew 路径且 `ssh -V` 显示 `OpenSSL`。如果自动化工具运行在独立环境中，也请核对它实际调用的 `ssh` 路径。同时确认 `printenv SSH_SK_PROVIDER` 为空，避免全局环境变量覆盖后文按主机区分的提供方。
- **YubiKey FIDO2 PIN**：YubiKey 需支持 FIDO2 驻留凭据并已提前设置 PIN。全新钥匙可先用 `ykman fido access change-pin` 或 YubiKey Authenticator 设置 PIN。不要连续猜错 PIN：达到重试上限会锁定 FIDO2 应用，重置会清空该钥匙上的所有 FIDO2 凭据和通行密钥。
- **服务器**：目标主机需支持 SK 公钥类型（OpenSSH 8.2 及以上，现代 Linux 发行版通常默认满足，可在服务端运行 `sshd -V` 或 `ssh -V` 确认），且你有权管理目标账号的 `~/.ssh/authorized_keys`。先通过管理控制台等可信渠道取得主机指纹（例如在服务端查看 `ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub`），供首次连接核对。

## 2. 为这台 Mac 创建两个身份

已有对应身份就跳过创建。建议先拔出 YubiKey 避免混淆设备。Apple 的 `/usr/lib/ssh-keychain.dylib` 只支持导出和签名，不支持通过 `ssh-keygen -t` 直接新建密钥，因此需先用 `sc_auth` 在当前用户下持久创建密钥（`p-256-ne` 表示不可导出的 P-256 密钥）。先创建需要本人确认的管理身份：

```bash
sc_auth create-ctk-identity -l ssh-admin -k p-256-ne -t bio
```

只有确实需要无人值守时，才创建第二个身份：

```bash
sc_auth create-ctk-identity -l ssh-test -k p-256-ne -t none
```

**同一用户下的其他程序也可能调用无交互密钥签名。** 只把它的公钥交给独立测试账号，限制该账号可读写的目录和能执行的任务，不授予管理权限。SSH 别名无法限制哪个本地程序能使用密钥。

### 取回 OpenSSH 文件并核对指纹

以下操作会在新建的空目录中导出 OpenSSH 文件。`-N ""` 直接将句柄文件口令设为空（若弹出 PIN 提示直接按回车即可）——访问控制由 Secure Enclave 与 Touch ID 负责；若为句柄设置文件口令，客户端读取文件时会额外要求解锁，从而打断无人值守测试。如果 `~/.ssh/secure-enclave` 已存在（例如后续补建或重做），先检查并移走旧目录再重新导出，避免 `mkdir` 中止或新旧句柄混在一起。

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

两个身份应显示不同的 SHA256 指纹，类型为 `ECDSA-SK`。如果直接把 `*.pub` 传给 `ssh-keygen -lf`，Shell 会把它展开为多个路径，导致 `Too many arguments`，循环能让每次调用只读一个文件。

### 先在本机测试签名

以下路径按标签举例，请按上一步的实际文件名调整。签名时使用不带 `.pub` 的句柄文件，并建议使用你日常准备用来连接服务器的那个 `ssh-keygen` 路径执行测试。

```bash
printf 'admin check\n' | ssh-keygen -Y sign -n local-check \
  -w /usr/lib/ssh-keychain.dylib -f ~/.ssh/secure-enclave/id_ecdsa_sk_rk_ssh-admin

printf 'automation check\n' | ssh-keygen -Y sign -n local-check \
  -w /usr/lib/ssh-keychain.dylib -f ~/.ssh/secure-enclave/id_ecdsa_sk_rk_ssh-test
```

管理身份应请求本人确认，测试身份应直接完成。两次成功都会输出以 `-----BEGIN SSH SIGNATURE-----` 开头的签名。此时还没有连接服务器。

若交互与预期不符，暂缓登记公钥，先核对文件名和创建时的 `-t` 选项。如需删除建错的身份，先运行 `sc_auth list-ctk-identities` 找到对应公钥哈希，再执行 `sc_auth delete-ctk-identity -h <哈希>` 单独移除后重建（不要运行 `delete-all-ctk-identities`，以免误删其他用途的 CTK 身份）。

## 3. 分别登记随身钥匙和备用钥匙

这里使用 YubiKey 的 FIDO2 功能，与 [YubiKey OpenPGP](./yubikey-openpgp.md) 分开管理。请在已确认指向 Homebrew OpenSSH（具备内置 USB FIDO2 支持）的终端中执行，每次只插入一把。

运行 `ssh-keygen` 时会依次要求输入 FIDO2 PIN、触摸钥匙，随后提示输入本地文件口令（`Enter passphrase`）。**本地文件口令直接回车留空即可**，私钥留在 YubiKey 内，且 `-O verify-required` 已要求每次签名验证用户。注意**等终端提示触摸或钥匙指示灯闪烁后再轻触**，提前触碰可能误触发 Yubico OTP，在终端直接打出一串字符。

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

`resident` 让新电脑能从这把钥匙取回句柄，`verify-required` 要求签名时验证用户，`application=ssh:portable` 和 `ssh:recovery` 用于区分用途并避免与钥匙里已有的默认 `ssh:` 凭据冲突。优先使用 `ed25519-sk`（也能避开固件低于 5.7 的 YubiKey 5 上 ECDSA 侧信道问题）；仅在较旧硬件不支持 Ed25519 且服务端支持时再改用 `ecdsa-sk`。记录每把钥匙对应的指纹，方便日后单独撤销。

## 4. 让每个别名只使用预定身份

按开头的表格，将每个 `.pub` 文件的完整单行内容**追加**（例如使用 `>>`，切勿覆盖原条目）到对应账号的 `~/.ssh/authorized_keys`。示例中三把管理用公钥都登记在同一个管理账号下；如果希望服务端也强制校验 YubiKey 的用户验证标志，可在两把 YubiKey 公钥行前加上 `verify-required ` 选项（不要加在无交互的 `lab-test` 公钥上）。若测试账号是新建的，同时确认服务端目录与文件权限为 `~/.ssh`（`700`）和 `~/.ssh/authorized_keys`（`600`）。

修改本机 `~/.ssh/config` 前，先备份现有配置（若文件已存在）：

```bash
[ -f ~/.ssh/config ] && cp ~/.ssh/config ~/.ssh/config.bak
```

将下列配置放在 `~/.ssh/config` 现有的 `Host *` 之前，替换示例域名、用户名、端口等原有参数和文件路径。只给本机的两个身份指定 Apple 提供方，YubiKey 使用客户端内置的 FIDO 支持。

```text
Host lab-test
    HostName lab.example.org
    User tester
    IdentityFile ~/.ssh/secure-enclave/id_ecdsa_sk_rk_ssh-test
    SecurityKeyProvider /usr/lib/ssh-keychain.dylib
    BatchMode yes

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

这组配置有意关闭了 `IdentityAgent` 和 `ForwardAgent`，避免串用其他密钥或向远端转发本地代理；因此**每次新建 `ops-admin` 连接都会要求 Touch ID**，远端会话也不会复用本机 `ssh-agent`。

先在本地预览生效配置，不发起连接：

```bash
for host in lab-test ops-admin ops-portable ops-recovery; do
  printf '=== %s ===\n' "$host"
  ssh -G "$host" | grep -E '^(hostname|user|identityfile|securitykeyprovider|batchmode) '
done
```

逐组核对主机、账号和提供方，尤其要看是否只有一个预期的 `identityfile`。多个匹配块中的 `IdentityFile` 会累加，即使启用 `IdentitiesOnly yes` 也可能尝试其他已配置的密钥；把多余的通用密钥配置限定到需要它的主机。注意 `ssh -G` 只展开配置文本，不会验证当前 `ssh` 是否真正支持内置 USB FIDO2，实际可用性会在下一步确认。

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

`-S none` 避免复用已认证的连接。测试机应无提示返回 `tester`，管理机应在完成各自的确认后返回 `operator`。如果自动化工具运行在沙箱内，还要确认它能读取配置、访问提供方并连接目标主机。终端里的成功结果只覆盖当前终端环境。

最后在另一台可信、且 OpenSSH 具备内置 USB FIDO2 支持的电脑上（如果也是 macOS，同样需使用 Homebrew OpenSSH 而非系统自带的 `/usr/bin/ssh`），只插备用钥匙，在权限受限的新空目录中取回句柄并查看指纹：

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

取回后的公钥末尾注释会变为 `-O application` 的值（例如 `ssh:recovery`），这属于正常现象，不影响指纹和登录。找到与备用钥匙记录一致的 SHA256 指纹后，不必先写 `~/.ssh/config`，可直接用对应的句柄文件验证应急登录（将句柄文件名、账号和主机替换为实际值，核对主机指纹后再接受）：

```bash
ssh -S none -i ~/ssh-recovery/<备用钥匙句柄文件> \
  -o SecurityKeyProvider=internal -o IdentitiesOnly=yes -o IdentityAgent=none \
  operator@ops.example.org whoami
```

如果这是一台长期备用机，再把句柄移入 `~/.ssh` 并补齐 `ops-recovery` 别名；如果是在临时或借用电脑上演练，验证完成后删除 `~/ssh-recovery`。**从空目录取回凭据并成功登录**，才说明失去原 Mac 后仍有可用的恢复途径。此时再逐台撤销已停用的旧公钥。

## 登录失败时怎么判断

| 现象 | 下一步 |
| --- | --- |
| 报 `No FIDO SecurityKeyProvider specified`、`Key enrollment failed` 或无法加载 `internal` | 当前调用的是不含内置 USB FIDO2 支持的 macOS 系统 `/usr/bin/ssh` 或 `/usr/bin/ssh-keygen`。安装 Homebrew OpenSSH 并把其 `bin` 目录置于 `PATH` 前面后，在 Zsh 中执行 `rehash`（或新开终端），确认 `ssh -V` 显示 `OpenSSL` 且 `printenv SSH_SK_PROVIDER` 为空再重试。 |
| YubiKey 登记或签名提示 PIN 未设置或认证失败 | 确认已设置 FIDO2 PIN，不要连续试错以免锁定 FIDO2 应用；重置 FIDO2 会清空该钥匙上所有 FIDO2 凭据与通行密钥。 |
| 测试机报 `Host key verification failed` | 检查执行任务的账号是否已有可信主机记录。`BatchMode yes` 会关闭 SSH 的交互提示，首次连接需要本人核对。 |
| 测试任务仍弹出系统认证窗口 | 检查句柄是否选错、导出时是否设置了文件口令，以及提供方的授权策略。`BatchMode` 无法控制系统弹窗。 |
| 本地签名成功，远端报 `Permission denied (publickey)` | 用 `ssh -v -S none ops-admin whoami` 核对实际提交的指纹，再查目标账号的 `authorized_keys`、目录权限和服务端日志。服务端还会检查 SK 类型、用户在场和验证要求。 |
| 备用钥匙能取回文件却无法登录 | 将取回的指纹与目标账号登记的公钥逐一对照。两把钥匙互相独立，登记随身钥匙不会同时授权备用钥匙。 |

需要回滚时，先用保留的会话确认旧入口仍然可用，再撤下本次新增的 `authorized_keys` 公钥条目并用之前的备份（如 `~/.ssh/config.bak`）恢复客户端配置；如需同时移除本机创建的 Secure Enclave 身份，先用 `sc_auth list-ctk-identities` 查出对应哈希，再用 `sc_auth delete-ctk-identity -h <哈希>` 逐个删除。若钥匙遗失，应从所有授权账号撤销对应指纹的公钥，仅删除本地句柄无法撤销远端权限。

## 参考资料

- [OpenSSH 的密钥生成与驻留凭据说明](https://man.openbsd.org/ssh-keygen#FIDO_AUTHENTICATOR)
- [OpenSSH 客户端配置](https://man.openbsd.org/ssh_config) 与 [服务端公钥授权规则](https://man.openbsd.org/sshd#AUTHORIZED_KEYS_FILE_FORMAT)
- [Yubico 的 SSH 与 FIDO2 配置指南](https://developers.yubico.com/SSH/Securing_SSH_with_FIDO2.html)
