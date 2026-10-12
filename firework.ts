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
}