<?php

use App\Http\Controllers\Api\Integrations\WebhooksController as SlackEventsWebhooksController;
use App\Http\Controllers\Calls\TelemetryController;
use App\Http\Controllers\RequestSigningKeysController;
use App\Http\Controllers\WebApi\AccountsController;
use App\Http\Controllers\WebApi\Actions\ContactMergesController;
use App\Http\Controllers\WebApi\AgentBotsController;
use App\Http\Controllers\WebApi\AgentsController;
use App\Http\Controllers\WebApi\Articles\BulkActionsController as ArticleBulkActionsController;
use App\Http\Controllers\WebApi\ArticlesController;
use App\Http\Controllers\WebApi\AutomationRulesController;
use App\Http\Controllers\WebApi\BulkActionsController;
use App\Http\Controllers\WebApi\CalendarAccountsController;
use App\Http\Controllers\WebApi\CalendarEventsController;
use App\Http\Controllers\WebApi\CalendarsController;
use App\Http\Controllers\WebApi\CalendarSearchController;
use App\Http\Controllers\WebApi\CallbacksController;
use App\Http\Controllers\WebApi\CampaignsController;
use App\Http\Controllers\WebApi\CannedResponsesController;
use App\Http\Controllers\WebApi\CategoriesController;
use App\Http\Controllers\WebApi\Contacts\ContactableInboxesController;
use App\Http\Controllers\WebApi\Contacts\ContactInboxesController;
use App\Http\Controllers\WebApi\Contacts\ConversationsController as ContactConversationsController;
use App\Http\Controllers\WebApi\Contacts\LabelsController as ContactLabelsController;
use App\Http\Controllers\WebApi\Contacts\NotesController as ContactNotesController;
use App\Http\Controllers\WebApi\ContactsController;
use App\Http\Controllers\WebApi\Conversations\AssignmentsController;
use App\Http\Controllers\WebApi\Conversations\AwaitingRepliesController;
use App\Http\Controllers\WebApi\Conversations\AwaitingTheirRepliesController;
use App\Http\Controllers\WebApi\Conversations\ConversationRemindersController;
use App\Http\Controllers\WebApi\Conversations\DirectUploadsController;
use App\Http\Controllers\WebApi\Conversations\DraftMessagesController;
use App\Http\Controllers\WebApi\Conversations\GroupMembersController;
use App\Http\Controllers\WebApi\Conversations\LabelsController as ConversationLabelsController;
use App\Http\Controllers\WebApi\Conversations\MessageCalendarController;
use App\Http\Controllers\WebApi\Conversations\MessageForwardsController;
use App\Http\Controllers\WebApi\Conversations\MessagesController;
use App\Http\Controllers\WebApi\Conversations\ParticipantsController;
use App\Http\Controllers\WebApi\Conversations\ReadersController;
use App\Http\Controllers\WebApi\Conversations\StickersController;
use App\Http\Controllers\WebApi\ConversationsController;
use App\Http\Controllers\WebApi\CsatSurveyResponsesController;
use App\Http\Controllers\WebApi\CustomAttributeDefinitionsController;
use App\Http\Controllers\WebApi\CustomFiltersController;
use App\Http\Controllers\WebApi\DashboardAppsController;
use App\Http\Controllers\WebApi\DataImportsController;
use App\Http\Controllers\WebApi\EmailAddressesController;
use App\Http\Controllers\WebApi\EmailImagesController;
use App\Http\Controllers\WebApi\FriendshipsController;
use App\Http\Controllers\WebApi\InboxesController;
use App\Http\Controllers\WebApi\InboxMembersController;
use App\Http\Controllers\WebApi\Integrations\AppsController as IntegrationAppsController;
use App\Http\Controllers\WebApi\Integrations\DyteController as IntegrationDyteController;
use App\Http\Controllers\WebApi\Integrations\HooksController as IntegrationHooksController;
use App\Http\Controllers\WebApi\Integrations\SlackController as IntegrationSlackController;
use App\Http\Controllers\WebApi\InviteLinksController;
use App\Http\Controllers\WebApi\LabelsController;
use App\Http\Controllers\WebApi\MacrosController;
use App\Http\Controllers\WebApi\MessengerPersonalConnectionsController;
use App\Http\Controllers\WebApi\NotebookNotesController;
use App\Http\Controllers\WebApi\NotificationsController;
use App\Http\Controllers\WebApi\NotificationSettingsController;
use App\Http\Controllers\WebApi\NotificationSubscriptionsController;
use App\Http\Controllers\WebApi\PaymentAccountsController;
use App\Http\Controllers\WebApi\PortalsController;
use App\Http\Controllers\WebApi\PresenceController;
use App\Http\Controllers\WebApi\Profile\ChatWallpaperController;
use App\Http\Controllers\WebApi\Profile\MfaController;
use App\Http\Controllers\WebApi\Profile\SessionsController as ProfileSessionsController;
use App\Http\Controllers\WebApi\ProfileAvailabilityController;
use App\Http\Controllers\WebApi\ProfilesController;
use App\Http\Controllers\WebApi\Reports\LiveReportsController;
use App\Http\Controllers\WebApi\Reports\ReportsController;
use App\Http\Controllers\WebApi\Reports\SummaryReportsController;
use App\Http\Controllers\WebApi\SearchController;
use App\Http\Controllers\WebApi\Settings\CustomStickerPacksController;
use App\Http\Controllers\WebApi\Settings\PlatformStickerPacksController;
use App\Http\Controllers\WebApi\TeamMembersController;
use App\Http\Controllers\WebApi\TeamsController;
use App\Http\Controllers\WebApi\TheaterRoomsController;
use App\Http\Controllers\WebApi\UploadController;
use App\Http\Controllers\WebApi\UsersController;
use App\Http\Controllers\WebApi\WebhooksController;
use App\Http\Controllers\WebApi\WidgetUpdatesController;
use App\Http\Controllers\WebApi\YonaContactsController;
use App\Http\Controllers\WebApi\YonaDirectCallsController;
use App\Http\Controllers\WebApi\YonaGroupCallingController;
use App\Http\Controllers\WebApi\YonaGroupCallsController;
use App\Http\Controllers\WebApi\YonaGroupInvitesController;
use App\Http\Controllers\WebApi\YonaGroupMembersController;
use App\Http\Controllers\WebApi\YonaGroupsController;
use App\Http\Controllers\WebApi\YonaGroupVoiceRoomsController;
use App\Http\Controllers\WebApi\ZaloConnectionsController;
use App\Http\Middleware\EnsureStickerLibraryAccess;
use App\Http\RateLimiting\MessagingRateLimiters;
use App\Http\RequestSigning\ProtectedRoutes;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Str;

// Mặt tiền web_api: JSON cho chính FE (session auth) — map path /api/v1
// như dashboard API (quyết định #3).

