import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CSS2DRenderer } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { CSS3DRenderer } from 'three/examples/jsm/renderers/CSS3DRenderer.js';

import type { AvatarPlacement, RoomEffect, ScreenPlayback, ScreenProgress, TheaterPerson, VenueLayout, VenueSeat } from '../types';
import { audibility } from './audibility';
import type { Listener } from './audibility';
import { Avatar, WALK_SPEED } from './Avatar';
import type { JumpEffectKind } from './Avatar';
import type { ModelLibrary } from './ModelLibrary';
import { ScreenSurface } from './ScreenSurface';
import { buildDecor } from './VenueDecor';
import { JumpEffects } from './JumpEffects';
import { JumpSounds } from './JumpSounds';
import { SUPER_JUMP_POWER } from './Avatar';

export type ViewMode = 'third' | 'first';

export interface StageCallbacks {
    // Đi bằng phím: bắt đầu đi (đang ngồi thì rời ghế), báo đích phía trước theo nhịp, thả phím thì báo chỗ dừng.
    onSteerStart: () => void;
    onSteer: (x: number, z: number) => void;
    onSteerEnd: (x: number, z: number) => void;
    onViewModeChange: (mode: ViewMode) => void;
    // Ghế trống gần nhất trong tầm với khi đang đứng (null khi không có hoặc đang ngồi): nút Ngồi xuống ngồi vào ghế này.
    onNearbySeatChange: (seat: VenueSeat | null) => void;
    // Phím ngồi/đứng (E).
    onSeatKey: () => void;
    // Space khi đang ngồi: đứng dậy.
    onStandRequest: () => void;
    // Mình vừa nhảy với sức 0..2 (để báo người khác); 2 là siêu nhảy vọt khỏi phòng.
    onJump: (power: number) => void;
    onAutoplayBlocked: () => void;
    onScreenFinished: (screenId: string, playback: ScreenPlayback) => void;
}

const GOLDEN_ANGLE = 2.399963;
const SPAWN_RADIUS = 0.9;
const WALL_MARGIN = 0.45;
const PERSONAL_SCREEN_LIVE_DISTANCE = 2.6;
const SCREEN_MAINTENANCE_SECONDS = 1;
const BUBBLE_LAYOUT_SECONDS = 0.25;
const BUBBLE_GAP_PIXELS = 4;
const DESKTOP_MIN_WIDTH = 768;
// Đứng cách ghế trống trong khoảng này thì ngồi được (nút Ngồi xuống hoặc phím E).
const SIT_REACH = 1.6;
// Máy quay xoay quanh chính nhân vật của mình (ngang ngực) nên xoay hay đi thì nhân vật luôn ở giữa khung hình.
const CAMERA_TARGET_HEIGHT = 0.9;
const CAMERA_START_OFFSET = new THREE.Vector3(0, 2.4, 5.8);
// Phím đi theo vị trí phím (không theo bố cục bàn phím): [sang ngang, tiến lùi].
const MOVE_KEYS: Record<string, [number, number]> = {
    KeyW: [0, 1],
    ArrowUp: [0, 1],
    KeyS: [0, -1],
    ArrowDown: [0, -1],
    KeyA: [-1, 0],
    ArrowLeft: [-1, 0],
    KeyD: [1, 0],
    ArrowRight: [1, 0],
};
const VIEW_TOGGLE_KEY = 'KeyV';
const SEAT_KEY = 'KeyE';
const JUMP_KEY = 'Space';
// Giữ Space chừng này giây là đủ sức nhảy cao nhất; giữ gấp đôi là siêu nhảy.
const FULL_CHARGE_SECONDS = 1;
// Máy quay nâng theo một phần độ cao đang bay, tới một mức thì thôi: siêu nhảy thì nhân vật vọt khỏi khung hình.
const CAMERA_JUMP_FOLLOW = 0.7;
const CAMERA_JUMP_FOLLOW_MAX = 3.2;
// Cần điều khiển trên điện thoại kéo dưới mức này coi như đứng yên.
const ANALOG_DEAD_ZONE = 0.2;
// Báo vị trí cho người khác theo nhịp, kèm một đoạn phía trước để họ thấy mình đi liền mạch.
const STEER_REPORT_SECONDS = 0.2;
const STEER_LOOKAHEAD_SECONDS = 0.3;
const LOOK_SENSITIVITY = 0.005;
const MAX_LOOK_PITCH = 1.2;
// Góc nhìn thứ nhất phóng to bằng cách thu hẹp góc nhìn của máy quay (như ống nhòm), cuộn chuột hoặc chụm hai ngón.
const MIN_FIRST_PERSON_FOV = 15;
const WHEEL_ZOOM_RATE = 0.0015;
const EYE_FORWARD = 0.08;
const FRAMING_MARGIN = 1.04;
// "Rung ghế": vài giây lắc nhẹ máy quay, biên độ giảm dần rồi dừng hẳn.
const SHAKE_SECONDS = 1.4;
const SHAKE_AMPLITUDE = 0.1;
// "Đổi đèn": đèn phòng ngả sang màu này rồi trả lại màu gốc, đỉnh ở giữa khoảng thời gian.
const LIGHT_PULSE_SECONDS = 2.2;
const LIGHT_PULSE_COLOR = new THREE.Color('#ff3d9a');

