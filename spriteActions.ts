
namespace Debug {
    export const isShowingMoveStatus: boolean = false;
}

namespace SpriteActions {

    const events = new EventLoaders<EventLoader>();

    export class MovementTask {
        targetX: number;
        targetY: number;
        threshold: number;
        moveSpeed: number;
        sprite: Sprite;
        suppressed: boolean;
        onArrival: () => void;
        eventTarget: EventLoader;

        constructor(targetX: number, targetY: number, threshold: number, 
            moveSpeed: number, sprite: Sprite) {
            this.sprite = sprite;
            this.targetX = targetX;
            this.targetY = targetY;
            this.threshold = threshold;
            this.moveSpeed = moveSpeed;
            this.eventTarget = new EventLoader(() => this.execute(), true);
			this.suppressed = false;
			this.onArrival = () => {};
            events.push(this.eventTarget);
        }

        execute() {
        	if (this.suppressed) {
        		// Temporary pause.
        		return;
        	}
            if (distance(this.sprite.x, this.sprite.y, this.targetX, this.targetY) < this.threshold) {
                this.eventTarget.enabled = false;
                this.sprite.setVelocity(0, 0);
                this.onArrival();
                if (Debug.isShowingMoveStatus) {
                    this.sprite.sayText(`Arrived at ${this.targetX},${this.targetY}`);
                }
            } else {
                this.sprite.setVelocity(sgn(this.targetX - this.sprite.x) * this.moveSpeed, 
                    sgn(this.targetY - this.sprite.y) * this.moveSpeed);
                if (Debug.isShowingMoveStatus) {
                    this.sprite.sayText(`Moving to ${this.targetX},${this.targetY}`);
                }
            }

        }

    }

    // 与 commons.ts / CombinedTiles 的 TileScale.Sixteen 一致；用 8 或 32 的地图改这里
    const DX = [1, -1, 0, 0, 1, 1, -1, -1];
    const DY = [0, 0, 1, -1, 1, -1, 1, -1];
    const OPPOSITE = [1, 0, 3, 2, 7, 6, 5, 4];

    type Point = { x: number, y: number };

    const FRAME_HZ = 30;          // Arcade 约 30fps，用于「每帧位移」换算
    const CLEAR_STEP_DIV = 8;     // 视线采样步长 = tileSize / 8（16px 格 → 2px）

    export class WallAvoidingMovementTask extends MovementTask {
        walls: Buffer;
        mapW: number;
        mapH: number;
        tileSize: number;
        halfW: number;            // 精灵碰撞盒半宽/半高（px），不再按「点」判定
        halfH: number;
        smooth: boolean;
        waypoints: Point[];
        cursor: number;
        ready: boolean;
        endExact: boolean;
        onBlocked: () => void;

        // 卡死检测
        lastX: number;
        lastY: number;
        stuckFrames: number;
        rebuildCount: number;

        constructor(targetX: number, targetY: number, threshold: number,
                    moveSpeed: number, sprite: Sprite,
                    tileSize: number = 16, smooth: boolean = true,
                    bodyWidth: number = 0, bodyHeight: number = 0) {
            super(targetX, targetY, threshold, moveSpeed, sprite);
            this.tileSize = tileSize;
            this.smooth = smooth;
            // 若目标平台不暴露 sprite.width / height，可显式传 bodyWidth / bodyHeight
            this.halfW = (bodyWidth > 0 ? bodyWidth : sprite.width) / 2;
            this.halfH = (bodyHeight > 0 ? bodyHeight : sprite.height) / 2;
            if (this.halfW <= 0) this.halfW = tileSize / 2;
            if (this.halfH <= 0) this.halfH = tileSize / 2;

            this.waypoints = [];
            this.cursor = 0;
            this.ready = false;
            this.endExact = true;
            this.mapW = 0;
            this.mapH = 0;
            this.walls = Buffer.create(1);
            this.onBlocked = () => {};

            this.lastX = sprite.x;
            this.lastY = sprite.y;
            this.stuckFrames = 0;
            this.rebuildCount = 0;

            this.buildIfPossible();
        }

        // ---- 墙快照（实例级；按你的假设，对象创建后墙不变，故只拍一次）----

        buildIfPossible() {
            const tm = game.currentScene().tileMap;
            if (!tm) return;
            const w = tm.areaWidth(), h = tm.areaHeight();
            if (w <= 0 || h <= 0) return;

            this.mapW = w;
            this.mapH = h;
            const walls = Buffer.create(w * h);
            for (let r = 0; r < h; r++) {
                for (let c = 0; c < w; c++) {
                    if (tiles.tileAtLocationIsWall(tiles.getTileLocation(c, r))) {
                        walls.setUint8(r * w + c, 1);
                    }
                }
            }
            this.walls = walls;
            this.waypoints = this.findPath();   // 以 sprite 当前位置为起点，天然重锚
            this.cursor = 0;
            this.ready = true;
        }

