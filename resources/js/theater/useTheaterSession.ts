import { useCallback, useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';

import { ApiError } from 'dashboard/helper/apiClient';

import { t } from '../i18n';
import { playRequestOf } from './chatCommands';
import { claimSeat, controlScreen, fetchMediaTicket, releaseSeat, triggerRoomEffect } from './api';
import type { ScreenCommand } from './api';
import { SUPER_JUMP_POWER } from './engine/Avatar';
import { expandPlaylist } from './engine/YoutubePlayer';
import { ModelLibrary } from './engine/ModelLibrary';
import { TheaterStage } from './engine/TheaterStage';
import type { ViewMode } from './engine/TheaterStage';
import { RoomConnection } from './RoomConnection';
import { TheaterVoice } from './TheaterVoice';
import { playlistIdOf, startPlaylistAt, videoIdParamOf } from './youtubeLinks';
import type {
    EmoteName,
    PeerMessage,
    RoomEffect,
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

// Lời nói trong phòng hiện thành bong bóng trên đầu nhân vật và lưu lại ở khung trò chuyện bên cạnh
// trong lúc còn ở phòng; không lưu lên máy chủ.
export interface ChatLine {
    id: number;
    userId: number;
    text: string;
    at: number;
}
const MAX_CHAT_LINES = 200;
let nextChatLineId = 1;

// Âm lượng từng người đổi theo vị trí; 4 lần mỗi giây là đủ mượt khi đi lại.
const VOLUME_REFRESH_MS = 250;

export const MAX_SAY_LENGTH = 140;

const UNPROCESSABLE = 422;

interface SessionInput {
    room: TheaterRoomInfo;
    venue: VenueLayout;
    snapshot: RoomSnapshot;
    me: TheaterPerson;
}

export class PlaylistUnavailableError extends Error {}

// Link playlist được bung thành danh sách video ở máy mình rồi mới gửi lên máy chủ.
async function resolvePlaylist(command: ScreenCommand): Promise<ScreenCommand> {
    const listId = command.url ? playlistIdOf(command.url) : null;
    if (!command.url || !listId) return command;
    const videoIds = startPlaylistAt(await expandPlaylist(listId), videoIdParamOf(command.url));
    if (videoIds.length > 0) return { ...command, url: undefined, videoIds };
    // Playlist không đọc được (riêng tư, hỗn hợp tự sinh): vẫn chiếu video trong link nếu có.
    if (videoIdParamOf(command.url)) return command;
    throw new PlaylistUnavailableError();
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
    const [viewMode, setViewMode] = useState<ViewMode>('third');
    const [chat, setChat] = useState<ChatLine[]>([]);
    const [screenCrackAt, setScreenCrackAt] = useState<number | null>(null);
    const [nearbySeat, setNearbySeat] = useState<VenueSeat | null>(null);
    const nearbySeatRef = useRef<VenueSeat | null>(null);
    // Phím E gọi từ trong cảnh 3D (dựng một lần), nên đọc hàm ngồi/đứng mới nhất qua ref.
    const toggleSeatRef = useRef<() => void>(() => undefined);
    const standUpRef = useRef<() => void>(() => undefined);
    const appendChat = useCallback((userId: number, text: string) => {
        setChat(lines => [...lines, { id: nextChatLineId++, userId, text, at: Date.now() }].slice(-MAX_CHAT_LINES));
    }, []);
    const interactiveRef = useRef(true);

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
            else if (message.type === 'jump') avatar.jump(Number(message.power) || 0);
            else if (message.type === 'say') {
                const text = message.text.slice(0, MAX_SAY_LENGTH);
                avatar.say(text);
                appendChat(fromId, text);
            }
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
                // Rời ghế đang ngồi (hoặc ghế đang đi tới) trước khi đi chỗ khác.
                const leaveMySeat = () => {
                    if (stage.myAvatar?.seatId) void releaseSeat(room.id).catch(() => undefined);
                    setMySeatId(null);
                };
                const sendMove = (x: number, z: number) => connectionRef.current?.send({ type: 'move', x, z });
                const screenTexts = { idle: t('THEATER.ROOM.IDLE_SCREEN'), ended: t('THEATER.ROOM.SCREEN.ENDED') };
                const stage = new TheaterStage(container, venue, library, me, screenTexts, () => Date.now() + clockOffsetRef.current, {
                    onSteerStart: leaveMySeat,
                    onSteer: sendMove,
                    onSteerEnd: sendMove,
                    onViewModeChange: setViewMode,
                    onNearbySeatChange: seat => {
                        nearbySeatRef.current = seat;
                        setNearbySeat(seat);
                    },
                    onSeatKey: () => toggleSeatRef.current(),
                    onStandRequest: () => standUpRef.current(),
                    onJump: power => {
                        connectionRef.current?.send({ type: 'jump', power });
                        // Siêu nhảy vọt khỏi phòng: màn hình của chính mình nứt như bị đâm thủng.
                        if (power >= SUPER_JUMP_POWER) setScreenCrackAt(Date.now());
                    },
                    onAutoplayBlocked: () => setAutoplayBlocked(true),
                    // Mọi máy thấy video hết đều xin chuyển; máy chủ chỉ chuyển một lần nhờ mốc `after`.
                    onScreenFinished: (screenId, playback) => {
                        void controlScreen(room.id, screenId, 'next', { after: playback.startedAt }).catch(() => undefined);
                    },
                });
                stageRef.current = stage;
                stage.setInputEnabled(interactiveRef.current);
                stage.setScreenFraming(!interactiveRef.current);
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
                    onEffectTriggered: effect => stageRef.current?.playEffect(effect),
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

    // Ngồi vào ghế trống gần nhất (máy chủ giữ ghế trước, ai nhanh hơn thì được).
    const sitDown = useCallback(() => {
        const seat = nearbySeatRef.current;
        if (!seat) return;
        claimSeat(room.id, seat.id)
            .then(() => {
                stageRef.current?.myAvatar?.walkToSeat(seat);
                setMySeatId(seat.id);
                connectionRef.current?.send({ type: 'sit', seatId: seat.id });
            })
            .catch(() => setNotice(t('THEATER.ROOM.SEAT_TAKEN')));
    }, [room.id]);

    useEffect(() => {
        toggleSeatRef.current = () => (mySeatId ? standUp() : sitDown());
        standUpRef.current = standUp;
    }, [mySeatId, standUp, sitDown]);

    const startJump = useCallback(() => stageRef.current?.startJumpCharge(), []);
    const releaseJump = useCallback(() => stageRef.current?.releaseJump(), []);

    const steer = useCallback((x: number, y: number) => stageRef.current?.setAnalogSteer(x, y), []);

    const emote = useCallback((name: EmoteName) => {
        stageRef.current?.myAvatar?.emote(name);
        connectionRef.current?.send({ type: 'emote', emote: name });
    }, []);

    // Rung ghế / đổi đèn: máy chủ phát lại cho cả phòng (kể cả mình), nên chỉ cần gọi API, không tự chạy hiệu ứng ở đây.
    const triggerEffect = useCallback((effect: RoomEffect) => {
        void triggerRoomEffect(room.id, effect).catch(() => undefined);
    }, [room.id]);

    const runScreenAction = useCallback(
        async (screenId: string, action: ScreenAction, command: ScreenCommand = {}) => {
            const voice = voiceRef.current;
            const current = stageRef.current?.screenStates()[screenId];
            // Chia sẻ: mở hộp chọn màn hình của trình duyệt trước, có luồng rồi mới báo cả phòng.
            if (action === 'share') {
                if (!voice) throw new Error('voice unavailable');
                if (!voice.isSharingScreen && !(await voice.startScreenShare())) throw new Error('share cancelled');
                setSharing(true);
            }
            try {
                const response = await controlScreen(room.id, screenId, action, await resolvePlaylist(command));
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

    // Lệnh /play trong ô trò chuyện thêm vào màn chung (màn trống thì chiếu luôn), như dán ở bảng Màn chiếu.
    const queueFromChat = useCallback(
        (request: string) => {
            const screen = venue.screens.find(candidate => candidate.kind === 'shared');
            if (!screen) {
                setNotice(t('THEATER.ROOM.SCREEN.NO_SHARED_SCREEN'));
                return;
            }
            setNotice(t('THEATER.ROOM.SCREEN.SEARCHING', { request }));
            runScreenAction(screen.id, 'queue', { url: request })
                .then(() => setNotice(t('THEATER.ROOM.SCREEN.QUEUED_FROM_CHAT', { request })))
                .catch(reason => setNotice(t(reason instanceof ApiError && reason.status === UNPROCESSABLE ? 'THEATER.ROOM.SCREEN.NOT_FOUND' : 'THEATER.ROOM.SCREEN.FAILED')));
        },
        [venue.screens, runScreenAction],
    );

    const say = useCallback((text: string) => {
        const playRequest = playRequestOf(text);
        if (playRequest) {
            queueFromChat(playRequest);
            return;
        }
        const message = text.trim().slice(0, MAX_SAY_LENGTH);
        if (!message) return;
        stageRef.current?.myAvatar?.say(message);
        connectionRef.current?.send({ type: 'say', text: message });
        appendChat(me.id, message);
    }, [appendChat, me.id, queueFromChat]);

    // Cửa sổ thu nhỏ không nhận phím đi lại (đang gõ ở trang khác).
    const setInteractive = useCallback((interactive: boolean) => {
        interactiveRef.current = interactive;
        stageRef.current?.setInputEnabled(interactive);
        stageRef.current?.setScreenFraming(!interactive);
    }, []);

    const screenProgress = useCallback((screenId: string) => stageRef.current?.screenProgress(screenId) ?? null, []);

    const toggleViewMode = useCallback(() => {
        const stage = stageRef.current;
        stage?.setViewMode(stage.currentViewMode === 'first' ? 'third' : 'first');
    }, []);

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

    // Trình duyệt chặn phát tiếng (vừa tải lại trang, chưa bấm gì): lần bấm hoặc gõ phím đầu tiên ở bất
    // kỳ đâu trong ứng dụng là bật lại tiếng, kể cả khi phòng đang thu nhỏ ở trang khác.
    useEffect(() => {
        if (!autoplayBlocked) return;
        const events = ['pointerdown', 'keydown'] as const;
        const resume = () => unmute();
        events.forEach(name => document.addEventListener(name, resume, { capture: true, once: true }));
        return () => events.forEach(name => document.removeEventListener(name, resume, { capture: true }));
    }, [autoplayBlocked, unmute]);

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
        sitDown,
        startJump,
        releaseJump,
        nearbySeat,
        screenCrackAt,
        steer,
        emote,
        triggerEffect,
        say,
        chat,
        runScreenAction,
        toggleMuted,
        unmute,
        voiceStatus,
        microphoneOn,
        sharing,
        toggleMicrophone,
        viewMode,
        toggleViewMode,
        screenProgress,
        setInteractive,
    };
}
