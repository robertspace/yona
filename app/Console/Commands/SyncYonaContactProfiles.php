<?php

namespace App\Console\Commands;

use App\Models\Channel\Yona;
use App\Models\ContactInbox;
use App\Models\User;
use App\Services\Yona\YonaContactProfiles;
use Illuminate\Console\Command;

/**
 * Liên hệ kênh Yona tạo trước khi có đồng bộ hồ sơ còn giữ tên cũ và bản sao ảnh tải về.
 * Lệnh đưa chúng về hồ sơ hiện tại của người dùng (tên, @username, link ảnh). Chạy lại
 * nhiều lần không đổi gì thêm.
 */
class SyncYonaContactProfiles extends Command
{
    protected $signature = 'yona:sync-contact-profiles';

    protected $description = 'Đồng bộ tên, @username và ảnh của mọi liên hệ kênh Yona theo hồ sơ người dùng';

    public function handle(YonaContactProfiles $profiles): int
    {
        $userIds = ContactInbox::query()
            ->whereHas('inbox', fn ($inbox) => $inbox->where('channel_type', 'Channel::Yona'))
            ->where('source_id', 'like', Yona::CONTACT_SOURCE_PREFIX.'%')
            ->pluck('source_id')
            ->map(fn (string $sourceId) => Yona::userIdFromSourceId($sourceId))
            ->unique();

        User::query()->whereIn('id', $userIds)->each(fn (User $user) => $profiles->syncFor($user));

        $this->info("Đã đồng bộ {$userIds->count()} người dùng.");

        return self::SUCCESS;
    }
}
