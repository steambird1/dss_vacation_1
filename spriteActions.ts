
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

    export class WallAvoidingMovementTask extends MovementTask {
        walls: Buffer;            // 0 可走 / 1 墙，创建时快照
        mapW: number;
        mapH: number;
        tileSize: number;
        smooth: boolean;
        waypoints: Point[];
        cursor: number;
        ready: boolean;
        endExact: boolean;        // 目标格是墙时会被吸附，末点不再用精确坐标
        onBlocked: () => void;    // 被墙围死 / 无路可走

        constructor(targetX: number, targetY: number, threshold: number,
                    moveSpeed: number, sprite: Sprite,
                    tileSize: number = 16, smooth: boolean = true) {
            super(targetX, targetY, threshold, moveSpeed, sprite);
            this.tileSize = tileSize;
            this.smooth = smooth;
            this.waypoints = [];
            this.cursor = 0;
            this.ready = false;
            this.endExact = true;
            this.mapW = 0;
            this.mapH = 0;
            this.walls = Buffer.create(1);
            this.onBlocked = () => {};
            this.buildIfPossible();
        }

        // ---- 快照与寻路 ----

        buildIfPossible() {
            const tm = game.currentScene().tileMap;
            if (!tm) return;                       // 首帧再试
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
            this.waypoints = this.findPath();
            this.cursor = 0;
            this.ready = true;                    // 空数组 = 明确判定「无路」，不再重试
        }

        // 按当前假设不需要调用；若以后墙会动态变，改完墙后显式调一次
        rebuild() {
            this.ready = false;
            this.cursor = 0;
            this.waypoints = [];
            this.buildIfPossible();
        }

        isWallAtTile(c: number, r: number): boolean {
            if (c < 0 || r < 0 || c >= this.mapW || r >= this.mapH) return true;
            return this.walls.getUint8(r * this.mapW + c) === 1;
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

        // 8 邻 BFS；只允许正交，对角额外检查两个相邻正交格，禁止贴角穿墙
        findPath(): Point[] {
            const w = this.mapW, h = this.mapH, ts = this.tileSize;
            const clamp = (v: number, hi: number) => Math.max(0, Math.min(hi - 1, Math.floor(v)));
            const sx = clamp(this.sprite.x / ts, w), sy = clamp(this.sprite.y / ts, h);
            const gx = clamp(this.targetX / ts, w), gy = clamp(this.targetY / ts, h);

            let goalIdx = gy * w + gx;
            this.endExact = true;
            if (this.isWallAtTile(gx, gy)) {
                const alt = this.nearestOpen(gx, gy);
                if (alt < 0) return [];           // 目标整块被围死
                goalIdx = alt;
                this.endExact = false;           // 末点用吸附格中心，不强行冲进墙里
            }
            const startIdx = sy * w + sx;
            if (startIdx === goalIdx) {
                return this.endExact
                    ? [{ x: this.targetX, y: this.targetY }]
                    : [{ x: (goalIdx % w) * ts + ts / 2, y: Math.floor(goalIdx / w) * ts + ts / 2 }];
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
                        if (this.isWallAtTile(nx, cy) || this.isWallAtTile(cx, ny)) continue;
                    }
                    const ni = ny * w + nx;
                    if (visited.getUint8(ni)) continue;
                    visited.setUint8(ni, 1);
                    prevDir.setUint8(ni, OPPOSITE[d]);   // 存「从 ni 走回父节点」的方向
                    queue.push(ni);
                }
            }
            if (!found) return [];

            // 反推：tilesPath = [goal, ..., 第一步]
            const tilesPath: number[] = [];
            let cur = goalIdx;
            while (cur !== startIdx) {
                tilesPath.push(cur);
                const d = prevDir.getUint8(cur);
                if (d === 255) return [];
                cur = cur + DX[d] + DY[d] * w;
            }

            const pts: Point[] = [];
            for (let i = tilesPath.length - 1; i >= 0; i--) {
                const idx = tilesPath[i];
                pts.push({
                    x: (idx % w) * ts + ts / 2,
                    y: Math.floor(idx / w) * ts + ts / 2
                });
            }
            if (this.endExact && pts.length) {
                pts[pts.length - 1] = { x: this.targetX, y: this.targetY };
            }
            if (!this.smooth) return pts;

            // 视线平滑：把能直连的中间点全删掉，斜线段自动变成一条长直线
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

        // 沿线段按 1/4 格采样；跨对角时补检两个正交格，避免从墙角缝里钻过去
        clearLine(a: Point, b: Point): boolean {
            const d = distance(a.x, a.y, b.x, b.y);
            const steps = Math.max(1, Math.ceil(d / (this.tileSize / 4)));
            let lastC = -1, lastR = -1;
            for (let s = 0; s <= steps; s++) {
                const t = s / steps;
                const px = a.x + (b.x - a.x) * t, py = a.y + (b.y - a.y) * t;
                const c = Math.floor(px / this.tileSize), r = Math.floor(py / this.tileSize);
                if (this.isWallAtTile(c, r)) return false;
                if (lastC >= 0 && c !== lastC && r !== lastR) {
                    if (this.isWallAtTile(c, lastR) || this.isWallAtTile(lastC, r)) return false;
                }
                lastC = c; lastR = r;
            }
            return true;
        }

        // ---- 每帧执行：被父类构造函数注册的 EventLoader 动态调到这里 ----

        execute() {
            if (this.suppressed) {
                this.sprite.setVelocity(0, 0);   // 父类只 return，旧速度会残留，这里补掉
                return;
            }
            if (!this.ready) {
                this.buildIfPossible();
                if (!this.ready) return;         // tilemap 尚未挂载，等下一帧
            }
            if (this.waypoints.length === 0) {
                this.sprite.setVelocity(0, 0);
                this.eventTarget.enabled = false;   // 让 init() 的循环 splice 掉
                if (Debug.isShowingMoveStatus) this.sprite.sayText("No path to target");
                this.onBlocked();
                return;
            }

            // 约两帧位移的容差，兼作过冲缓冲；用 while 一次跳过多个已抵达的短点
            const eps = Math.max(this.threshold, this.moveSpeed / 30);
            while (this.cursor < this.waypoints.length &&
                   distance(this.sprite.x, this.sprite.y,
                            this.waypoints[this.cursor].x, this.waypoints[this.cursor].y) < eps) {
                this.cursor++;
            }
            if (this.cursor >= this.waypoints.length) {
                this.sprite.setVelocity(0, 0);
                this.eventTarget.enabled = false;
                if (Debug.isShowingMoveStatus) {
                    this.sprite.sayText(`Arrived at ${this.targetX},${this.targetY}`);
                }
                this.onArrival();
                return;
            }

            const wp = this.waypoints[this.cursor];
            const dx = wp.x - this.sprite.x, dy = wp.y - this.sprite.y;
            // 接近时锁掉已对齐的轴，避免 ±speed 在 waypoint 附近来回横跳
            let vx = Math.abs(dx) < eps ? 0 : sgn(dx) * this.moveSpeed;
            let vy = Math.abs(dy) < eps ? 0 : sgn(dy) * this.moveSpeed;
            if (vx === 0 && vy === 0) {          // 两轴都略小于 eps 但合距离仍 >= eps
                vx = sgn(dx) * this.moveSpeed;
                vy = sgn(dy) * this.moveSpeed;
            }
            this.sprite.setVelocity(vx, vy);
            if (Debug.isShowingMoveStatus) {
                this.sprite.sayText(`Waypoint ${this.cursor + 1}/${this.waypoints.length}`);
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
