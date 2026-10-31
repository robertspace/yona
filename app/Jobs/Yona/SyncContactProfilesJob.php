<?php

namespace App\Jobs\Yona;

use App\Jobs\ApplicationJob;
use App\Models\User;
use App\Services\Yona\YonaContactProfiles;
use Illuminate\Contracts\Queue\ShouldBeUniqueUntilProcessing;

// Đưa hồ sơ mới của một người dùng vào mọi liên hệ kênh Yona của họ. Lưu hồ sơ liên tục
// chỉ giữ một job chờ; job đọc hồ sơ lúc chạy nên luôn lấy bản mới nhất.
final class SyncContactProfilesJob extends ApplicationJob implements ShouldBeUniqueUntilProcessing
{
    public int $uniqueFor = 300;

    public function __construct(public readonly int $userId) {}

    public function uniqueId(): string
    {
        return (string) $this->userId;
    }

    public function handle(YonaContactProfiles $profiles): void
    {
        $user = User::query()->find($this->userId);

        if ($user !== null) {
            $profiles->syncFor($user);
        }
    }
}
