import type { CaptionTrack } from './engine/captions';

// Dạng dữ liệu máy chủ gửi cho Yona Theater; mặt bằng khai báo ở lớp Venue phía PHP.

export type ScreenKind = 'shared' | 'personal';
export type SeatPose = 'sit';

export interface VenueSeat {
    id: string;
    x: number;
    z: number;
    facing: number;
    height: number;
    pose: SeatPose;
    model: string | null;
    // Ghế cùng vùng (cùng bàn) nghe nhau trọn vẹn.
    zone: string | null;
}

export interface VenueProp {
    model: string;
    x: number;
    z: number;
    rotation: number;
    scale: number;
}

export interface VenueScreen {
    id: string;
    kind: ScreenKind;
    x: number;
    y: number;
    z: number;
    rotation: number;
    width: number;
    height: number;
    seatId: string | null;
}

export interface VenueStage {
    x: number;
    z: number;
    width: number;
    depth: number;
    height: number;
}

export interface VenueAudio {
    // null: cả phòng nghe như nhau; số: nghe rõ trong bán kính rồi nhỏ dần.
    falloffRadius: number | null;
    stage: VenueStage | null;
}

export interface VenueLayout {
    key: string;
    ambience: string;
    capacity: number;
    width: number;
    depth: number;
    wallHeight: number;
    spawn: { x: number; z: number };
    seats: VenueSeat[];
    props: VenueProp[];
    screens: VenueScreen[];
    audio: VenueAudio;
}

export type ScreenSource = 'youtube' | 'share';

export interface QueuedVideo {
    videoId: string;
    title: string | null;
}

export interface ScreenPlayback {
    source: ScreenSource;
    videoId: string | null;
    title: string | null;
    startedAt: number;
    pausedAt: number | null;
    setBy: number;
    // Video xếp hàng chiếu tiếp trên màn này.
    queue: QueuedVideo[];
}

export interface RoomSnapshot {
    seats: Record<string, number>;
    screens: Record<string, ScreenPlayback>;
    serverNow: number;
}

export interface TheaterPerson {
    id: number;
    name: string;
    username: string | null;
    avatarUrl: string | null;
    outfit: string | null;
}

export interface TheaterRoomInfo {
    id: string;
    channel: string;
    isPrivate: boolean;
    inviteUrl: string | null;
    heartbeatSeconds: number;
    hasVoice: boolean;
}

export interface VenueSummary {
    key: string;
    capacity: number;
    occupancy: number;
}

export type ScreenAction = 'play' | 'queue' | 'share' | 'pause' | 'resume' | 'seek' | 'next' | 'jump' | 'remove' | 'prioritize' | 'clear' | 'stop';

// Vị trí và độ dài video đang chiếu trên một màn, đọc từ trình phát của máy mình.
export interface ScreenProgress {
    current: number;
    duration: number | null;
    ended: boolean;
    live: boolean;
    captionTracks: CaptionTrack[];
}

export type EmoteName = 'wave' | 'clap' | 'laugh' | 'jump' | 'heart' | 'popcorn';

// Hiệu ứng trang trí cả phòng cùng thấy, ai cũng bấm được: rung ghế, đổi màu đèn một lúc rồi trả lại.
export type RoomEffect = 'shake' | 'lights';

// Những gì máy khách gửi thẳng cho nhau trên kênh presence (không qua máy chủ).
export interface AvatarPlacement {
    x: number;
    z: number;
    facing: number;
    seatId: string | null;
}

export type PeerMessage =
    | { type: 'move'; x: number; z: number }
    | { type: 'sit'; seatId: string }
    | { type: 'stand' }
    | { type: 'emote'; emote: EmoteName }
    | { type: 'jump'; power: number }
    | { type: 'say'; text: string }
    | { type: 'placement'; placement: AvatarPlacement }
    | { type: 'takeover'; session: string };