// Dựng và chạy một phòng 3D: cảnh, nhân vật, màn chiếu, máy quay bám theo nhân vật của mình,
// bấm sàn để đi, bấm ghế để ngồi. Không biết gì về mạng: trang phòng nối nó với realtime.
export class TheaterStage {
    private readonly scene = new THREE.Scene();
    private readonly camera: THREE.PerspectiveCamera;
    private readonly renderer: THREE.WebGLRenderer;
    private readonly cssRenderer = new CSS3DRenderer();
    private readonly labelRenderer = new CSS2DRenderer();
    private readonly cssScene = new THREE.Scene();
    private readonly controls: OrbitControls;
    private readonly clock = new THREE.Clock();
    private readonly avatars = new Map<number, Avatar>();
    private readonly screens = new Map<string, ScreenSurface>();
    private readonly seatHighlight: THREE.Mesh;
    private readonly resizeObserver: ResizeObserver;
    private readonly followed = new THREE.Vector3();
    private takenSeats = new Set<string>();
    private analogSteer = new THREE.Vector2();
    private nearbySeat: VenueSeat | null = null;
    private chargeStartedAt: number | null = null;
    private bufferedJump: number | null = null;
    private readonly jumpEffects: JumpEffects;
    private readonly jumpSounds = new JumpSounds();
    private screenMaintenanceTimer = 0;
    private bubbleLayoutTimer = 0;
    private shakeTimer = 0;
    private readonly shakeOffset = new THREE.Vector3();
    private lightPulseTimer = 0;
    private readonly hemisphereLight: THREE.HemisphereLight | null;
    private readonly sunLight: THREE.DirectionalLight | null;
    private readonly baseHemisphereSky: THREE.Color | null;
    private readonly baseHemisphereGround: THREE.Color | null;
    private readonly baseSunColor: THREE.Color | null;
    private muted = false;
    private shareTrackOf: (userId: number) => MediaStreamTrack | null = () => null;
    private viewMode: ViewMode = 'third';
    private lookYaw = 0;
    private lookPitch = 0;
    private lookDrag: { x: number; y: number } | null = null;
    private readonly baseFov: number;
    private readonly touches = new Map<number, { x: number; y: number }>();
    private pinchDistance: number | null = null;
    private readonly pressedKeys = new Set<string>();
    private steering = false;
    private inputEnabled = true;
    // Cửa sổ thu nhỏ: máy quay nhìn thẳng vào màn chiếu như trình phát video nổi.
    private framedScreen: ScreenSurface | null = null;
    private readonly savedFraming = { camera: new THREE.Vector3(), target: new THREE.Vector3() };
    private steerReportTimer = 0;
    // Vị trí máy quay góc thứ ba trước khi vào góc thứ nhất, để quay ra đúng góc cũ.
    private readonly savedOrbit = { target: new THREE.Vector3(), camera: new THREE.Vector3() };
    private readonly keyDownListener = (event: KeyboardEvent) => this.onKeyDown(event);
    private readonly keyUpListener = (event: KeyboardEvent) => {
        this.pressedKeys.delete(event.code);
        if (event.code === JUMP_KEY && this.chargeStartedAt !== null) {
            event.preventDefault();
            this.releaseJump();
        }
    };
    private readonly blurListener = () => {
        this.pressedKeys.clear();
        this.cancelJumpCharge();
    };

