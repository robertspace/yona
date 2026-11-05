import * as THREE from 'three';

import type { VenueLayout } from '../types';

// Phần trang trí không mang nghiệp vụ của từng kiểu không gian (màu tường, đèn, đồ lặt vặt).
// Mỗi không khí một hàm dựng; thêm kiểu mới là thêm một mục ở bảng cuối tệp.

interface Palette {
    floor: string;
    wall: string;
    hemisphereSky: string;
    hemisphereGround: string;
    hemisphereIntensity: number;
    sunIntensity: number;
    background: string;
}

const box = (width: number, height: number, depth: number, color: string, emissive = false) =>
    new THREE.Mesh(
        new THREE.BoxGeometry(width, height, depth),
        emissive ? new THREE.MeshBasicMaterial({ color }) : new THREE.MeshStandardMaterial({ color, roughness: 0.85 }),
    );

function shell(layout: VenueLayout, palette: Palette): THREE.Group {
    const group = new THREE.Group();
    group.userData.background = palette.background;
    const { width, depth, wallHeight } = layout;

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), new THREE.MeshStandardMaterial({ color: palette.floor, roughness: 0.95 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    floor.userData.walkable = true;
    group.add(floor);

    // Mặt trước để hở như mô hình sa bàn. Tường là mặt phẳng chỉ hiện từ phía trong phòng: máy quay
    // xoay ra sau tường thì tường tự trong suốt, không che mất người bên trong.
    const wallMaterial = new THREE.MeshStandardMaterial({ color: palette.wall, roughness: 0.9, side: THREE.FrontSide });
    const walls: [number, number, number, number][] = [
        [width, 0, -depth / 2, 0],
        [depth, -width / 2, 0, Math.PI / 2],
        [depth, width / 2, 0, -Math.PI / 2],
    ];
    for (const [length, x, z, rotation] of walls) {
        const wall = new THREE.Mesh(new THREE.PlaneGeometry(length, wallHeight), wallMaterial);
        wall.position.set(x, wallHeight / 2, z);
        wall.rotation.y = rotation;
        wall.receiveShadow = true;
        group.add(wall);
    }

    group.add(new THREE.HemisphereLight(palette.hemisphereSky, palette.hemisphereGround, palette.hemisphereIntensity));
    const sun = new THREE.DirectionalLight('#ffffff', palette.sunIntensity);
    sun.position.set(width * 0.3, wallHeight * 3, depth * 0.6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    const shadowCamera = sun.shadow.camera as THREE.OrthographicCamera;
    shadowCamera.left = -width / 2;
    shadowCamera.right = width / 2;
    shadowCamera.top = depth / 2;
    shadowCamera.bottom = -depth / 2;
    group.add(sun);

    return group;
}

function cinema(layout: VenueLayout): THREE.Group {
    const group = shell(layout, {
        floor: '#40202c',
        wall: '#1d1e2c',
        hemisphereSky: '#ffe9d6',
        hemisphereGround: '#2a1520',
        hemisphereIntensity: 0.9,
        sunIntensity: 0.6,
        background: '#0b0b12',
    });
    const { width, depth, wallHeight } = layout;
    const screen = layout.screens.find(candidate => candidate.kind === 'shared');
    if (screen) {
        // Rèm đỏ hai bên màn chiếu và một gờ sân khấu dưới chân màn.
        for (const side of [-1, 1]) {
            const curtain = box(1.1, wallHeight, 0.15, '#8e1b2b');
            curtain.position.set(side * (screen.width / 2 + 0.75), wallHeight / 2, screen.z + 0.05);
            group.add(curtain);
        }
        const ledge = box(screen.width + 1.2, 0.35, 0.9, '#2b1a22');
        ledge.position.set(0, 0.175, screen.z + 0.5);
        group.add(ledge);
    }
    // Đèn lối đi dọc hai bên tường.
    for (let z = -depth / 2 + 3; z < depth / 2; z += 1.6) {
        for (const side of [-1, 1]) {
            const step = box(0.18, 0.04, 0.18, '#ffb347', true);
            step.position.set(side * (width / 2 - 0.35), 0.03, z);
            group.add(step);
        }
    }
    return group;
}

function netCafe(layout: VenueLayout): THREE.Group {
    const group = shell(layout, {
        floor: '#2a2d36',
        wall: '#151b30',
        hemisphereSky: '#cfe3ff',
        hemisphereGround: '#1b1830',
        hemisphereIntensity: 1.2,
        sunIntensity: 0.8,
        background: '#090b16',
    });
    const { width, depth, wallHeight } = layout;
    // Dải đèn neon chạy quanh tường, kiểu quán net quen thuộc.
    const neonColors = ['#22d3ee', '#e879f9'];
    neonColors.forEach((color, index) => {
        const height = wallHeight - 0.35 - index * 0.25;
        const back = box(width, 0.06, 0.06, color, true);
        back.position.set(0, height, -depth / 2 + 0.02);
        const left = box(0.06, 0.06, depth, color, true);
        left.position.set(-width / 2 + 0.02, height, 0);
        const right = left.clone();
        right.position.x = width / 2 - 0.02;
        group.add(back, left, right);
    });
    // Quầy chủ quán và tủ nước ngọt gần cửa.
    const counter = box(2.2, 1.05, 0.7, '#3b2f4a');
    counter.position.set(-width / 2 + 1.5, 0.525, depth / 2 - 1.1);
    const counterTop = box(2.3, 0.06, 0.8, '#22d3ee', true);
    counterTop.position.set(counter.position.x, 1.08, counter.position.z);
    const fridge = box(0.8, 1.9, 0.6, '#0f766e');
    fridge.position.set(width / 2 - 0.7, 0.95, depth / 2 - 1.0);
    const fridgeGlow = box(0.62, 1.5, 0.02, '#99f6e4', true);
    fridgeGlow.position.set(fridge.position.x, 1.0, fridge.position.z - 0.31);
    fridgeGlow.rotation.y = Math.PI;
    group.add(counter, counterTop, fridge, fridgeGlow);
    // Poster trên tường hai bên.
    ['#f43f5e', '#f59e0b', '#6366f1'].forEach((color, index) => {
        const poster = box(0.04, 1.1, 0.75, color, true);
        poster.position.set(-width / 2 + 0.03, 1.9, -3 + index * 2.4);
        group.add(poster);
    });
    return group;
}

function cafe(layout: VenueLayout): THREE.Group {
    const group = shell(layout, {
        floor: '#a8784f',
        wall: '#efe2cf',
        hemisphereSky: '#fff5e6',
        hemisphereGround: '#8a6a4a',
        hemisphereIntensity: 1.5,
        sunIntensity: 1.3,
        background: '#2d2219',
    });
    const { width, depth, wallHeight } = layout;
    // Cửa sổ lớn bên trái, ngoài trời mưa xanh xám.
    for (let index = 0; index < 3; index++) {
        const pane = box(0.04, 1.6, 1.8, '#a5c8dd', true);
        pane.position.set(-width / 2 + 0.02, 1.7, -3 + index * 2.6);
        const sill = box(0.2, 0.06, 1.9, '#7a5638');
        sill.position.set(-width / 2 + 0.1, 0.88, pane.position.z);
        group.add(pane, sill);
    }
    // Đèn thả trần ấm và chậu cây ở góc.
    for (const [x, z] of [[-3.2, -0.6], [0, -0.6], [3.2, -0.6], [-3.2, 2.8], [0, 2.8], [3.2, 2.8]]) {
        const cord = box(0.015, wallHeight - 2.1, 0.015, '#3a2a1c');
        cord.position.set(x, 2.1 + (wallHeight - 2.1) / 2, z);
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 12), new THREE.MeshBasicMaterial({ color: '#ffd28a' }));
        bulb.position.set(x, 2.05, z);
        group.add(cord, bulb);
    }
    for (const [x, z] of [[width / 2 - 0.6, -depth / 2 + 0.6], [-width / 2 + 0.6, depth / 2 - 0.8], [width / 2 - 0.6, depth / 2 - 0.8]]) {
        const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.17, 0.4, 16), new THREE.MeshStandardMaterial({ color: '#c26a3d' }));
        pot.position.set(x, 0.2, z);
        const leaves = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 1), new THREE.MeshStandardMaterial({ color: '#4d7c3a', flatShading: true }));
        leaves.position.set(x, 0.75, z);
        group.add(pot, leaves);
    }
    const counter = box(2.6, 1.0, 0.7, '#6b4a32');
    counter.position.set(width / 2 - 1.8, 0.5, -depth / 2 + 0.9);
    group.add(counter);

    // Sân khấu nhỏ: kích thước theo vùng sân khấu khai ở mặt bằng (đứng lên là cả quán nghe).
    const stage = layout.audio.stage;
    if (stage) {
        const platform = box(stage.width, stage.height, stage.depth, '#6b4a32');
        platform.position.set(stage.x, stage.height / 2, stage.z);
        platform.userData.walkable = true;
        const rug = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 0.02, 32), new THREE.MeshStandardMaterial({ color: '#b5523b', roughness: 0.9 }));
        rug.position.set(stage.x, stage.height + 0.01, stage.z + 0.1);
        const micStand = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.3, 8), new THREE.MeshStandardMaterial({ color: '#222', metalness: 0.7 }));
        micStand.position.set(stage.x + 0.5, stage.height + 0.65, stage.z + 0.2);
        group.add(platform, rug, micStand);
    }
    return group;
}

const DECOR_BUILDERS: Record<string, (layout: VenueLayout) => THREE.Group> = {
    cinema,
    'net-cafe': netCafe,
    cafe,
};

export function buildDecor(layout: VenueLayout): { decor: THREE.Group; background: THREE.Color } {
    const decor = (DECOR_BUILDERS[layout.ambience] ?? cinema)(layout);
    return { decor, background: new THREE.Color(decor.userData.background as string) };
}
