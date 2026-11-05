// Bọc YouTube IFrame Player API: nạp script một lần, tạo trình phát không có nút điều khiển
// (cả phòng điều khiển qua máy chủ), báo khi trình duyệt chặn tự phát có tiếng.

interface YoutubeApiPlayer {
    loadVideoById(options: { videoId: string; startSeconds: number }): void;
    playVideo(): void;
    pauseVideo(): void;
    seekTo(seconds: number, allowSeekAhead: boolean): void;
    getCurrentTime(): number;
    getPlayerState(): number;
    mute(): void;
    unMute(): void;
    isMuted(): boolean;
    destroy(): void;
}

interface YoutubeNamespace {
    Player: new (
        element: HTMLElement,
        options: {
            videoId: string;
            width: string;
            height: string;
            playerVars: Record<string, number | string>;
            events: { onReady: () => void; onStateChange: (event: { data: number }) => void };
        },
    ) => YoutubeApiPlayer;
}

declare global {
    interface Window {
        YT?: YoutubeNamespace;
        onYouTubeIframeAPIReady?: () => void;
    }
}

const API_SCRIPT = 'https://www.youtube.com/iframe_api';
const STATE_PLAYING = 1;
const AUTOPLAY_CHECK_MS = 2500;

let apiReady: Promise<YoutubeNamespace> | null = null;

function loadYoutubeApi(): Promise<YoutubeNamespace> {
    if (window.YT?.Player) return Promise.resolve(window.YT);
    apiReady ??= new Promise(resolve => {
        const previous = window.onYouTubeIframeAPIReady;
        window.onYouTubeIframeAPIReady = () => {
            previous?.();
            resolve(window.YT as YoutubeNamespace);
        };
        const script = document.createElement('script');
        script.src = API_SCRIPT;
        document.head.appendChild(script);
    });
    return apiReady;
}

export class YoutubePlayer {
    private player: YoutubeApiPlayer | null = null;
    private ready = false;
    private wantsMuted: boolean;
    private destroyed = false;

    constructor(
        private readonly host: HTMLElement,
        muted: boolean,
        private readonly onAutoplayBlocked: () => void,
    ) {
        this.wantsMuted = muted;
    }

    async load(videoId: string, startSeconds: number, paused: boolean): Promise<void> {
        const youtube = await loadYoutubeApi();
        if (this.destroyed) return;

        if (this.player && this.ready) {
            this.player.loadVideoById({ videoId, startSeconds });
            if (paused) this.player.pauseVideo();
            return;
        }

        const mount = document.createElement('div');
        this.host.replaceChildren(mount);
        this.player = new youtube.Player(mount, {
            videoId,
            width: '100%',
            height: '100%',
            playerVars: { autoplay: 1, controls: 0, disablekb: 1, rel: 0, playsinline: 1, iv_load_policy: 3, start: Math.floor(startSeconds) },
            events: {
                onReady: () => {
                    this.ready = true;
                    if (this.wantsMuted) this.player?.mute();
                    this.player?.seekTo(startSeconds, true);
                    if (paused) this.player?.pauseVideo();
                    else this.ensurePlaying();
                },
                onStateChange: () => undefined,
            },
        });
    }

    play(): void {
        this.player?.playVideo();
    }

    pause(): void {
        this.player?.pauseVideo();
    }

    currentTime(): number | null {
        return this.ready && this.player ? this.player.getCurrentTime() : null;
    }

    seek(seconds: number): void {
        if (this.ready) this.player?.seekTo(seconds, true);
    }

    setMuted(muted: boolean): void {
        this.wantsMuted = muted;
        if (!this.ready || !this.player) return;
        if (muted) this.player.mute();
        else this.player.unMute();
    }

    destroy(): void {
        this.destroyed = true;
        this.player?.destroy();
        this.player = null;
        this.host.replaceChildren();
    }

    // Trình duyệt có thể chặn tự phát có tiếng: tắt tiếng để vẫn chạy hình, báo để HUD mời bật tiếng.
    private ensurePlaying(): void {
        window.setTimeout(() => {
            if (!this.player || this.destroyed || this.player.getPlayerState() === STATE_PLAYING) return;
            this.player.mute();
            this.player.playVideo();
            if (!this.wantsMuted) this.onAutoplayBlocked();
        }, AUTOPLAY_CHECK_MS);
    }
}
