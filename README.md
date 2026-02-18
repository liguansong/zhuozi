# zhuozi（锄大地线下记牌）

一个本地离线的“一体化”记牌/结算应用：前端大屏 + 后端 API + MySQL 数据库，使用 Docker 一键部署。

## 你将获得什么

- **首页**：展示所有开局（名称、时间）
- **开局**：默认用当前年月日命名，可输入 4 位参局人姓名
- **当局大屏**：
  - 4 位玩家姓名 + 当前累计记牌张数（支持横屏/竖屏）
  - **每张金额**可编辑，金额实时计算
  - **金额明细**：展示“谁转给谁多少钱”，用贪心算法尽量减少转账次数
  - **归一化**：按最小牌数做归一化显示，支持取消
- **回合**：
  - 添加回合：输入每位玩家“被记牌数量”（赢家可留空/填 0）
  - 倍数模式：可编辑阈值（默认 2 倍=8 张，3 倍=10 张，4 倍=13 张）
  - 回合列表：倒序；可查看、编辑、删除；若触发倍数会显示 tag
- **自动刷新**：当局页面每 5 秒拉取接口刷新分数
- **数据落库**：开局信息、玩家信息、回合记牌、倍数规则等都存 MySQL

---

## 安装 Docker（macOS）

1. 安装 Docker Desktop（官方）：`https://www.docker.com/products/docker-desktop/`
2. 安装完成后打开 Docker Desktop，确保右上角显示 Docker 正常运行。

> 说明：本项目的 **MySQL 不需要你单独安装**，会用 Docker 容器拉起。

---

## 一键启动（推荐）

在项目根目录执行：

```bash
docker compose up -d --build
```

启动完成后访问：

- 应用：`http://localhost:8080`

停止：

```bash
docker compose down
```

如果你要清空数据库（会删除所有数据）：

```bash
docker compose down -v
```

---

## 环境变量（可选）

你可以在根目录新建 `.env`（可参考 `.env.example`）来自定义端口/数据库账号。

---

## 开发模式（可选）

### 方案 A：使用 Docker（推荐）

需要本机 Node.js（建议 20+）和 Docker：

```bash
# 1. 安装依赖
npm install

# 2. 启动 MySQL 数据库
docker compose up -d db

# 3. 运行开发服务器
npm run dev
```

- Web 前端：`http://localhost:5173`
- API/静态资源（开发）：`http://localhost:8080`

> 注意：Prisma Client 会在启动时自动生成。

### 方案 B：不使用 Docker（本地 MySQL）

如果你已经安装了 MySQL（8.0+），可以直接运行：

```bash
# 1. 安装依赖
npm install

# 2. 创建数据库
mysql -u root -p -e "CREATE DATABASE IF NOT EXISTS zhuozi CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"

# 3. 配置数据库连接（创建 .env 文件）
cat > .env << EOF
DATABASE_URL="mysql://root:你的密码@localhost:3306/zhuozi"
PORT=8080
EOF

# 4. 生成 Prisma Client 并运行数据库迁移
npm -w server run prisma:generate
npm -w server run prisma:migrate

# 5. 运行开发服务器
npm run dev
```

- Web 前端：`http://localhost:5173`
- API：`http://localhost:8080`

