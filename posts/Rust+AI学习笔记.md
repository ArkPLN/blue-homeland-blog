---
id: 406893744
title: 'Rust+AI学习笔记'
date: '2026-11-30 15:36:52'
categories:
  - 'rust'
tags:
  - 'rust'
  - 'ai'
  - 'coding'
  - 'backend'
  - 'cs'

description: '使用AI辅助学习Rust的笔记，探索编程原神的魅力'
---

# Rust+AI学习笔记

## 变量

在Rust中，需要手动设置变量的可变性。

### 变量绑定
将一个对象绑定给一个变量的过程，叫做变量绑定。
在Rust中，最核心的原则是**所有权**。

``` rust
let a = "hellow world"
```
### 变量可变性

**默认情况下，Rust的变量是不可变。尝试修改不可变的变量会导致报错。**

对于可能发生改变的变量，需要在变量名称前加一个号关键词`mut`，向编译器声明该变量可能发生改变。
