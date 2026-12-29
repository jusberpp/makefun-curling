# 冰壶大师 Curling Master

原创冰壶游戏，make.fun 参赛作品（奖池 $100，截止 2027-01-05）。

## 直接玩

用浏览器打开 `game/index.html` 即可。单文件、纯静态、离线运行、无网络请求、无构建步骤。桌面与移动端均可操作。

## 参赛交付

```bash
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Node 22+，仅使用标准库。`main.ts` 把 `game/` 与 `screenshots/` 复制到输出目录（评审环境为 `/output`），并用 `vendor/makefun-game.ts`（kit 原样副本）的 `buildDossier` 写出 `dossier.json`。同一输入两次运行产物逐字节一致。

## 玩法

- 12 关闯关（星级、解锁进度）+ 8 局完整比赛对阵 AI（三档难度），平局加赛一局。
- 每局双方各投 4 壶，后手方最后投；得分方下一局转先手，空局后手不变。
- 冰道上拖动/鼠标移动调路线；按住冰道蓄力（力量 18–100 来回变化），松手按当前力度投掷；底部按钮或 Q/E/X/C、滚轮调左旋/直行/右旋；壶滑行时按住冰道扫冰，减小摩擦与弧线。
- 计分（简化官方规则）：局末离营心最近的一方得分，得分等于其营区内所有比对方最近壶更靠近营心的壶数；未过前掷线（HOG）、过后线或出界的壶作废。

## 物理与表现

- 真实物理模拟：240Hz 子步进、速度相关冰面摩擦、旋转弧线（速度越慢弯曲越明显）、冲量碰撞（切向摩擦 + 角动量传递）、扫冰减阻减弧。
- AI 会占位、守卫与击打，难度越高误差越小。
- 滑雪大冒险式手绘扁平卡通视觉（原创绘制）：雪山、木屋、松林、透视冰道、侧视冰壶与扫冰小人。
- 背景音乐为尤克里里原声（来源 BGMOTION，免费商用署名，说明页内已标注），以 base64 内嵌于单文件；音效由 WebAudio 合成。无任何网络请求。

## 文件

| 文件 | 说明 |
|---|---|
| `game/index.html` | 单文件完整游戏（HTML/CSS/JS 内联，≤1 MiB） |
| `main.ts` | 交付程序：复制 `game/`、`screenshots/` 并生成 `dossier.json` |
| `vendor/makefun-game.ts` | kit 提供的 dossier 库，原样未改 |
| `screenshots/` | 3–4 张游戏真实渲染截图，首张为封面 |
| `entry.md` | 参赛说明 |
| `LICENSE` | MIT |

## License

MIT

![badge](https://make.fun/badge/best-curling-game-20261228-2125.svg)
![rank](https://make.fun/badge/best-curling-game-20261228-2125/jusberpp/makefun-curling/rank.svg)
![reward](https://make.fun/badge/best-curling-game-20261228-2125/jusberpp/makefun-curling/reward.svg)

[Make the best curling game](https://make.fun/bounty/best-curling-game-20261228-2125)