// Profile không gắn account (bản gốc: /api/v1/profile).
Route::middleware('auth')->prefix('/api/v1')->group(function () {
    Route::get('/profile', [ProfilesController::class, 'show']);
    Route::match(['put', 'patch'], '/profile', [ProfilesController::class, 'update']);
    Route::delete('/profile/avatar', [ProfilesController::class, 'destroyAvatar']);
    Route::post('/profile/chat_wallpaper', [ChatWallpaperController::class, 'store']);
    Route::post('/request_signing_key', [RequestSigningKeysController::class, 'store'])->defaults('surface', 'dashboard');

    // F8 MFA + user sessions — BEGIN (agent f8 sở hữu khối này)
    // profile/mfa_controller.rb + profile/sessions_controller.rb: không gắn account.
    Route::get('/profile/mfa', [MfaController::class, 'show']);
    Route::post('/profile/mfa', [MfaController::class, 'store']);
    Route::delete('/profile/mfa', [MfaController::class, 'destroy']);
    Route::post('/profile/mfa/verify', [MfaController::class, 'verify']);
    Route::post('/profile/mfa/backup_codes', [MfaController::class, 'backupCodes']);
    Route::get('/profile/sessions', [ProfileSessionsController::class, 'index']);
    Route::delete('/profile/sessions/{id}', [ProfileSessionsController::class, 'destroy'])->whereNumber('id');
    // F8 MFA + user sessions — END

    Route::get('/email_image', [EmailImagesController::class, 'show'])->middleware('throttle:240,1');

    // Yona Theater: có mặt trong phòng, giữ ghế, điều khiển màn chiếu.
    Route::prefix('/theater')->middleware('throttle:120,1')->group(function () {
        Route::get('/venues', [TheaterRoomsController::class, 'venues']);
        Route::post('/venues/{venueKey}/private_rooms', [TheaterRoomsController::class, 'openPrivateRoom'])->where('venueKey', '[a-z-]+');
        Route::post('/rooms/{roomId}/heartbeat', [TheaterRoomsController::class, 'heartbeat']);
        Route::post('/rooms/{roomId}/leave', [TheaterRoomsController::class, 'leave']);
        Route::post('/rooms/{roomId}/media_ticket', [TheaterRoomsController::class, 'mediaTicket']);
        Route::post('/rooms/{roomId}/seats/{seatId}', [TheaterRoomsController::class, 'claimSeat'])->where('seatId', '[A-Z0-9]{1,4}');
        Route::delete('/rooms/{roomId}/seat', [TheaterRoomsController::class, 'releaseSeat']);
        Route::put('/rooms/{roomId}/screens/{screenId}', [TheaterRoomsController::class, 'controlScreen'])->where('screenId', '[A-Za-z0-9-]{1,24}');
        Route::post('/rooms/{roomId}/effects', [TheaterRoomsController::class, 'triggerEffect']);
    });
});

// Kho sticker nền tảng (kho chung) trong Cài đặt của dashboard: chỉ người có
// quyền hệ thống; cùng action với console Super Admin.
Route::middleware(['auth', EnsureStickerLibraryAccess::class.':'.EnsureStickerLibraryAccess::PLATFORM_LIBRARY])
    ->prefix('/api/v1/platform_sticker_library/sticker_packs')
    ->group(function () {
        Route::get('/', [PlatformStickerPacksController::class, 'index']);
        Route::post('/', [PlatformStickerPacksController::class, 'store']);
        Route::get('/{packId}', [PlatformStickerPacksController::class, 'show'])->whereNumber('packId');
        Route::match(['put', 'patch'], '/{packId}', [PlatformStickerPacksController::class, 'update'])->whereNumber('packId');
        Route::delete('/{packId}', [PlatformStickerPacksController::class, 'destroy'])->whereNumber('packId');
        Route::post('/{packId}/publish', [PlatformStickerPacksController::class, 'publish'])->whereNumber('packId');
        Route::post('/{packId}/unpublish', [PlatformStickerPacksController::class, 'unpublish'])->whereNumber('packId');
        Route::post('/{packId}/stickers', [PlatformStickerPacksController::class, 'upload'])
            ->whereNumber('packId')
            ->middleware('throttle:sticker-uploads');
        Route::put('/{packId}/stickers/order', [PlatformStickerPacksController::class, 'reorder'])->whereNumber('packId');
        Route::get('/{packId}/stickers/{stickerId}/original', [PlatformStickerPacksController::class, 'stickerOriginal'])
            ->whereNumber(['packId', 'stickerId']);
        Route::patch('/{packId}/stickers/{stickerId}', [PlatformStickerPacksController::class, 'updateSticker'])
            ->whereNumber(['packId', 'stickerId'])
            ->middleware('throttle:sticker-uploads');
        Route::delete('/{packId}/stickers/{stickerId}', [PlatformStickerPacksController::class, 'destroySticker'])
            ->whereNumber(['packId', 'stickerId']);
    });

// resource :notification_subscriptions (số ít, không gắn account). Nhận cả phiên
// lẫn header api_access_token như Api::BaseController của bản gốc.
Route::middleware(['auth.api_token', 'auth'])->prefix('/api/v1')->group(function () {
    Route::post('/calls/{call}/telemetry', TelemetryController::class)->whereNumber('call')->middleware('throttle:12,1,call-telemetry:');
    Route::get('/users/search', [UsersController::class, 'search'])->middleware('throttle:60,1');
    Route::get('/usernames/availability', [UsersController::class, 'usernameAvailability'])->middleware('throttle:60,1');

    Route::get('/friendships', [FriendshipsController::class, 'index']);
    Route::get('/friendships/with/{userId}', [FriendshipsController::class, 'show'])->whereNumber('userId');
    Route::post('/friendships', [FriendshipsController::class, 'store'])->middleware('throttle:60,1');
    Route::post('/friendships/{friendshipId}/accept', [FriendshipsController::class, 'accept'])->whereNumber('friendshipId');
    Route::delete('/friendships/{friendshipId}', [FriendshipsController::class, 'destroy'])->whereNumber('friendshipId');

    Route::get('/group_invites/{token}', [YonaGroupInvitesController::class, 'preview'])->middleware('throttle:60,1');
    Route::post('/group_invites/{token}/accept', [YonaGroupInvitesController::class, 'accept'])->middleware('throttle:30,1');

    Route::post('/notification_subscriptions', [NotificationSubscriptionsController::class, 'store']);
    Route::delete('/notification_subscriptions', [NotificationSubscriptionsController::class, 'destroy']);
});