        // 墙在 init() 之后发生变化、或想强制重规划时显式调用
        rebuild() {
            this.ready = false;
            this.cursor = 0;
            this.waypoints = [];
            this.buildIfPossible();
        }

        // 格级判定：地图外一律当墙
        isWallAtTile(c: number, r: number): boolean {
            if (c < 0 || r < 0 || c >= this.mapW || r >= this.mapH) return true;
            return this.walls.getUint8(r * this.mapW + c) === 1;
        }

        // 体积判定：以 (px,py) 为精灵中心时，AABB 覆盖的所有格是否全可走
        // 这才是和 Arcade 碰撞系统一致的判据
        blockedAt(px: number, py: number): boolean {
            const ts = this.tileSize, e = 0.001;
            const c0 = Math.floor((px - this.halfW) / ts), c1 = Math.floor((px + this.halfW - e) / ts);
            const r0 = Math.floor((py - this.halfH) / ts), r1 = Math.floor((py + this.halfH - e) / ts);
            for (let r = r0; r <= r1; r++) {
                for (let c = c0; c <= c1; c++) {
                    if (this.isWallAtTile(c, r)) return true;
                }
            }
            return false;
        }

        nearestOpen(c: number, r: number): number {
            for (let rad = 1; rad <= 4; rad++) {
                for (let dr = -rad; dr <= rad; dr++) {
                    for (let dc = -rad; dc <= rad; dc++) {
                        if (Math.max(Math.abs(dr), Math.abs(dc)) !== rad) continue;
                        const nc = c + dc, nr = r + dr;
                        if (!this.isWallAtTile(nc, nr)) return nr * this.mapW + nc;
                    }
                }
            }
            return -1;
        }

        // ---- 8 邻 BFS ----

        findPath(): Point[] {
            const w = this.mapW, h = this.mapH, ts = this.tileSize;
            const clamp = (v: number, hi: number) => Math.max(0, Math.min(hi - 1, Math.floor(v)));
            const sx = clamp(this.sprite.x / ts, w), sy = clamp(this.sprite.y / ts, h);
            const gx = clamp(this.targetX / ts, w), gy = clamp(this.targetY / ts, h);

            let goalIdx = gy * w + gx;
            this.endExact = true;
            if (this.isWallAtTile(gx, gy)) {
                const alt = this.nearestOpen(gx, gy);
                if (alt < 0) return [];
                goalIdx = alt;
                this.endExact = false;
            }
            // 目标点本身贴墙（精灵放上去会擦墙）时也吸附到格中心
            if (this.endExact && this.blockedAt(this.targetX, this.targetY)) {
                this.endExact = false;
            }

            const goalC = goalIdx % w, goalR = Math.floor(goalIdx / w);
            const startIdx = sy * w + sx;
            if (startIdx === goalIdx) {
                return this.endExact
                    ? [{ x: this.targetX, y: this.targetY }]
                    : [{ x: goalC * ts + ts / 2, y: goalR * ts + ts / 2 }];
            }

            const visited = Buffer.create(w * h);
            const prevDir = Buffer.create(w * h);
            for (let i = 0; i < w * h; i++) prevDir.setUint8(i, 255);

            const queue: number[] = [startIdx];
            let head = 0;
            visited.setUint8(startIdx, 1);
            let found = false;

            while (head < queue.length) {
                const cur = queue[head++];
                if (cur === goalIdx) { found = true; break; }
                const cx = cur % w, cy = Math.floor(cur / w);
                for (let d = 0; d < 8; d++) {
                    const nx = cx + DX[d], ny = cy + DY[d];
                    if (this.isWallAtTile(nx, ny)) continue;
                    if (DX[d] !== 0 && DY[d] !== 0) {
                        // 禁切角：两个正交邻格必须可走
                        if (this.isWallAtTile(nx, cy) || this.isWallAtTile(cx, ny)) continue;
                        // 且精灵在对角中点处不能蹭到墙（体积判据）
                        const mx = (cx + nx + 1) * ts / 2, my = (cy + ny + 1) * ts / 2;
                        if (this.blockedAt(mx, my)) continue;
                    }
                    const ni = ny * w + nx;
                    if (visited.getUint8(ni)) continue;
                    visited.setUint8(ni, 1);
                    prevDir.setUint8(ni, OPPOSITE[d]);
                    queue.push(ni);
                }
            }
            if (!found) return [];

            const tilesPath: number[] = [];
            let cur = goalIdx;
            while (cur !== startIdx && tilesPath.length <= w * h) {
                tilesPath.push(cur);
                const d = prevDir.getUint8(cur);
                if (d === 255) return [];
                cur = cur + DX[d] + DY[d] * w;
            }
            if (cur !== startIdx) return [];

            const pts: Point[] = [];
            for (let i = tilesPath.length - 1; i >= 0; i--) {
                const idx = tilesPath[i];
                pts.push({
                    x: (idx % w) * ts + ts / 2,
                    y: Math.floor(idx / w) * ts + ts / 2
                });
            }
            if (pts.length) {
                pts[pts.length - 1] = this.endExact
                    ? { x: this.targetX, y: this.targetY }
                    : { x: goalC * ts + ts / 2, y: goalR * ts + ts / 2 };
            }
            if (!this.smooth) return pts;

            const all: Point[] = [{ x: this.sprite.x, y: this.sprite.y }];
            for (let i = 0; i < pts.length; i++) all.push(pts[i]);
            const out: Point[] = [];
            let i = 0;
            while (i < all.length - 1) {
                let j = all.length - 1;
                while (j > i + 1 && !this.clearLine(all[i], all[j])) j--;
                out.push(all[j]);
                i = j;
            }
            return out;
        }

