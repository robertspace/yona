<?php

namespace App\Services\Yona;

use App\Jobs\Avatar\AvatarFromUrlJob;
use App\Messaging\Inbound\InboundSender;
use App\Models\Contact;
use App\Models\User;

// Liên hệ kênh Yona là bản chụp hồ sơ người dùng lúc mới nhắn. Người đó đổi tên, @username
// hoặc ảnh đại diện thì mọi bản chụp trong hộp thư của người khác phải theo.
class YonaContactProfiles
{
    public function __construct(private readonly YonaRelay $relay) {}

    public function syncFor(User $user): void
    {
        $profile = $this->relay->senderOf($user);

        Contact::query()
            ->whereHas('contactInboxes', fn ($contactInbox) => $contactInbox
                ->where('source_id', $profile->sourceId)
                ->whereHas('inbox', fn ($inbox) => $inbox->where('channel_type', 'Channel::Yona')))
            ->with('avatar')
            ->each(fn (Contact $contact) => $this->syncContact($contact, $profile));
    }

    private function syncContact(Contact $contact, InboundSender $profile): void
    {
        $contact->fill(array_filter(['name' => $profile->name, 'identifier' => $profile->identifier]));

        if ($contact->isDirty()) {
            $contact->save();
        }

        $this->syncAvatar($contact, $profile->avatarUrl);
    }

    private function syncAvatar(Contact $contact, ?string $avatarUrl): void
    {
        if ($avatarUrl === null) {
            $contact->removeAvatar();

            return;
        }

        if (($contact->additional_attributes['avatar_url_hash'] ?? null) !== hash('sha256', $avatarUrl)) {
            AvatarFromUrlJob::dispatch($contact, $avatarUrl);
        }
    }
}