    constructor(
        private readonly container: HTMLElement,
        private readonly layout: VenueLayout,
        private readonly library: ModelLibrary,
        private readonly me: TheaterPerson,
        private readonly screenTexts: { idle: string; ended: string },
        private readonly serverClock: () => number,
        private readonly callbacks: StageCallbacks,
    ) {
        const isDesktop = container.clientWidth >= DESKTOP_MIN_WIDTH;
        this.camera = new THREE.PerspectiveCamera(isDesktop ? 50 : 62, 1, 0.1, 80);
        this.baseFov = this.camera.fov;

        // Lớp dưới: iframe màn chiếu (CSS3D). Giữa: cảnh WebGL, trong suốt đúng chỗ màn. Trên: nhãn tên.
        this.cssRenderer.domElement.className = 'absolute inset-0';
        this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        this.renderer.shadowMap.enabled = isDesktop;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        this.renderer.outputColorSpace = THREE.SRGBColorSpace;
        this.renderer.domElement.className = 'absolute inset-0 touch-none';
        this.labelRenderer.domElement.className = 'pointer-events-none absolute inset-0';
        container.append(this.cssRenderer.domElement, this.renderer.domElement, this.labelRenderer.domElement);

        const { decor, background } = buildDecor(layout);
        this.scene.background = background;
        this.scene.add(decor);

        // Đèn trang trí dựng trong VenueDecor; giữ lại tham chiếu và màu gốc để "Đổi đèn" đổi màu rồi trả lại đúng như cũ.
        const hemisphere = decor.getObjectByProperty('type', 'HemisphereLight');
        const sun = decor.getObjectByProperty('type', 'DirectionalLight');
        this.hemisphereLight = hemisphere instanceof THREE.HemisphereLight ? hemisphere : null;
        this.sunLight = sun instanceof THREE.DirectionalLight ? sun : null;
        this.baseHemisphereSky = this.hemisphereLight?.color.clone() ?? null;
        this.baseHemisphereGround = this.hemisphereLight?.groundColor.clone() ?? null;
        this.baseSunColor = this.sunLight?.color.clone() ?? null;

        this.jumpEffects = new JumpEffects(this.scene);
        this.buildProps();
        this.buildSeats();
        this.buildScreens();

        this.seatHighlight = new THREE.Mesh(
            new THREE.RingGeometry(0.32, 0.4, 32),
            new THREE.MeshBasicMaterial({ color: '#2781F6', transparent: true, opacity: 0.9, depthWrite: false }),
        );
        this.seatHighlight.rotation.x = -Math.PI / 2;
        this.seatHighlight.position.y = 0.02;
        this.seatHighlight.visible = false;
        this.scene.add(this.seatHighlight);

        this.controls = new OrbitControls(this.camera, this.renderer.domElement);
        this.controls.enablePan = false;
        this.controls.enableDamping = true;
        this.controls.minDistance = 2.5;
        this.controls.maxDistance = 16;
        this.controls.minPolarAngle = 0.3;
        this.controls.maxPolarAngle = 1.4;

        this.bindPointer();
        window.addEventListener('keydown', this.keyDownListener);
        window.addEventListener('keyup', this.keyUpListener);
        window.addEventListener('blur', this.blurListener);
        this.resizeObserver = new ResizeObserver(() => this.resize());
        this.resizeObserver.observe(container);
        this.resize();
    }

    get myAvatar(): Avatar | undefined {
        return this.avatars.get(this.me.id);
    }

    start(): void {
        const mine = this.myAvatar;
        if (mine) this.aimCameraAt(mine.position);
        this.renderer.setAnimationLoop(() => this.tick());
    }

    addAvatar(person: TheaterPerson, placement?: AvatarPlacement | null): Avatar {
        this.avatars.get(person.id)?.dispose();
        const avatar = new Avatar(person, this.library, person.id === this.me.id, (x, z) => this.floorHeightAt(x, z));
        const spawn = placement ?? this.spawnPlacement(person.id);
        avatar.placeAt(spawn.x, spawn.z, spawn.facing);
        avatar.onJumpEffect = (kind, size) => {
            this.jumpEffects.puff(avatar.position, size);
            this.playJumpSound(kind, size, person.id === this.me.id);
        };
        const seat = spawn.seatId ? this.seat(spawn.seatId) : null;
        if (seat) avatar.sitImmediately(seat);
        this.avatars.set(person.id, avatar);
        this.scene.add(avatar.root);
        return avatar;
    }

    avatar(personId: number): Avatar | undefined {
        return this.avatars.get(personId);
    }

    removeAvatar(personId: number): void {
        this.avatars.get(personId)?.dispose();
        this.avatars.delete(personId);
    }

    seat(seatId: string): VenueSeat | undefined {
        return this.layout.seats.find(seat => seat.id === seatId);
    }

    setTakenSeats(seatHolders: Record<string, number>): void {
        this.takenSeats = new Set(Object.entries(seatHolders).filter(([, holder]) => holder !== this.me.id).map(([seatId]) => seatId));
    }

    setScreenPlayback(screenId: string, playback: ScreenPlayback | null): void {
        this.screens.get(screenId)?.setPlayback(playback);
    }

    // Hiệu ứng trang trí cả phòng cùng thấy; máy chủ phát lại sự kiện này cho mọi người nên chỉ cần bật hẹn giờ ở đây.
    playEffect(effect: RoomEffect): void {
        if (effect === 'shake') this.shakeTimer = SHAKE_SECONDS;
        else if (effect === 'lights') this.lightPulseTimer = LIGHT_PULSE_SECONDS;
    }

    // Nguồn luồng hình cho màn đang chiếu màn hình chia sẻ (thoại của phòng cung cấp).
    setShareTrackSource(shareTrackOf: (userId: number) => MediaStreamTrack | null): void {
        this.shareTrackOf = shareTrackOf;
        this.screens.forEach(surface => surface.refreshShare());
    }

    screenStates(): Record<string, ScreenPlayback> {
        const states: Record<string, ScreenPlayback> = {};
        this.screens.forEach((surface, screenId) => {
            if (surface.state) states[screenId] = surface.state;
        });
        return states;
    }

    screenProgress(screenId: string): ScreenProgress | null {
        return this.screens.get(screenId)?.progress() ?? null;
    }

    isSharing(personId: number): boolean {
        return [...this.screens.values()].some(surface => surface.sharerId === personId);
    }

    refreshShares(): void {
        this.screens.forEach(surface => surface.refreshShare());
    }

    setSpeakingUsers(speakingUserIds: Set<number>): void {
        this.avatars.forEach((avatar, personId) => avatar.setSpeaking(speakingUserIds.has(personId)));
    }

