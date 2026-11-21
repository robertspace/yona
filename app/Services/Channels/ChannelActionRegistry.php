<?php

namespace App\Services\Channels;

use App\Models\Inbox;
use App\Services\Channels\Stickers\StickerCatalog;
use App\Services\Facebook\FacebookOutboundActions;
use App\Services\Instagram\InstagramOutboundActions;
use App\Services\MessengerPersonal\GroupMembers as MessengerPersonalGroupMembers;
use App\Services\MessengerPersonal\OutboundActions as MessengerPersonalOutboundActions;
use App\Services\MessengerPersonal\ReadReceipts as MessengerReadReceipts;
use App\Services\Widget\WidgetOutboundActions;
use App\Services\Yona\YonaGroupMembers;
use App\Services\Yona\YonaOutboundActions;
use App\Services\Yona\YonaReadReceipts;
use App\Services\Zalo\ZaloGroupMembers;
use App\Services\Zalo\ZaloOutboundActions;
use App\Services\Zalo\ZaloReadReceipts;
use App\Services\Zalo\ZaloStickerCatalog;

/**
 * Sổ tra driver cho các hành động ngoài "gửi tin" — cùng khuôn với
 * SendReplyJob::CHANNEL_SERVICES: thêm kênh mới = thêm MỘT dòng, lõi không đổi.
 */
class ChannelActionRegistry
{
    /** @var array<string, class-string<ChannelOutboundActions>> */
    private const DRIVERS = [
        'Channel::Zalo' => ZaloOutboundActions::class,
        'Channel::WebWidget' => WidgetOutboundActions::class,
        'Channel::FacebookPage' => FacebookOutboundActions::class,
        'Channel::Instagram' => InstagramOutboundActions::class,
        'Channel::Yona' => YonaOutboundActions::class,
        'Channel::MessengerPersonal' => MessengerPersonalOutboundActions::class,
    ];

    /** @var array<string, class-string<ChannelGroupMembers>> */
    private const GROUP_MEMBER_DRIVERS = [
        'Channel::Zalo' => ZaloGroupMembers::class,
        'Channel::Yona' => YonaGroupMembers::class,
        'Channel::MessengerPersonal' => MessengerPersonalGroupMembers::class,
    ];

    /** Kênh có thư mục tin nhắn chờ phía nền tảng. @var array<string, class-string<ChannelMessageRequests>> */
    private const MESSAGE_REQUEST_DRIVERS = [
        'Channel::MessengerPersonal' => MessengerPersonalOutboundActions::class,
    ];

    /** Kênh báo "đã xem" qua lại giữa hai phía. @var array<string, class-string<ChannelReadReceipts>> */
    private const READ_RECEIPT_DRIVERS = [
        'Channel::Yona' => YonaReadReceipts::class,
        'Channel::Zalo' => ZaloReadReceipts::class,
        'Channel::MessengerPersonal' => MessengerReadReceipts::class,
    ];

    /** Sticker gốc của nền tảng. Kho Yona không theo kênh nên không nằm ở đây (xem StickerLibrary). @var array<string, class-string<StickerCatalog>> */
    private const STICKER_CATALOGS = [
        'Channel::Zalo' => ZaloStickerCatalog::class,
    ];

    public static function for(Inbox $inbox): ?ChannelOutboundActions
    {
        $driver = self::DRIVERS[$inbox->channel_type] ?? null;

        return $driver === null ? null : app($driver);
    }

    public static function groupMembersFor(Inbox $inbox): ?ChannelGroupMembers
    {
        $driver = self::GROUP_MEMBER_DRIVERS[$inbox->channel_type] ?? null;

        return $driver === null ? null : app($driver);
    }

    public static function messageRequestsFor(Inbox $inbox): ?ChannelMessageRequests
    {
        $driver = self::MESSAGE_REQUEST_DRIVERS[$inbox->channel_type] ?? null;

        return $driver === null ? null : app($driver);
    }

    public static function readReceiptsFor(Inbox $inbox): ?ChannelReadReceipts
    {
        $driver = self::READ_RECEIPT_DRIVERS[$inbox->channel_type] ?? null;

        return $driver === null ? null : app($driver);
    }

    public static function stickers(Inbox $inbox): ?StickerCatalog
    {
        $driver = self::STICKER_CATALOGS[$inbox->channel_type] ?? null;

        return $driver === null ? null : app($driver);
    }
}
