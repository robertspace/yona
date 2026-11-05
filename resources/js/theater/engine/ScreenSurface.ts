import * as THREE from 'three';
import { CSS3DObject } from 'three/examples/jsm/renderers/CSS3DRenderer.js';

import type { ScreenPlayback, VenueScreen } from '../types';
import { YoutubePlayer } from './YoutubePlayer';

// Một màn chiếu trong cảnh. Khung iframe nằm ở lớp CSS3D phía sau canvas WebGL; trong cảnh 3D có
// một mặt "đục lỗ" (ghi alpha 0) đúng chỗ màn để nhìn xuyên xuống iframe, nên nhân vật đứng trước
// màn vẫn che được hình như thật.

const PIXELS_PER_METER = 100;
const DRIFT_TOLERANCE_SECONDS = 1.5;
// Viền màn theo kích thước màn: màn rạp viền dày, màn máy tính viền mảnh.
const FRAME_BORDER_RATIO = 0.02;

export type ScreenMode = 'live' | 'poster';

export class ScreenSurface {
    readonly object = new THREE.Group();
    readonly cssObject: CSS3DObject;
    private readonly content: HTMLDivElement;
    private readonly idle: HTMLDivElement;
    private player: YoutubePlayer | null = null;
    private playback: ScreenPlayback | null = null;
    private loadedVideoId: string | null = null;
    private mode: ScreenMode;

    constructor(
        readonly screen: VenueScreen,
        idleText: string,
        private readonly serverClock: () => number,
        private readonly isMuted: () => boolean,
        private readonly onAutoplayBlocked: () => void,
        // Luồng hình màn hình một người đang chia sẻ qua thoại của phòng.
        private readonly shareTrackOf: (userId: number) => MediaStreamTrack | null,
    ) {
        this.mode = screen.kind === 'shared' ? 'live' : 'poster';
        const { width, height } = screen;
        const border = width * FRAME_BORDER_RATIO;

        const frame = new THREE.Mesh(
            new THREE.BoxGeometry(width + border * 2, height + border * 2, 0.02),
            new THREE.MeshStandardMaterial({ color: '#0d0d10', roughness: 0.4 }),
        );
        frame.position.z = -0.012;
        const hole = new THREE.Mesh(
            new THREE.PlaneGeometry(width, height),
            new THREE.MeshBasicMaterial({ color: '#000000', opacity: 0, transparent: false, blending: THREE.NoBlending }),
        );
        this.object.add(frame, hole);
        this.object.position.set(screen.x, screen.y, screen.z);
        this.object.rotation.y = screen.rotation;

        const element = document.createElement('div');
        element.style.width = `${width * PIXELS_PER_METER}px`;
        element.style.height = `${height * PIXELS_PER_METER}px`;
        element.className = 'overflow-hidden bg-[#000]';
        this.content = document.createElement('div');
        this.content.className = 'size-full';
        this.idle = document.createElement('div');
        this.idle.className = 'flex size-full items-center justify-center bg-[#0d0f1a] p-2 text-center text-white/70';
        this.idle.style.fontSize = `${Math.max(9, height * 5)}px`;
        this.idle.textContent = idleText;
        element.append(this.content, this.idle);

        this.cssObject = new CSS3DObject(element);
        this.cssObject.position.copy(this.object.position);
        this.cssObject.rotation.copy(this.object.rotation);
        this.cssObject.scale.setScalar(1 / PIXELS_PER_METER);
        this.render();
    }

    get state(): ScreenPlayback | null {
        return this.playback;
    }

    setPlayback(playback: ScreenPlayback | null): void {
        this.playback = playback;
        this.render();
    }

    // Màn riêng ở xa chỉ hiện ảnh bìa; tới gần (hoặc màn của mình) mới mở trình phát.
    setMode(mode: ScreenMode): void {
        if (this.mode === mode) return;
        this.mode = mode;
        this.render();
    }

    // Luồng chia sẻ thường tới sau trạng thái màn: có luồng mới thì gắn lại.
    refreshShare(): void {
        if (this.playback?.source === 'share') this.render();
    }

    // Màn này đang chiếu màn hình người dùng nào (để quyết âm lượng tiếng của màn hình chia sẻ).
    get sharerId(): number | null {
        return this.playback?.source === 'share' ? this.playback.setBy : null;
    }

    applyMuted(): void {
        this.player?.setMuted(this.isMuted());
    }

    // Gọi định kỳ: kéo trình phát về đúng mốc chuẩn của phòng nếu lệch quá ngưỡng.
    correctDrift(): void {
        if (!this.player || !this.playback || this.playback.source !== 'youtube' || this.playback.pausedAt !== null) return;
        const current = this.player.currentTime();
        if (current === null) return;
        const expected = this.expectedSeconds(this.playback);
        if (Math.abs(current - expected) > DRIFT_TOLERANCE_SECONDS) this.player.seek(expected);
    }

    dispose(): void {
        this.player?.destroy();
        this.cssObject.element.remove();
        this.object.removeFromParent();
        this.cssObject.removeFromParent();
    }

    private render(): void {
        const playback = this.playback;
        this.idle.hidden = playback !== null;
        this.content.hidden = playback === null;
        if (!playback) {
            this.stopPlayer();
            this.content.replaceChildren();
            return;
        }

        if (playback.source === 'share') {
            this.stopPlayer();
            this.renderShare(playback.setBy);
            return;
        }
        if (!playback.videoId) return;

        if (this.mode === 'poster') {
            this.stopPlayer();
            const poster = document.createElement('img');
            poster.src = `https://i.ytimg.com/vi/${playback.videoId}/hqdefault.jpg`;
            poster.className = 'size-full object-cover';
            poster.alt = '';
            this.content.replaceChildren(poster);
            return;
        }

        const paused = playback.pausedAt !== null;
        const position = paused ? (playback.pausedAt as number) : this.expectedSeconds(playback);
        if (!this.player) {
            this.player = new YoutubePlayer(this.content, this.isMuted(), this.onAutoplayBlocked);
        }
        if (this.loadedVideoId !== playback.videoId) {
            this.loadedVideoId = playback.videoId;
            void this.player.load(playback.videoId as string, position, paused);
            return;
        }
        if (paused) {
            this.player.pause();
            this.player.seek(position);
        } else {
            this.player.seek(position);
            this.player.play();
        }
    }

    // Màn hình chia sẻ chỉ có hình ở đây (câm); tiếng của nó đi theo luồng tiếng của thoại.
    private renderShare(sharerId: number): void {
        const track = this.shareTrackOf(sharerId);
        const current = this.content.firstElementChild;
        if (current instanceof HTMLVideoElement && current.srcObject instanceof MediaStream && current.srcObject.getVideoTracks()[0] === track) return;
        if (!track) {
            this.content.replaceChildren();
            return;
        }
        const video = document.createElement('video');
        video.autoplay = true;
        video.muted = true;
        video.playsInline = true;
        video.className = 'size-full object-contain';
        video.srcObject = new MediaStream([track]);
        this.content.replaceChildren(video);
        void video.play().catch(() => undefined);
    }

    private stopPlayer(): void {
        this.player?.destroy();
        this.player = null;
        this.loadedVideoId = null;
    }

    private expectedSeconds(playback: ScreenPlayback): number {
        return Math.max(0, (this.serverClock() - playback.startedAt) / 1000);
    }
}
