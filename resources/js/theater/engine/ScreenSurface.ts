import * as THREE from 'three';
import { CSS3DObject } from 'three/examples/jsm/renderers/CSS3DRenderer.js';

import type { ScreenPlayback, ScreenProgress, VenueScreen } from '../types';
import { YoutubePlayer } from './YoutubePlayer';

// Một màn chiếu trong cảnh. Khung iframe nằm ở lớp CSS3D phía sau canvas WebGL; trong cảnh 3D có
// một mặt "đục lỗ" (ghi alpha 0) đúng chỗ màn để nhìn xuyên xuống iframe, nên nhân vật đứng trước
// màn vẫn che được hình như thật.

const PIXELS_PER_METER = 100;
// Chỉ kéo lại khi lệch rõ và trình phát đang chạy (không phải đang tải); tua xong để yên một lúc cho
// video tải kịp, tránh vòng tua - tải - tua làm hình giật liên tục.
const DRIFT_TOLERANCE_SECONDS = 2;
const DRIFT_COOLDOWN_MS = 5000;
// Còn chừng này giây là coi như đã hết, để không tua vào khúc cuối rồi kết thúc ngay.
const END_MARGIN_SECONDS = 0.5;
// Buổi live: chậm hơn điểm live quá ngần này thì kéo lên điểm live, để cả phòng xem cùng một khoảnh khắc.
const LIVE_EDGE_TOLERANCE_SECONDS = 15;
// Viền màn theo kích thước màn: màn rạp viền dày, màn máy tính viền mảnh.
const FRAME_BORDER_RATIO = 0.02;

export type ScreenMode = 'live' | 'poster';

export class ScreenSurface {
    readonly object = new THREE.Group();
    readonly cssObject: CSS3DObject;
    private readonly content: HTMLDivElement;
    private readonly idle: HTMLDivElement;
    // Che trình phát khi video đã hết: giữ nguyên trình phát (và quyền phát tiếng trình duyệt đã cho) để
    // video kế tiếp chạy trong cùng khung, không phải xin phát tiếng lại.
    private readonly endedCover: HTMLDivElement;
    private player: YoutubePlayer | null = null;
    private playback: ScreenPlayback | null = null;
    private loadedVideoId: string | null = null;
    private mode: ScreenMode;
    private readonly durations = new Map<string, number>();
    // Video là buổi phát trực tiếp: không có mốc giây chung, mỗi máy bám điểm live của YouTube.
    private readonly liveVideoIds = new Set<string>();
    private readonly endedLiveVideoIds = new Set<string>();
    private lastSeekAt = 0;
    private finishedReportedFor: number | null = null;

