// Dạng dữ liệu máy chủ gửi cho Yona Theater; mặt bằng khai báo ở lớp Venue phía PHP.

export type ScreenKind = 'shared' | 'personal';
export type SeatPose = 'sit' | 'game';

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

export interface ScreenPlayback {
    source: ScreenSource;
    videoId: string | null;
    startedAt: number;
    pausedAt: number | null;
    setBy: number;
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

export type ScreenAction = 'play' | 'share' | 'pause' | 'resume' | 'stop';

export type EmoteName = 'wave' | 'clap' | 'laugh' | 'jump' | 'heart';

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
    | { type: 'say'; text: string }
    | { type: 'placement'; placement: AvatarPlacement }
    | { type: 'takeover'; session: string };
