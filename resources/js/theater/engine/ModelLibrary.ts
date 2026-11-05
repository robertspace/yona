import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';

import { outfitOf, recolorTexture } from './outfits';

const MODEL_ROOT = '/theater/models';

// Mô hình GLB làm từ Tripo; mỗi đồ vật một tệp, nhân vật và bộ động tác dùng chung tách riêng.
const MODEL_FILES: Record<string, string> = {
    character: 'chibi.glb',
    clips: 'character-clips.glb',
    'cinema-seat': 'cinema-seat.glb',
    'cafe-table': 'cafe-table.glb',
    'net-desk': 'net-desk.glb',
};

// Tripo xuất một số đồ vật hơi xoay quanh trục đứng (đo bằng tia trên mặt kính màn hình và ghế);
// xoay thẳng lúc nạp để mặt bằng phía máy chủ khai báo theo trục vuông góc.
const MODEL_STRAIGHTEN_YAW: Record<string, number> = { 'net-desk': -0.394, 'cafe-table': -0.366 };

// Chiều cao nhân vật trong cảnh (mét); mô hình gốc cao 2 đơn vị.
export const CHARACTER_HEIGHT = 1.15;

const STOOL_SEAT_HEIGHT = 0.5;

// Đồ vật đơn giản dựng bằng khối cơ bản, không cần tệp mô hình.
const PRIMITIVE_BUILDERS: Record<string, () => THREE.Object3D> = {
    stool: () => {
        const stool = new THREE.Group();
        const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.07, 20), new THREE.MeshStandardMaterial({ color: '#2b2f3a', roughness: 0.6 }));
        seat.position.y = STOOL_SEAT_HEIGHT - 0.035;
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, STOOL_SEAT_HEIGHT - 0.07, 10), new THREE.MeshStandardMaterial({ color: '#9aa3b2', metalness: 0.6, roughness: 0.3 }));
        leg.position.y = (STOOL_SEAT_HEIGHT - 0.07) / 2;
        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.03, 20), leg.material);
        base.position.y = 0.015;
        stool.add(seat, leg, base);
        return stool;
    },
};

export class ModelLibrary {
    private readonly loader: GLTFLoader;
    private readonly templates = new Map<string, THREE.Object3D>();
    private characterTemplate: THREE.Object3D | null = null;
    private characterClips: THREE.AnimationClip[] = [];
    private readonly outfitMaterials = new Map<string, THREE.Material>();

    constructor() {
        this.loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    }

    // Nạp nhân vật, bộ động tác và các đồ vật mà mặt bằng cần, song song.
    async preload(propModels: Iterable<string>): Promise<void> {
        const fileModels = [...new Set(propModels)].filter(model => MODEL_FILES[model]);
        const [character, clips] = await Promise.all([
            this.loadScene('character'),
            this.loader.loadAsync(this.url('clips')),
            ...fileModels.map(async model => this.templates.set(model, await this.loadScene(model))),
        ]);
        this.characterTemplate = this.normalizeCharacter(character);
        this.characterClips = clips.animations.map(clip => this.inPlace(clip));
    }

    // Nhân vật mặc áo theo màu người dùng chọn; vật liệu tô lại được dùng chung giữa những người cùng màu.
    createCharacter(outfitKey?: string | null): THREE.Object3D {
        if (!this.characterTemplate) throw new Error('Character model not loaded');
        const character = cloneSkinned(this.characterTemplate);
        const outfit = outfitOf(outfitKey);
        if (outfit.hue === null && outfit.saturation === 1 && outfit.lightness === 1) return character;
        character.traverse(node => {
            const mesh = node as THREE.SkinnedMesh;
            if (!mesh.isSkinnedMesh) return;
            mesh.material = this.outfitMaterial(mesh.material as THREE.MeshStandardMaterial, outfit.key);
        });
        return character;
    }

    private outfitMaterial(base: THREE.MeshStandardMaterial, outfitKey: string): THREE.Material {
        const cached = this.outfitMaterials.get(outfitKey);
        if (cached) return cached;
        const material = base.clone();
        if (base.map) material.map = recolorTexture(base.map, outfitOf(outfitKey));
        this.outfitMaterials.set(outfitKey, material);
        return material;
    }

    clips(): THREE.AnimationClip[] {
        return this.characterClips;
    }

    createProp(model: string): THREE.Object3D | null {
        const builder = PRIMITIVE_BUILDERS[model];
        if (builder) return builder();
        const object = this.templates.get(model)?.clone();
        if (!object) return null;
        object.rotation.y = MODEL_STRAIGHTEN_YAW[model] ?? 0;
        const holder = new THREE.Group();
        holder.add(object);
        return holder;
    }

    private async loadScene(model: string): Promise<THREE.Object3D> {
        const gltf = await this.loader.loadAsync(this.url(model));
        gltf.scene.traverse(node => {
            if ((node as THREE.Mesh).isMesh) {
                node.castShadow = true;
                node.receiveShadow = true;
            }
        });
        return gltf.scene;
    }

    // Mô hình gốc đặt tâm ở giữa người; đưa bàn chân về y = 0 rồi thu về chiều cao trong cảnh.
    private normalizeCharacter(scene: THREE.Object3D): THREE.Object3D {
        const bounds = new THREE.Box3().setFromObject(scene);
        const height = bounds.max.y - bounds.min.y;
        const holder = new THREE.Group();
        scene.position.y = -bounds.min.y;
        holder.add(scene);
        holder.scale.setScalar(CHARACTER_HEIGHT / height);
        holder.traverse(node => {
            if ((node as THREE.SkinnedMesh).isSkinnedMesh) node.frustumCulled = false;
        });
        return holder;
    }

    // Động tác xuất kèm chuyển dịch của hông theo phương ngang; giữ hông tại chỗ để vị trí nhân vật
    // chỉ do cảnh điều khiển (đi tới đâu, ngồi ghế nào), còn nhún lên xuống vẫn giữ nguyên.
    private inPlace(clip: THREE.AnimationClip): THREE.AnimationClip {
        const hipsTrack = clip.tracks.find(track => /Hips\.position$/.test(track.name));
        if (hipsTrack) {
            const values = hipsTrack.values;
            const [startX, , startZ] = [values[0], values[1], values[2]];
            for (let index = 0; index < values.length; index += 3) {
                values[index] = startX;
                values[index + 2] = startZ;
            }
        }
        return clip;
    }

    private url(model: string): string {
        return `${MODEL_ROOT}/${MODEL_FILES[model]}`;
    }
}
