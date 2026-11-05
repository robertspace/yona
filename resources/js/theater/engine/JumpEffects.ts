import * as THREE from 'three';

// Hiệu ứng nhảy trong cảnh: vòng sáng dưới chân lúc vận sức, bụi tung lúc bật lên và lúc đáp.
// Chỉ là hình ảnh, không biết gì về mạng hay người chơi. Dựng sẵn một số đám bụi rồi dùng xoay vòng:
// nhảy liên tục không tạo vật thể mới mỗi lần (tạo/huỷ liên tục làm tụt khung hình).

const PUFF_SECONDS = 0.7;
const POOL_SIZE = 8;
const PARTICLES_PER_PUFF = 24;
const BASE_PARTICLES = 8;
const CHARGE_COLOR = new THREE.Color('#ffd34d');
const OVERCHARGE_COLOR = new THREE.Color('#ff3b30');
const RING_OPACITY = 0.85;
const PARTICLE_OPACITY = 0.9;
const PARTICLE_GRAVITY = 6;

interface Puff {
    ring: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
    particles: THREE.InstancedMesh<THREE.BoxGeometry, THREE.MeshBasicMaterial>;
    positions: THREE.Vector3[];
    velocities: THREE.Vector3[];
    count: number;
    age: number;
    lifetime: number;
    size: number;
    active: boolean;
}

export class JumpEffects {
    private readonly chargeRing: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
    private readonly ringGeometry = new THREE.RingGeometry(0.2, 0.32, 40);
    private readonly particleGeometry = new THREE.BoxGeometry(0.06, 0.06, 0.06);
    private readonly pool: Puff[] = [];
    private next = 0;
    private readonly matrix = new THREE.Matrix4();

    constructor(scene: THREE.Scene) {
        this.chargeRing = new THREE.Mesh(
            new THREE.RingGeometry(0.28, 0.36, 40),
            new THREE.MeshBasicMaterial({ color: CHARGE_COLOR, transparent: true, opacity: 0.9, depthWrite: false }),
        );
        this.chargeRing.rotation.x = -Math.PI / 2;
        this.chargeRing.visible = false;
        scene.add(this.chargeRing);

        for (let index = 0; index < POOL_SIZE; index++) {
            const ring = new THREE.Mesh(
                this.ringGeometry,
                new THREE.MeshBasicMaterial({ color: '#e8dcc8', transparent: true, opacity: RING_OPACITY, depthWrite: false, side: THREE.DoubleSide }),
            );
            ring.rotation.x = -Math.PI / 2;
            ring.visible = false;
            const particles = new THREE.InstancedMesh(
                this.particleGeometry,
                new THREE.MeshBasicMaterial({ color: '#d9c9ad', transparent: true, opacity: PARTICLE_OPACITY, depthWrite: false }),
                PARTICLES_PER_PUFF,
            );
            particles.visible = false;
            particles.frustumCulled = false;
            scene.add(ring, particles);
            this.pool.push({
                ring,
                particles,
                positions: Array.from({ length: PARTICLES_PER_PUFF }, () => new THREE.Vector3()),
                velocities: Array.from({ length: PARTICLES_PER_PUFF }, () => new THREE.Vector3()),
                count: 0,
                age: 0,
                lifetime: PUFF_SECONDS,
                size: 1,
                active: false,
            });
        }
    }

    // Vòng sáng dưới chân to dần theo sức (0..1), quá sức (1..2) thì đỏ lên và rung.
    showCharge(position: THREE.Vector3, power: number): void {
        const ring = this.chargeRing;
        ring.visible = true;
        const shake = power > 1 ? (Math.random() - 0.5) * 0.06 * (power - 1) : 0;
        ring.position.set(position.x + shake, position.y + 0.03, position.z + shake);
        ring.scale.setScalar(0.8 + Math.min(power, 1) * 1.2 + Math.max(0, power - 1) * 0.8);
        ring.material.color.copy(CHARGE_COLOR).lerp(OVERCHARGE_COLOR, THREE.MathUtils.clamp(power - 1, 0, 1));
        ring.material.opacity = 0.5 + 0.4 * Math.abs(Math.sin(performance.now() / (power > 1 ? 60 : 160)));
    }

    hideCharge(): void {
        this.chargeRing.visible = false;
    }

    // Bụi tung quanh chân: size 1 là cú nhảy thường, lớn hơn là đáp mạnh. Hết chỗ thì ghi đè đám cũ nhất.
    puff(position: THREE.Vector3, size: number): void {
        const puff = this.pool[this.next];
        this.next = (this.next + 1) % POOL_SIZE;

        puff.active = true;
        puff.age = 0;
        puff.size = size;
        puff.lifetime = PUFF_SECONDS * Math.min(1 + size * 0.25, 2);
        puff.count = Math.min(PARTICLES_PER_PUFF, Math.round(BASE_PARTICLES * Math.min(size, 3)));
        puff.particles.count = puff.count;
        puff.ring.position.set(position.x, position.y + 0.03, position.z);
        puff.ring.scale.setScalar(1);
        puff.ring.material.opacity = RING_OPACITY;
        puff.particles.material.opacity = PARTICLE_OPACITY;
        puff.ring.visible = true;
        puff.particles.visible = true;

        for (let index = 0; index < puff.count; index++) {
            const angle = (index / puff.count) * Math.PI * 2 + Math.random() * 0.4;
            const speed = (1.2 + Math.random() * 1.4) * Math.sqrt(size);
            puff.positions[index].set(position.x, position.y + 0.08, position.z);
            puff.velocities[index].set(Math.cos(angle) * speed, 1 + Math.random() * 1.5 * Math.sqrt(size), Math.sin(angle) * speed);
        }
    }

    update(deltaSeconds: number): void {
        for (const puff of this.pool) {
            if (!puff.active) continue;
            puff.age += deltaSeconds;
            const progress = puff.age / puff.lifetime;
            if (progress >= 1) {
                puff.active = false;
                puff.ring.visible = false;
                puff.particles.visible = false;
                continue;
            }
            puff.ring.scale.setScalar(1 + progress * 3 * Math.min(puff.size, 4));
            puff.ring.material.opacity = RING_OPACITY * (1 - progress);
            puff.particles.material.opacity = PARTICLE_OPACITY * (1 - progress);
            for (let index = 0; index < puff.count; index++) {
                const velocity = puff.velocities[index];
                const position = puff.positions[index];
                velocity.y -= PARTICLE_GRAVITY * deltaSeconds;
                position.addScaledVector(velocity, deltaSeconds);
                position.y = Math.max(position.y, 0.03);
                puff.particles.setMatrixAt(index, this.matrix.makeTranslation(position.x, position.y, position.z));
            }
            puff.particles.instanceMatrix.needsUpdate = true;
        }
    }

    dispose(): void {
        for (const puff of this.pool) {
            puff.ring.removeFromParent();
            puff.ring.material.dispose();
            puff.particles.removeFromParent();
            puff.particles.material.dispose();
            puff.particles.dispose();
        }
        this.ringGeometry.dispose();
        this.particleGeometry.dispose();
        this.chargeRing.removeFromParent();
        this.chargeRing.geometry.dispose();
        this.chargeRing.material.dispose();
    }
}
