// Bọc YouTube IFrame Player API: nạp script một lần, tạo trình phát không có nút điều khiển
// (cả phòng điều khiển qua máy chủ), báo khi trình duyệt chặn tự phát có tiếng.

import { captionPreference, onCaptionPreferenceChange } from './captions';
import type { CaptionPreference, CaptionTrack } from './captions';

interface YoutubeApiPlayer {
    loadVideoById(options: { videoId: string; startSeconds: number }): void;
    playVideo(): void;
    pauseVideo(): void;
    seekTo(seconds: number, allowSeekAhead: boolean): void;
    getCurrentTime(): number;
    getDuration(): number;
    getVideoData?(): { isLive?: boolean } | undefined;
    getPlayerState(): number;
    mute(): void;
    unMute(): void;
    isMuted(): boolean;
    loadModule(module: string): void;
    getOption(module: string, option: string): unknown;
    setOption(module: string, option: string, value: unknown): void;
    destroy(): void;
}

interface YoutubePlaylistPlayer {
    getPlaylist(): string[] | null;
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
            events: { onReady: () => void; onStateChange: (event: { data: number }) => void; onApiChange?: () => void };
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
const CAPTIONS_MODULE = 'captions';
const STATE_ENDED = 0;
const STATE_PLAYING = 1;
const AUTOPLAY_CHECK_MS = 2500;
const PLAYLIST_POLL_MS = 250;
const PLAYLIST_TIMEOUT_MS = 10000;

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

// Bung playlist thành danh sách mã video bằng một trình phát ẩn (API nhúng trả danh sách sau khi nạp,
// không cần khoá API). Playlist riêng tư hoặc không tồn tại thì trả mảng rỗng.
export async function expandPlaylist(listId: string): Promise<string[]> {
    const youtube = await loadYoutubeApi();
    const host = document.createElement('div');
    host.style.cssText = 'position:fixed;width:1px;height:1px;left:-10px;top:-10px;opacity:0;pointer-events:none';
    host.inert = true;
    const mount = document.createElement('div');
    host.appendChild(mount);
    document.body.appendChild(host);

    return new Promise(resolve => {
        let player: YoutubePlaylistPlayer | null = null;
        const startedAt = Date.now();
        const finish = (videoIds: string[]) => {
            window.clearInterval(poll);
            player?.destroy();
            host.remove();
            resolve(videoIds);
        };
        const poll = window.setInterval(() => {
            const videoIds = player?.getPlaylist?.() ?? null;
            if (videoIds && videoIds.length > 0) finish(videoIds);
            else if (Date.now() - startedAt > PLAYLIST_TIMEOUT_MS) finish([]);
        }, PLAYLIST_POLL_MS);
        player = new youtube.Player(mount, {
            videoId: '',
            width: '1',
            height: '1',
            playerVars: { listType: 'playlist', list: listId, autoplay: 0, mute: 1 },
            events: { onReady: () => undefined, onStateChange: () => undefined },
        }) as unknown as YoutubePlaylistPlayer;
    });
}

export class YoutubePlayer {
    private player: YoutubeApiPlayer | null = null;
    private ready = false;
    private wantsMuted: boolean;
    private destroyed = false;
    private readonly stopCaptionSync = onCaptionPreferenceChange(preference => this.applyCaptions(preference));

    constructor(
        private readonly host: HTMLElement,
        muted: boolean,
        private readonly onAutoplayBlocked: () => void,
        private readonly onEnded: () => void,
    ) {
        this.wantsMuted = muted;
    }

    // Mốc bắt đầu đọc lại lúc trình phát sẵn sàng: nạp API và video mất vài giây, tính từ trước thì
    // vừa mở đã lệch, phải tua lại ngay và giật.
    async load(videoId: string, startAt: () => number, paused: boolean): Promise<void> {
        const youtube = await loadYoutubeApi();
        if (this.destroyed) return;

        if (this.player && this.ready) {
            this.player.loadVideoById({ videoId, startSeconds: startAt() });
            if (paused) this.player.pauseVideo();
            return;
        }

        const mount = document.createElement('div');
        this.host.replaceChildren(mount);
        this.player = new youtube.Player(mount, {
            videoId,
            width: '100%',
            height: '100%',
            playerVars: { autoplay: 1, controls: 0, disablekb: 1, rel: 0, playsinline: 1, iv_load_policy: 3, start: Math.floor(startAt()) },
            events: {
                onReady: () => {
                    this.ready = true;
                    if (this.wantsMuted) this.player?.mute();
                    this.player?.seekTo(this.isLive() ? this.player.getDuration() : startAt(), true);
                    if (paused) this.player?.pauseVideo();
                    else this.ensurePlaying();
                    this.player?.loadModule(CAPTIONS_MODULE);
                },
                onStateChange: event => {
                    if (event.data === STATE_ENDED) this.onEnded();
                },
                // Mô-đun phụ đề nạp xong (và mỗi lần đổi video): áp lại lựa chọn phụ đề của người xem.
                onApiChange: () => this.applyCaptions(captionPreference()),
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

    // Độ dài video (giây); null khi trình phát chưa biết.
    duration(): number | null {
        const duration = this.ready && this.player ? this.player.getDuration() : 0;
        return duration > 0 ? duration : null;
    }

    // Buổi phát trực tiếp (kể cả công chiếu đang diễn ra): không có độ dài cố định, cả phòng cùng xem ở điểm live.
    isLive(): boolean {
        return this.ready && this.player?.getVideoData?.()?.isLive === true;
    }

    // Vị trí điểm live của buổi phát trực tiếp: với live, độ dài trình phát báo chính là điểm mới nhất.
    seekToLiveEdge(): void {
        if (this.ready && this.player) this.player.seekTo(this.player.getDuration(), true);
    }

    isPlaying(): boolean {
        return this.ready && this.player?.getPlayerState() === STATE_PLAYING;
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

    // Các ngôn ngữ phụ đề video đang chiếu có (kể cả phụ đề tự tạo).
    captionTracks(): CaptionTrack[] {
        if (!this.ready || !this.player) return [];
        const tracks = this.player.getOption(CAPTIONS_MODULE, 'tracklist');
        if (!Array.isArray(tracks)) return [];
        return tracks
            .filter((track): track is { languageCode: string; displayName: string } => typeof track?.languageCode === 'string')
            .map(track => ({ languageCode: track.languageCode, displayName: String(track.displayName ?? track.languageCode) }));
    }

    destroy(): void {
        this.stopCaptionSync();
        this.destroyed = true;
        this.player?.destroy();
        this.player = null;
        this.host.replaceChildren();
    }

    private applyCaptions(preference: CaptionPreference): void {
        if (!this.ready || !this.player) return;
        const available = this.captionTracks().some(track => track.languageCode === preference.languageCode);
        this.player.setOption(CAPTIONS_MODULE, 'track', preference.languageCode && available ? { languageCode: preference.languageCode } : {});
        this.player.setOption(CAPTIONS_MODULE, 'fontSize', preference.fontSize);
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