        // 密集采样 + 体积判定；跳过起点自身（允许精灵从已贴墙的状态脱出）
        // 步长 <= ts/8 时 AABB 覆盖格集合连续变化，切角穿墙会被自动挡下
        clearLine(a: Point, b: Point): boolean {
            const d = distance(a.x, a.y, b.x, b.y);
            const steps = Math.max(1, Math.ceil(d / (this.tileSize / CLEAR_STEP_DIV)));
            for (let s = 1; s <= steps; s++) {
                const t = s / steps;
                if (this.blockedAt(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t)) return false;
            }
            return true;
        }

        // ---- 每帧执行（由父类构造函数注册的 EventLoader 动态分派）----

        execute() {
            if (this.suppressed) {
                this.sprite.setVelocity(0, 0);
                this.stuckFrames = 0;
                this.lastX = this.sprite.x;
                this.lastY = this.sprite.y;
                return;
            }

            // 卡死检测：发了速度却几乎没动 → 物理层被墙挡住
            const moved = distance(this.sprite.x, this.sprite.y, this.lastX, this.lastY);
            this.lastX = this.sprite.x;
            this.lastY = this.sprite.y;
            if (moved < this.moveSpeed / (FRAME_HZ * 4)) this.stuckFrames++;
            else this.stuckFrames = 0;

            if (this.stuckFrames > 12) {          // 约 0.4s
                this.stuckFrames = 0;
                this.rebuildCount++;
                if (this.rebuildCount > 3) {
                    this.finish(false);           // 多次重锚仍不动，明确报阻塞
                    return;
                }
                this.rebuild();                   // 以当前真实位置重规划，顺带重读墙布局
                if (!this.ready) return;
            }

            if (!this.ready) {
                this.buildIfPossible();
                if (!this.ready) return;
            }
            if (this.waypoints.length === 0) {
                this.finish(false);
                return;
            }

            const eps = Math.max(this.threshold, this.moveSpeed / FRAME_HZ);
            while (this.cursor < this.waypoints.length &&
                   distance(this.sprite.x, this.sprite.y,
                            this.waypoints[this.cursor].x, this.waypoints[this.cursor].y) < eps) {
                this.cursor++;
            }
            if (this.cursor >= this.waypoints.length) {
                this.finish(true);
                return;
            }

            const wp = this.waypoints[this.cursor];
            const dx = wp.x - this.sprite.x, dy = wp.y - this.sprite.y;
            const d = distance(this.sprite.x, this.sprite.y, wp.x, wp.y);
            // 归一化方向：真实轨迹与 clearLine 校验过的线段完全一致，不再走 8 向折线
            // 同时按剩余距离限速，单帧不越过 waypoint，消除在拐点附近来回横跳
            const step = Math.min(this.moveSpeed, d * FRAME_HZ);
            this.sprite.setVelocity(d > 0 ? dx / d * step : 0,
                                    d > 0 ? dy / d * step : 0);
            this.rebuildCount = 0;               // 能正常推进就清零失败计数
            if (Debug.isShowingMoveStatus) {
                this.sprite.sayText(`Waypoint ${this.cursor + 1}/${this.waypoints.length}`);
            }
        }

        finish(arrived: boolean) {
            this.sprite.setVelocity(0, 0);
            this.eventTarget.enabled = false;    // 沿用完成协议，交给 init() 的 splice 摘除
            if (arrived) {
                if (Debug.isShowingMoveStatus) {
                    this.sprite.sayText(`Arrived at ${this.targetX},${this.targetY}`);
                }
                this.onArrival();
            } else {
                if (Debug.isShowingMoveStatus) this.sprite.sayText("Blocked by walls");
                this.onBlocked();
            }
        }
    }


    export function init() {
        game.onUpdate(() => {
            const curEvent = events.eventStack[events.eventStack.length - 1];
            for (let i = curEvent.length - 1; i >= 0; i--) {
                curEvent[i].run();
                if (!curEvent[i].enabled) {
                    curEvent.splice(i, 1);
                }
            }
        });
        game.addScenePushHandler(() => {
            events.pushEvents();
        });
        game.addScenePopHandler(() => {
            events.popEvents();
        });
    }

}
