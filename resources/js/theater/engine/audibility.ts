import type { VenueAudio, VenueSeat, VenueStage } from '../types';

// Một người trong phòng nhìn từ góc nghe: đứng ở đâu, đang ngồi ghế nào.
export interface Listener {
    x: number;
    z: number;
    seat: VenueSeat | null;
}

// Bàn khác trong quán cà phê: vẫn nghe tiếng rì rầm chứ không im hẳn.
const MURMUR_VOLUME = 0.08;
// Trong khoảng này nghe trọn, ngoài ra nhỏ dần tới hết bán kính.
const FULL_VOLUME_DISTANCE = 1.2;

export function isOnStage(stage: VenueStage | null, person: Listener): boolean {
    if (!stage || person.seat) return false;
    return Math.abs(person.x - stage.x) <= stage.width / 2 && Math.abs(person.z - stage.z) <= stage.depth / 2;
}

// Âm lượng người nghe nhận được từ người nói, theo quy tắc nghe khai ở mặt bằng phòng.
// Một nơi duy nhất quyết "ai nghe ai bao nhiêu" cho mọi kiểu không gian.
export function audibility(audio: VenueAudio, listener: Listener, speaker: Listener): number {
    if (isOnStage(audio.stage, speaker)) return 1;

    // Có ai đang ngồi trong một vùng (bàn): cùng bàn nghe trọn, khác bàn chỉ nghe rì rầm.
    const listenerZone = listener.seat?.zone ?? null;
    const speakerZone = speaker.seat?.zone ?? null;
    if (listenerZone !== null || speakerZone !== null) return listenerZone === speakerZone ? 1 : MURMUR_VOLUME;

    if (audio.falloffRadius === null) return 1;
    const distance = Math.hypot(listener.x - speaker.x, listener.z - speaker.z);
    if (distance <= FULL_VOLUME_DISTANCE) return 1;
    return Math.max(0, 1 - (distance - FULL_VOLUME_DISTANCE) / Math.max(0.1, audio.falloffRadius - FULL_VOLUME_DISTANCE));
}
