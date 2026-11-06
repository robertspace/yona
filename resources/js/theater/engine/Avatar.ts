import * as THREE from 'three';
import { CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';

import type { AvatarPlacement, EmoteName, SeatPose, TheaterPerson, VenueSeat } from '../types';
import { CHARACTER_HEIGHT } from './ModelLibrary';
import type { ModelLibrary } from './ModelLibrary';

type MotionName = 'idle' | 'walk' | 'sit' | 'game' | 'wave' | 'clap' | 'laugh' | 'jump';

// Tên động tác trong tệp clip của Tripo cho từng trạng thái nhân vật.
const CLIP_NAMES: Record<MotionName, string> = {
    idle: 'idle',
    walk: 'walk',
    sit: 'sit',
    game: 'play_video_game',
    wave: 'wave_goodbye_01',
    clap: 'clap',
    laugh: 'laugh_01',
    jump: 'jump',
};

const POSE_MOTION: Record<SeatPose, MotionName> = { sit: 'sit', game: 'game' };

// Cảm xúc đứng thì chạy động tác (đúng một lượt, tối đa vài giây); đang ngồi thì chỉ bay biểu tượng.
const EMOTE_MOTION: Partial<Record<EmoteName, MotionName>> = { wave: 'wave', clap: 'clap', laugh: 'laugh', jump: 'jump' };

export const EMOTE_SYMBOL: Record<EmoteName, string> = { wave: '👋', clap: '👏', laugh: '😂', jump: '🎉', heart: '❤️' };

export const WALK_SPEED = 1.7;
const TURN_SPEED = 10;
const ARRIVE_DISTANCE = 0.04;
const CROSSFADE_SECONDS = 0.25;
const EMOTE_MAX_SECONDS = 3.2;
const BUBBLE_SECONDS = 6;
const FLOAT_SYMBOL_MS = 1800;
const LABEL_HEIGHT = CHARACTER_HEIGHT + 0.18;
// Ngồi xuống thì đầu thấp hơn; nhãn tên và bóng thoại hạ theo, tính từ mặt ghế (gốc nhân vật khi ngồi).
const SEATED_LABEL_HEIGHT = 1.02;
const BUBBLE_GAP = 0.32;
const HEARING_MIN_OPACITY = 0.4;
// Độ cao mắt tính từ gốc nhân vật, cho góc nhìn thứ nhất.
const STANDING_EYE_HEIGHT = 1.0;
const SEATED_EYE_HEIGHT = 0.78;

// Nhảy: giữ phím để vận sức, độ cao từ thấp nhất tới cao nhất theo sức; trọng lực kéo về sàn.
const GRAVITY = 20;
const MIN_JUMP_HEIGHT = 0.6;
const MAX_JUMP_HEIGHT = 4.5;
// Vận sức quá mức (sức 2) là siêu nhảy: vọt khỏi phòng rồi rơi lại.
export const SUPER_JUMP_POWER = 2;
// Bật lên thường, siêu nhảy vọt khỏi phòng, hoặc đáp xuống sàn.
export type JumpEffectKind = 'takeoff' | 'launch' | 'land';
const SUPER_JUMP_HEIGHT = 30;
// Lúc vận sức nhân vật nhún xuống (dẹt và bè ra) cho thấy sức đang tăng.
const CROUCH_SQUASH = 0.28;
const CROUCH_SPREAD = 0.12;

// Động tác ngồi của Tripo hạ hông xuống so với bàn chân; độ cao đặt nhân vật để mông chạm mặt ghế.
const SIT_OFFSET_Y: Record<SeatPose, number> = { sit: -0.02, game: -0.02 };

export class Avatar {
    readonly root = new THREE.Group();
    private readonly body: THREE.Object3D;
    private readonly mixer: THREE.AnimationMixer;
    private readonly actions = new Map<MotionName, THREE.AnimationAction>();
    private readonly label: CSS2DObject;
    private readonly bubble: CSS2DObject;
    private readonly bubbleText: HTMLDivElement;
    private current: MotionName | null = null;
    private target: THREE.Vector2 | null = null;
    private seat: VenueSeat | null = null;
    private pendingSeat: VenueSeat | null = null;
    private emoteTimer = 0;
    private bubbleTimer = 0;
    private bubbleLift = 0;
    private bubbleStartedAt = 0;
    private hidden = false;
    private jumpHeight = 0;
    private jumpVelocity = 0;
    private jumpPeak = 0;
    // Sân khấu gắn vào để vẽ bụi lúc bật lên / đáp xuống; size 1 là cú nhảy thường.
    onJumpEffect: ((kind: JumpEffectKind, size: number) => void) | null = null;

    constructor(
        readonly person: TheaterPerson,
        library: ModelLibrary,
        isSelf: boolean,
        // Độ cao mặt sàn tại một điểm (sân khấu cao hơn sàn).
        private readonly floorHeightAt: (x: number, z: number) => number,
    ) {
        const body = library.createCharacter(person.outfit);
        this.body = body;
        this.root.add(body);
        this.mixer = new THREE.AnimationMixer(body);
        for (const [motion, clipName] of Object.entries(CLIP_NAMES) as [MotionName, string][]) {
            const clip = library.clips().find(candidate => candidate.name === clipName);
            if (clip) this.actions.set(motion, this.mixer.clipAction(clip));
        }

        this.label = new CSS2DObject(Avatar.labelElement(person.name, isSelf));
        this.label.position.y = LABEL_HEIGHT;
        this.root.add(this.label);

        // Lớp ngoài do CSS2DRenderer đặt vị trí; lớp trong là bóng thoại, được đẩy lên khi đè bóng khác.
        const bubbleAnchor = document.createElement('div');
        this.bubbleText = document.createElement('div');
        this.bubbleText.className = 'max-w-56 rounded-xl bg-white px-3 py-1.5 text-sm text-[#1c2024] shadow-overlay break-words transition-transform duration-150';
        bubbleAnchor.appendChild(this.bubbleText);
        this.bubble = new CSS2DObject(bubbleAnchor);
        this.bubble.position.y = LABEL_HEIGHT + BUBBLE_GAP;
        this.bubble.visible = false;
        this.root.add(this.bubble);

        this.play('idle');
    }

    get currentSeat(): VenueSeat | null {
        return this.seat;
    }

    // Vòng sáng quanh nhãn tên khi người này đang nói.
    setSpeaking(speaking: boolean): void {
        this.label.element.classList.toggle('ring-2', speaking);
        this.label.element.classList.toggle('ring-n-teal-9', speaking);
        this.label.element.dataset.speaking = speaking ? 'true' : 'false';
    }

    // Mình nghe người này rõ tới đâu (0..1): nhãn tên mờ dần theo, người ngoài tầm nghe nhạt hẳn.
    setHearing(volume: number): void {
        this.label.element.style.opacity = String(HEARING_MIN_OPACITY + (1 - HEARING_MIN_OPACITY) * volume);
        this.label.element.dataset.hearing = volume.toFixed(2);
    }

    get seatId(): string | null {
        return this.seat?.id ?? this.pendingSeat?.id ?? null;
    }

    get position(): THREE.Vector3 {
        return this.root.position;
    }

    placement(): AvatarPlacement {
        return { x: this.root.position.x, z: this.root.position.z, facing: this.root.rotation.y, seatId: this.seat?.id ?? null };
    }

    placeAt(x: number, z: number, facing = 0): void {
        this.leaveSeat();
        this.target = null;
        this.root.position.set(x, this.floorHeightAt(x, z), z);
        this.root.rotation.y = facing;
        this.play('idle');
    }

    get isWalking(): boolean {
        return this.target !== null;
    }

    get eyeHeight(): number {
        return this.root.position.y + (this.seat ? SEATED_EYE_HEIGHT : STANDING_EYE_HEIGHT);
    }

    // Góc nhìn thứ nhất: máy quay nằm trong đầu nhân vật nên ẩn thân, nhãn tên và bóng thoại của chính mình.
    setHidden(hidden: boolean): void {
        this.hidden = hidden;
        this.body.visible = !hidden;
        this.label.visible = !hidden;
        this.bubble.visible = !hidden && this.bubbleTimer > 0;
    }

    // Đi bằng phím: sân khấu tính sẵn vị trí kế tiếp (đã chặn trong phòng), nhân vật bước tới và quay theo hướng đi.
    stepTo(x: number, z: number, heading: number, deltaSeconds: number): void {
        this.leaveSeat();
        this.pendingSeat = null;
        this.target = null;
        this.emoteTimer = 0;
        this.play('walk');
        this.root.position.set(x, this.floorHeightAt(x, z), z);
        this.turnTowards(heading, deltaSeconds);
    }

    // Thả phím: đứng lại nếu không còn đích nào để đi.
    halt(): void {
        if (!this.target && !this.seat && this.current === 'walk') this.play('idle');
    }

    walkTo(x: number, z: number): void {
        this.leaveSeat();
        this.pendingSeat = null;
        this.target = new THREE.Vector2(x, z);
    }

    // Đi tới trước ghế rồi ngồi xuống; ghế đã được máy chủ giữ cho người này.
    walkToSeat(seat: VenueSeat): void {
        this.leaveSeat();
        this.pendingSeat = seat;
        this.target = new THREE.Vector2(seat.x, seat.z);
    }

    sitImmediately(seat: VenueSeat): void {
        this.pendingSeat = null;
        this.target = null;
        this.sit(seat);
    }

    standUp(): void {
        if (!this.seat) return;
        const { x, z, facing } = this.seat;
        this.leaveSeat();
        // Bước ra khỏi ghế theo hướng đang nhìn để không đứng lọt trong ghế.
        const standX = x + Math.sin(facing) * 0.55;
        const standZ = z + Math.cos(facing) * 0.55;
        this.root.position.set(standX, this.floorHeightAt(standX, standZ), standZ);
        this.play('idle');
    }

    emote(emote: EmoteName): void {
        this.floatSymbol(EMOTE_SYMBOL[emote]);
        const motion = EMOTE_MOTION[emote];
        if (!motion || this.seat || this.target) return;
        this.play(motion, true);
        this.emoteTimer = Math.min(this.actions.get(motion)?.getClip().duration ?? EMOTE_MAX_SECONDS, EMOTE_MAX_SECONDS);
    }

    // Khung bóng thoại trên màn ở vị trí chưa đẩy, để xếp tầng khi nhiều người nói cạnh nhau.
    bubbleRect(): DOMRect | null {
        if (!this.bubble.visible) return null;
        const rect = this.bubbleText.getBoundingClientRect();
        return new DOMRect(rect.x, rect.y + this.bubbleLift, rect.width, rect.height);
    }

    setBubbleLift(pixels: number): void {
        if (this.bubbleLift === pixels) return;
        this.bubbleLift = pixels;
        this.bubbleText.style.transform = pixels ? `translateY(${-pixels}px)` : '';
    }

    get bubbleShownAt(): number {
        return this.bubbleStartedAt;
    }

    say(text: string): void {
        this.bubbleStartedAt = performance.now();
        this.bubbleText.textContent = text;
        this.bubble.visible = !this.hidden;
        this.bubbleTimer = BUBBLE_SECONDS;
    }

    get isAirborne(): boolean {
        return this.jumpHeight > 0 || this.jumpVelocity > 0;
    }

    // Độ cao đang bay so với sàn (0 khi đứng trên sàn).
    get airHeight(): number {
        return this.jumpHeight;
    }

    // Nhún xuống theo sức đang vận (0..1).
    setCrouch(amount: number): void {
        this.root.scale.set(1 + CROUCH_SPREAD * amount, 1 - CROUCH_SQUASH * amount, 1 + CROUCH_SPREAD * amount);
    }

    // Bật lên với sức 0..1. Đang ngồi, đang đi tới ghế hoặc còn trên không thì bỏ qua.
    jump(power: number): void {
        this.setCrouch(0);
        if (this.seatId || this.isAirborne) return;
        const height = power >= SUPER_JUMP_POWER ? SUPER_JUMP_HEIGHT : THREE.MathUtils.lerp(MIN_JUMP_HEIGHT, MAX_JUMP_HEIGHT, THREE.MathUtils.clamp(power, 0, 1));
        this.jumpVelocity = Math.sqrt(2 * GRAVITY * height);
        this.jumpPeak = height;
        this.onJumpEffect?.(power >= SUPER_JUMP_POWER ? 'launch' : 'takeoff', 0.6 + height / MAX_JUMP_HEIGHT);
    }

    update(deltaSeconds: number): void {
        this.mixer.update(deltaSeconds);
        this.updateWalking(deltaSeconds);
        this.updateJump(deltaSeconds);

        if (this.emoteTimer > 0) {
            this.emoteTimer -= deltaSeconds;
            if (this.emoteTimer <= 0) this.play(this.restingMotion());
        }
        if (this.bubbleTimer > 0) {
            this.bubbleTimer -= deltaSeconds;
            if (this.bubbleTimer <= 0) this.bubble.visible = false;
        }
    }

    dispose(): void {
        this.mixer.stopAllAction();
        this.label.element.remove();
        this.bubble.element.remove();
        this.root.removeFromParent();
    }

    private updateWalking(deltaSeconds: number): void {
        if (!this.target) return;
        const position = this.root.position;
        const toTarget = new THREE.Vector2(this.target.x - position.x, this.target.y - position.z);
        const distance = toTarget.length();

        if (distance <= ARRIVE_DISTANCE) {
            position.set(this.target.x, this.floorHeightAt(this.target.x, this.target.y), this.target.y);
            this.target = null;
            if (this.pendingSeat) {
                const seat = this.pendingSeat;
                this.pendingSeat = null;
                this.sit(seat);
            } else {
                this.play('idle');
            }
            return;
        }

        this.emoteTimer = 0;
        this.play('walk');
        const step = Math.min(distance, WALK_SPEED * deltaSeconds);
        position.x += (toTarget.x / distance) * step;
        position.z += (toTarget.y / distance) * step;
        position.y = this.floorHeightAt(position.x, position.z);
        this.turnTowards(Math.atan2(toTarget.x, toTarget.y), deltaSeconds);
    }

    private updateJump(deltaSeconds: number): void {
        if (!this.isAirborne) return;
        this.jumpVelocity -= GRAVITY * deltaSeconds;
        this.jumpHeight += this.jumpVelocity * deltaSeconds;
        const landed = this.jumpHeight <= 0;
        if (landed) {
            this.jumpHeight = 0;
            this.jumpVelocity = 0;
        }
        const position = this.root.position;
        position.y = this.floorHeightAt(position.x, position.z) + this.jumpHeight;
        if (landed) this.onJumpEffect?.('land', 0.6 + this.jumpPeak / MAX_JUMP_HEIGHT);
    }

    private turnTowards(heading: number, deltaSeconds: number): void {
        const difference = Math.atan2(Math.sin(heading - this.root.rotation.y), Math.cos(heading - this.root.rotation.y));
        this.root.rotation.y += difference * Math.min(1, TURN_SPEED * deltaSeconds);
    }

    private sit(seat: VenueSeat): void {
        this.seat = seat;
        this.root.position.set(seat.x, seat.height + SIT_OFFSET_Y[seat.pose], seat.z);
        this.root.rotation.y = seat.facing;
        this.placeLabels(SEATED_LABEL_HEIGHT);
        this.play(POSE_MOTION[seat.pose]);
    }

    private leaveSeat(): void {
        if (!this.seat) return;
        this.seat = null;
        this.root.position.y = this.floorHeightAt(this.root.position.x, this.root.position.z);
        this.placeLabels(LABEL_HEIGHT);
    }

    private placeLabels(labelHeight: number): void {
        this.label.position.y = labelHeight;
        this.bubble.position.y = labelHeight + BUBBLE_GAP;
    }

    private restingMotion(): MotionName {
        if (this.seat) return POSE_MOTION[this.seat.pose];
        return this.target ? 'walk' : 'idle';
    }

    private play(motion: MotionName, once = false): void {
        if (this.current === motion && !once) return;
        const next = this.actions.get(motion);
        if (!next) return;
        const previous = this.current ? this.actions.get(this.current) : undefined;
        next.reset();
        next.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity);
        next.clampWhenFinished = once;
        next.fadeIn(CROSSFADE_SECONDS).play();
        if (previous && previous !== next) previous.fadeOut(CROSSFADE_SECONDS);
        this.current = motion;
    }

    private floatSymbol(symbol: string): void {
        const element = document.createElement('div');
        element.className = 'text-3xl';
        element.textContent = symbol;
        const floating = new CSS2DObject(element);
        floating.position.y = LABEL_HEIGHT + 0.1;
        this.root.add(floating);
        // CSS2DRenderer giữ transform của phần tử nên hiệu ứng bay lên đặt ở lớp con.
        const drift = document.createElement('div');
        drift.textContent = symbol;
        element.replaceChildren(drift);
        drift.animate(
            [
                { transform: 'translateY(0) scale(0.6)', opacity: 0 },
                { transform: 'translateY(-12px) scale(1.15)', opacity: 1, offset: 0.2 },
                { transform: 'translateY(-70px) scale(1)', opacity: 0 },
            ],
            { duration: FLOAT_SYMBOL_MS, easing: 'ease-out' },
        );
        window.setTimeout(() => {
            floating.removeFromParent();
            element.remove();
        }, FLOAT_SYMBOL_MS);
    }

    private static labelElement(name: string, isSelf: boolean): HTMLDivElement {
        const element = document.createElement('div');
        element.className = isSelf
            ? 'rounded-full bg-n-brand px-2 py-0.5 text-xs font-medium text-white whitespace-nowrap'
            : 'rounded-full bg-[rgba(0,0,0,0.6)] px-2 py-0.5 text-xs font-medium text-white whitespace-nowrap';
        element.textContent = name;
        return element;
    }
}
