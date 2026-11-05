// Đọc link YouTube người dùng dán: có playlist không, và video nào trong đó (để bắt đầu từ video đó).
const PLAYLIST_PARAM = /[?&]list=([A-Za-z0-9_-]+)/;
const VIDEO_PARAM = /[?&]v=([A-Za-z0-9_-]{11})/;

export function playlistIdOf(link: string): string | null {
    return PLAYLIST_PARAM.exec(link)?.[1] ?? null;
}

export function videoIdParamOf(link: string): string | null {
    return VIDEO_PARAM.exec(link)?.[1] ?? null;
}

// Link dạng watch?v=…&list=… thì chiếu từ video đó trở đi, như YouTube.
export function startPlaylistAt(videoIds: string[], videoId: string | null): string[] {
    const index = videoId ? videoIds.indexOf(videoId) : -1;
    return index > 0 ? videoIds.slice(index) : videoIds;
}
