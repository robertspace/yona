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

const DECOR_BUILDERS: Record<string, (layout: VenueLayout) => THREE.Group> = {
    cinema,
};

export function buildDecor(layout: VenueLayout): { decor: THREE.Group; background: THREE.Color } {
    const decor = (DECOR_BUILDERS[layout.ambience] ?? cinema)(layout);
    return { decor, background: new THREE.Color(decor.userData.background as string) };
}