    // Âm lượng mình nghe được tiếng nói của một người, theo quy tắc nghe của phòng.
    voiceVolumeOf(personId: number): number {
        const listener = this.listenerOf(this.me.id);
        const speaker = this.listenerOf(personId);
        if (this.muted || !listener || !speaker) return this.muted ? 0 : 1;
        return audibility(this.layout.audio, listener, speaker);
    }

    // Cập nhật độ rõ trên nhãn tên từng người theo quy tắc nghe (chỉ khi phòng có thoại).
    refreshHearing(): void {
        this.avatars.forEach((avatar, personId) => {
            if (personId !== this.me.id) avatar.setHearing(this.voiceVolumeOf(personId));
        });
    }

    // Tiếng của màn hình chia sẻ: màn chung cả phòng nghe; màn máy riêng chỉ người ngồi máy đó nghe.
    shareAudioVolumeOf(sharerId: number): number {
        if (this.muted) return 0;
        let volume = 0;
        this.screens.forEach(surface => {
            if (surface.sharerId !== sharerId) return;
            if (surface.screen.kind === 'shared' || this.myAvatar?.seatId === surface.screen.seatId) volume = 1;
        });
        return volume;
    }

    setMuted(muted: boolean): void {
        this.muted = muted;
        this.screens.forEach(surface => surface.applyMuted());
    }

    setInputEnabled(enabled: boolean): void {
        this.inputEnabled = enabled;
        if (!enabled) this.pressedKeys.clear();
    }

    // Bật: chọn màn đáng xem nhất (màn máy mình đang chiếu, rồi màn chung) và đặt máy quay vừa khít trước nó.
    // Tắt: trả máy quay về đúng chỗ cũ.
    setScreenFraming(framed: boolean): void {
        if (framed === (this.framedScreen !== null)) return;
        if (!framed) {
            this.framedScreen = null;
            this.camera.position.copy(this.savedFraming.camera);
            this.controls.target.copy(this.savedFraming.target);
            this.controls.enabled = this.viewMode === 'third';
            return;
        }
        const surfaces = [...this.screens.values()];
        const mySeatId = this.myAvatar?.seatId;
        const surface =
            surfaces.find(candidate => candidate.screen.kind === 'personal' && candidate.screen.seatId === mySeatId && candidate.state) ??
            surfaces.find(candidate => candidate.screen.kind === 'shared' && candidate.state) ??
            surfaces.find(candidate => candidate.screen.kind === 'shared');
        if (!surface) return;
        this.framedScreen = surface;
        this.savedFraming.camera.copy(this.camera.position);
        this.savedFraming.target.copy(this.controls.target);
        this.controls.enabled = false;
        this.aimAtFramedScreen();
    }

    private aimAtFramedScreen(): void {
        const surface = this.framedScreen;
        if (!surface) return;
        const { width, height, rotation } = surface.screen;
        const halfFov = THREE.MathUtils.degToRad(this.camera.fov / 2);
        const fitHeight = Math.max(height, width / this.camera.aspect) / 2;
        const distance = (fitHeight / Math.tan(halfFov)) * FRAMING_MARGIN;
        const center = surface.object.position;
        this.camera.position.set(center.x + Math.sin(rotation) * distance, center.y, center.z + Math.cos(rotation) * distance);
        this.camera.lookAt(center);
    }

    get currentViewMode(): ViewMode {
        return this.viewMode;
    }

    setViewMode(mode: ViewMode): void {
        const mine = this.myAvatar;
        if (mode === this.viewMode || !mine) return;
        this.viewMode = mode;
        mine.setHidden(mode === 'first');
        if (mode === 'first') {
            this.savedOrbit.target.copy(this.controls.target).sub(this.followed);
            this.savedOrbit.camera.copy(this.camera.position).sub(this.controls.target);
            this.lookYaw = mine.root.rotation.y;
            this.lookPitch = 0;
            this.controls.enabled = false;
        } else {
            this.setFov(this.baseFov);
            this.followed.set(mine.position.x, 0, mine.position.z);
            this.controls.target.copy(this.followed).add(this.savedOrbit.target);
            this.camera.position.copy(this.controls.target).add(this.savedOrbit.camera);
            this.controls.enabled = true;
            this.controls.update();
        }
        this.callbacks.onViewModeChange(mode);
    }

    dispose(): void {
        window.removeEventListener('keydown', this.keyDownListener);
        window.removeEventListener('keyup', this.keyUpListener);
        window.removeEventListener('blur', this.blurListener);
        this.renderer.setAnimationLoop(null);
        this.resizeObserver.disconnect();
        this.controls.dispose();
        this.avatars.forEach(avatar => avatar.dispose());
        this.jumpEffects.dispose();
        this.jumpSounds.dispose();
        this.screens.forEach(surface => surface.dispose());
        this.renderer.dispose();
        this.container.replaceChildren();
    }

