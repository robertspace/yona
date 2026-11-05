import { useCallback, useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';

import { t } from '../i18n';
import { claimSeat, controlScreen, fetchMediaTicket, releaseSeat } from './api';
import { ModelLibrary } from './engine/ModelLibrary';
import { TheaterStage } from './engine/TheaterStage';
import { RoomConnection } from './RoomConnection';
import { TheaterVoice } from './TheaterVoice';
import type {
    EmoteName,
    PeerMessage,
    RoomSnapshot,
    ScreenAction,
    ScreenPlayback,
    TheaterPerson,
    TheaterRoomInfo,
    VenueLayout,
    VenueSeat,
} from './types';

export type SessionStatus = 'loading' | 'ready' | 'failed' | 'replaced';
export type VoiceStatus = 'unavailable' | 'connecting' | 'ready' | 'failed';

// Âm lượng từng người đổi theo vị trí; 4 lần mỗi giây là đủ mượt khi đi lại.
const VOLUME_REFRESH_MS = 250;

const MAX_SAY_LENGTH = 140;

interface SessionInput {
    room: TheaterRoomInfo;
    venue: VenueLayout;
    snapshot: RoomSnapshot;
    me: TheaterPerson;
}

// Nối cảnh 3D với kết nối realtime và trạng thái hiển thị của HUD.
export function useTheaterSession(containerRef: RefObject<HTMLDivElement | null>, { room, venue, snapshot, me }: SessionInput) {
    const stageRef = useRef<TheaterStage | null>(null);
    const connectionRef = useRef<RoomConnection | null>(null);
    const voiceRef = useRef<TheaterVoice | null>(null);
    const clockOffsetRef = useRef(snapshot.serverNow - Date.now());

    const [status, setStatus] = useState<SessionStatus>('loading');
    const [people, setPeople] = useState<TheaterPerson[]>([me]);
    const [seatHolders, setSeatHolders] = useState<Record<string, number>>(snapshot.seats);
    const [screens, setScreens] = useState<Record<string, ScreenPlayback>>(snapshot.screens);
    const [mySeatId, setMySeatId] = useState<string | null>(null);
    const [muted, setMuted] = useState(false);
    const [autoplayBlocked, setAutoplayBlocked] = useState(false);
    const [notice, setNotice] = useState<string | null>(null);
    const [voiceStatus, setVoiceStatus] = useState<VoiceStatus>(room.hasVoice ? 'connecting' : 'unavailable');
    const [microphoneOn, setMicrophoneOn] = useState(false);
    const [sharing, setSharing] = useState(false);

    const updateSeat = useCallback((seatId: string, userId: number | null) => {
        setSeatHolders(current => {
            const next = { ...current };
            if (userId === null) delete next[seatId];
            else next[seatId] = userId;
            stageRef.current?.setTakenSeats(next);
            return next;
        });
    }, []);

    const updateScreen = useCallback((screenId: string, state: ScreenPlayback | null) => {
        stageRef.current?.setScreenPlayback(screenId, state);
        setScreens(current => {
            const next = { ...current };
            if (state === null) delete next[screenId];
            else next[screenId] = state;
            return next;
        });
    }, []);

    useEffect(() => {
        const container = containerRef.current;
        if (!container) return;
        let disposed = false;
        const library = new ModelLibrary();
        const modelNames = [...venue.props.map(prop => prop.model), ...venue.seats.flatMap(seat => (seat.model ? [seat.model] : []))];

        const sendPlacement = () => {
            const mine = stageRef.current?.myAvatar;
            if (mine) connectionRef.current?.send({ type: 'placement', placement: mine.placement() });
        };

        // Tin vị trí có thể tới trước khi nhân vật người gửi được dựng (presence chưa báo họ vào):
        // giữ tin cuối của mỗi người, dựng nhân vật xong thì áp lại.
        const pendingPlacements = new Map<number, PeerMessage>();
        const addPeer = (stage: TheaterStage, person: TheaterPerson) => {
            // Presence có thể báo lại người đã có (kết nối lại, `here` sau `joining`): giữ nguyên nhân vật
            // để không kéo họ về chỗ xuất hiện.
            if (stage.avatar(person.id)) return;
            stage.addAvatar(person);
            const pending = pendingPlacements.get(person.id);
            pendingPlacements.delete(person.id);
            if (pending) applyPeerMessage(person.id, pending);
        };

        const applyPeerMessage = (fromId: number, message: PeerMessage) => {
            const stage = stageRef.current;
            const avatar = stage?.avatar(fromId);
            if (!stage) return;
            if (!avatar) {
                if (message.type === 'placement') pendingPlacements.set(fromId, message);
                return;
            }
            if (message.type === 'move') avatar.walkTo(message.x, message.z);
            else if (message.type === 'stand') avatar.standUp();
            else if (message.type === 'emote') avatar.emote(message.emote);
            else if (message.type === 'say') avatar.say(message.text.slice(0, MAX_SAY_LENGTH));
            else if (message.type === 'sit') {
                const seat = stage.seat(message.seatId);
                if (seat) avatar.walkToSeat(seat);
            } else if (message.type === 'placement') {
                const { x, z, facing, seatId } = message.placement;
                avatar.placeAt(x, z, facing);
                const seat = seatId ? stage.seat(seatId) : undefined;
                if (seat) avatar.sitImmediately(seat);
            }
        };

        library
            .preload(modelNames)
            .then(() => {
                if (disposed) return;
                const stage = new TheaterStage(container, venue, library, me, t('THEATER.ROOM.IDLE_SCREEN'), () => Date.now() + clockOffsetRef.current, {
                    onFloorClick: (x, z) => {
                        const mine = stage.myAvatar;
                        if (!mine) return;
                        if (mine.seatId) void releaseSeat(room.id).catch(() => undefined);
                        setMySeatId(null);
                        mine.walkTo(x, z);
                        connectionRef.current?.send({ type: 'move', x, z });
                    },
                    onSeatClick: (seat: VenueSeat) => {
                        claimSeat(room.id, seat.id)
                            .then(() => {
                                stage.myAvatar?.walkToSeat(seat);
                                setMySeatId(seat.id);
                                connectionRef.current?.send({ type: 'sit', seatId: seat.id });
                            })
                            .catch(() => setNotice(t('THEATER.ROOM.SEAT_TAKEN')));
                    },
                    onAutoplayBlocked: () => setAutoplayBlocked(true),
                });
                stageRef.current = stage;
                // Tải lại trang khi đang ngồi: ghế vẫn do mình giữ nên ngồi lại đúng chỗ.
                const heldSeatId = Object.entries(snapshot.seats).find(([, holder]) => holder === me.id)?.[0] ?? null;
                stage.addAvatar(me, heldSeatId ? { ...stage.spawnPlacement(me.id), seatId: heldSeatId } : null);
                setMySeatId(heldSeatId);
                stage.setTakenSeats(snapshot.seats);
                Object.entries(snapshot.screens).forEach(([screenId, state]) => stage.setScreenPlayback(screenId, state));
                stage.start();
                setStatus('ready');

                const connection = new RoomConnection(room, me, {
                    onPresent: present => {
                        present.filter(person => person.id !== me.id).forEach(person => addPeer(stage, person));
                        setPeople(present);
                        sendPlacement();
                    },
                    onJoin: person => {
                        addPeer(stage, person);
                        setPeople(current => [...current.filter(existing => existing.id !== person.id), person]);
                        sendPlacement();
                    },
                    onLeave: person => {
                        stage.removeAvatar(person.id);
                        setPeople(current => current.filter(existing => existing.id !== person.id));
                        setSeatHolders(current => {
                            const next = Object.fromEntries(Object.entries(current).filter(([, holder]) => holder !== person.id));
                            stage.setTakenSeats(next);
                            return next;
                        });
                    },
                    onPeerMessage: applyPeerMessage,
                    onSeatChanged: updateSeat,
                    onScreenChanged: (screenId, state) => {
                        updateScreen(screenId, state);
                        // Người khác chiếu thứ khác đè lên màn hình mình đang chia sẻ: không còn ai xem thì ngừng chia sẻ.
                        if (voiceRef.current?.isSharingScreen && !stage.isSharing(me.id)) {
                            void voiceRef.current.stopScreenShare();
                            setSharing(false);
                        }
                    },
                    onReplaced: () => {
                        // Tab khác của chính mình đã vào phòng: rút hẳn khỏi phòng ở tab này.
                        connectionRef.current?.disconnect();
                        connectionRef.current = null;
                        void voiceRef.current?.disconnect();
                        voiceRef.current = null;
                        setStatus('replaced');
                    },
                    onServerTime: serverNow => {
                        clockOffsetRef.current = serverNow - Date.now();
                        // Nhắc lại vị trí theo nhịp tim: ai lỡ tin trước đó cũng tự khớp lại.
                        sendPlacement();
                    },
                });
                connectionRef.current = connection;
                connection.connect();

                if (room.hasVoice) connectVoice(stage);
            })
            .catch(() => !disposed && setStatus('failed'));

        // Màn hình mình đang chia sẻ bị dừng từ thanh của trình duyệt: tắt các màn đang chiếu nó.
        const stopMyShares = () => {
            setSharing(false);
            const stage = stageRef.current;
            if (!stage) return;
            Object.entries(stage.screenStates()).forEach(([screenId, state]) => {
                if (state.source === 'share' && state.setBy === me.id) void controlScreen(room.id, screenId, 'stop').catch(() => undefined);
            });
        };

        let volumeTimer: number | null = null;
        const connectVoice = (stage: TheaterStage) => {
            const voice = new TheaterVoice({
                onSpeakersChanged: speaking => stage.setSpeakingUsers(speaking),
                onScreenTracksChanged: () => stage.refreshShares(),
                onMicrophoneChanged: setMicrophoneOn,
                onLocalShareEnded: stopMyShares,
                onAudioBlocked: () => setAutoplayBlocked(true),
            });
            voiceRef.current = voice;
            stage.setShareTrackSource(userId => voice.screenTrackOf(userId));
            fetchMediaTicket(room.id)
                .then(ticket => {
                    if (disposed || !ticket) {
                        setVoiceStatus(ticket ? 'ready' : 'unavailable');
                        return;
                    }
                    return voice.connect(ticket).then(() => {
                        if (disposed) return;
                        setVoiceStatus('ready');
                        volumeTimer = window.setInterval(() => {
                            voice.applyVolumes((userId, source) => (source === 'microphone' ? stage.voiceVolumeOf(userId) : stage.shareAudioVolumeOf(userId)));
                            stage.refreshHearing();
                        }, VOLUME_REFRESH_MS);
                    });
                })
                .catch(() => {
                    if (disposed) return;
                    setVoiceStatus('failed');
                    setNotice(t('THEATER.ROOM.VOICE_FAILED'));
                });
        };

        return () => {
            disposed = true;
            if (volumeTimer !== null) window.clearInterval(volumeTimer);
            void voiceRef.current?.disconnect();
            voiceRef.current = null;
            connectionRef.current?.disconnect();
            connectionRef.current = null;
            stageRef.current?.dispose();
            stageRef.current = null;
        };
        // Phòng dựng một lần cho mỗi lần vào trang; dữ liệu mới về qua realtime.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const standUp = useCallback(() => {
        const mine = stageRef.current?.myAvatar;
        if (!mine?.seatId) return;
        void releaseSeat(room.id).catch(() => undefined);
        mine.standUp();
        setMySeatId(null);
        connectionRef.current?.send({ type: 'stand' });
    }, [room.id]);

    const emote = useCallback((name: EmoteName) => {
        stageRef.current?.myAvatar?.emote(name);
        connectionRef.current?.send({ type: 'emote', emote: name });
    }, []);

    const say = useCallback((text: string) => {
        const message = text.trim().slice(0, MAX_SAY_LENGTH);
        if (!message) return;
        stageRef.current?.myAvatar?.say(message);
        connectionRef.current?.send({ type: 'say', text: message });
    }, []);

    const runScreenAction = useCallback(
        async (screenId: string, action: ScreenAction, url?: string) => {
            const voice = voiceRef.current;
            const current = stageRef.current?.screenStates()[screenId];
            // Chia sẻ: mở hộp chọn màn hình của trình duyệt trước, có luồng rồi mới báo cả phòng.
            if (action === 'share') {
                if (!voice) throw new Error('voice unavailable');
                if (!voice.isSharingScreen && !(await voice.startScreenShare())) throw new Error('share cancelled');
                setSharing(true);
            }
            try {
                const response = await controlScreen(room.id, screenId, action, url);
                clockOffsetRef.current = response.serverNow - Date.now();
                updateScreen(screenId, response.state);
            } catch (error) {
                if (action === 'share' && !stageRef.current?.isSharing(me.id)) await voice?.stopScreenShare();
                throw error;
            }
            // Tắt màn đang chiếu màn hình của mình mà không màn nào khác còn chiếu nó: ngừng chia sẻ.
            if (current?.source === 'share' && current.setBy === me.id && !stageRef.current?.isSharing(me.id)) {
                await voice?.stopScreenShare();
                setSharing(false);
            }
        },
        [room.id, me.id, updateScreen],
    );

    const toggleMicrophone = useCallback(() => {
        const voice = voiceRef.current;
        if (!voice) return;
        voice.setMicrophoneEnabled(!voice.microphoneEnabled).catch(() => setNotice(t('THEATER.ROOM.MIC_BLOCKED')));
    }, []);

    const toggleMuted = useCallback(() => {
        setMuted(current => {
            stageRef.current?.setMuted(!current);
            return !current;
        });
        setAutoplayBlocked(false);
    }, []);

    const unmute = useCallback(() => {
        void voiceRef.current?.resumeAudio().catch(() => undefined);
        stageRef.current?.setMuted(false);
        setMuted(false);
        setAutoplayBlocked(false);
    }, []);

    return {
        status,
        people,
        seatHolders,
        screens,
        mySeatId,
        muted,
        autoplayBlocked,
        notice,
        clearNotice: () => setNotice(null),
        standUp,
        emote,
        say,
        runScreenAction,
        toggleMuted,
        unmute,
        voiceStatus,
        microphoneOn,
        sharing,
        toggleMicrophone,
    };
}
