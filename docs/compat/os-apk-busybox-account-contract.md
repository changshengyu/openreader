# BusyBox 升级后的镜像账户校验

`reader-dev@fa22f271` 的根目录 Dockerfile 使用 `hectorqin/reader` 启动 Java。OpenReader 使用 Go 和 Alpine，容器内的系统账户由固定的 Alpine 软件包管理。这里的账户属于镜像构建，与挂载卷里的 OpenReader 用户无关。

## 复现

`499e860` 在 amd64 和 arm64 上将 BusyBox 升级为 `1.37.0-r31`。逐层核对两份镜像，基础层里没有 `klogd`，升级层的 BusyBox `post-upgrade` 脚本调用 `addgroup` 和 `adduser`，创建了 UID 100、GID 101、主目录 `/dev/null`、shell `/sbin/nologin` 的系统账户。`etc/shadow` 中的密码被锁定，其最后修改日取自构建当天。两架构的包数据库和镜像实际文件比对均只发现 `etc/group`、`etc/passwd`、`etc/shadow` 三项差异。之前的测试从 APK 数据库推导文件校验值，漏掉了安装脚本写入的账户。正式发布在比对第一个文件时退出。[失败的发布记录](https://github.com/changshengyu/openreader/actions/runs/47068512217)

## 验收条件

- 保留 Alpine 创建的锁定账户、UID、GID、主目录、shell 和密码策略。仅将 `klogd` 的密码最后修改日固定为签名 BusyBox 包的构建日 2026-12-01（Unix 日 20788），使两个架构在不同日期构建后可使用同一组精确校验值。
- 从固定 Alpine 基础镜像的实际文件和新增账户记录独立推导结果。校验三个文件的完整内容和对应的 APK 文件身份，拒绝任一平台的额外组成员、账户字段变化或解锁。镜像内 `etc/shadow` 保持 `0:42`、`0640`。
- 两个实际构建的镜像都须通过现有运行库校验。正式发布还须通过应用、卷升级、备份恢复与 OCI 平台检查。[项目安全审查范围](../security-review-checklist.md)

## 本地验证

旧版用新夹具复现了正式发布的 `etc/group` 错误。修正后从两份完整镜像逐层读取三个账户文件，与基础层加预期记录逐字节比对，确认 `etc/group`、`etc/passwd` 为 `0:0`、`0644`，`etc/shadow` 为 `0:42`、`0640`。真实 Alpine 公告检查核对了每个平台的 16 个包、amd64 上的 110 个文件、arm64 上的 109 个文件及 77 项版本比较。结果为 `pass-with-unknown-origins`，现有 5 个缺少公告记录的来源继续按仓库基线单列。

Go 全量、前端 1118 项测试、生产构建和 144 项发布公告测试通过。ARM64 镜像使用独立的临时卷通过了显式密钥的新卷备份恢复与重启，以及默认密钥的历史卷升级、四种图书格式、相对缓存和用户隔离检查。