// auth.api_token đứng trước auth: header api_access_token (Application API,
// curl/bot) thế chỗ session — cùng endpoint như bản gốc.
Route::middleware(['auth.api_token', 'auth', 'account.scope'])
    ->prefix('/api/v1/accounts/{account}')
    ->whereNumber('account')
    ->group(function () {
        Route::post('/profile/availability', [ProfileAvailabilityController::class, 'availability']);
        Route::post('/profile/auto_offline', [ProfileAvailabilityController::class, 'autoOffline']);
        Route::post('/presence', [PresenceController::class, 'update']);

        Route::get('/', [AccountsController::class, 'show']);
        Route::match(['put', 'patch'], '/', [AccountsController::class, 'update']);

        Route::get('/agents', [AgentsController::class, 'index']);
        Route::post('/agents', [AgentsController::class, 'store']);
        Route::post('/agents/bulk_create', [AgentsController::class, 'bulkCreate']);
        Route::match(['put', 'patch'], '/agents/{agentId}', [AgentsController::class, 'update'])->whereNumber('agentId');
        Route::delete('/agents/{agentId}', [AgentsController::class, 'destroy'])->whereNumber('agentId');

        // Link mời tự phục vụ — chấp nhận ở mặt tiền web.php (Auth\InviteAcceptancesController).
        Route::get('/invite_links', [InviteLinksController::class, 'index']);
        Route::post('/invite_links', [InviteLinksController::class, 'store']);
        Route::delete('/invite_links/{linkId}', [InviteLinksController::class, 'destroy'])->whereNumber('linkId');

        Route::get('/teams', [TeamsController::class, 'index']);
        Route::post('/teams', [TeamsController::class, 'store']);
        Route::get('/teams/{teamId}', [TeamsController::class, 'show'])->whereNumber('teamId');
        Route::match(['put', 'patch'], '/teams/{teamId}', [TeamsController::class, 'update'])->whereNumber('teamId');
        Route::delete('/teams/{teamId}', [TeamsController::class, 'destroy'])->whereNumber('teamId');

        Route::get('/inboxes', [InboxesController::class, 'index']);
        // Lối vào "Thêm kênh" đang mở và cách kết nối của từng lối (DeclaresConnection).
        Route::get('/channel_connections', [InboxesController::class, 'channelConnections']);
        Route::post('/inboxes', [InboxesController::class, 'store']);
        Route::get('/inboxes/{inboxId}', [InboxesController::class, 'show'])->whereNumber('inboxId');
        Route::match(['put', 'patch'], '/inboxes/{inboxId}', [InboxesController::class, 'update'])->whereNumber('inboxId');
        Route::delete('/inboxes/{inboxId}', [InboxesController::class, 'destroy'])->whereNumber('inboxId');
        Route::get('/assignable_agents', [InboxesController::class, 'assignableAgentsForInboxes']);
        Route::get('/inboxes/{inboxId}/assignable_agents', [InboxesController::class, 'assignableAgents'])->whereNumber('inboxId');
        Route::post('/inboxes/{inboxId}/reset_secret', [InboxesController::class, 'resetSecret'])->whereNumber('inboxId');
        Route::delete('/inboxes/{inboxId}/avatar', [InboxesController::class, 'destroyAvatar'])->whereNumber('inboxId');

        // inbox_members: show theo /:inbox_id, create/update/destroy trên collection
        // với inbox_id trong body — đúng route bản gốc.
        Route::get('/inbox_members/{inboxId}', [InboxMembersController::class, 'show'])->whereNumber('inboxId');
        Route::post('/inbox_members', [InboxMembersController::class, 'store']);
        Route::match(['put', 'patch'], '/inbox_members', [InboxMembersController::class, 'update']);
        Route::delete('/inbox_members', [InboxMembersController::class, 'destroy']);

        Route::get('/contacts', [ContactsController::class, 'index']);
        Route::post('/contacts', [ContactsController::class, 'store']);
        Route::get('/contacts/search', [ContactsController::class, 'search']);
        Route::get('/contacts/active', [ContactsController::class, 'active']);
        Route::get('/contacts/{contactId}', [ContactsController::class, 'show'])->whereNumber('contactId');
        Route::match(['put', 'patch'], '/contacts/{contactId}', [ContactsController::class, 'update'])->whereNumber('contactId');
        Route::delete('/contacts/{contactId}', [ContactsController::class, 'destroy'])->whereNumber('contactId');
        Route::post('/contacts/{contactId}/destroy_custom_attributes', [ContactsController::class, 'destroyCustomAttributes'])->whereNumber('contactId');
        Route::delete('/contacts/{contactId}/avatar', [ContactsController::class, 'destroyAvatar'])->whereNumber('contactId');
        Route::post('/contacts/{contactId}/contact_inboxes', [ContactInboxesController::class, 'store'])->whereNumber('contactId');
        // Sổ tay: lịch theo khoảng ngày, ghi chú chưa có ngày, tin đã ghim của một hội thoại.
        Route::get('/notebook/notes', [NotebookNotesController::class, 'index']);
        Route::get('/notebook/notes/undated', [NotebookNotesController::class, 'undated']);
        Route::post('/notebook/notes', [NotebookNotesController::class, 'store']);
        Route::patch('/notebook/notes/{noteId}', [NotebookNotesController::class, 'update'])->whereNumber('noteId');
        Route::delete('/notebook/notes/{noteId}', [NotebookNotesController::class, 'destroy'])->whereNumber('noteId');
        Route::get('/conversations/{conversationId}/pinned_notes', [NotebookNotesController::class, 'pinned'])->whereNumber('conversationId');
        // Lịch bên ngoài đã nối: tài khoản, danh sách lịch, bật/tắt và màu từng lịch.
        Route::get('/calendar_accounts', [CalendarAccountsController::class, 'index']);
        Route::delete('/calendar_accounts/{calendarAccountId}', [CalendarAccountsController::class, 'destroy'])->whereNumber('calendarAccountId');
        Route::patch('/calendars/{calendarId}', [CalendarsController::class, 'update'])->whereNumber('calendarId');
        Route::get('/calendar_events', [CalendarEventsController::class, 'index']);
        Route::get('/calendar_search', CalendarSearchController::class);
        Route::post('/calendar_events', [CalendarEventsController::class, 'store']);
        Route::get('/calendar_events/{eventId}', [CalendarEventsController::class, 'show'])->whereNumber('eventId');
        Route::patch('/calendar_events/{eventId}', [CalendarEventsController::class, 'update'])->whereNumber('eventId');
        Route::delete('/calendar_events/{eventId}', [CalendarEventsController::class, 'destroy'])->whereNumber('eventId');
        Route::post('/calendar_events/{eventId}/response', [CalendarEventsController::class, 'respond'])->whereNumber('eventId');
        Route::patch('/calendar_events/{eventId}/completion', [CalendarEventsController::class, 'complete'])->whereNumber('eventId');
        Route::get('/contacts/{contactId}/notes', [ContactNotesController::class, 'index'])->whereNumber('contactId');
        Route::post('/contacts/{contactId}/notes', [ContactNotesController::class, 'store'])->whereNumber('contactId');
        Route::match(['put', 'patch'], '/contacts/{contactId}/notes/{noteId}', [ContactNotesController::class, 'update'])
            ->whereNumber(['contactId', 'noteId']);
        Route::delete('/contacts/{contactId}/notes/{noteId}', [ContactNotesController::class, 'destroy'])
            ->whereNumber(['contactId', 'noteId']);
        Route::get('/contacts/{contactId}/conversations', [ContactConversationsController::class, 'index'])->whereNumber('contactId');
        // Hộp thư mở được hội thoại mới tới liên hệ (khung soạn hội thoại mới).
        Route::get('/contacts/{contactId}/contactable_inboxes', [ContactableInboxesController::class, 'index'])->whereNumber('contactId');
        // Tra DNS ra ngoài nên chặn nhịp theo người dùng; kết quả theo tên miền đã cache.
        Route::post('/email_addresses/verify', [EmailAddressesController::class, 'verify'])->middleware('throttle:60,1');
        Route::get('/conversations/{conversationId}/attachments', [ConversationsController::class, 'attachments'])->whereNumber('conversationId');
        Route::get('/conversations/{conversationId}/links', [ConversationsController::class, 'links'])->whereNumber('conversationId');
        Route::get('/contacts/{contactId}/labels', [ContactLabelsController::class, 'index'])->whereNumber('contactId');
        Route::post('/contacts/{contactId}/labels', [ContactLabelsController::class, 'create'])->whereNumber('contactId');

        Route::get('/yona/contacts', [YonaContactsController::class, 'index']);
        Route::post('/yona/contacts', [YonaContactsController::class, 'store'])->middleware('throttle:60,1');
        Route::post('/yona/groups', [YonaGroupsController::class, 'store'])->middleware('throttle:30,1');
        Route::get('/yona/groups/{groupId}', [YonaGroupsController::class, 'show'])->whereNumber('groupId');
        Route::patch('/yona/groups/{groupId}', [YonaGroupsController::class, 'update'])->whereNumber('groupId');
        Route::post('/yona/groups/{groupId}/avatar', [YonaGroupsController::class, 'updateAvatar'])->whereNumber('groupId')->middleware('throttle:30,1');
        Route::get('/yona/groups/{groupId}/call', [YonaGroupCallsController::class, 'show'])->whereNumber('groupId');
        Route::post('/yona/groups/{groupId}/call', [YonaGroupCallsController::class, 'store'])->whereNumber('groupId')->middleware('throttle:30,1');
        Route::post('/yona/groups/{groupId}/call/participants/{userId}/mute', [YonaGroupCallsController::class, 'mute'])->whereNumber(['groupId', 'userId'])->middleware('throttle:60,1');
        Route::delete('/yona/groups/{groupId}/call/participants/{userId}', [YonaGroupCallsController::class, 'remove'])->whereNumber(['groupId', 'userId'])->middleware('throttle:60,1');
        Route::post('/yona/groups/{groupId}/voice_rooms', [YonaGroupVoiceRoomsController::class, 'store'])->whereNumber('groupId')->middleware('throttle:30,1');
        Route::patch('/yona/groups/{groupId}/voice_rooms/{roomId}', [YonaGroupVoiceRoomsController::class, 'update'])->whereNumber(['groupId', 'roomId'])->middleware('throttle:30,1');
        Route::delete('/yona/groups/{groupId}/voice_rooms/{roomId}', [YonaGroupVoiceRoomsController::class, 'destroy'])->whereNumber(['groupId', 'roomId']);
        Route::post('/yona/groups/{groupId}/group_call', [YonaGroupCallingController::class, 'store'])->whereNumber('groupId')->middleware('throttle:30,1');
        Route::delete('/yona/groups/{groupId}/group_call', [YonaGroupCallingController::class, 'decline'])->whereNumber('groupId')->middleware('throttle:60,1');
        Route::post('/yona/groups/{groupId}/group_call/participants/{userId}/mute', [YonaGroupCallingController::class, 'mute'])->whereNumber(['groupId', 'userId'])->middleware('throttle:60,1');
        Route::delete('/yona/groups/{groupId}/group_call/participants/{userId}', [YonaGroupCallingController::class, 'remove'])->whereNumber(['groupId', 'userId'])->middleware('throttle:60,1');
        Route::get('/yona/group_calls/ringing', [YonaGroupCallingController::class, 'ringing']);
        Route::get('/yona/conversations/{conversationId}/call', [YonaDirectCallsController::class, 'eligibility'])->whereNumber('conversationId');
        Route::post('/yona/conversations/{conversationId}/call', [YonaDirectCallsController::class, 'store'])->whereNumber('conversationId')->middleware('throttle:20,1');
        Route::get('/yona/calls/current', [YonaDirectCallsController::class, 'current']);
        Route::post('/yona/calls/{callId}/accept', [YonaDirectCallsController::class, 'accept'])->whereNumber('callId')->middleware('throttle:30,1');
        Route::delete('/yona/calls/{callId}', [YonaDirectCallsController::class, 'destroy'])->whereNumber('callId')->middleware('throttle:60,1');
        Route::post('/yona/groups/{groupId}/members', [YonaGroupMembersController::class, 'store'])->whereNumber('groupId')->middleware('throttle:60,1');
        Route::patch('/yona/groups/{groupId}/members/{userId}', [YonaGroupMembersController::class, 'update'])->whereNumber(['groupId', 'userId']);
        Route::delete('/yona/groups/{groupId}/members/{userId}', [YonaGroupMembersController::class, 'destroy'])->whereNumber(['groupId', 'userId']);
        Route::get('/yona/groups/{groupId}/invite_links', [YonaGroupInvitesController::class, 'index'])->whereNumber('groupId');
        Route::post('/yona/groups/{groupId}/invite_links', [YonaGroupInvitesController::class, 'store'])->whereNumber('groupId')->middleware('throttle:30,1');
        Route::delete('/yona/groups/{groupId}/invite_links/{linkId}', [YonaGroupInvitesController::class, 'destroy'])->whereNumber(['groupId', 'linkId']);
        Route::get('/conversations', [ConversationsController::class, 'index']);
        Route::post('/conversations', [ConversationsController::class, 'store']);
        Route::post('/conversations/filter', [ConversationsController::class, 'filter']);
        Route::get('/conversations/search', [ConversationsController::class, 'search']);
        Route::post('/conversations/filter/search', [ConversationsController::class, 'filterSearch']);
        Route::post('/contacts/filter', [ContactsController::class, 'filter']);
        Route::get('/conversations/meta', [ConversationsController::class, 'meta']);
        Route::get('/conversations/unread_counts', [ConversationsController::class, 'unreadCounts']);
        Route::get('/conversations/awaiting_reply', [AwaitingRepliesController::class, 'index']);
        Route::get('/conversations/awaiting_their_reply', [AwaitingTheirRepliesController::class, 'index']);
        Route::get('/conversations/reminders', [ConversationRemindersController::class, 'index']);
        Route::delete('/conversations/awaiting_reply', [AwaitingRepliesController::class, 'destroyAll']);
        Route::delete('/conversations/{conversationId}/awaiting_reply', [AwaitingRepliesController::class, 'destroy'])->whereNumber('conversationId');
        Route::delete('/conversations/awaiting_their_reply', [AwaitingTheirRepliesController::class, 'destroyAll']);
        Route::delete('/conversations/{conversationId}/awaiting_their_reply', [AwaitingTheirRepliesController::class, 'destroy'])->whereNumber('conversationId');
        // {conversationId} là display_id per-account, không phải khóa chính.
        Route::get('/conversations/{conversationId}', [ConversationsController::class, 'show'])->whereNumber('conversationId');
        // Nhắn tin gọi từ trình duyệt: ký + mã hoá (request từ Application API bằng token chỉ bị
        // giới hạn nhịp) — docs/system-architecture.md §10.
        Route::middleware([ProtectedRoutes::middlewareFor('dashboard'), 'throttle:'.MessagingRateLimiters::DASHBOARD_READS])->group(function () {
            Route::get('/conversations/{conversationId}/messages', [MessagesController::class, 'index'])->whereNumber('conversationId');
            // Chuyển tiếp một tin sang hội thoại khác: danh sách đích (kèm lý do không nhận được).
            Route::get('/conversations/{conversationId}/messages/{messageId}/forward_targets', [MessageForwardsController::class, 'targets'])
                ->whereNumber(['conversationId', 'messageId']);
            Route::get('/conversations/{conversationId}/search/messages', [SearchController::class, 'conversationMessages'])->whereNumber('conversationId');
            Route::get('/conversations/{conversationId}/messages/calendar', [MessageCalendarController::class, 'index'])->whereNumber('conversationId');
        });
        Route::middleware([ProtectedRoutes::middlewareFor('dashboard'), 'throttle:'.MessagingRateLimiters::DASHBOARD_WRITES])->group(function () {
            Route::post('/conversations/{conversationId}/messages', [MessagesController::class, 'store'])->whereNumber('conversationId');
            // messages#retry — gửi lại tin thất bại (docs/channel-capabilities.md §2.2 `outbound_retry`).
            Route::post('/conversations/{conversationId}/messages/{messageId}/retry', [MessagesController::class, 'retry'])
                ->whereNumber(['conversationId', 'messageId']);
            // messages#destroy — xoá tin ở Yona; kênh khai `outbound_recall` thì thu hồi
            // luôn ở kênh (docs/channel-capabilities.md §2.2, quyết định Q4 07/09).
            Route::delete('/conversations/{conversationId}/messages/{messageId}', [MessagesController::class, 'destroy'])
                ->whereNumber(['conversationId', 'messageId']);
            // messages#reactions — agent thả/gỡ biểu cảm ra kênh (§2.2 `outbound_reaction`).
            Route::post('/conversations/{conversationId}/messages/{messageId}/reactions', [MessagesController::class, 'storeReaction'])
                ->whereNumber(['conversationId', 'messageId']);
            Route::delete('/conversations/{conversationId}/messages/{messageId}/reactions', [MessagesController::class, 'destroyReaction'])
                ->whereNumber(['conversationId', 'messageId']);
            Route::post('/conversations/{conversationId}/messages/{messageId}/forward', [MessageForwardsController::class, 'store'])
                ->whereNumber(['conversationId', 'messageId']);
            // Đánh dấu thẻ chuyển khoản đã nhận tiền — ghi content_attributes.paid_at/paid_by, idempotent.
            Route::post('/conversations/{conversationId}/messages/{messageId}/mark_bank_transfer_paid', [MessagesController::class, 'markBankTransferPaid'])
                ->whereNumber(['conversationId', 'messageId']);
            // messages#translate — Google Translate.
            Route::post('/conversations/{conversationId}/messages/{messageId}/translate', [MessagesController::class, 'translate'])
                ->whereNumber(['conversationId', 'messageId']);
        });
        // Tải tệp trực tiếp không đi qua client của dashboard: chỉ giới hạn nhịp.
        Route::post('/conversations/{conversationId}/direct_uploads', [DirectUploadsController::class, 'store'])
            ->whereNumber('conversationId')
            ->middleware('throttle:'.MessagingRateLimiters::DASHBOARD_WRITES);
        Route::match(['put', 'patch'], '/conversations/{conversationId}', [ConversationsController::class, 'update'])->whereNumber('conversationId');
        Route::post('/conversations/{conversationId}/toggle_typing_status', [ConversationsController::class, 'toggleTypingStatus'])->whereNumber('conversationId');
        Route::post('/conversations/{conversationId}/toggle_status', [ConversationsController::class, 'toggleStatus'])->whereNumber('conversationId');
        Route::post('/conversations/{conversationId}/toggle_priority', [ConversationsController::class, 'togglePriority'])->whereNumber('conversationId');
        Route::post('/conversations/{conversationId}/custom_attributes', [ConversationsController::class, 'customAttributes'])->whereNumber('conversationId');
        Route::post('/conversations/{conversationId}/destroy_custom_attributes', [ConversationsController::class, 'destroyCustomAttributes'])->whereNumber('conversationId');
        Route::post('/conversations/{conversationId}/update_last_seen', [ConversationsController::class, 'updateLastSeen'])->whereNumber('conversationId');
        Route::post('/conversations/{conversationId}/unread', [ConversationsController::class, 'unread'])->whereNumber('conversationId');
        Route::patch('/conversations/pins/order', [ConversationsController::class, 'reorderPins']);
        Route::post('/conversations/{conversationId}/pin', [ConversationsController::class, 'pin'])->whereNumber('conversationId');
        Route::delete('/conversations/{conversationId}/pin', [ConversationsController::class, 'unpin'])->whereNumber('conversationId');
        Route::post('/conversations/{conversationId}/assignments', [AssignmentsController::class, 'create'])->whereNumber('conversationId');
        Route::post('/conversations/{conversationId}/mute', [ConversationsController::class, 'mute'])->whereNumber('conversationId');
        Route::post('/conversations/{conversationId}/unmute', [ConversationsController::class, 'unmute'])->whereNumber('conversationId');
        Route::post('/conversations/{conversationId}/decline', [ConversationsController::class, 'decline'])->whereNumber('conversationId');
        // resource :participants (singular) — user_ids nằm trong body.
        Route::get('/conversations/{conversationId}/participants', [ParticipantsController::class, 'show'])->whereNumber('conversationId');
        Route::post('/conversations/{conversationId}/participants', [ParticipantsController::class, 'store'])->whereNumber('conversationId');
        Route::match(['put', 'patch'], '/conversations/{conversationId}/participants', [ParticipantsController::class, 'update'])->whereNumber('conversationId');
        Route::delete('/conversations/{conversationId}/participants', [ParticipantsController::class, 'destroy'])->whereNumber('conversationId');
        // Thành viên hội thoại nhóm trên kênh (không phải nhân viên) — nguồn nhắc tên khi trả lời.
        Route::get('/conversations/{conversationId}/group_members', [GroupMembersController::class, 'index'])->whereNumber('conversationId');
        // Người bên kia đã đọc tới đâu (ảnh "đã xem" dưới tin).
        Route::get('/conversations/{conversationId}/readers', [ReadersController::class, 'index'])->whereNumber('conversationId');
        // Bảng chọn sticker của khung soạn; tìm kiếm là lời gọi ra nền tảng nên chặn nhịp theo người dùng.
        Route::get('/conversations/{conversationId}/stickers', [StickersController::class, 'index'])
            ->whereNumber('conversationId')
            ->middleware('throttle:60,1');
        // Gợi ý khi gõ chỉ đọc DB của kho nên nới nhịp hơn bảng chọn; FE vẫn debounce.
        Route::get('/conversations/{conversationId}/stickers/suggestions', [StickersController::class, 'suggestions'])
            ->whereNumber('conversationId')
            ->middleware('throttle:120,1');
        // Cùng bảng chọn cho khung soạn hội thoại mới, khi mới chọn hộp thư mà chưa có hội thoại.
        Route::get('/inboxes/{inboxId}/stickers', [StickersController::class, 'inboxIndex'])
            ->whereNumber('inboxId')
            ->middleware('throttle:60,1');
        Route::get('/inboxes/{inboxId}/stickers/suggestions', [StickersController::class, 'inboxSuggestions'])
            ->whereNumber('inboxId')
            ->middleware('throttle:120,1');
        Route::get('/conversations/{conversationId}/labels', [ConversationLabelsController::class, 'index'])->whereNumber('conversationId');
        Route::post('/conversations/{conversationId}/labels', [ConversationLabelsController::class, 'create'])->whereNumber('conversationId');
        // resource :draft_messages (singular) — mot ban nhap moi conversation.
        Route::get('/conversations/{conversationId}/draft_messages', [DraftMessagesController::class, 'show'])->whereNumber('conversationId');
        Route::match(['put', 'patch'], '/conversations/{conversationId}/draft_messages', [DraftMessagesController::class, 'update'])->whereNumber('conversationId');
        Route::delete('/conversations/{conversationId}/draft_messages', [DraftMessagesController::class, 'destroy'])->whereNumber('conversationId');

        // resources :notifications + resource :notification_settings (số ít).
        Route::get('/notifications', [NotificationsController::class, 'index']);
        Route::get('/notifications/unread_counts', [NotificationsController::class, 'unreadCounts']);
        Route::post('/notifications/read_all', [NotificationsController::class, 'readAll']);
        Route::post('/notifications/destroy_all', [NotificationsController::class, 'destroyAll']);
        Route::post('/notifications/{notificationId}/snooze', [NotificationsController::class, 'snooze'])->whereNumber('notificationId');
        Route::post('/notifications/{notificationId}/unread', [NotificationsController::class, 'unread'])->whereNumber('notificationId');
        Route::match(['put', 'patch'], '/notifications/{notificationId}', [NotificationsController::class, 'update'])->whereNumber('notificationId');
        Route::delete('/notifications/{notificationId}', [NotificationsController::class, 'destroy'])->whereNumber('notificationId');

        Route::get('/notification_settings', [NotificationSettingsController::class, 'show']);
        Route::match(['put', 'patch'], '/notification_settings', [NotificationSettingsController::class, 'update']);

        Route::get('/labels', [LabelsController::class, 'index']);
        Route::post('/labels', [LabelsController::class, 'store']);
        Route::get('/labels/{labelId}', [LabelsController::class, 'show'])->whereNumber('labelId');
        Route::match(['put', 'patch'], '/labels/{labelId}', [LabelsController::class, 'update'])->whereNumber('labelId');
        Route::delete('/labels/{labelId}', [LabelsController::class, 'destroy'])->whereNumber('labelId');

        // Chuyển khoản (Cài đặt / Tài khoản / Chuyển khoản) — danh sách ngân
        // hàng, CRUD tài khoản nhận tiền, xem trước QR khi đang sửa form.
        Route::get('/payment_accounts/banks', [PaymentAccountsController::class, 'banks']);
        Route::get('/payment_accounts/preview', [PaymentAccountsController::class, 'previewDraft']);
        Route::get('/payment_accounts', [PaymentAccountsController::class, 'index']);
        Route::post('/payment_accounts', [PaymentAccountsController::class, 'store']);
        Route::match(['put', 'patch'], '/payment_accounts/{paymentAccountId}', [PaymentAccountsController::class, 'update'])->whereNumber('paymentAccountId');
        Route::delete('/payment_accounts/{paymentAccountId}', [PaymentAccountsController::class, 'destroy'])->whereNumber('paymentAccountId');
        Route::get('/payment_accounts/{paymentAccountId}/preview', [PaymentAccountsController::class, 'preview'])->whereNumber('paymentAccountId');

        Route::get('/canned_responses', [CannedResponsesController::class, 'index']);
        Route::post('/canned_responses', [CannedResponsesController::class, 'store']);
        Route::match(['put', 'patch'], '/canned_responses/{cannedResponseId}', [CannedResponsesController::class, 'update'])->whereNumber('cannedResponseId');
        Route::delete('/canned_responses/{cannedResponseId}', [CannedResponsesController::class, 'destroy'])->whereNumber('cannedResponseId');
        Route::post('/canned_responses/{cannedResponseId}/usages', [CannedResponsesController::class, 'markUsed'])->whereNumber('cannedResponseId');

        Route::get('/automation_rules', [AutomationRulesController::class, 'index']);
        Route::post('/automation_rules', [AutomationRulesController::class, 'store']);
        Route::get('/automation_rules/{automationRuleId}', [AutomationRulesController::class, 'show'])->whereNumber('automationRuleId');
        Route::match(['put', 'patch'], '/automation_rules/{automationRuleId}', [AutomationRulesController::class, 'update'])->whereNumber('automationRuleId');
        Route::delete('/automation_rules/{automationRuleId}', [AutomationRulesController::class, 'destroy'])->whereNumber('automationRuleId');
        Route::post('/automation_rules/{automationRuleId}/clone', [AutomationRulesController::class, 'clone'])->whereNumber('automationRuleId');

        // E4 Help Center (portals/categories/articles controller gốc).
        Route::get('/portals', [PortalsController::class, 'index']);
        Route::post('/portals', [PortalsController::class, 'store']);
        Route::get('/portals/{slug}', [PortalsController::class, 'show']);
        Route::match(['put', 'patch'], '/portals/{slug}', [PortalsController::class, 'update']);
        Route::delete('/portals/{slug}', [PortalsController::class, 'destroy']);
        Route::patch('/portals/{slug}/archive', [PortalsController::class, 'archive']);
        Route::delete('/portals/{slug}/logo', [PortalsController::class, 'destroyLogo']);
        Route::post('/portals/{slug}/send_instructions', [PortalsController::class, 'sendInstructions']);

        Route::get('/portals/{portalSlug}/categories', [CategoriesController::class, 'index']);
        Route::post('/portals/{portalSlug}/categories', [CategoriesController::class, 'store']);
        Route::post('/portals/{portalSlug}/categories/reorder', [CategoriesController::class, 'reorder']);
        Route::get('/portals/{portalSlug}/categories/{categoryId}', [CategoriesController::class, 'show'])->whereNumber('categoryId');
        Route::match(['put', 'patch'], '/portals/{portalSlug}/categories/{categoryId}', [CategoriesController::class, 'update'])
            ->whereNumber('categoryId');
        Route::delete('/portals/{portalSlug}/categories/{categoryId}', [CategoriesController::class, 'destroy'])->whereNumber('categoryId');

        Route::post('/portals/{portalSlug}/articles/bulk_actions/translate', [ArticleBulkActionsController::class, 'translate']);
        Route::patch('/portals/{portalSlug}/articles/bulk_actions/update_status', [ArticleBulkActionsController::class, 'updateStatus']);
        Route::patch('/portals/{portalSlug}/articles/bulk_actions/update_category', [ArticleBulkActionsController::class, 'updateCategory']);
        Route::delete('/portals/{portalSlug}/articles/bulk_actions/delete_articles', [ArticleBulkActionsController::class, 'deleteArticles']);

        Route::get('/portals/{portalSlug}/articles', [ArticlesController::class, 'index']);
        Route::post('/portals/{portalSlug}/articles', [ArticlesController::class, 'store']);
        Route::post('/portals/{portalSlug}/articles/reorder', [ArticlesController::class, 'reorder']);
        Route::get('/portals/{portalSlug}/articles/{articleId}', [ArticlesController::class, 'show'])->whereNumber('articleId');
        Route::get('/portals/{portalSlug}/articles/{articleId}/edit', [ArticlesController::class, 'edit'])->whereNumber('articleId');
        Route::match(['put', 'patch'], '/portals/{portalSlug}/articles/{articleId}', [ArticlesController::class, 'update'])
            ->whereNumber('articleId');
        Route::delete('/portals/{portalSlug}/articles/{articleId}', [ArticlesController::class, 'destroy'])->whereNumber('articleId');

        // E1 custom_attribute_definitions + custom_filters (segments/folders).
        Route::get('/custom_attribute_definitions', [CustomAttributeDefinitionsController::class, 'index']);
        Route::post('/custom_attribute_definitions', [CustomAttributeDefinitionsController::class, 'store']);
        Route::get('/custom_attribute_definitions/{definitionId}', [CustomAttributeDefinitionsController::class, 'show'])->whereNumber('definitionId');
        Route::match(['put', 'patch'], '/custom_attribute_definitions/{definitionId}', [CustomAttributeDefinitionsController::class, 'update'])->whereNumber('definitionId');
        Route::delete('/custom_attribute_definitions/{definitionId}', [CustomAttributeDefinitionsController::class, 'destroy'])->whereNumber('definitionId');

        Route::get('/custom_filters', [CustomFiltersController::class, 'index']);
        Route::post('/custom_filters', [CustomFiltersController::class, 'store']);
        Route::get('/custom_filters/{customFilterId}', [CustomFiltersController::class, 'show'])->whereNumber('customFilterId');
        Route::match(['put', 'patch'], '/custom_filters/{customFilterId}', [CustomFiltersController::class, 'update'])->whereNumber('customFilterId');
        Route::delete('/custom_filters/{customFilterId}', [CustomFiltersController::class, 'destroy'])->whereNumber('customFilterId');

        // E3 data_imports + contacts export — BEGIN (agent e3-be sở hữu khối này)
        // data_imports_controller.rb — chỉ index/show (nhánh nhập CSV liên hệ).
        Route::get('/data_imports', [DataImportsController::class, 'index']);
        Route::get('/data_imports/{dataImportId}', [DataImportsController::class, 'show'])->whereNumber('dataImportId');
        // contacts_controller.rb#import / #export
        Route::post('/contacts/import', [ContactsController::class, 'import']);
        Route::post('/contacts/export', [ContactsController::class, 'export']);
        // contacts/attachments#index — tab Media của sidebar liên hệ (thêm bởi e3-fe).
        Route::get('/contacts/{contactId}/attachments', [ContactsController::class, 'attachments'])->whereNumber('contactId');
        // E3 data_imports + contacts export — END

        // F1 email channel — BEGIN (agent f1-be sở hữu khối này)
        // Kênh Email không có endpoint riêng ở bản gốc: tạo/sửa inbox email đi
        // qua chính `/inboxes` (channel[type] = 'email'), IMAP/SMTP nằm trong
        // khối `channel` của PATCH. Cửa nhận thư đến là ActionMailbox — nằm
        // NGOÀI nhóm route theo account, xem `reports/f1-notes-be.md` mục
        // "Cửa nhận thư đến".
        // F1 email channel — END

        // F8 MFA + user sessions — BEGIN (agent f8 sở hữu khối này)
        // Trống có chủ đích: MFA/phiên đăng nhập là của người dùng, không gắn
        // account — route thật nằm trong nhóm /api/v1 ở đầu file.
        // F8 MFA + user sessions — END

        // F6 integrations hooks + dashboard_apps — BEGIN (agent f6 sở hữu khối này)
        Route::get('/dashboard_apps', [DashboardAppsController::class, 'index']);
        Route::post('/dashboard_apps', [DashboardAppsController::class, 'store']);
        Route::get('/dashboard_apps/{dashboardAppId}', [DashboardAppsController::class, 'show'])->whereNumber('dashboardAppId');
        Route::match(['put', 'patch'], '/dashboard_apps/{dashboardAppId}', [DashboardAppsController::class, 'update'])->whereNumber('dashboardAppId');
        Route::delete('/dashboard_apps/{dashboardAppId}', [DashboardAppsController::class, 'destroy'])->whereNumber('dashboardAppId');

        Route::post('/integrations/hooks', [IntegrationHooksController::class, 'store']);
        Route::match(['put', 'patch'], '/integrations/hooks/{hookId}', [IntegrationHooksController::class, 'update'])->whereNumber('hookId');
        Route::delete('/integrations/hooks/{hookId}', [IntegrationHooksController::class, 'destroy'])->whereNumber('hookId');
        Route::post('/integrations/hooks/{hookId}/process_event', [IntegrationHooksController::class, 'processEvent'])->whereNumber('hookId');

        // resource :slack (số ít) — một hook Slack cho mỗi account.
        Route::post('/integrations/slack', [IntegrationSlackController::class, 'store']);
        Route::match(['put', 'patch'], '/integrations/slack', [IntegrationSlackController::class, 'update']);
        Route::delete('/integrations/slack', [IntegrationSlackController::class, 'destroy']);
        Route::get('/integrations/slack/list_all_channels', [IntegrationSlackController::class, 'listAllChannels']);

        Route::post('/integrations/dyte/create_a_meeting', [IntegrationDyteController::class, 'createAMeeting']);
        Route::post('/integrations/dyte/add_participant_to_meeting', [IntegrationDyteController::class, 'addParticipantToMeeting']);

        // F6 integrations hooks + dashboard_apps — END

        // F2-F5 kênh ngoài (callbacks, register page…) — BEGIN (agent f2f5-be sở hữu khối này)
        Route::post('/callbacks/register_facebook_page', [CallbacksController::class, 'registerFacebookPage']);
        Route::get('/callbacks/facebook_pages', [CallbacksController::class, 'facebookPages']);
        Route::post('/callbacks/reauthorize_page/{inboxId}', [CallbacksController::class, 'reauthorizePage'])->whereNumber('inboxId');
        // F2-F5 kênh ngoài — END

        // G1 Zalo cá nhân (QR lifecycle, health) — BEGIN (agent g1 sở hữu khối này)
        Route::post('/inboxes/{inboxId}/zalo/qr', [ZaloConnectionsController::class, 'startQr'])->whereNumber('inboxId');
        Route::get('/inboxes/{inboxId}/zalo/qr_status', [ZaloConnectionsController::class, 'qrStatus'])->whereNumber('inboxId');
        Route::post('/inboxes/{inboxId}/zalo/promote', [ZaloConnectionsController::class, 'promote'])->whereNumber('inboxId');
        Route::post('/inboxes/{inboxId}/zalo/disconnect', [ZaloConnectionsController::class, 'disconnect'])->whereNumber('inboxId');
        Route::get('/inboxes/{inboxId}/zalo/health', [ZaloConnectionsController::class, 'health'])->whereNumber('inboxId');
        // G1 Zalo — END

        // Messenger cá nhân: đăng nhập nhiều bước, ngắt kết nối, sức khoẻ phiên.
        Route::prefix('/inboxes/{inboxId}/messenger_personal')->whereNumber('inboxId')->group(function () {
            Route::post('/login/start', [MessengerPersonalConnectionsController::class, 'start'])->middleware('throttle:10,1');
            Route::post('/login/submit', [MessengerPersonalConnectionsController::class, 'submit'])->middleware('throttle:20,1');
            Route::post('/login/cancel', [MessengerPersonalConnectionsController::class, 'cancel']);
            Route::post('/disconnect', [MessengerPersonalConnectionsController::class, 'disconnect']);
            Route::get('/health', [MessengerPersonalConnectionsController::class, 'health']);
        });

        // E2 search_controller.rb.
        Route::get('/search', [SearchController::class, 'index']);
        Route::get('/search/conversations', [SearchController::class, 'conversations']);
        Route::get('/search/messages', [SearchController::class, 'messages']);
        Route::get('/search/contacts', [SearchController::class, 'contacts']);
        Route::get('/search/files', [SearchController::class, 'files']);
        Route::get('/search/articles', [SearchController::class, 'articles']);

        // D2 báo cáo CSAT (csat_survey_responses_controller.rb).
        Route::get('/csat_survey_responses', [CsatSurveyResponsesController::class, 'index']);
        Route::get('/csat_survey_responses/metrics', [CsatSurveyResponsesController::class, 'metrics']);
        Route::get('/csat_survey_responses/download', [CsatSurveyResponsesController::class, 'download']);

        // D3 Macros (mọi vai trò; visibility personal/global quyết định phạm vi).
        Route::get('/macros', [MacrosController::class, 'index']);
        Route::post('/macros', [MacrosController::class, 'store']);
        Route::get('/macros/{macroId}', [MacrosController::class, 'show'])->whereNumber('macroId');
        Route::match(['put', 'patch'], '/macros/{macroId}', [MacrosController::class, 'update'])->whereNumber('macroId');
        Route::delete('/macros/{macroId}', [MacrosController::class, 'destroy'])->whereNumber('macroId');
        Route::post('/macros/{macroId}/execute', [MacrosController::class, 'execute'])->whereNumber('macroId');

        // upload_controller.rb: tệp đính kèm cho macro builder (blob_id ký).
        Route::post('/upload', [UploadController::class, 'store']);

        // D4 Webhooks + Agent Bots + danh mục ứng dụng tích hợp.
        Route::get('/webhooks', [WebhooksController::class, 'index']);
        Route::post('/webhooks', [WebhooksController::class, 'store']);
        Route::match(['put', 'patch'], '/webhooks/{webhookId}', [WebhooksController::class, 'update'])->whereNumber('webhookId');
        Route::delete('/webhooks/{webhookId}', [WebhooksController::class, 'destroy'])->whereNumber('webhookId');

        Route::get('/agent_bots', [AgentBotsController::class, 'index']);
        Route::post('/agent_bots', [AgentBotsController::class, 'store']);
        Route::get('/agent_bots/{agentBotId}', [AgentBotsController::class, 'show'])->whereNumber('agentBotId');
        Route::match(['put', 'patch'], '/agent_bots/{agentBotId}', [AgentBotsController::class, 'update'])->whereNumber('agentBotId');
        Route::delete('/agent_bots/{agentBotId}', [AgentBotsController::class, 'destroy'])->whereNumber('agentBotId');
        Route::delete('/agent_bots/{agentBotId}/avatar', [AgentBotsController::class, 'destroyAvatar'])->whereNumber('agentBotId');
        Route::post('/agent_bots/{agentBotId}/reset_access_token', [AgentBotsController::class, 'resetAccessToken'])->whereNumber('agentBotId');
        Route::post('/agent_bots/{agentBotId}/reset_secret', [AgentBotsController::class, 'resetSecret'])->whereNumber('agentBotId');

        Route::get('/inboxes/{inboxId}/agent_bot', [InboxesController::class, 'agentBot'])->whereNumber('inboxId');
        Route::post('/inboxes/{inboxId}/set_agent_bot', [InboxesController::class, 'setAgentBot'])->whereNumber('inboxId');

        Route::get('/integrations/apps', [IntegrationAppsController::class, 'index']);
        Route::get('/integrations/apps/{appId}', [IntegrationAppsController::class, 'show'])->where('appId', '[a-z_]+');

        // {campaignId} là display_id per-account, không phải khoá chính.
        Route::get('/campaigns', [CampaignsController::class, 'index']);
        Route::post('/campaigns', [CampaignsController::class, 'store']);
        Route::get('/campaigns/{campaignId}', [CampaignsController::class, 'show'])->whereNumber('campaignId');
        Route::match(['put', 'patch'], '/campaigns/{campaignId}', [CampaignsController::class, 'update'])->whereNumber('campaignId');
        Route::delete('/campaigns/{campaignId}', [CampaignsController::class, 'destroy'])->whereNumber('campaignId');

        // Trang cài đặt "Bài cập nhật trên widget" — administrator only (WidgetUpdatesController).
        Route::get('/widget_updates', [WidgetUpdatesController::class, 'index']);
        Route::post('/widget_updates', [WidgetUpdatesController::class, 'store']);
        Route::match(['put', 'patch'], '/widget_updates/{updateId}', [WidgetUpdatesController::class, 'update'])->whereNumber('updateId');
        Route::delete('/widget_updates/{updateId}', [WidgetUpdatesController::class, 'destroy'])->whereNumber('updateId');
        Route::post('/widget_updates/{updateId}/publish', [WidgetUpdatesController::class, 'publish'])->whereNumber('updateId');
        Route::post('/widget_updates/{updateId}/unpublish', [WidgetUpdatesController::class, 'unpublish'])->whereNumber('updateId');

        // Kho sticker riêng của account (cùng lõi với kho nền tảng); ai dùng được
        // do StickerLibraryAccess quyết.
        Route::middleware(EnsureStickerLibraryAccess::class.':'.EnsureStickerLibraryAccess::ACCOUNT_LIBRARY)
            ->prefix('/sticker_packs')
            ->group(function () {
                Route::get('/', [CustomStickerPacksController::class, 'index']);
                Route::post('/', [CustomStickerPacksController::class, 'store']);
                Route::get('/{packId}', [CustomStickerPacksController::class, 'show'])->whereNumber('packId');
                Route::match(['put', 'patch'], '/{packId}', [CustomStickerPacksController::class, 'update'])->whereNumber('packId');
                Route::delete('/{packId}', [CustomStickerPacksController::class, 'destroy'])->whereNumber('packId');
                Route::post('/{packId}/publish', [CustomStickerPacksController::class, 'publish'])->whereNumber('packId');
                Route::post('/{packId}/unpublish', [CustomStickerPacksController::class, 'unpublish'])->whereNumber('packId');
                Route::post('/{packId}/stickers', [CustomStickerPacksController::class, 'upload'])
                    ->whereNumber('packId')
                    ->middleware('throttle:sticker-uploads');
                Route::put('/{packId}/stickers/order', [CustomStickerPacksController::class, 'reorder'])->whereNumber('packId');
                Route::get('/{packId}/stickers/{stickerId}/original', [CustomStickerPacksController::class, 'stickerOriginal'])
                    ->whereNumber(['packId', 'stickerId']);
                Route::patch('/{packId}/stickers/{stickerId}', [CustomStickerPacksController::class, 'updateSticker'])
                    ->whereNumber(['packId', 'stickerId'])
                    ->middleware('throttle:sticker-uploads');
                Route::delete('/{packId}/stickers/{stickerId}', [CustomStickerPacksController::class, 'destroySticker'])
                    ->whereNumber(['packId', 'stickerId']);
            });

        // Chuyển bộ giữa kho nền tảng và kho riêng của account: chỉ người có quyền
        // hệ thống đồng thời là quản trị viên account.
        Route::post('/sticker_packs/{packId}/move', [CustomStickerPacksController::class, 'move'])
            ->whereNumber('packId')
            ->middleware(EnsureStickerLibraryAccess::class.':'.EnsureStickerLibraryAccess::PACK_TRANSFER);

        Route::post('/actions/contact_merge', [ContactMergesController::class, 'create']);

        Route::post('/bulk_actions', [BulkActionsController::class, 'create']);

        Route::get('/teams/{teamId}/team_members', [TeamMembersController::class, 'index'])->whereNumber('teamId');
        Route::post('/teams/{teamId}/team_members', [TeamMembersController::class, 'store'])->whereNumber('teamId');
        Route::match(['put', 'patch'], '/teams/{teamId}/team_members', [TeamMembersController::class, 'update'])->whereNumber('teamId');
        Route::delete('/teams/{teamId}/team_members', [TeamMembersController::class, 'destroy'])->whereNumber('teamId');
    });

