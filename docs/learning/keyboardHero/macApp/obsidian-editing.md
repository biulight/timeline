---
title: "Obsidian-03- 内容编辑"
sidebar_position: 3
---

# 在 Obsidian 中练习内容编辑

先[启用 Vim 模式](./obsidian-vim-mode.md)，再在可丢弃的笔记副本中练习，避免覆盖重要内容。

## 操作

在编辑视图中准备下面两行：

```text
今天学习 Vim
明天继续练习
```

1. 按 `Esc` 回到 Normal 模式，用 `j`、`k` 在两行之间移动。
2. 在第一行按 `A`，输入句号，再按 `Esc`。
3. 按 `u` 撤销刚才的修改，确认句号消失。
4. 在一行中按 `i` 进入 Insert 模式，为文字添加内容，再按 `Esc`。

完成标志是：能够主动切换输入与移动，修改后能撤销。若操作与预期不符，先检查编辑区焦点、当前模式和快捷键冲突。

## 继续学习

Markdown 标题、列表和链接仍按 Obsidian 的格式语法编写；Vim 只改变编辑操作方式。更多组合动作见 [Vim 基础教程](../vim/index.md)，文件操作见[文件常用命令](./obsidian-command-palette.md)。
