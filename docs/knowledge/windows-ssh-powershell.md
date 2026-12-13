---
title: 让 Windows SSH 登录默认使用 PowerShell 7
description: 在 Windows OpenSSH Server 上将默认 Shell 切换为 PowerShell 7，附变更前快照、配置验证与双分支回滚。
tags: [windows, ssh, powershell, terminal]
sidebar_position: 9
---

# 让 Windows SSH 登录默认使用 PowerShell 7

在 Windows OpenSSH Server 上将默认 Shell 设置为 PowerShell 7 后，直接通过 SSH 登录就能使用 PowerShell，并加载已有的个人配置文件。本文适用于已经可以通过 SSH 登录的 Windows 主机。

## 为什么 SSH 登录后没有加载个人配置文件

Windows OpenSSH 初始默认启动的是 `cmd.exe`。即使 Windows Terminal 已经默认使用 PowerShell，SSH 服务也不会继承这个选择。CMD 不会执行 PowerShell 的 `$PROFILE`，因此其中的提示符、模块和别名不会生效。

如果登录后看到 CMD 提示符，可以执行：

```cmd
echo %CMDCMDLINE%
```

输出指向 `cmd.exe` 时，应先调整 SSH 的默认 Shell。如果已经进入 PowerShell，则先检查本文的配置文件验证步骤。

## 1. 确认前提并记录原设置

在 **Windows 服务端以管理员身份打开 PowerShell**。确认 PowerShell 7 已安装，下面的路径是其实际安装位置：

```powershell
Test-Path -LiteralPath 'C:\Program Files\PowerShell\7\pwsh.exe'
```

结果应为 `True`；如果安装在其他目录，后续命令也要使用对应的完整路径。PowerShell 7 使用 `pwsh.exe`，Windows 自带的 Windows PowerShell 5.1 使用 `powershell.exe`。

读取修改前的设置，并将结果保存到自己的操作记录中：

```powershell
Get-ItemProperty -Path 'HKLM:\SOFTWARE\OpenSSH' |
    Select-Object DefaultShell
```

如果已有路径，记录其完整值；如果未设置，则记录“未设置”。不要只记住即将写入的新值，否则无法恢复原先的自定义 Shell。

> `DefaultShell` 是服务端的全局设置，会影响所有 SSH 用户的新会话，以及 `ssh 主机 '命令'` 的命令解析。已有自动化若依赖 CMD 语法，也需要验证。修改时保留当前管理会话，待新连接验证成功后再关闭。

## 2. 设置 PowerShell 7 为默认 Shell

在同一个管理员 PowerShell 中执行：

```powershell
New-ItemProperty `
    -Path 'HKLM:\SOFTWARE\OpenSSH' `
    -Name DefaultShell `
    -Value 'C:\Program Files\PowerShell\7\pwsh.exe' `
    -PropertyType String `
    -Force
```

这一步只设置 SSH 启动的程序，不会创建或修改个人配置文件。先直接建立新连接验证；通常无需重启 `sshd`，已有会话也不会切换 Shell。

## 3. 重新连接并验证个人配置文件

从客户端另开一个终端连接。将 `<WINDOWS_SSH_HOST>` 替换为自己的主机名或 SSH 别名：

```bash
ssh <WINDOWS_SSH_HOST>
```

在新的远端会话中执行：

```powershell
$PSVersionTable.PSVersion
$PROFILE
Test-Path -LiteralPath $PROFILE
```

版本应为 `7.x`。`$PROFILE` 通常指向 `C:\Users\<USER>\Documents\PowerShell\Microsoft.PowerShell_profile.ps1`；文档目录重定向时路径可能不同，以当前会话输出为准。它也不同于 Windows PowerShell 5.1 的 `Documents\WindowsPowerShell` 目录。

`Test-Path` 返回 `True` 仅说明文件存在。还应确认登录时没有初始化报错，并检查文件中配置的效果，例如提示符是否改变、模块是否已导入、别名是否可用。只检查自己实际配置的项目，不必为验证额外安装模块。

如果结果不符合预期：

- **仍然进入 CMD**：核对连接的目标主机，并读取服务端 `DefaultShell`，确认完整路径正确。
- **配置文件不存在或路径不同**：运行 `$PROFILE | Select-Object *`，确认当前用户和宿主对应的配置文件；不要把另一用户、Windows PowerShell 5.1 或编辑器专用的配置文件当成当前文件。
- **文件存在但初始化报错**：根据登录时的错误定位具体脚本或依赖。若错误明确涉及执行策略，先用 `Get-ExecutionPolicy -List` 检查有效策略及组织限制，不要直接关闭策略来掩盖问题。

## 恢复原设置

在仍可用的管理员 PowerShell 中，根据修改前的记录选择一种方式。

**原先已有 `DefaultShell`**：将 `<ORIGINAL_SHELL_PATH>` 替换为记录的原路径，再执行：

```powershell
New-ItemProperty `
    -Path 'HKLM:\SOFTWARE\OpenSSH' `
    -Name DefaultShell `
    -Value '<ORIGINAL_SHELL_PATH>' `
    -PropertyType String `
    -Force
```

**原先未设置 `DefaultShell`**：删除本次新增的值，恢复 OpenSSH 的默认 CMD：

```powershell
Remove-ItemProperty -Path 'HKLM:\SOFTWARE\OpenSSH' -Name DefaultShell
```

恢复后重新建立 SSH 会话，确认启动的是原来的 Shell。

## 参考资料

- [Microsoft Learn：配置 Windows OpenSSH 默认 Shell](https://learn.microsoft.com/en-us/windows-server/administration/openssh/openssh-server-configuration#configuring-the-default-shell-for-openssh-in-windows)
- [Microsoft Learn：PowerShell 配置文件](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.core/about/about_profiles)
