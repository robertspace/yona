import { Room, RoomEvent, Track } from 'livekit-client';
import type { RemoteAudioTrack, RemoteTrack, RemoteTrackPublication, RemoteParticipant, Participant } from 'livekit-client';

import { CALL_ROOM_OPTIONS, SCREEN_CAPTURE, SCREEN_PUBLISH, selectCallVideoCodec } from '../calls/livekitProfiles';
import { userIdOfIdentity } from 'dashboard/calls/participantIdentity';

import type { MediaTicket } from './api';

export type VoiceSource = 'microphone' | 'screen-audio';

export interface VoiceHandlers {
    onSpeakersChanged: (speakingUserIds: Set<number>) => void;
    onScreenTracksChanged: () => void;
    onMicrophoneChanged: (enabled: boolean) => void;
    onLocalShareEnded: () => void;
    onAudioBlocked: () => void;
}

interface AttachedAudio {
    userId: number;
    source: VoiceSource;
    track: RemoteAudioTrack;
    element: HTMLMediaElement;
}

// Thoại của một phòng Theater: nghe mọi người (âm lượng từng người do cảnh quyết theo vị trí),
// mic của mình (mặc định tắt), chia sẻ màn hình làm nguồn chiếu. Dùng chung cấu hình LiveKit
// của cuộc gọi; không camera vì nhân vật 3D thay mặt người dùng.
export class TheaterVoice {
    private readonly room = new Room(CALL_ROOM_OPTIONS);
    private readonly audioHost = document.createElement('div');
    private readonly attached = new Map<string, AttachedAudio>();

    constructor(private readonly handlers: VoiceHandlers) {
        this.audioHost.hidden = true;
        document.body.appendChild(this.audioHost);

        this.room.on(RoomEvent.TrackSubscribed, (track, publication, participant) => this.onSubscribed(track, publication, participant));
        this.room.on(RoomEvent.TrackUnsubscribed, (_track, publication) => this.onUnsubscribed(publication));
        this.room.on(RoomEvent.ActiveSpeakersChanged, speakers => this.handlers.onSpeakersChanged(this.userIdsOf(speakers)));
        this.room.on(RoomEvent.AudioPlaybackStatusChanged, () => {
            if (!this.room.canPlaybackAudio) this.handlers.onAudioBlocked();
        });
        this.room.on(RoomEvent.LocalTrackUnpublished, publication => {
            if (publication.source === Track.Source.ScreenShare) this.handlers.onLocalShareEnded();
            this.handlers.onScreenTracksChanged();
        });
        this.room.on(RoomEvent.LocalTrackPublished, () => this.handlers.onScreenTracksChanged());
    }

    async connect(ticket: MediaTicket): Promise<void> {
        await this.room.connect(ticket.server_url, ticket.token);
        await this.room.startAudio().catch(() => this.handlers.onAudioBlocked());
    }

    // Gọi trong thao tác của người dùng (bấm) khi trình duyệt đã chặn phát tiếng.
    resumeAudio(): Promise<void> {
        return this.room.startAudio();
    }

    get microphoneEnabled(): boolean {
        return this.room.localParticipant.isMicrophoneEnabled;
    }

    async setMicrophoneEnabled(enabled: boolean): Promise<boolean> {
        await this.room.localParticipant.setMicrophoneEnabled(enabled);
        const actual = this.room.localParticipant.isMicrophoneEnabled;
        this.handlers.onMicrophoneChanged(actual);
        return actual;
    }

    async startScreenShare(): Promise<boolean> {
        const videoCodec = await selectCallVideoCodec();
        await this.room.localParticipant.setScreenShareEnabled(true, SCREEN_CAPTURE, { ...SCREEN_PUBLISH, videoCodec });
        return this.room.localParticipant.isScreenShareEnabled;
    }

    async stopScreenShare(): Promise<void> {
        await this.room.localParticipant.setScreenShareEnabled(false);
    }

    get isSharingScreen(): boolean {
        return this.room.localParticipant.isScreenShareEnabled;
    }

    // Luồng hình màn hình một người đang chia sẻ (của chính mình cũng lấy được để xem lại).
    screenTrackOf(userId: number): MediaStreamTrack | null {
        const participant = [this.room.localParticipant, ...this.room.remoteParticipants.values()].find(
            candidate => userIdOfIdentity(candidate.identity) === userId,
        );
        return participant?.getTrackPublication(Track.Source.ScreenShare)?.track?.mediaStreamTrack ?? null;
    }

    // Đặt lại âm lượng từng luồng tiếng theo quy tắc nghe của phòng (gọi định kỳ khi mọi người đi lại).
    applyVolumes(volumeOf: (userId: number, source: VoiceSource) => number): void {
        this.attached.forEach(entry => entry.track.setVolume(Math.max(0, Math.min(1, volumeOf(entry.userId, entry.source)))));
    }

    async disconnect(): Promise<void> {
        this.attached.forEach(entry => entry.track.detach(entry.element));
        this.attached.clear();
        this.audioHost.remove();
        await this.room.disconnect();
    }

    private onSubscribed(track: RemoteTrack, publication: RemoteTrackPublication, participant: RemoteParticipant): void {
        const userId = userIdOfIdentity(participant.identity);
        if (userId === null) return;
        if (track.kind === Track.Kind.Video) {
            this.handlers.onScreenTracksChanged();
            return;
        }
        const audio = track as RemoteAudioTrack;
        const element = audio.attach();
        this.audioHost.appendChild(element);
        this.attached.set(publication.trackSid, {
            userId,
            source: publication.source === Track.Source.ScreenShareAudio ? 'screen-audio' : 'microphone',
            track: audio,
            element,
        });
    }

    private onUnsubscribed(publication: RemoteTrackPublication): void {
        const entry = this.attached.get(publication.trackSid);
        if (entry) {
            entry.track.detach(entry.element);
            entry.element.remove();
            this.attached.delete(publication.trackSid);
        }
        if (publication.kind === Track.Kind.Video) this.handlers.onScreenTracksChanged();
    }

    private userIdsOf(participants: Participant[]): Set<number> {
        return new Set(participants.map(participant => userIdOfIdentity(participant.identity)).filter((id): id is number => id !== null));
    }
}