    constructor(
        readonly screen: VenueScreen,
        idleText: string,
        private readonly endedText: string,
        private readonly serverClock: () => number,
        private readonly isMuted: () => boolean,
        private readonly onAutoplayBlocked: () => void,
        // Luồng hình màn hình một người đang chia sẻ qua thoại của phòng.
        private readonly shareTrackOf: (userId: number) => MediaStreamTrack | null,
        // Video đã hết mà hàng chờ còn: xin máy chủ chuyển sang video kế tiếp.
        private readonly onFinished: (playback: ScreenPlayback) => void,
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
        this.endedCover = document.createElement('div');
        this.endedCover.className = 'absolute inset-0';
        this.endedCover.hidden = true;
        element.classList.add('relative');
        // Khung YouTube nằm dưới cảnh 3D, không bao giờ cần bấm vào: chặn nó giữ focus của trang,
        // nếu không phím WASD rơi vào khung video và nhân vật đứng khựng.
        element.inert = true;
        element.append(this.content, this.idle, this.endedCover);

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

    // Gọi định kỳ: video đã hết thì chuyển sang màn kết thúc; còn chạy thì kéo về mốc chuẩn của phòng nếu lệch.
    correctDrift(): void {
        const playback = this.playback;
        if (!playback || playback.source !== 'youtube') return;
        this.rememberDuration();
        if (this.hasEnded(playback)) {
            if (this.player && this.endedCover.hidden) this.render();
            this.reportFinished(playback);
            return;
        }
        if (!this.player || playback.pausedAt !== null || !this.player.isPlaying()) return;
        if (performance.now() - this.lastSeekAt < DRIFT_COOLDOWN_MS) return;
        const current = this.player.currentTime();
        if (current === null) return;
        if (this.isLive(playback)) {
            const liveEdge = this.player.duration();
            if (liveEdge !== null && liveEdge - current > LIVE_EDGE_TOLERANCE_SECONDS) this.seekPlayer(liveEdge);
            return;
        }
        const expected = this.expectedSeconds(playback);
        if (Math.abs(current - expected) > DRIFT_TOLERANCE_SECONDS) this.seekPlayer(expected);
    }

    // Vị trí, độ dài và đã hết chưa của video trên màn này, cho thanh tiến trình ở bảng điều khiển.
    progress(): ScreenProgress | null {
        const playback = this.playback;
        if (!playback || playback.source !== 'youtube' || !playback.videoId) return null;
        this.rememberDuration();
        const captionTracks = this.player?.captionTracks() ?? [];
        const ended = this.hasEnded(playback);
        if (this.isLive(playback)) return { current: 0, duration: null, ended, live: true, captionTracks };
        const duration = this.durations.get(playback.videoId) ?? null;
        const position = this.positionOf(playback);
        return { current: ended && duration !== null ? duration : position, duration, ended, live: false, captionTracks };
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
        this.endedCover.hidden = true;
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

        const ended = this.hasEnded(playback);
        if (this.mode === 'poster') {
            this.stopPlayer();
            this.fillPoster(this.content, playback.videoId, '');
            return;
        }
        if (ended) {
            if (this.player) {
                this.player.pause();
                this.fillPoster(this.endedCover, playback.videoId, this.endedText);
                this.endedCover.hidden = false;
            } else {
                this.fillPoster(this.content, playback.videoId, this.endedText);
            }
            return;
        }

        const paused = playback.pausedAt !== null;
        if (!this.player) {
            this.player = new YoutubePlayer(this.content, this.isMuted(), this.onAutoplayBlocked, () => this.onPlayerEnded());
        }
        if (this.loadedVideoId !== playback.videoId) {
            this.loadedVideoId = playback.videoId;
            this.lastSeekAt = performance.now();
            void this.player.load(playback.videoId, () => this.positionOf(playback), paused);
            return;
        }
        if (this.isLive(playback)) {
            if (!paused) this.seekPlayer(this.player.duration() ?? 0);
        } else {
            this.seekPlayer(this.positionOf(playback));
        }
        if (paused) this.player.pause();
        else this.player.play();
    }

    // Ảnh bìa video: màn riêng ở xa, hoặc video đã chiếu xong (kèm dòng báo trên ảnh).
    private fillPoster(target: HTMLElement, videoId: string, caption: string): void {
        const poster = document.createElement('img');
        poster.src = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
        poster.className = 'size-full object-cover';
        poster.alt = '';
        if (!caption) {
            target.replaceChildren(poster);
            return;
        }
        const wrapper = document.createElement('div');
        wrapper.className = 'relative size-full';
        poster.classList.add('opacity-40');
        const label = document.createElement('div');
        label.className = 'absolute inset-0 flex items-center justify-center p-2 text-center font-medium text-white';
        label.style.fontSize = `${Math.max(9, this.screen.height * 6)}px`;
        label.textContent = caption;
        wrapper.append(poster, label);
        target.replaceChildren(wrapper);
    }

    // Trình phát báo hết video sớm hơn mốc của phòng (lệch nhỏ): ghi lại độ dài để mọi lần vẽ sau coi là đã hết.
    private onPlayerEnded(): void {
        const playback = this.playback;
        if (!playback?.videoId) return;
        if (this.isLive(playback)) {
            this.endedLiveVideoIds.add(playback.videoId);
            this.render();
            this.reportFinished(playback);
            return;
        }
        const position = this.positionOf(playback);
        this.durations.set(playback.videoId, Math.min(this.durations.get(playback.videoId) ?? position, position));
        this.render();
        this.reportFinished(playback);
    }

    private reportFinished(playback: ScreenPlayback): void {
        if (playback.queue.length === 0 || this.finishedReportedFor === playback.startedAt) return;
        this.finishedReportedFor = playback.startedAt;
        this.onFinished(playback);
    }

    // Độ dài trình phát báo cho buổi live là thời gian buổi live đã chạy, không phải độ dài video: không ghi lại.
    private rememberDuration(): void {
        const videoId = this.playback?.videoId;
        if (!videoId || !this.player || this.loadedVideoId !== videoId) return;
        if (this.player.isLive()) {
            if (this.liveVideoIds.has(videoId)) return;
            this.liveVideoIds.add(videoId);
            this.durations.delete(videoId);
            if (this.playback?.pausedAt === null) this.seekPlayer(this.player.duration() ?? 0);
            return;
        }
        const duration = this.player.duration();
        if (duration !== null && !this.liveVideoIds.has(videoId) && !this.durations.has(videoId)) this.durations.set(videoId, duration);
    }

    private isLive(playback: ScreenPlayback): boolean {
        return playback.videoId !== null && this.liveVideoIds.has(playback.videoId);
    }

    private hasEnded(playback: ScreenPlayback): boolean {
        if (this.isLive(playback)) return this.endedLiveVideoIds.has(playback.videoId as string);
        const duration = playback.videoId ? this.durations.get(playback.videoId) : undefined;
        return duration !== undefined && this.positionOf(playback) >= duration - END_MARGIN_SECONDS;
    }

    private seekPlayer(seconds: number): void {
        this.lastSeekAt = performance.now();
        this.player?.seek(seconds);
    }

    private positionOf(playback: ScreenPlayback): number {
        return playback.pausedAt ?? this.expectedSeconds(playback);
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