    // Vị trí xuất hiện: quanh điểm vào cửa, rải theo id để người vào cùng lúc không chồng lên nhau
    // và mỗi người luôn xuất hiện ở cùng một chỗ quen thuộc.
    spawnPlacement(personId: number): AvatarPlacement {
        const angle = (personId * GOLDEN_ANGLE) % (Math.PI * 2);
        const radius = SPAWN_RADIUS * (0.35 + ((personId * 7919) % 100) / 154);
        return { x: this.layout.spawn.x + Math.cos(angle) * radius, z: this.layout.spawn.z + Math.sin(angle) * radius * 0.6, facing: Math.PI, seatId: null };
    }

    floorHeightAt(x: number, z: number): number {
        const stage = this.layout.audio.stage;
        if (stage && Math.abs(x - stage.x) <= stage.width / 2 && Math.abs(z - stage.z) <= stage.depth / 2) return stage.height;
        return 0;
    }

    private listenerOf(personId: number): Listener | null {
        const avatar = this.avatars.get(personId);
        if (!avatar) return null;
        return { x: avatar.position.x, z: avatar.position.z, seat: avatar.currentSeat };
    }

    clampToRoom(x: number, z: number): { x: number; z: number } {
        const halfWidth = this.layout.width / 2 - WALL_MARGIN;
        const halfDepth = this.layout.depth / 2 - WALL_MARGIN;
        return { x: THREE.MathUtils.clamp(x, -halfWidth, halfWidth), z: THREE.MathUtils.clamp(z, -halfDepth, halfDepth) };
    }

    private tick(): void {
        const delta = Math.min(this.clock.getDelta(), 0.1);
        this.updateSteering(delta);
        this.avatars.forEach(avatar => avatar.update(delta));
        const mine = this.myAvatar;
        if (this.chargeStartedAt !== null && mine) {
            const power = this.chargePower();
            mine.setCrouch(Math.min(power, 1));
            this.jumpEffects.showCharge(mine.position, power);
        }
        if (this.bufferedJump !== null && mine && !mine.isAirborne) {
            this.jumpNow(this.bufferedJump);
            this.bufferedJump = null;
        }
        this.jumpEffects.update(delta);
        this.updateNearbySeat();
        // Bỏ độ lắc đã cộng ở khung trước để tính lại đúng vị trí máy quay thật, rồi mới cộng độ lắc mới vào cuối.
        this.camera.position.sub(this.shakeOffset);
        if (this.framedScreen) {
            this.aimAtFramedScreen();
        } else if (this.viewMode === 'first') {
            this.updateFirstPersonCamera();
        } else {
            this.followMyAvatar();
            this.controls.update();
        }
        this.updateShake(delta);
        this.updateLightPulse(delta);

        this.screenMaintenanceTimer -= delta;
        if (this.screenMaintenanceTimer <= 0) {
            this.screenMaintenanceTimer = SCREEN_MAINTENANCE_SECONDS;
            this.maintainScreens();
        }

        this.renderer.render(this.scene, this.camera);
        this.cssRenderer.render(this.cssScene, this.camera);
        this.labelRenderer.render(this.scene, this.camera);

        this.bubbleLayoutTimer -= delta;
        if (this.bubbleLayoutTimer <= 0) {
            this.bubbleLayoutTimer = BUBBLE_LAYOUT_SECONDS;
            this.stackBubbles();
        }
    }

