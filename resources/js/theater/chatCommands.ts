// Lệnh gõ trong ô trò chuyện: "/play <tên bài hoặc link>" thêm vào hàng chờ màn chiếu thay vì nói ra.
// Chữ "song:" đứng trước tên bài là tuỳ chọn ("/play song: Không Buông").
const PLAY_COMMAND = /^\/play\s+(?:song:\s*)?(.+)$/i;

export function playRequestOf(text: string): string | null {
    return PLAY_COMMAND.exec(text.trim())?.[1].trim() || null;
}
