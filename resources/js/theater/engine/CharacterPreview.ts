import * as THREE from 'three';

import { CHARACTER_HEIGHT, ModelLibrary } from './ModelLibrary';

const TURN_SPEED = 0.5;
const IDLE_CLIP = 'idle';

// Nhân vật của mình xoay chậm ở sảnh để chọn màu áo; đổi màu là thay nhân vật ngay.
export class CharacterPreview {
    private readonly renderer: THREE.WebGLRenderer;
    private readonly scene = new THREE.Scene();
    private readonly camera = new THREE.PerspectiveCamera(30, 1, 0.1, 20);
    private readonly clock = new THREE.Clock();
    private readonly library = new ModelLibrary();
    private readonly turntable = new THREE.Group();
    private mixer: THREE.AnimationMixer | null = null;
    private ready = false;

    constructor(private readonly container: HTMLElement) {
        this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        this.renderer.outputColorSpace = THREE.SRGBColorSpace;
        this.renderer.setSize(container.clientWidth, container.clientHeight);
        container.appendChild(this.renderer.domElement);

        this.camera.aspect = container.clientWidth / container.clientHeight;
        this.camera.position.set(0, CHARACTER_HEIGHT * 0.6, 2.6);
        this.camera.lookAt(0, CHARACTER_HEIGHT * 0.5, 0);
        this.camera.updateProjectionMatrix();

        this.scene.add(new THREE.HemisphereLight('#ffffff', '#b8a99a', 2.2));
        const key = new THREE.DirectionalLight('#ffffff', 1.6);
        key.position.set(1.5, 3, 2.5);
        this.scene.add(key, this.turntable);
        this.turntable.rotation.y = -0.4;
    }

    async load(outfit: string | null): Promise<void> {
        await this.library.preload([]);
        this.ready = true;
        this.setOutfit(outfit);
        this.renderer.setAnimationLoop(() => this.tick());
    }

    setOutfit(outfit: string | null): void {
        if (!this.ready) return;
        this.mixer?.stopAllAction();
        this.turntable.clear();
        const character = this.library.createCharacter(outfit);
        this.turntable.add(character);
        this.mixer = new THREE.AnimationMixer(character);
        const idle = this.library.clips().find(clip => clip.name === IDLE_CLIP);
        if (idle) this.mixer.clipAction(idle).play();
    }

    dispose(): void {
        this.renderer.setAnimationLoop(null);
        this.mixer?.stopAllAction();
        this.renderer.dispose();
        this.renderer.domElement.remove();
    }

    private tick(): void {
        const delta = Math.min(this.clock.getDelta(), 0.1);
        this.mixer?.update(delta);
        this.turntable.rotation.y += TURN_SPEED * delta;
        this.renderer.render(this.scene, this.camera);
    }
}