    // "Rung ghế": lắc máy quay ngẫu nhiên quanh vị trí thật, biên độ giảm dần tới 0 rồi dừng hẳn.
    private updateShake(delta: number): void {
        if (this.shakeTimer <= 0) return;
        this.shakeTimer = Math.max(0, this.shakeTimer - delta);
        const fade = this.shakeTimer / SHAKE_SECONDS;
        this.shakeOffset
            .set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5)
            .multiplyScalar(SHAKE_AMPLITUDE * fade);
        this.camera.position.add(this.shakeOffset);
    }

    // "Đổi đèn": đèn ngả dần sang màu khác rồi trả lại màu gốc, đỉnh ở giữa khoảng thời gian (đường sin).
    private updateLightPulse(delta: number): void {
        if (this.lightPulseTimer <= 0) return;
        this.lightPulseTimer = Math.max(0, this.lightPulseTimer - delta);
        const progress = 1 - this.lightPulseTimer / LIGHT_PULSE_SECONDS;
        const mix = this.lightPulseTimer > 0 ? Math.sin(progress * Math.PI) : 0;
        if (this.hemisphereLight && this.baseHemisphereSky && this.baseHemisphereGround) {
            this.hemisphereLight.color.copy(this.baseHemisphereSky).lerp(LIGHT_PULSE_COLOR, mix);
            this.hemisphereLight.groundColor.copy(this.baseHemisphereGround).lerp(LIGHT_PULSE_COLOR, mix);
        }
        if (this.sunLight && this.baseSunColor) this.sunLight.color.copy(this.baseSunColor).lerp(LIGHT_PULSE_COLOR, mix);
    }

    // Người ngồi cạnh nhau nói cùng lúc thì bóng thoại trùng chỗ: bóng nói sau được đẩy lên trên bóng
    // nói trước để đọc được cả hai.
    private stackBubbles(): void {
        const speaking = [...this.avatars.values()]
            .map(avatar => ({ avatar, rect: avatar.bubbleRect() }))
            .filter((entry): entry is { avatar: Avatar; rect: DOMRect } => entry.rect !== null)
            .sort((first, second) => first.avatar.bubbleShownAt - second.avatar.bubbleShownAt);
        const placed: DOMRect[] = [];
        for (const { avatar, rect } of speaking) {
            let lift = 0;
            for (const other of placed) {
                const overlapsX = rect.left < other.right && rect.right > other.left;
                const overlapsY = rect.top - lift < other.bottom && rect.bottom - lift > other.top;
                if (overlapsX && overlapsY) lift = rect.bottom - other.top + BUBBLE_GAP_PIXELS;
            }
            avatar.setBubbleLift(lift);
            placed.push(new DOMRect(rect.x, rect.y - lift, rect.width, rect.height));
        }
        this.avatars.forEach(avatar => {
            if (!avatar.bubbleRect()) avatar.setBubbleLift(0);
        });
    }

    private onKeyDown(event: KeyboardEvent): void {
        if (!this.inputEnabled || event.ctrlKey || event.metaKey || event.altKey || isTypingTarget(event.target)) return;
        if (event.code === VIEW_TOGGLE_KEY) {
            if (!event.repeat) this.setViewMode(this.viewMode === 'first' ? 'third' : 'first');
            return;
        }
        if (event.code === SEAT_KEY) {
            if (!event.repeat) this.callbacks.onSeatKey();
            return;
        }
        if (event.code === JUMP_KEY) {
            // Chặn mặc định để Space không bấm nút đang chọn hay cuộn trang.
            event.preventDefault();
            if (!event.repeat) this.startJumpCharge();
            return;
        }
        if (!MOVE_KEYS[event.code]) return;
        // Thanh tua đang chọn thì mũi tên để tua, chỉ WASD đi.
        if (event.code.startsWith('Arrow') && event.target instanceof HTMLInputElement) return;
        event.preventDefault();
        this.pressedKeys.add(event.code);
    }

    // Hướng phím đang giữ, đổi ra hướng trên sàn theo hướng máy quay đang nhìn; null khi không đi.
    private steerDirection(): THREE.Vector2 | null {
        let strafe = 0;
        let forward = 0;
        this.pressedKeys.forEach(code => {
            const [x, y] = MOVE_KEYS[code];
            strafe += x;
            forward += y;
        });
        strafe = Math.sign(strafe);
        forward = Math.sign(forward);
        if (strafe === 0 && forward === 0 && this.analogSteer.length() >= ANALOG_DEAD_ZONE) {
            strafe = this.analogSteer.x;
            forward = this.analogSteer.y;
        }
        if (strafe === 0 && forward === 0) return null;

        const look =
            this.viewMode === 'first'
                ? new THREE.Vector2(Math.sin(this.lookYaw), Math.cos(this.lookYaw))
                : new THREE.Vector2(this.controls.target.x - this.camera.position.x, this.controls.target.z - this.camera.position.z).normalize();
        const right = new THREE.Vector2(-look.y, look.x);
        return look.multiplyScalar(forward).add(right.multiplyScalar(strafe)).normalize();
    }

    private updateSteering(delta: number): void {
        const mine = this.myAvatar;
        if (!mine) return;
        const direction = this.steerDirection();
        if (!direction) {
            if (this.steering) {
                this.steering = false;
                mine.halt();
                this.callbacks.onSteerEnd(mine.position.x, mine.position.z);
            }
            return;
        }
        if (!this.steering) {
            this.steering = true;
            this.steerReportTimer = 0;
            this.callbacks.onSteerStart();
        }
        const next = this.clampToRoom(mine.position.x + direction.x * WALK_SPEED * delta, mine.position.z + direction.y * WALK_SPEED * delta);
        mine.stepTo(next.x, next.z, Math.atan2(direction.x, direction.y), delta);

        this.steerReportTimer -= delta;
        if (this.steerReportTimer <= 0) {
            this.steerReportTimer = STEER_REPORT_SECONDS;
            const lookahead = WALK_SPEED * STEER_LOOKAHEAD_SECONDS;
            const ahead = this.clampToRoom(next.x + direction.x * lookahead, next.z + direction.y * lookahead);
            this.callbacks.onSteer(ahead.x, ahead.z);
        }
    }

    // Góc nhìn thứ nhất: máy quay ở mắt nhân vật, kéo chuột/ngón tay để nhìn quanh. Đứng yên thì
    // nhân vật quay theo hướng nhìn, để người khác thấy mình đang nhìn về đâu.
    private updateFirstPersonCamera(): void {
        const mine = this.myAvatar;
        if (!mine) return;
        if (!mine.currentSeat && !mine.isWalking && !this.steering) mine.root.rotation.y = this.lookYaw;
        const look = new THREE.Vector3(Math.sin(this.lookYaw) * Math.cos(this.lookPitch), Math.sin(this.lookPitch), Math.cos(this.lookYaw) * Math.cos(this.lookPitch));
        this.camera.position.set(mine.position.x + look.x * EYE_FORWARD, mine.eyeHeight, mine.position.z + look.z * EYE_FORWARD);
        this.camera.lookAt(this.camera.position.clone().add(look));
    }

    // Máy quay đi theo nhân vật của mình; người dùng vẫn xoay/zoom quanh nhân vật bằng kéo, cuộn, chụm.
    private followMyAvatar(): void {
        const mine = this.myAvatar;
        if (!mine) return;
        const offset = mine.position.clone().sub(this.followed);
        offset.y = Math.min(mine.airHeight * CAMERA_JUMP_FOLLOW, CAMERA_JUMP_FOLLOW_MAX) - this.followed.y;
        if (offset.lengthSq() === 0) return;
        this.camera.position.add(offset);
        this.controls.target.add(offset);
        this.followed.add(offset);
    }

    private aimCameraAt(position: THREE.Vector3): void {
        this.followed.set(position.x, 0, position.z);
        this.controls.target.set(position.x, CAMERA_TARGET_HEIGHT, position.z);
        this.camera.position.copy(this.controls.target).add(CAMERA_START_OFFSET);
        this.controls.update();
    }

    private maintainScreens(): void {
        const mine = this.myAvatar;
        this.screens.forEach(surface => {
            if (surface.screen.kind === 'personal' && mine) {
                const near = mine.position.distanceTo(surface.object.position) < PERSONAL_SCREEN_LIVE_DISTANCE;
                surface.setMode(mine.seatId === surface.screen.seatId || near ? 'live' : 'poster');
                surface.applyMuted();
            }
            surface.correctDrift();
        });
    }

    // Màn riêng của người khác luôn câm (chỉ xem lén); màn chung và màn của mình theo nút tắt tiếng.
    private isScreenMuted(screenId: string): boolean {
        const layoutScreen = this.layout.screens.find(candidate => candidate.id === screenId);
        if (layoutScreen?.kind === 'personal') return this.muted || this.myAvatar?.seatId !== layoutScreen.seatId;
        return this.muted;
    }

    private buildProps(): void {
        for (const prop of this.layout.props) {
            const object = this.library.createProp(prop.model);
            if (!object) continue;
            object.position.set(prop.x, 0, prop.z);
            object.rotation.y = prop.rotation;
            object.scale.multiplyScalar(prop.scale);
            this.scene.add(object);
        }
    }

    private buildSeats(): void {
        for (const seat of this.layout.seats) {
            if (!seat.model) continue;
            const object = this.library.createProp(seat.model);
            if (!object) continue;
            object.position.set(seat.x, 0, seat.z);
            object.rotation.y = seat.facing;
            this.scene.add(object);
        }
    }

    private buildScreens(): void {
        for (const screen of this.layout.screens) {
            // Màn máy tính lúc chưa chiếu chỉ là nền tối, lời nhắc dán link chỉ hợp với màn chung lớn.
            const surface = new ScreenSurface(
                screen,
                screen.kind === 'shared' ? this.screenTexts.idle : '',
                this.screenTexts.ended,
                this.serverClock,
                () => this.isScreenMuted(screen.id),
                this.callbacks.onAutoplayBlocked,
                userId => this.shareTrackOf(userId),
                playback => this.callbacks.onScreenFinished(screen.id, playback),
            );
            this.screens.set(screen.id, surface);
            this.scene.add(surface.object);
            this.cssScene.add(surface.cssObject);
        }
    }

    private bindPointer(): void {
        const canvas = this.renderer.domElement;
        canvas.addEventListener(
            'wheel',
            event => {
                if (this.viewMode !== 'first' || !this.inputEnabled) return;
                event.preventDefault();
                this.setFov(this.camera.fov * Math.exp(event.deltaY * WHEEL_ZOOM_RATE));
            },
            { passive: false },
        );
        canvas.addEventListener('pointerdown', event => {
            // Bấm vào cảnh là quay lại điều khiển nhân vật: rời ô đang gõ (Safari không tự làm khi bấm canvas).
            if (document.activeElement instanceof HTMLElement && document.activeElement !== document.body) document.activeElement.blur();
            this.lookDrag = { x: event.clientX, y: event.clientY };
            if (event.pointerType === 'touch') this.touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
            if (this.touches.size === 2) {
                // Hai ngón là chụm để phóng to, không phải bấm hay kéo nhìn.
                this.lookDrag = null;
                this.pinchDistance = this.touchSpread();
            }
        });
        const releaseTouch = (event: PointerEvent) => {
            this.touches.delete(event.pointerId);
            if (this.touches.size < 2) this.pinchDistance = null;
        };
        canvas.addEventListener('pointerup', releaseTouch);
        canvas.addEventListener('pointercancel', releaseTouch);
        const endLook = () => {
            this.lookDrag = null;
        };
        canvas.addEventListener('pointerup', endLook);
        canvas.addEventListener('pointercancel', endLook);
        canvas.addEventListener('pointermove', event => {
            if (this.touches.has(event.pointerId)) this.touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
            if (this.pinchDistance !== null) {
                const spread = this.touchSpread();
                if (this.viewMode === 'first' && spread > 0) this.setFov(this.camera.fov * (this.pinchDistance / spread));
                this.pinchDistance = spread;
                return;
            }
            if (this.viewMode === 'first' && this.lookDrag) {
                // Kéo sang phải thì nhìn sang phải, kéo lên thì nhìn lên, như điều khiển góc nhìn trong game.
                // Đang phóng to thì xoay chậm lại theo tỉ lệ để ngắm không bị vọt.
                const sensitivity = LOOK_SENSITIVITY * (this.camera.fov / this.baseFov);
                this.lookYaw -= (event.clientX - this.lookDrag.x) * sensitivity;
                this.lookPitch = THREE.MathUtils.clamp(this.lookPitch - (event.clientY - this.lookDrag.y) * sensitivity, -MAX_LOOK_PITCH, MAX_LOOK_PITCH);
                this.lookDrag = { x: event.clientX, y: event.clientY };
            }
        });
    }

    private touchSpread(): number {
        const [first, second] = [...this.touches.values()];
        return first && second ? Math.hypot(first.x - second.x, first.y - second.y) : 0;
    }

    private setFov(fov: number): void {
        const next = THREE.MathUtils.clamp(fov, MIN_FIRST_PERSON_FOV, this.baseFov);
        if (next === this.camera.fov) return;
        this.camera.fov = next;
        this.camera.updateProjectionMatrix();
    }

    // Space / nút Nhảy: đang ngồi thì đứng dậy, đang đứng thì bắt đầu vận sức, thả ra mới bật lên.
    startJumpCharge(): void {
        const mine = this.myAvatar;
        if (!mine || !this.inputEnabled) return;
        if (mine.seatId) {
            this.callbacks.onStandRequest();
            return;
        }
        this.chargeStartedAt = performance.now();
    }

    releaseJump(): void {
        const mine = this.myAvatar;
        if (this.chargeStartedAt === null || !mine) return;
        const power = this.chargePower();
        this.chargeStartedAt = null;
        this.jumpEffects.hideCharge();
        // Thả phím khi còn trên không: đáp xuống là bật lên luôn, không nuốt mất cú nhảy.
        if (mine.isAirborne) {
            this.bufferedJump = power;
            return;
        }
        this.jumpNow(power);
    }

    private jumpNow(power: number): void {
        const mine = this.myAvatar;
        if (!mine) return;
        mine.jump(power);
        this.callbacks.onJump(power);
    }

    // Cú nhảy thường chỉ người nhảy nghe; siêu nhảy đâm vỡ màn hình thì cả phòng cùng nghe.
    private playJumpSound(kind: JumpEffectKind, size: number, isMine: boolean): void {
        if (this.muted) return;
        if (kind === 'launch') this.jumpSounds.shatter();
        else if (kind === 'takeoff' && isMine) this.jumpSounds.hop(size);
    }

    private cancelJumpCharge(): void {
        this.chargeStartedAt = null;
        this.bufferedJump = null;
        this.jumpEffects.hideCharge();
        this.myAvatar?.setCrouch(0);
    }

    private chargePower(): number {
        if (this.chargeStartedAt === null) return 0;
        return Math.min(SUPER_JUMP_POWER, (performance.now() - this.chargeStartedAt) / 1000 / FULL_CHARGE_SECONDS);
    }

    // Hướng từ cần điều khiển trên điện thoại: x sang ngang, y tiến lùi, độ dài 0..1.
    setAnalogSteer(x: number, y: number): void {
        this.analogSteer.set(x, y);
        if (this.analogSteer.length() > 1) this.analogSteer.normalize();
    }

    private updateNearbySeat(): void {
        const mine = this.myAvatar;
        let nearest: VenueSeat | null = null;
        if (mine && !mine.seatId) {
            let nearestDistance = SIT_REACH;
            for (const seat of this.layout.seats) {
                if (this.takenSeats.has(seat.id)) continue;
                const distance = Math.hypot(seat.x - mine.position.x, seat.z - mine.position.z);
                if (distance < nearestDistance) {
                    nearest = seat;
                    nearestDistance = distance;
                }
            }
        }
        this.seatHighlight.visible = nearest !== null;
        if (nearest) this.seatHighlight.position.set(nearest.x, 0.02, nearest.z);
        if (nearest?.id === this.nearbySeat?.id) return;
        this.nearbySeat = nearest;
        this.callbacks.onNearbySeatChange(nearest);
    }

    private resize(): void {
        const width = this.container.clientWidth;
        const height = this.container.clientHeight;
        if (width === 0 || height === 0) return;
        this.camera.aspect = width / height;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(width, height);
        this.cssRenderer.setSize(width, height);
        this.labelRenderer.setSize(width, height);
    }
}

// Ô nhận chữ (gõ link, chat, ô chọn) giữ phím cho nó; nút, thanh tua, ô tích thì phím vẫn điều khiển nhân vật.
const NON_TEXT_INPUT_TYPES = new Set(['button', 'checkbox', 'radio', 'range', 'reset', 'submit', 'color', 'file', 'image']);

function isTypingTarget(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    if (target instanceof HTMLInputElement) return !NON_TEXT_INPUT_TYPES.has(target.type);
    return target.isContentEditable || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT';
}
