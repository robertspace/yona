<?php

namespace App\Services\Yona;

use App\Messaging\Inbound\InboundSender;
use App\Models\Attachment;
use App\Models\Channel\Yona;
use App\Models\Contact;
use App\Models\ContactInbox;
use App\Models\User;
use App\Search\SearchOutbox;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

// Liên hệ kênh Yona là hình chiếu hồ sơ một người dùng vào hộp thư người khác. Tên và @username
// được chép vào liên hệ (tìm kiếm, sắp xếp cần chúng nằm trong bảng contacts); ảnh thì không:
// liên hệ chỉ giữ link tới ảnh hồ sơ. Người đó đổi hồ sơ thì cập nhật theo lô, số câu truy vấn
// không phụ thuộc số người đang có họ trong hộp thư.
class YonaContactProfiles
{
    public function __construct(private readonly SearchOutbox $searchOutbox) {}

    public function senderOf(User $user): InboundSender
    {
        return new InboundSender(
            sourceId: Yona::contactSourceIdFor($user->id),
            name: $user->availableName(),
            identifier: $user->username !== null ? '@'.$user->username : null,
        );
    }

    /** @return array{external_id: string, name: string, avatar: string|null} */
    public function groupMemberOf(User $user): array
    {
        return [
            'external_id' => Yona::contactSourceIdFor($user->id),
            'name' => $user->availableName(),
            'avatar' => $user->avatarUrl() ?: null,
        ];
    }

    public function linkAvatar(Contact $contact, User $user): void
    {
        $this->syncAvatars(collect([$contact->id]), $user->avatarUrl());
    }

    public function syncFor(User $user): void
    {
        $contactIds = ContactInbox::query()
            ->where('source_id', Yona::contactSourceIdFor($user->id))
            ->whereHas('inbox', fn ($inbox) => $inbox->where('channel_type', 'Channel::Yona'))
            ->pluck('contact_id');

        if ($contactIds->isEmpty()) {
            return;
        }

        $profile = $this->senderOf($user);
        $changedIds = $this->rename($contactIds, (string) $profile->name)->merge($this->reidentify($contactIds, $profile->identifier));

        $this->searchOutbox->recordUpserts(Contact::query()->whereIn('id', $changedIds->unique())->get(['id', 'account_id']));
        $this->syncAvatars($contactIds, $user->avatarUrl());
    }

    /** @return Collection<int, int> */
    private function rename(Collection $contactIds, string $name): Collection
    {
        return $this->updateWhereDistinct($contactIds, 'name', $name);
    }

    /** @return Collection<int, int> */
    private function reidentify(Collection $contactIds, ?string $identifier): Collection
    {
        if ($identifier === null) {
            return collect();
        }

        // identifier là duy nhất trong một account: account nào đã có liên hệ khác giữ @username
        // này thì để nguyên, tránh câu UPDATE cả lô vỡ vì một dòng.
        return $this->updateWhereDistinct($contactIds, 'identifier', $identifier, fn ($query) => $query->whereNotExists(
            fn ($taken) => $taken->from('contacts as holder')
                ->whereColumn('holder.account_id', 'contacts.account_id')
                ->where('holder.identifier', $identifier),
        ));
    }

    /** @return Collection<int, int> */
    private function updateWhereDistinct(Collection $contactIds, string $column, string $value, ?\Closure $constrain = null): Collection
    {
        $stale = Contact::query()
            ->whereIn('id', $contactIds)
            ->whereRaw("{$column} IS DISTINCT FROM ?", [$value])
            ->when($constrain, $constrain)
            ->pluck('id');

        if ($stale->isNotEmpty()) {
            Contact::query()->whereIn('id', $stale)->update([$column => $value, 'updated_at' => now()]);
        }

        return $stale;
    }

    private function syncAvatars(Collection $contactIds, string $avatarUrl): void
    {
        $links = Attachment::query()
            ->where('attachable_type', (new Contact)->getMorphClass())
            ->whereIn('attachable_id', $contactIds)
            ->whereNull('path');

        // Bản sao tải về từ trước khi có link thì đi qua model để tệp trên đĩa được xoá theo.
        $contactsWithCopies = Contact::query()->whereIn('id', $contactIds)->with('avatar')
            ->whereHas('avatar', fn ($avatar) => $avatar->whereNotNull('path'));

        DB::transaction(function () use ($links, $avatarUrl, $contactIds, $contactsWithCopies) {
            if ($avatarUrl === '') {
                $links->delete();
                $contactsWithCopies->eachById(fn (Contact $contact) => $contact->removeAvatar());

                return;
            }

            $links->update(['external_url' => $avatarUrl, 'updated_at' => now()]);

            Contact::query()->whereIn('id', $contactIds)->with('avatar')
                ->whereDoesntHave('avatar', fn ($avatar) => $avatar->whereNull('path'))
                ->eachById(fn (Contact $contact) => $contact->linkAvatar($avatarUrl));
        });
    }
}
