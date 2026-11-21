<?php

namespace App\Services\Zalo;

use App\Models\Channel\Zalo;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

/**
 * Cửa DUY NHẤT nói chuyện với bridge Node (services/zalo-bridge). Port từ các
 * lời gọi Http rải trong ZaloConnectionController + ZaloSendService của nhánh
 * `main` — gom về một lớp để đổi giao thức bridge chỉ sửa ở đây.
 *
 * Trả về `null` khi không nối được bridge; caller quyết định thông điệp cho người dùng.
 */
class ZaloBridgeClient
{
    public function startQrLogin(Zalo $channel, string $qrToken): ?Response
    {
        return $this->post('/auth/qr/start', [
            'qr_token' => $qrToken,
            'bot_id' => $channel->connectionId(),
        ], $this->uiSecretHeader());
    }

    public function qrStatus(string $qrToken): ?Response
    {
        return $this->get('/auth/qr/status', ['qr_token' => $qrToken], $this->uiSecretHeader());
    }

    public function promote(Zalo $channel, string $qrToken): ?Response
    {
        return $this->post('/auth/qr/promote', [
            'qr_token' => $qrToken,
            'connection_id' => $channel->connectionId(),
            'workspace_id' => (string) $channel->account_id,
        ], $this->uiSecretHeader(), (int) config('zalo.bridge.promote_timeout'));
    }

    public function cancelQrLogin(string $qrToken): ?Response
    {
        return $this->post('/auth/qr/cancel', ['qr_token' => $qrToken], $this->uiSecretHeader());
    }

    /**
     * Sức khoẻ slot ở bridge. Trả `phase`, `connected`, `session_lost`,
     * `integrated_display_name`, `integrated_avatar` — dùng cho ZaloHealthSweepJob
     * và thẻ "Tài khoản Zalo đang kết nối".
     */
    public function health(Zalo $channel): ?Response
    {
        return $this->get('/health', ['connection_id' => $channel->connectionId()], $this->uiSecretHeader());
    }

    public function logout(Zalo $channel): ?Response
    {
        return $this->post('/auth/logout', ['connection_id' => $channel->connectionId()], $this->uiSecretHeader());
    }

    /**
     * Danh bạ thành viên một nhóm: `{ok, members: [{id, name, avatar, role}]}`.
     * `lite` bỏ lượt tra hồ sơ từng người ở bridge — tên trong danh sách nhóm đã đủ
     * để nhắc tên, còn nhóm đông thì lượt tra đó vượt thời gian chờ.
     */
    public function groupMembers(Zalo $channel, string $groupId): ?Response
    {
        return $this->get('/ui/group-members', [
            'connection_id' => $channel->connectionId(),
            'group_id' => $groupId,
            'lite' => 1,
        ], $this->uiSecretHeader(), (int) config('zalo.bridge.members_timeout'));
    }

    /** @param array<string, mixed> $payload */
    public function sendMessage(array $payload, bool $hasMedia = false): ?Response
    {
        return $this->post(
            '/personal-messages/send',
            $payload,
            $this->sendSecretHeader(),
            $hasMedia ? (int) config('zalo.bridge.media_timeout') : (int) config('zalo.bridge.timeout'),
        );
    }

    /**
     * Ba tuyến "hành động trên tin" của bridge, cùng bảo mật bằng send secret như
     * /personal-messages/send. Trả `{ok, source_id?}` hoặc `{ok:false, code, message}`
     * với code ổn định (`session_lost`, `zalo_rejected`, `bad_request`, `unknown`).
     *
     * @param  array<string, mixed>  $payload
     */
    public function sendReaction(array $payload): ?Response
    {
        return $this->post('/personal-messages/reaction', $payload, $this->sendSecretHeader());
    }

    /** @param array<string, mixed> $payload */
    public function undoMessage(array $payload): ?Response
    {
        return $this->post('/personal-messages/undo', $payload, $this->sendSecretHeader());
    }

    /** @param array<string, mixed> $payload */
    public function sendTyping(array $payload): ?Response
    {
        return $this->post('/personal-messages/typing', $payload, $this->sendSecretHeader(), (int) config('zalo.bridge.typing_timeout'));
    }

    /** @param array<string, mixed> $payload */
    public function sendSeen(array $payload): ?Response
    {
        return $this->post('/personal-messages/seen', $payload, $this->sendSecretHeader(), (int) config('zalo.bridge.typing_timeout'));
    }

    /**
     * Danh mục sticker: `{ok, stickers: [{id, cate_id, type, url, label}]}`. Địa chỉ
     * ảnh do bridge dựng — PHP không chép lại mẫu URL của Zalo.
     */
    public function searchStickers(Zalo $channel, string $keyword, int $limit): ?Response
    {
        return $this->post('/personal-messages/stickers/search', [
            'connection_id' => $channel->connectionId(),
            'keyword' => $keyword,
            'limit' => $limit,
        ], $this->sendSecretHeader());
    }

    /** @param list<int> $stickerIds */
    public function stickerDetails(Zalo $channel, array $stickerIds): ?Response
    {
        return $this->post('/personal-messages/stickers/detail', [
            'connection_id' => $channel->connectionId(),
            'ids' => $stickerIds,
        ], $this->sendSecretHeader());
    }

    public function stickerCategory(Zalo $channel, int $categoryId): ?Response
    {
        return $this->post('/personal-messages/stickers/category', [
            'connection_id' => $channel->connectionId(),
            'cate_id' => $categoryId,
        ], $this->sendSecretHeader());
    }

    /**
     * @param  array<string, mixed>  $payload
     * @param  array<string, string>  $headers
     */
    private function post(string $path, array $payload, array $headers, ?int $timeout = null): ?Response
    {
        try {
            return Http::asJson()
                ->withHeaders($headers)
                ->timeout($timeout ?? (int) config('zalo.bridge.timeout'))
                ->post($this->url($path), $payload);
        } catch (ConnectionException $e) {
            $this->logUnreachable('POST', $path, $e);

            return null;
        }
    }

    /**
     * @param  array<string, mixed>  $query
     * @param  array<string, string>  $headers
     */
    private function get(string $path, array $query, array $headers, ?int $timeout = null): ?Response
    {
        try {
            return Http::asJson()
                ->withHeaders($headers)
                ->timeout($timeout ?? (int) config('zalo.bridge.timeout'))
                ->get($this->url($path), $query);
        } catch (ConnectionException $e) {
            $this->logUnreachable('GET', $path, $e);

            return null;
        }
    }

    /**
     * Chi tiết kỹ thuật (tên dịch vụ, URL, lý do) chỉ đi vào log — người dùng
     * cuối chỉ thấy câu trung lập của INBOX_MGMT.ZALO_SESSION.ERRORS.
     */
    private function logUnreachable(string $method, string $path, ConnectionException $e): void
    {
        Log::warning('zalo.bridge.unreachable', [
            'method' => $method,
            'path' => $path,
            'url' => $this->url($path),
            'reason' => $e->getMessage(),
        ]);
    }

    /** @return array<string, string> */
    private function sendSecretHeader(): array
    {
        return ['X-Bridge-Send-Secret' => (string) config('zalo.bridge.send_secret')];
    }

    /** @return array<string, string> */
    private function uiSecretHeader(): array
    {
        return ['X-Bridge-UI-Secret' => (string) config('zalo.bridge.ui_secret')];
    }

    private function url(string $path): string
    {
        return rtrim((string) config('zalo.bridge.url'), '/').$path;
    }
}
