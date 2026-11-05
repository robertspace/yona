import * as THREE from 'three';

// Hiệu ứng nhảy trong cảnh: vòng sáng dưới chân lúc vận sức, bụi tung lúc bật lên và lúc đáp.
// Chỉ là hình ảnh, không biết gì về mạng hay người chơi.

const PUFF_SECONDS = 0.7;
const PUFF_PARTICLES = 10;
const CHARGE_COLOR = new THREE.Color('#ffd34d');
const OVERCHARGE_COLOR = new THREE.Color('#ff3b30');

interface Puff {
    ring: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
    particles: { mesh: THREE.Mesh<THREE.BoxGeometry, THREE.MeshBasicMaterial>; velocity: THREE.Vector3 }[];
    age: number;
    size: number;
}

export class JumpEffects {
    private readonly puffs: Puff[] = [];
    private readonly chargeRing: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;

    constructor(private readonly scene: THREE.Scene) {
        this.chargeRing = new THREE.Mesh(
            new THREE.RingGeometry(0.28, 0.36, 40),
            new THREE.MeshBasicMaterial({ color: CHARGE_COLOR, transparent: true, opacity: 0.9, depthWrite: false }),
        );
        this.chargeRing.rotation.x = -Math.PI / 2;
        this.chargeRing.visible = false;
        scene.add(this.chargeRing);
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

    // Bụi tung quanh chân: size 1 là cú nhảy thường, lớn hơn là đáp mạnh.
    puff(position: THREE.Vector3, size: number): void {
        const ring = new THREE.Mesh(
            new THREE.RingGeometry(0.2, 0.32, 40),
            new THREE.MeshBasicMaterial({ color: '#e8dcc8', transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide }),
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(position.x, position.y + 0.03, position.z);
        this.scene.add(ring);

        const particles: Puff['particles'] = [];
        const count = Math.round(PUFF_PARTICLES * Math.min(size, 3));
        for (let index = 0; index < count; index++) {
            const angle = (index / count) * Math.PI * 2 + Math.random() * 0.4;
            const speed = (1.2 + Math.random() * 1.4) * Math.sqrt(size);
            const mesh = new THREE.Mesh(
                new THREE.BoxGeometry(0.06, 0.06, 0.06),
                new THREE.MeshBasicMaterial({ color: '#d9c9ad', transparent: true, opacity: 0.9, depthWrite: false }),
            );
            mesh.position.set(position.x, position.y + 0.08, position.z);
            this.scene.add(mesh);
            particles.push({ mesh, velocity: new THREE.Vector3(Math.cos(angle) * speed, 1 + Math.random() * 1.5 * Math.sqrt(size), Math.sin(angle) * speed) });
        }
        this.puffs.push({ ring, particles, age: 0, size });
    }

    update(deltaSeconds: number): void {
        for (let index = this.puffs.length - 1; index >= 0; index--) {
            const puff = this.puffs[index];
            puff.age += deltaSeconds;
            const progress = puff.age / (PUFF_SECONDS * Math.min(1 + puff.size * 0.25, 2));
            if (progress >= 1) {
                this.dispose(puff);
                this.puffs.splice(index, 1);
                continue;
            }
            puff.ring.scale.setScalar(1 + progress * 3 * Math.min(puff.size, 4));
            puff.ring.material.opacity = 0.85 * (1 - progress);
            for (const particle of puff.particles) {
                particle.velocity.y -= 6 * deltaSeconds;
                particle.mesh.position.addScaledVector(particle.velocity, deltaSeconds);
                particle.mesh.position.y = Math.max(particle.mesh.position.y, 0.03);
                particle.mesh.material.opacity = 0.9 * (1 - progress);
            }
        }
    }

    dispose(puff?: Puff): void {
        const puffs = puff ? [puff] : this.puffs.splice(0);
        for (const item of puffs) {
            item.ring.removeFromParent();
            item.ring.geometry.dispose();
            item.ring.material.dispose();
            for (const particle of item.particles) {
                particle.mesh.removeFromParent();
                particle.mesh.geometry.dispose();
                particle.mesh.material.dispose();
            }
        }
        if (!puff) {
            this.chargeRing.removeFromParent();
            this.chargeRing.geometry.dispose();
            this.chargeRing.material.dispose();
        }
    }
}
