namespace Firework {

    /**
     * 烟花爆发工厂
     * 直接继承 ParticleFactory，手动设置 vx/vy 以保证 360° 均匀飞散
     */
    export class BurstFactory extends particles.ParticleFactory {
        constructor(anchor: particles.ParticleAnchor) {
            super();
        }

        createParticle(anchor: particles.ParticleAnchor): particles.Particle {
            const p = super.createParticle(anchor);
            const mul = (a: Fx8, b: Fx8) => Fx.mul(a, b);
            // ★ 关键：随机方向 + 随机速度，手动写入 vx / vy
            //   注意 Fx.cos / Fx.sin 接受的是角度（degree），不是弧度
            const angle = randint(0, 359);
            const speed = randint(30, 50);
            p.vx = mul(Fx8(speed), Fx8Math.cos(angle));
            p.vy = mul(Fx8(speed), Fx8Math.sin(angle));

            // 随机鲜艳颜色
            p.color = randint(2, 14);

            // 每个粒子寿命略有差异 → 层次感
            p.lifespan = randint(400, 900);

            return p;
        }

        drawParticle(p: particles.Particle, x: Fx8, y: Fx8) {
            // 单像素绘制，保持锐利火花感
            screen.setPixel(Fx.toInt(x), Fx.toInt(y), p.color);
        }
    }

    /**
     * 烟花 ParticleEffect
     * 参数：每秒粒子数、默认寿命(ms)、sourceFactory
     */
    export const effect = new effects.ParticleEffect(
        280,   // 每秒 280 个粒子 → 800ms 内约 220 个粒子
        900,   // 默认寿命 900ms
        function (
            anchor: particles.ParticleAnchor,
            particlesPerSecond: number
        ): particles.ParticleSource {
            const factory = new BurstFactory(anchor);
            const src = new particles.ParticleSource(anchor, particlesPerSecond, factory);

            // 轻微重力，模拟火花下坠
            src.setAcceleration(0, 120);

            return src;
        }
    );

    /**
     * 便捷方法：在指定坐标放一朵烟花
     */
    export function launch(x: number, y: number, duration = 800) {
        const spark = sprites.create(img`1`);
        spark.setPosition(x, y);
        spark.startEffect(effect, duration);

        // 使用你自己实现的 Equivalent.setTimeout 清理精灵
        Equivalent.setTimeout(() => {
            spark.destroy();
        }, duration + 200);
    }

    export class BackgroundBurstFactory extends BurstFactory {
        burstInterval: number; burstDuration: number;
        centerX: number; centerY: number; nextBurst: number; burstEnd: number;

        constructor(anchor: particles.ParticleAnchor, burstInterval: number = 700, burstDuration: number = 220) {
            super(anchor);
            this.burstInterval = burstInterval;
            this.burstDuration = burstDuration;
            this.centerX = anchor.x;
            this.centerY = anchor.y;
            this.nextBurst = 0;
            this.burstEnd = 0;
        }

        createParticle(anchor: particles.ParticleAnchor): particles.Particle {
            const w = anchor.width ? anchor.width : 0;
            const h = anchor.height ? anchor.height : 0;
            if (w < 50 || h < 50) return super.createParticle(anchor);   // 绑精灵时退化为单点爆散

            const now = game.runtime();
            if (now >= this.nextBurst) {                                  // 每 700ms 换一个随机爆心
                const left = anchor.x - (w >> 1);
                const top = anchor.y - (h >> 1);
                this.centerX = left + randint(8, w - 8);
                this.centerY = top + randint(8, h - 8);
                this.nextBurst = now + this.burstInterval;
                this.burstEnd = now + this.burstDuration;
            }
            if (now > this.burstEnd) return null;                         // 间歇期不发射，ParticleSource 会跳过

            const p = super.createParticle(anchor);
            p._x = Fx8(this.centerX);                                     // 把整组火花搬到本次爆心
            p._y = Fx8(this.centerY);
            return p;
        }
    }

    export const backgroundEffect = new effects.ScreenEffect(
        280, 220, 900,
        function (anchor: particles.ParticleAnchor, particlesPerSecond: number): particles.ParticleSource {
            const src = new particles.ParticleSource(anchor, particlesPerSecond, new BackgroundBurstFactory(anchor));
            src.setAcceleration(0, 120);                                  // 与原 effect 一致的轻微重力
            return src;
        }
    );
}