// D2 Reports — mặt tiền /api/v2 (reports, summary_reports, live_reports).
Route::middleware(['auth.api_token', 'auth', 'account.scope'])
    ->prefix('/api/v2/accounts/{account}')
    ->whereNumber('account')
    ->group(function () {
        Route::get('/reports', [ReportsController::class, 'index']);
        foreach ([
            'summary', 'bot_summary', 'agents', 'inboxes', 'labels', 'teams', 'conversations', 'conversations_summary',
            'conversation_traffic', 'drilldown', 'bot_metrics', 'inbox_label_matrix', 'first_response_time_distribution',
            'outgoing_messages_count',
        ] as $action) {
            Route::get("/reports/{$action}", [ReportsController::class, Str::camel($action)]);
        }
        foreach (['agent', 'team', 'inbox', 'label', 'channel'] as $action) {
            Route::get("/summary_reports/{$action}", [SummaryReportsController::class, $action]);
        }
        Route::get('/live_reports/conversation_metrics', [LiveReportsController::class, 'conversationMetrics']);
        Route::get('/live_reports/grouped_conversation_metrics', [LiveReportsController::class, 'groupedConversationMetrics']);
    });

// F6 Slack events (api/v1/integrations/webhooks#create — Slack gọi vào, KHÔNG auth) — BEGIN (agent f6 sở hữu khối này)
Route::post('/api/v1/integrations/webhooks', [SlackEventsWebhooksController::class, 'store']);
// F6 Slack events — END
