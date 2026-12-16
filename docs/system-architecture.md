# Kiến trúc hệ thống Yona

Nguồn chuẩn cho các quyết định kiến trúc đang có hiệu lực. Đổi một quyết định ở
đây thì sửa file này cùng commit với code. Quyết định giao diện nằm ở
[ux-decisions.md](ux-decisions.md), triển khai production ở
[deployment.md](deployment.md).

> **Hiện trạng 19/10/2026:** Yona là hộp thư cá nhân đa kênh. Mỗi người dùng có
> một account cá nhân (người đó làm quản trị) chứa hộp thư; Zalo cá nhân,
> Gmail/email và người dùng Yona khác đều là **kênh** của hộp thư đó. Chat giữa
> người dùng là kênh `Channel::Yona` (mục 11), không có lõi chat riêng. Phần chỉ
> dành cho đội ngũ doanh nghiệp (team, báo cáo, chiến dịch, automation, widget,
> Help Center) ẩn khỏi menu nhưng code và route còn chạy; không xây thêm trên
> chúng.

## 1. Stack

PHP 8.3+ / Laravel 13 · Inertia + React 19 (TypeScript), Tailwind + Radix ·
PostgreSQL (`pg_trgm`) · Redis (cache, queue, session) · Laravel Reverb
(WebSocket) · bridge Node cho Zalo cá nhân (`services/zalo-bridge`, zca-js, đăng nhập QR).

## 2. Phân lớp và ba mặt tiền route

- `app/Http/` và `app/Models/` ở gốc; nghiệp vụ nằm trong `app/Services`,
  `app/Jobs`, `app/Listeners`, `app/Builders`… chia theo **chức năng**, không có
  module "Integration" gom đồ bên ngoài.
- Ba mặt tiền cùng gọi một lõi, nên mọi tính năng mở ra API được mà không viết
  lại:
  - `routes/web.php`: trang Inertia (session).
  - `routes/web_api.php`: JSON cho giao diện dashboard (session + CSRF).
  - `routes/api.php`: API cho bên ngoài bằng token (Platform API, API tài
    khoản). `routes/api_public.php` là gốc URL thứ hai của mặt tiền này: widget,
    khảo sát CSAT, Help Center — không session, người gọi chứng minh bằng định
    danh khó đoán trên URL.
- `routes/channels.php`: quyền nghe kênh realtime (mục 4).

## 3. Kênh nhắn tin: lõi trung tính, đặc thù ở driver

> Mọi nguồn tin của hộp thư cá nhân (Zalo cá nhân, Gmail/email, người dùng Yona
> và các kênh khác) đi qua khung này. Kênh Yona là một driver như mọi driver
> khác: xem mục 11.

- Mỗi kênh là một model `app/Models/Channel/*` (quan hệ đa hình với `inboxes`).
- Năng lực kênh khai **duy nhất** ở `app/Channels/CapabilitySet.php` qua
  interface `DeclaresCapabilities` (enum `Capability`); nền tảng hiển thị (logo,
  nhãn) khai qua `DeclaresPlatform`. Giao diện và lõi hỏi năng lực, không bao giờ
  rẽ nhánh theo `channel_type`.
- Trang cài đặt hộp thư cũng dựng theo năng lực: nhóm `settings_*` (webhook, Client
  API, widget, form trước chat, tên người gửi, máy chủ thư) là phần cấu hình kênh có
  thật **và** lõi áp dụng. Tab và khối lấy từ
  `resources/js/dashboard/settings/inboxes/inboxSettingsTabs.ts`. Tạo hội thoại qua
  `IncomingConversationResolver` hoặc `ConversationBuilder`: mỗi người một hội thoại
  liền mạch, tin mới vào hội thoại gần nhất (đã xong thì tự mở lại).
- Kênh gắn một tài khoản cá nhân (Zalo, Messenger cá nhân) khai `NamesInboxAfterAccount`:
  tên hộp thư để trống thì lấy tên tài khoản và đổi theo khi tài khoản đổi tên
  (`App\Services\Channels\InboxNaming`), trừ khi chủ hộp thư tự đặt tên khác.
- Gửi tin: `SendReplyJob::CHANNEL_SERVICES`. Hành động khác (thu hồi, cảm xúc,
  thành viên nhóm, sticker): `app/Services/Channels/ChannelActionRegistry.php`.
- **Thêm kênh = thêm driver** (model + service + một dòng đăng ký), không sửa
  lõi.
- **Giao kèo kết nối** (`app/Channels/DeclaresConnection.php`): mỗi driver khai
  tĩnh `connection()` trả `ChannelConnection` — đúng MỘT `ConnectionMethod`
  (`qr`, `oauth_redirect`, `oauth_popup`, `token`, `form`), có khả dụng không
  (thiếu client id/secret của app nền tảng → đóng), thứ tự, mẫu điền sẵn
  (`preset`), link hướng dẫn và các lối vào con (`options`, vd nhà cung cấp
  email). `ChannelConnectionCatalog` gom từ morph map, nhiều driver chung một lối
  vào (WhatsApp Cloud + Twilio) thì mở khi một driver mở. Màn "Thêm kênh" (prop
  `channels`) và `GET /api/v1/accounts/{id}/channel_connections` đọc cùng nguồn;
  bước 2 của lối vào đã đóng chuyển về màn chọn. Lối vào con có thể ở trạng thái
  sắp ra mắt (`comingSoon()`, API trả `coming_soon: true`, không có `start_url`, route
  bắt đầu trả 404 cho hộp mới); Email hiện chỉ mở đăng nhập Google. Phương thức kết nối phải khớp năng lực
  phiên khai ở `CapabilitySet` (`session_qr`/`session_oauth`/`session_token`).
  SMS (Bandwidth, Twilio SMS) đóng có chủ đích; dữ liệu và hộp thư cũ giữ nguyên.
- **Kiểm thông tin đăng nhập khi lưu**: `InboxesController` dựng kênh (chưa lưu)
  rồi gọi `ChannelCredentialsCheck` — bảng tra driver → verifier
  (`VerifiesChannelCredentials`): Email thử IMAP/SMTP qua `MailServerProbe`,
  Telegram gọi `getMe`,
  LINE gọi `v2/oauth/verify` (lấy luôn ID kênh). Sai thì 422 gắn ô `channel.*`.
- **Email nối bằng OAuth** (Google/Microsoft): lối con `oauth_redirect` của lối
  vào Email trỏ `EmailOAuthController` (`/app/accounts/{id}/email/oauth/{provider}`
  → nhà cung cấp → `/app/email/oauth/{provider}/callback`), tách khỏi đăng nhập
  Yona; `state` một lần dùng trong session mang account/hộp thư cần kết nối lại.
  Nhà cung cấp ở `app/Services/Email/OAuth` (thêm một lớp + một dòng sổ đăng ký);
  Gmail khoá bằng `services.google_mail.enabled`. Token trong `provider_config`
  (cast `EncryptedSecretsArray`: chỉ khoá bí mật bị mã hoá, cột vẫn là jsonb);
  `EmailOAuthTokenManager` làm mới trước khi dùng cho IMAP (webklex
  `authentication: oauth`) và SMTP (XOAUTH2). Refresh token hỏng →
  `promptReauthorization()`, API trả `reconnect_url`.
- **Kênh mất kết nối**: kênh dùng `Reauthorizable` (đếm lỗi trong Redis, quá
  ngưỡng hoặc lỗi xác thực thì `promptReauthorization()`); lõi đọc qua
  `Inbox::reauthorizationRequired()` (cần năng lực `session_reauth`). Email ghi
  thêm lần hỏng gần nhất để API trả `connection_error`. Riêng Email, lỗi mạng
  không bật cờ cấp quyền lại: `EmailSyncBackoff` tự thử lại với khoảng chờ tăng
  dần, tối đa 10 phút cộng jitter; chỉ lỗi xác thực yêu cầu kết nối lại. Job quét
  thành công hoặc lưu cấu hình đúng thì `reauthorized()` gỡ trạng thái lỗi.
  `ImapSyncCursor` lưu UIDVALIDITY, UID đã quét và UID cần thử lại trong
  `channel_email.imap_sync_state`; chỉ checkpoint sau khi xử lý từng thư. Mỗi
  lượt tối đa 500 UID, dành tối đa 100 chỗ cho thư lỗi, phần còn lại nhận thư
  mới. UIDVALIDITY đổi thì quét lại INBOX, chống trùng bằng Message-ID.
- **Cách kéo thư theo hộp**: `MailboxFetchers` chọn driver `MailboxFetcher` đầu tiên nhận
  hộp thư; IMAP (`FetchEmailService`) đứng cuối làm mặc định. Hộp nối Google OAuth dùng
  `GmailApiFetcher`: lần đầu hoặc khi `history.list` trả 404 thì lấy mốc `historyId` từ
  `profile` rồi nhập thư INBOX trong cửa sổ gần đây, các lượt sau chỉ hỏi `history.list`
  từ mốc đã lưu. Mốc và id thư cần thử lại nằm ở `imap_sync_state` (`driver: gmail_api`).
  HTTP 401 là lỗi xác thực; 429, 5xx, hết giờ là lỗi kết nối. Riêng bước tải từng thư,
  lỗi tạm thời không làm hỏng cả lượt: thư đó cùng thư chưa kịp tải trong 60 giây nằm lại
  `pending_ids` để lượt sau thử lại. Bộ lọc thư đã có, đã xoá
  hoặc tự gửi (`NewMailFilter`) dùng chung cho mọi driver. Gửi thư vẫn qua SMTP XOAUTH2.
- **Ảnh trong thư**: thân thư HTML hiện trong iframe sandbox, ảnh tải thẳng từ máy chủ của
  người gửi. Ảnh nào hỏng lúc khung tải xong (máy chủ ảnh đặt `Cross-Origin-Resource-Policy`)
  thì FE đổi sang `GET /api/v1/email_image?url=` (`RemoteEmailImage`): chỉ người đã đăng nhập,
  qua `SafeHttp` kể cả sau chuyển hướng, tối đa 5 MB, chỉ ảnh bitmap (không SVG), không lưu,
  trình duyệt tự cache 7 ngày.
- **Báo thư mới (push)**: `MailboxPushSubscriptions` là sổ đăng ký trung tính theo nhà
  cung cấp (`MailboxPushSubscriber`; hiện chỉ `GmailPushSubscriber` gọi `users.watch`),
  đăng ký bằng job khi nối OAuth (`SubscribeMailboxPushJob`), gia hạn hằng ngày
  (`RenewMailboxPushSubscriptionsJob`), huỷ (`stop`) khi xoá hộp; hạn lưu ở
  `provider_config.push`; lỗi đường này không tính là lỗi kết nối IMAP. Webhook
  `POST /webhooks/gmail/push` (giới hạn 120 lần/phút/IP) lọc claims rồi mới kiểm chữ ký
  OIDC của Pub/Sub (`GooglePubSubTokenVerifier`, tải lại khoá tối đa 1 lần/phút) và gọi
  `FetchImapEmailsJob::requestFetch`: báo dồn dập gộp một lượt, báo tới lúc đang quét thì
  quét xong xếp thêm một lượt cuối. Push chỉ là tín hiệu, đọc thư qua driver của hộp
  (Gmail API với hộp Google), quét mỗi phút giữ làm lưới an toàn.
- **Thư trả về và lỗi gửi Email**: thư báo trạng thái gửi (DSN: người gửi phong bì
  rỗng hoặc MAILER-DAEMON/postmaster, có phần `message/delivery-status`) khi đồng bộ IMAP
  không mở hội thoại. Chỉ người nhận `Action: failed` (hoặc `Status: 5.x.x`) mới là thư
  trả về; thư báo trì hoãn bỏ qua. `BounceReport` đọc Message-ID thư gốc CHỈ từ bản thư
  gốc đính kèm (`message/rfc822`, `text/rfc822-headers`), người nhận lỗi và
  `Diagnostic-Code` theo từng người; `EmailBounceHandler` chỉ đánh dấu tin đi gốc
  `failed` khi người nhận lỗi là khách của hội thoại (CC bị trả thư thì thôi), qua
  `ChannelMessageStatus` với `external_error {code: 'email_bounced', message}`. SMTP từ chối ngay khi gửi thì
  `SendOnEmailService` ghi `{code: 'email_send_failed', message}` mang lời máy chủ.
- **Người trực mở hội thoại mới**: hai năng lực. `conversation_outbound_start` =
  kênh tự suy địa chỉ từ hồ sơ liên hệ (`AddressesContacts::contactSourceId`, hiện
  chỉ Email); kênh nào cần chặn địa chỉ không gửi được thì implement thêm
  `ChecksContactAddress` (Email: `EmailAddressVerifier` kiểm cú pháp + MX/A qua
  `TimeLimitedMailDomainResolver` hạn chờ 2,5 giây, cache theo tên miền 1 giờ, tra lỗi
  thì cho qua và nhớ 60 giây; từ chối → `UndeliverableContactAddress` render 422).
  `ContactInboxBuilder(outbound: true)` (người trực mở hội thoại, tạo liên hệ kèm hộp,
  tạo contact_inbox) kiểm cả `source_id` truyền vào; `assertDeliverable()` gọi được trước
  transaction. Kênh khai `MatchesContactAddressCaseInsensitively` (Email) thì địa chỉ
  sẵn có của liên hệ được dùng lại dù khác hoa thường.
  `conversation_outbound_resume` = mở hội thoại mới trên `contact_inbox` khách đã có
  (Zalo, Telegram, Messenger, Instagram, LINE, SMS, Twilio, WhatsApp); hội thoại tự
  mở không mang thuộc tính định tuyến của hội thoại cũ nên driver phải tự suy người
  nhận từ `contact_inbox` (contract `ConversationOutboundResumeContract`).
  `ContactInboxBuilder` chọn đường theo năng lực, `ContactableInboxes` liệt kê hộp
  cho khung soạn (`GET contacts/{id}/contactable_inboxes`) kèm `display_address`
  (chỉ khi địa chỉ là email/số điện thoại của hồ sơ) và lý do không chọn được
  (`reauthorization_required`, `messaging_window_closed`, mã của
  `UndeliverableContactAddress` như `email_undeliverable`). Cửa sổ nhắn tin do driver
  tính (`LimitsMessagingWindow`; Meta dùng trait `CustomerServiceWindow`: 24 giờ từ tin
  đến cuối trên `contact_inbox`). Api và widget không khai cả hai nên không bao giờ
  hiện trong khung soạn.
- Zalo cá nhân là một driver như mọi kênh khác (`Channel::Zalo`), nói chuyện với
  bridge Node qua `app/Services/Zalo/ZaloBridgeClient.php`.
- Ghi âm ở ô soạn: bản ghi là đính kèm âm thanh mang `meta.is_voice_message`
  (`Attachment::isVoiceMessage()`). Kênh khai `outbound_voice` gửi nó thành tin
  thoại gốc (Zalo: bridge `send-voice.mjs` đổi sang m4a rồi `sendVoice`); kênh
  khác gửi như mọi tệp âm thanh (`outbound_audio`).

### Tin đến và sự kiện: một đường vào cho mọi kênh

`app/Messaging/Inbound/` là lõi trung tính; driver kênh chỉ bóc payload của nền
tảng thành giá trị của lõi, không dựng Message/Attachment/Conversation.

- **Giá trị kênh tạo (không I/O):** `InboundSender` (id ổn định trên kênh + hồ sơ),
  `InboundMessage` (chiều `InboundDirection`: khách gửi / tenant gửi từ app nền tảng
  / hoạt động; chữ; giờ nền tảng; sticker `StickerContent`; danh sách
  `InboundAttachment`; trích dẫn `ReplyReference`; chuyển tiếp `ForwardOrigin`;
  `attributes` là khoá `content_attributes` riêng của kênh đã có hợp đồng với giao
  diện; `conversationAttributes` gợi ý cho hội thoại mới). `InboundAttachment` mô tả
  một đính kèm theo đúng một cách: `download()` (lõi tải về; `urlIsPublic` quyết
  định fallback có giữ liên kết để tự tải lại không), `external()` (CDN công khai
  không hết hạn), `location()`, `contactCard()`, `fallback()`; loại theo
  `AttachmentKind`.
- **Lõi ghi:** `InboundMessageWriter::write(Inbox, InboundSender, InboundMessage)` là
  nơi DUY NHẤT: chống trùng theo inbox + `source_id` (tin dội lại tra thêm bí danh
  `external_source_ids`), liên hệ qua `ContactInboxWithContactBuilder`, hội thoại qua
  `IncomingConversationResolver`, Message với loại/trạng thái theo chiều, trích dẫn
  (`in_reply_to_external_id` + `in_reply_to_preview`; id nội bộ do
  `InReplyToMessageBuilder` suy khi lưu), `forwarded_from`, `external_echo`, đính kèm
  dựng trước khi lưu qua `InboundAttachmentFactory` (tải, suy loại theo MIME khi kênh
  chỉ nói "tệp", fallback), sticker qua `StickerMessage`. Mọi thứ trong một transaction.
- **Hai mốc giờ trên tin:** `messages.platform_sent_at` là giờ tin được gửi trên nền
  tảng (driver đặt từ `InboundMessage::$sentAt`; tin tạo trong Yona bằng `created_at`,
  cột không bao giờ rỗng). **Thứ tự tin trong hội thoại, phân trang (`MessageFinder`),
  tin đầu/cuối và giờ hiển thị ở bong bóng đều theo cột này** nên khớp với app của
  kênh kể cả khi webhook đến trễ. `created_at` là giờ Yona nhận: số chưa đọc
  (`agent_last_seen_at`), `last_activity_at`, mốc chờ, báo cáo theo đó, nên tin trễ
  vẫn được đếm là mới. Lô lịch sử Zalo (`backfill`) ghi cả hai bằng giờ nền tảng vì đó
  không phải hoạt động mới. Giao diện đọc qua `messageSentAt()`
  (`resources/js/dashboard/conversation/messageTime.ts`).
- **Sự kiện lên tin đã có:** `MessageEventService::apply(Inbox, InboundEvent)` với
  `ReactionEvent` (emoji rỗng = gỡ; `isSelf` = tenant thả từ app → ô agent),
  `RecallEvent` (kèm bia mộ chờ tin tới sau), `EditEvent`, `ReceiptEvent` (theo
  danh sách id hoặc theo mốc thời gian cho một người, uỷ quyền
  `MessageReceiptService`; chỉ nâng tin đi, không hạ). Tra tin theo `source_id` rồi bí
  danh.
- **Kênh đã đi đường này:** Messenger và Instagram (`app/Services/Meta/MessagingPayload`
  bóc một phần tử Messenger Platform, dùng chung), Telegram, WhatsApp, Line, SMS,
  Twilio, TikTok, kho sticker Yona. **Zalo** mới chuyển phần sự kiện
  (`RelayEventParser::events()`) và đính kèm (`InboundAttachmentFactory`); writer tin
  đến của Zalo còn giữ riêng vì luật backfill (không đổi trạng thái hội thoại), chờ
  echo khớp bí danh và đồng bộ hồ sơ nhóm — nợ có tên, chuyển sau.
- **Năng lực là lời hứa:** kênh khai năng lực nào (`inbound_image/sticker/file/
  video/audio/location/contact_card/reply_to/forward`, `event_delivered/seen/
  reaction/recall`, `outbound_*`, `settings_*`) thì phải làm được
  đúng việc đó; repo không còn test tự động, nên kiểm bằng dùng thật trên giao
  diện khi thêm hoặc đổi kênh. **Thêm kênh = viết parser; thêm loại tin = thêm
  giá trị, không sửa kênh nào.**

### Tin nhắn có cấu trúc và hạ cấp theo kênh

Tin có cấu trúc là `content_type` + `content_attributes`, vẽ native từ payload.
Từ 19/10/2026 chỉ còn **một loại: thẻ chuyển khoản VietQR** (`bank_transfer`);
các loại thẻ sản phẩm, đặt mua, tra đơn, form, nút, trả lời nhanh, bài viết, mở
trang, chọn lịch và trang công khai `/m/{token}` đã gỡ (bảng `message_access_tokens`
còn nằm trong DB, không còn code dùng).

**Lõi (một nguồn cho mọi mặt tiền):**
- `app/Messaging/Structured/`: mỗi loại tin là một class `StructuredType`
  (`rules()`, `normalize()`, `plainText()`, `previewText()`, `choices()`),
  đăng ký ở `config/messaging.php` → `structured_types`.
  `StructuredTypeRegistry::prepare()` kiểm và chuẩn hoá lúc tạo tin (API trả 422
  kèm lý do); `read()` đọc lại payload đã lưu (`PayloadContext::$fromStorage`).
  Số tài khoản, mã VietQR của thẻ chuyển khoản dựng từ `PaymentAccount` lúc gửi và
  giữ nguyên bản chụp khi đọc lại.
- `resources/js/shared/messaging/`: message kit dùng chung widget và hộp thư. Mỗi
  loại một file trong `types/` + một dòng trong `index.ts`. Mặt tiền quyết side
  effect qua `MessageHost`.
- **Thêm một loại tin:** một class PHP + một dòng config, một file TS + một dòng
  `index.ts`. Không sửa lõi, không thêm nhánh `content_type` ở adapter hay giao diện.

**Hạ cấp theo kênh** (`app/Messaging/Delivery/DeliveryPlanner`, nơi duy nhất quyết
định; `SendOn*Service` chỉ hỏi planner rồi gửi): kênh có renderer gốc
(`config/messaging.php` → `delivery_renderers`, hiện rỗng) gửi `native`; còn lại
gửi chữ thuần (`text`), lựa chọn (nếu loại tin có) thành danh sách đánh số
(`text_numbered`). Log `messaging.delivery.degraded`.

### Album ảnh nhận về

Khoá trung tính `content_attributes.media_group` (`id`, `index`, `total`): kênh gửi một
album thành nhiều tin ảnh rời (Zalo cá nhân) thì driver đổ mã nhóm vào khoá này. Mỗi
ảnh vẫn là một tin; hộp thư gom các tin liền nhau cùng `id`, cùng người gửi thành một
lưới (`helpers/mediaGroup.ts`), thao tác và cảm xúc vẫn theo từng ảnh. Tin lưu trước
khi có khoá này không được gom.

### Thẻ xem trước liên kết (mọi kênh, hai chiều)

Khoá trung tính `content_attributes.link_preview` (`url`, `title`, `description`,
`image`, `source`), một bong bóng dùng chung `bubbles/LinkPreview.tsx`. Driver có sẵn
dữ liệu thẻ (Zalo, Messenger cá nhân) đổ vào khoá này; sau đó `LinkPreviewListener`
(nghe `message.created`) hẹn `BuildLinkPreviewJob` (hàng `low`) cho mọi tin chữ có
liên kết, kể cả tin gửi đi. `App\Services\LinkPreviews\LinkPreviewBuilder` lấp chỗ
trống bằng Open Graph của trang (qua `SafeHttp`, đọc tới `</head>`, đệm theo URL 24
giờ, hỏng thì 1 giờ), dữ liệu kênh luôn thắng, và lưu ảnh xem trước về đĩa `public`
(`link-previews/<sha1 nội dung>`) vì URL CDN của nền tảng có hạn dùng. Trang không có
ảnh lẫn `og:url` (tường đăng nhập) không thành thẻ. Bỏ qua kênh email, tin có đính kèm
và tin đã là thẻ riêng của kênh.

### Sticker và kho sticker Yona

Tin sticker là `content_type: sticker` với payload ở `content_attributes.sticker`;
nó **không** phải `StructuredType` (không đăng ký ở `config/messaging.php`), vì
ra kênh ngoài là sticker gốc của nền tảng hoặc một ảnh, không cần hạ cấp.

- **Một hình dạng cho mọi kênh:** `app/Messaging/Stickers/StickerMessage::apply()`
  là nơi duy nhất ghi ba trường của tin sticker (`content_type`, `content` rỗng,
  `content_attributes.sticker`) và đúng một đính kèm ảnh. Driver kênh chỉ bóc payload
  của mình thành `StickerContent` (id, pack_id, url, animated, emoji + `extra` riêng
  của kênh để danh mục gửi lại được) rồi gọi `apply`; ảnh trên CDN công khai đi
  bằng `external_url`, ảnh có token/hết hạn (Telegram, WhatsApp, Messenger) kênh tải
  về rồi đưa vào `apply`. Kho Yona (`StickerMessageBuilder`) cũng đi đường này.
  Kênh khai `inbound_sticker` bị `InboundStickerContract` ép đúng hình dạng; thêm
  kênh mới = viết `sticker(): ?StickerContent` trong driver, không sửa lõi.

- **Danh mục ghép:** `app/Services/Channels/Stickers/StickerLibrary.php` là lõi
  trung tính, ghép `YonaStickerCatalog` (`app/Services/Stickers/`, kho của chính
  Yona) với danh mục của nền tảng tra qua `ChannelActionRegistry` (ví dụ
  `app/Services/Zalo/ZaloStickerCatalog.php`), cùng contract `StickerCatalog`.
  Mã kho Yona mang tiền tố `yona:` và định tuyến theo tiền tố. Sticker nền tảng
  cần năng lực `outbound_sticker`; sticker Yona chỉ cần `outbound_image` vì ra
  ngoài là ảnh PNG tĩnh (`outboundCapabilityFor()`). Kênh khai
  `outbound_custom_sticker` (Zalo) nhận sticker Yona dạng sticker tự tạo của nền
  tảng qua URL công khai của disk `stickers` (bridge `custom-sticker.mjs`), nên hiện
  gọn như sticker gốc và ảnh động vẫn chạy.
- **Ai thấy gì:** một nguồn là `Sticker::visibleTo($account)`: sticker `ready`
  trong bộ đã xuất bản, của kho nền tảng (`account_id` null) và kho riêng của
  chính account.
- **Ai được quản lý kho nào:** một nguồn là `StickerLibraryAccess`
  (`app/Services/Stickers/`), dùng ở trang cài đặt và API dashboard.
  Kho riêng: mọi thành viên account (quản trị viên lẫn nhân viên). Kho nền tảng:
  chỉ người có quyền hệ thống. Quyền hệ thống
  = email user trong `YONA_SYSTEM_ADMIN_EMAILS`, đọc DUY NHẤT ở
  `App\Support\SystemAccess`. Trang Cài đặt → Kho sticker mở cho mọi thành
  viên; tab kho nền tảng chỉ hiện với người có quyền hệ thống, API kho nền tảng
  trả 403 cho người khác (`EnsureStickerLibraryAccess`).
  Kho nền tảng trong dashboard ở `/api/v1/platform_sticker_library/sticker_packs…`;
  console Super Admin giữ nguyên `/admin/api/sticker_packs…`. Hai mặt tiền
  này dùng chung action `ServesStickerLibrary` (chỉ khác `libraryOwner()`), kho
  riêng dùng `CustomStickerPacksController`. Không có MCP hay REST bằng token cho
  kho sticker (đã gỡ 28/09/2026).
- **Payload lưu đường dẫn, URL dựng lúc đọc:** tin chỉ giữ đường dẫn trên disk
  `stickers` (`config/filesystems.php`), không giữ URL; `MessageResource` gọi
  `StickerLibrary::forReader()` dựng `image_url` (WebP 64×64, có thể động), `url`
  (PNG tĩnh), `source: yona`. Tin cũ mang payload Lottie (`animation_path`,
  `poster_path`) vẫn đọc được: `image_url` = `url` = PNG tĩnh. Đổi tên miền hay chuyển disk sang R2 thì tin cũ vẫn đúng.
- **Tệp mượn:** đính kèm của tin sticker trỏ thẳng tệp trên disk `stickers`, không
  sao chép. `Attachment::ownsStoredFile()` trả false cho disk thuộc
  `config('yona.attachment_borrowed_disks')`, nên xoá, thu hồi hay chuyển tiếp tin
  không đụng tệp kho. Xoá tệp kho chỉ ở `StickerFileJanitor`, khi không còn sticker
  hay đính kèm nào trỏ tới hash đó.
- **Pipeline upload (sticker từ ảnh):** người dùng tải PNG, JPG, WebP, GIF hoặc
  WebP động kèm tham số chỉnh `edit` (cắt, xoá nền, dung sai, đũa thần, cọ; kiểm ở
  `StickerEdit`). `StickerUploadService` kiểm loại tệp thật, lưu ảnh gốc, tạo
  sticker `processing`; `RenderStickerJob` (hàng đợi riêng `stickers`, một
  process) gọi `StickerRenderer`. Bản cài đặt `NodeStickerRenderer` chạy
  `services/sticker-renderer` (sharp) trong tiến trình con có cắt thời gian và
  `prlimit --data` (`config/yona.php` → `stickers`): cắt, xoá nền không AI, trim,
  co về `image_size` (mặc định 64×64). Tệp theo hash ảnh gốc + `edit`
  (`StickerFileLayout`): `<2 ký tự>/<hash>/original.<đuôi>`, `sticker.webp`,
  `static.png`. Hỏng bước nào thì sticker `failed` kèm mã. `stickers:rerender`
  dựng lại từ ảnh gốc khi đổi cỡ.
- **Nhãn và từ khoá:** `StickerTags` (`app/Services/Stickers/`) là nguồn duy nhất
  của giới hạn và cách chuẩn hoá (chữ thường, bỏ rỗng/trùng, tối đa 20 từ × 40 ký
  tự). Sửa qua `StickerLibraryManager::updateSticker()`; route
  `PATCH …/sticker_packs/{packId}/stickers/{stickerId}` ở mọi mặt tiền quản lý
  kho; upload nhận thêm `keywords[]`.
- **Gợi ý khi gõ:** dashboard gọi `GET /api/v1/accounts/{account}/conversations/{id}/stickers/suggestions?q=`
  → `StickerLibrary::suggest()` → `YonaStickerCatalog::suggest()`: chỉ kho Yona (không
  hỏi bridge), cùng gate năng lực và `Sticker::visibleTo()` như bảng chọn, khớp nhãn
  hoặc một từ khoá bằng/bắt đầu bằng `q` qua hàm SQL `search_fold` (không dấu,
  không phân biệt hoa thường, không cần extension), khớp trọn đứng trước, tối đa
  8; `q` dưới 2 ký tự hay hộp thư không dùng được kho thì rỗng. Widget không gọi
  API: `stickers` trong `/widget/config` mang sẵn `keywords` để lọc tại chỗ.
- **Xoá nền không AI, một lõi:** `services/sticker-renderer/src/image/background-mask.mjs`
  (ESM thuần) loang màu 8 hướng từ mép ảnh theo khoảng cách màu Lab, áp đũa thần
  và cọ, khử màu nền ở viền để nền trong suốt tuyệt đối, không quầng. Trình chỉnh
  ở trình duyệt dùng đúng file này để xem trước; renderer dùng nó cho bản cuối và
  mọi khung ảnh động.
- **Hiển thị:** sticker Yona là `<img>` từ `image_url` (WebP động tự chạy), cạnh
  `display_size` (Inertia `stickerDisplaySize`, widget `sticker_display_size`).

## 4. Realtime

- Hộp thư cá nhân dùng chung khung realtime của hộp thư: tin kênh Yona đến hộp
  thư người nhận cũng phát như tin đến của mọi kênh.
- Laravel Reverb + Echo. Sự kiện đẩy qua `app/Events/RealtimeBroadcast.php`
  (`ShouldBroadcastNow`, kênh private).
- Mỗi người dùng nghe hai kênh: `account_{id}` (chung account) và kênh mang
  chính `pubsub_token` của mình. Khách widget nghe `pubsub_token` của
  `contact_inboxes`. Pattern `{pubsubToken}` phải đăng ký **cuối cùng** trong
  `routes/channels.php`.
- Trạng thái trực tuyến theo nhịp (`OnlineStatusTracker`), cửa sổ cấu hình ở
  `config/yona.php` (`presence_duration`, `contact_presence_duration`).

## 5. Hàng đợi và lịch

- Redis + Horizon. Thứ tự tier là **một nguồn**: `config/queue_tiers.php`
  (critical > high > medium > default > mailers > low > scheduled_jobs >
  purgable). Horizon, `Makefile` và `deploy.sh` cùng đọc file này.
- Việc định kỳ chạy bằng Laravel scheduler (`routes/console.php`).

## 6. Sự kiện nghiệp vụ

- Tên sự kiện là enum `app/Events/EventType.php` (`message.created`,
  `conversation.status_changed`…). Chuỗi đó vừa là tên client Echo nhận
  (`broadcastAs()`), vừa là tên sự kiện webhook gửi ra ngoài ⇒ là **contract
  công khai**, không đổi tên.
- Listener ở `app/Listeners/*` (realtime, webhook, automation, thông báo, báo
  cáo, CSAT…).

## 7. Dữ liệu

- `display_id` của hội thoại (và chiến dịch) tăng riêng theo từng account bằng
  trigger PostgreSQL + sequence per-account (`conv_dpid_seq_<account_id>`), tạo
  lúc thêm account.
- Cờ tính năng: cột jsonb `accounts.feature_flags`; danh mục cờ ở
  `config/features.php`.
- Tệp: bảng `attachments` + Laravel filesystem. URL tệp dạng
  `/attachments/{id}/{chữ ký}/{tên tệp gốc}` (giao diện đọc tên hiển thị từ đoạn
  cuối URL — xem `deployment.md` mục 7 về nginx), chuyển hướng 302 sang URL của disk.
  Tệp mới ghi vào disk `config('yona.attachments.disk')` (`public` hoặc kho ngoài
  `objects`), đặt theo nội dung `attachments/{hash[0:2]}/{sha256}.{đuôi}`: cùng nội
  dung là một tệp, chuyển tiếp/macro mượn chung đường dẫn. Xoá bản ghi không xoá tệp
  ngay: `ReleaseStoredFileJob` chạy trễ 10 phút, chỉ xoá khi không còn bản ghi nào
  cùng `disk + path`.
- `messages.content_attributes` đi qua cast `MessageContentAttributes`: thân thư trùng
  (`reply` = `full`, `quoted` = `reply`) lưu một lần kèm `same_as`, đọc ra đủ 3 khoá.
  `processed_message_content` bằng `content` thì lưu NULL, accessor đọc ra `content`.
- Tìm kiếm: `pg_trgm` + hàm SQL `search_fold` (bỏ dấu, không phân biệt hoa
  thường), không dùng máy tìm kiếm ngoài. Xếp hạng theo độ khớp ở
  `app/Support/SearchTerm.php`.
- Mọi cột thời gian là `timestamp(6)` (migration khai `timestamps(6)` /
  `timestamp('x', 6)`, cấm `timestamps()` trần). Ghi micro-giây qua
  `App\Database\PostgresConnection`, đăng ký một lần bằng
  `Connection::resolverFor('pgsql')` trong `AppServiceProvider` — nhiều tin
  cùng giây vẫn giữ đúng thứ tự.
- Không bao giờ `migrate:fresh/refresh/wipe`; migration chỉ cộng thêm.

## 8. i18n một nguồn

- Mọi chuỗi giao diện sống trong `lang/{locale}/<namespace>.php`. Placeholder
  dạng `{name}`; `App\Translation\Translator` dạy `__()` hiểu `{name}` bên cạnh
  `:name` (`:name` không phân định biên, vd `{size}MB`).
- Frontend không giữ JSON riêng: `php artisan i18n:generate` sinh
  `resources/js/i18n/generated/{locale}.ts` (commit kèm; `--check` chạy trong
  gate) cho helper `t()`. Thêm ngôn ngữ = thêm `lang/<locale>/`.
- Quy ước: tên sản phẩm trong chuỗi viết bằng placeholder tên cài đặt
  `{installationName}`, điền lúc chạy từ cấu hình cài đặt — không viết cứng tên
  sản phẩm vào bản dịch.

## 9. Contract công khai: SDK nhúng và webhook

> SDK widget và webhook đã ẩn khỏi menu của hộp thư cá nhân nhưng code còn chạy.
> Nếu sau này gỡ, contract ngoài phải được xử lý có chủ đích (tắt hẳn hoặc trả
> lỗi rõ ràng), không xoá lặng lẽ.

Website khách đã dán mã nhúng và hệ thống khách đã nhận webhook: mọi tên đã phát
ra ngoài là **contract**. Đổi tên thì tên mới là chính, tên đời trước giữ làm
**alias vô thời hạn** — không "dọn" alias khi chưa có số liệu cho thấy không ai
dùng.

| Tên chính | Cách giữ tên đời trước |
|---|---|
| `window.yonaSDK.run({ websiteToken, baseUrl })` | cùng một object, gán lúc nạp script |
| `window.yonaSettings` | đọc cả tên đời trước, tên mới đè |
| `window.$yona` | cùng một object, gán trong `run()` |
| sự kiện `yona:ready`, `yona:error`, `yona:opened`, `yona:closed`, `yona:on-message`, `yona:on-start-conversation`, `yona:postback` | SDK bắn cả hai tên, cùng `detail`, tên mới trước |
| postMessage `yona-widget:<json>` | hai phía nhận cả tiền tố đời trước; SDK mới gửi `sdk_protocol=2` trên URL iframe để iframe biết nói tiền tố nào (SDK cũ đang mở trên tab khách vẫn chạy) |
| id iframe `yona_live_chat_widget` | không alias được id |
| app nhúng dashboard gửi `yona-dashboard-app:fetch-info` | `DashboardApp/frameProtocol.ts` nhận cả tên đời trước |
| header webhook `X-Yona-Delivery`, `X-Yona-Timestamp`, `X-Yona-Signature` (`sha256=` HMAC của `"{timestamp}.{body}"`) | gửi song song bộ header tiền tố đời trước, cùng giá trị |

- Tên đời trước phía frontend gom **một chỗ**: `resources/js/shared/legacyContracts.ts`;
  phía máy chủ: hằng tiền tố header trong `app/Services/Webhooks/Trigger.php`.
- Lớp CSS `woot-*`, `#cw-widget-holder`, cookie `cw_*` cũng là contract với
  website khách — giữ nguyên.

## 10. Ký + mã hoá request nhắn tin và giới hạn nhịp

> Kênh Yona dùng chung route gửi tin của hộp thư nên đi qua cùng lớp ký + mã hoá
> và giới hạn nhịp dưới đây; route mở hội thoại Yona mới
> (`POST /api/v1/accounts/{account}/yona/conversations`) chỉ có `throttle:60,1`.

Mục tiêu là **chống lạm dụng API** (dựng request bằng tay, dán lại cURL, replay,
script gọi hàng loạt), **không** phải E2EE: máy chủ vẫn đọc nội dung, khoá nằm
trong JS nên chỉ làm khó; lớp chặn thật là giới hạn nhịp.

- **Phạm vi ký + mã hoá** (route gắn `VerifySignedRequest:<bề mặt>` trong
  `routes/web_api.php` và `routes/api.php`): dashboard — tải/gửi/xoá tin, gửi lại,
  cảm xúc, chuyển tiếp + danh sách đích, đánh dấu chuyển khoản, dịch, tìm tin trong
  hội thoại; widget — tải/gửi/sửa/thu hồi tin, tạo hội thoại, cảm xúc, link trang
  công khai. Request Application API (header `api_access_token`) trên cùng route
  được miễn ký, chỉ bị giới hạn nhịp. Platform API: chỉ giới hạn nhịp.
- **Một middleware** `app/Http/Middleware/VerifySignedRequest.php` giải mã + kiểm
  chữ ký + nonce rồi chạy lại TrimStrings/ConvertEmptyStringsToNull; lõi nhắn tin
  nhận request thường. Hợp đồng ở `app/Http/RequestSigning/SignedRequestProtocol.php`
  và bản TS `resources/js/shared/requestSigning/protocol.ts`, khớp nhau bằng
  `resources/js/shared/requestSigning/vectors.json` dùng chung.
- **Khoá phiên**: `POST /api/v1/request_signing_key` (dashboard) và
  `POST /api/v1/widget/request_signing_key` (widget) cấp khoá AES + HMAC ngẫu
  nhiên, lưu cache có hạn (`SigningKeyStore`), gắn với người gọi (user/bot, hoặc
  inbox + source_id trong JWT khách). Đăng nhập/đăng xuất thu hồi mọi khoá cũ của
  user. Phản hồi kèm giờ máy chủ và danh sách route phải ký lấy từ bảng route —
  client không giữ danh sách riêng.
- **Chữ ký**: HMAC-SHA256 trên `v1\nMETHOD\nURI(kèm query)\ntimestamp\nnonce\nsha256(thân)`,
  header `X-Sig-Key-Id`, `X-Sig-Timestamp`, `X-Sig-Nonce`, `X-Sig`. Lệch giờ quá
  `max_clock_skew_seconds`, khoá lạ/hết hạn → 428 (client xin khoá mới và gửi lại
  một lần); sai chữ ký, thân sửa, thân chưa mã hoá → 400; nonce dùng lại → 409.
- **Mã hoá**: thân JSON thành `{"_encrypted": base64(iv‖ciphertext‖tag)}` (AES-256-GCM).
  Multipart: trường chữ gom thành một trường `_encrypted`, `_method` để trơn (router
  đọc trước middleware), **tệp không mã hoá**, chỉ băm SHA-256 vào chữ ký.
  **Phản hồi không mã hoá**: tin mới vẫn đến trình duyệt qua Reverb dạng trơn, mã
  hoá phản hồi không che thêm được gì. Sự kiện Reverb chưa ký/mã hoá (đợt sau; lưu ý
  giới hạn 10 KB/sự kiện).
- **Client**: mỗi bề mặt một điểm — `RequestSigner` trong
  `resources/js/dashboard/helper/apiClient.ts` và `resources/js/widget/api/client.ts`
  (đường tải tệp XHR dùng chung signer). Chưa có khoá thì không chặn request: xin
  khoá ở nền, route cần ký nhận 428 rồi tự gửi lại; widget xin khoá sẵn ngay khi
  có phiên khách.
- **Giới hạn nhịp** (`app/Http/RateLimiting/MessagingRateLimiters.php`): đọc/ghi
  theo user/bot + account (dashboard, Application API), theo khách + trần chung
  mỗi hộp thư (widget), theo token (Platform API); **không theo IP**. Vượt → 429 +
  log `request_throttled`. Throttle bị framework xếp chạy trước middleware không
  nằm trong danh sách ưu tiên, nên khoá của widget/Platform API đọc thẳng từ token.
- **Cấu hình một chỗ**: `config/request_protection.php`. `REQUEST_SIGNING_ENABLED=false`
  là rollback tức thì không cần deploy mã (chạy `php artisan config:cache` lại).

## 11. Kênh Yona: nhắn tin giữa người dùng trong hộp thư cá nhân

Người dùng Yona nhắn cho nhau qua một **kênh** của hộp thư, không qua lõi chat
riêng (lõi `Chat*`/`/chats` cũ đã gỡ). Mọi thứ ở mục 3 áp dụng nguyên vẹn: kênh
Yona khai năng lực, có service gửi, có hành động ra ngoài, và tin đến đi qua
đường vào chung.

### Hộp thư cá nhân

- **Mỗi người dùng một account**, người đó làm quản trị
  (`App\Services\Users\PersonalAccounts`: `ownedBy()`, `ensureFor()` tạo account
  qua `AccountBuilder` nếu chưa có). Không đổi tên bảng: account chính là hộp thư
  cá nhân.
- **Mỗi account đúng một hộp thư kênh Yona**
  (`App\Services\Yona\YonaInboxes::ensureFor()` / `ensureForAccount()`), tạo kèm
  bản ghi `channel_yona`. `ownerOf(Inbox)` trả người dùng quản trị của account,
  tức chủ hộp thư.
- **Đăng ký:** `App\Services\Users\PersonalSignUpService` (form và Google cùng một
  lối) tạo user rồi gọi `YonaInboxes::ensureFor()`. Người dùng cũ chưa có account
  được tạo khi mở `/app` (`App\Http\Controllers\App\DashboardController::index`).
- **Quyền vào:** `App\Http\Middleware\SetCurrentAccount` chỉ nhận account mà
  người dùng làm quản trị (`AccountUser::ROLE_ADMINISTRATOR`); dòng thành viên cũ
  ở account người khác vẫn trong DB nhưng trả 404. `userAccounts` chia sẻ cho
  giao diện cũng chỉ gồm các account đó.
- **`@username` bắt buộc:** middleware `EnsureUsername` gắn trên `/app`, `/chat`
  và nhóm `/app/accounts/{account}`; chưa có username thì về `/chat/welcome`. Tìm
  người theo username: `App\Services\Users\UserDirectory`
  (`GET /api/v1/users/search`); chuẩn hoá username: `App\Services\Users\Username`.

### Driver kênh

- **Model** `App\Models\Channel\Yona` (bảng `channel_yona`, `channel_type` của
  hộp thư là `Channel::Yona`). Khai `DeclaresCapabilities` (chữ, ảnh, video, âm
  thanh, file, sticker, trả lời trích dẫn, cảm xúc, thu hồi, chuyển tiếp đến, mở
  hội thoại chiều đi; định dạng Markdown), `DeclaresPlatform`, `AddressesContacts`.
  `connection()` khai `available(false)`: kênh có sẵn cho mọi hộp thư, không mở
  từ màn "Thêm kênh".
- **Định danh:** liên hệ của kênh là một người dùng Yona khác, `source_id` =
  `yona:{user_id}` (`Yona::contactSourceIdFor()`, `userIdFromSourceId()`). Tin
  được chuyển mang `source_id` = `yona-msg:{id}` ở **cả hai** hộp thư, nên trả lời,
  cảm xúc, thu hồi tra được tin tương ứng bên kia.
- **Gửi:** `SendReplyJob::CHANNEL_SERVICES['Channel::Yona']` →
  `App\Services\Yona\SendOnYonaService` (kế thừa `BaseSendOnChannelService`) →
  `YonaRelay::deliver()`.
- **Hành động ra ngoài:** `ChannelActionRegistry` đăng ký
  `App\Services\Yona\YonaOutboundActions` (cảm xúc, thu hồi; đang gõ chưa chuyển).

### Chuyển tin giữa hai hộp thư: `App\Services\Yona\YonaRelay`

- `deliver(Message)`: tìm hộp thư Yona của người nhận (`counterpartInbox()` đọc
  `user_id` từ `source_id` của liên hệ), dựng `InboundMessage` (chữ, sticker, đính
  kèm dạng URL ngoài, trả lời trích dẫn theo `source_id` tin gốc) rồi ghi qua
  `InboundMessageWriter::write()`, tức đường vào chung của mọi kênh (mục 3, "Tin
  đến và sự kiện"). Liên hệ người gửi ở bên kia dựng qua `contactFor()` trước khi
  ghi tin. Sau đó gán `source_id` cho tin gốc.
- `react()` / `recall()`: phát `ReactionEvent` / `RecallEvent` vào hộp thư bên kia
  qua `MessageEventService::apply()`.
- `openWith(Account, User)`: mở (hoặc lấy lại) hội thoại với một người dùng trong
  hộp thư Yona của mình, qua `ContactInboxWithContactBuilder` +
  `IncomingConversationResolver::resolve()`.

### Hồ sơ liên hệ: `App\Services\Yona\YonaContactProfiles`

- Liên hệ kênh Yona là hình chiếu hồ sơ người dùng (`senderOf()`): tên
  (`availableName()`) và `@username` chép vào `contacts.name` / `identifier` vì tìm
  kiếm và sắp xếp đọc thẳng bảng này; ảnh **không** sao chép, liên hệ giữ một đính
  kèm chỉ có `external_url` trỏ tới ảnh hồ sơ (`Avatarable::linkAvatar()`).
- Người dùng đổi tên, `@username` (`User::updated`) hoặc ảnh (model event
  `avatarChanged` của `Avatarable`) → `App\Jobs\Yona\SyncContactProfilesJob` (một
  job chờ cho mỗi người) → `syncFor()` cập nhật theo lô: số câu truy vấn không phụ
  thuộc số hộp thư đang có người đó. Ghi lô không phát `contact.updated`; tìm kiếm
  riêng nhận thay đổi qua `SearchOutbox::recordUpserts()`. `@username` trùng với một
  liên hệ khác trong cùng account thì giữ nguyên ở account đó.
- `php artisan yona:sync-contact-profiles`: đưa liên hệ tạo trước khi có đồng bộ về
  hồ sơ hiện tại (đổi bản sao ảnh cũ thành link). Chạy lại không đổi gì thêm.

### Route

| Route | Ghi chú |
|---|---|
| `POST /api/v1/accounts/{account}/yona/conversations` (`user_id`) | `App\Http\Controllers\WebApi\YonaConversationsController`: mở hội thoại với người dùng đó, trả `display_id`; từ chối nhắn cho chính mình (throttle 60/phút) |
| `GET /api/v1/users/search?q=` · `GET /api/v1/usernames/availability?username=` | Tìm người, kiểm username còn trống (throttle 60/phút) |
| `GET/POST /chat/welcome` · `GET /chat/profile` | Chọn username · hồ sơ (`resources/js/chat/Profile.tsx`) |
| `GET /chat` | Chuyển về `/app` |

Còn lại (danh sách hội thoại, gửi tin, cảm xúc, thu hồi, đính kèm) dùng route
hộp thư sẵn có. Giao diện mở hội thoại mới:
`resources/js/dashboard/conversation/people/NewYonaChatDialog.tsx`.

### Đã đọc đồng bộ giữa Yona và nền tảng (Zalo, Messenger cá nhân)

- **Yona → nền tảng:** mở hội thoại có tin đến chưa đọc thì `RelayReadReceiptJob` gọi driver của kênh:
  `App\Services\Zalo\ZaloReadReceipts` (bridge `POST /personal-messages/seen`, `sendSeenEvent` của zca-js, dùng
  ảnh chụp `content_attributes.zca_message` của vài tin đến mới nhất) và `App\Services\MessengerPersonal\ReadReceipts`
  (sidecar `POST /messages/read`). Hai kênh khai `outbound_read_receipt`; `readersOf` rỗng.
- **Nền tảng → Yona:** chủ tài khoản đọc ở ứng dụng nền tảng thì `App\Services\Conversations\OwnerRead` đưa
  `agent_last_seen_at` tới điểm đó (mốc chỉ tiến, không lùi) và dọn thông báo của hội thoại. Zalo: biên nhận `seen_messages` có
  `isSelf` thành `OwnerReadEvent` (trước đây bị bỏ). Messenger: sidecar phát webhook `owner_read` (mốc đọc của vận chuyển thường,
  hoặc id tin của `ReadSelf` ở vận chuyển mã hoá đầu cuối).
- **Tin tự gửi từ ứng dụng nền tảng** (`content_attributes.external_echo`): không tạo thông báo, thư hay âm báo cho chính chủ,
  và tính là đã đọc tới tin đó (`NotificationListener::messageCreated`). Ghi mốc đã xem đi qua một chỗ duy nhất:
  `ConversationSeenMark`.

### Đã xem giữa người dùng Yona

- Kênh khai `outbound_read_receipt` + `event_seen`; driver `App\Services\Yona\YonaReadReceipts`
  (contract `ChannelReadReceipts`, sổ `ChannelActionRegistry::readReceiptsFor`). Không lưu gì
  thêm: mốc đọc của mỗi người là `agent_last_seen_at` trên dòng hội thoại của chính họ.
- `update_last_seen` có tin đến chưa đọc thì đẩy `RelayReadReceiptJob`: 1-1 nâng tin đi của
  người kia lên `read` (`MessageReceiptService::applyUpTo`) và phát `conversation.read_by`;
  nhóm phát `conversation.read_by` tới dòng của từng thành viên còn lại (nhóm trên 50 người
  chỉ thấy khi mở hội thoại). Hội thoại người lạ còn chờ chấp nhận không báo đã xem.
- `GET conversations/{id}/readers` trả người đọc và mốc của họ; khung chat đặt ảnh nhỏ dưới
  tin cuối mỗi người đã đọc (`components-next/message/helpers/readMarkers.ts`).

### Nhóm giữa người dùng Yona (luồng dùng chung)

- **Lưu:** mỗi nhóm có một account ẩn (`yona_groups.account_id`, không ai làm quản
  trị nên `SetCurrentAccount` không mở được) với hộp thư Yona và **một hội thoại gốc**
  (`yona_groups.conversation_id`) giữ mọi tin của nhóm. Mỗi thành viên có một dòng
  hội thoại trong hộp thư Yona của mình (`yona_group_members.conversation_id`,
  `conversations.thread_conversation_id` trỏ về gốc). Liên hệ đại diện nhóm có
  `source_id` = `yona-group:{id}` ở mọi account; `Yona::userIdFromSourceId` chỉ nhận
  tiền tố `yona:` nên không nhầm nhóm thành người.
- **Luật đọc ở một chỗ:** `App\Models\Concerns\SharesThread` (trait của
  `Conversation`). `visibleMessages()` = tin của dòng mình (ghi chú riêng, hoạt động)
  UNION ALL tin của hội thoại gốc tới `left_at`; `messagesNewestFirst`,
  `unreadMessages`, `lastNonActivityMessage`, `MessageFinder` đều đi qua đây.
  `presentMessage()` → `Message::seenFrom()` dựng bản trình bày mang hội thoại,
  account, hộp thư của dòng người xem, và tin người khác gửi thành `incoming`. Bản
  trình bày không lưu được (`presentedIn`).
- **Chưa đọc:** `Conversation::unreadMessagesCountSql()` là SQL duy nhất; với dòng nhóm
  đếm tin gửi đi của người khác trong hội thoại gốc sau `agent_last_seen_at` của dòng
  đó. `preloadUnreadIncomingMessagesCounts` dùng lại chính SQL này.
- **Ghi:** `MessageBuilder` gọi `messageTargetFor()`: tin riêng tư ở lại dòng mình, tin
  gửi đi vào hội thoại gốc; người đã rời bị từ chối. Tin mới đẩy `last_activity_at`
  của gốc và mọi dòng thành viên trong một câu UPDATE (`Message::setConversationActivity`).
- **Realtime:** `ActionCableListener` phát như thường cho hội thoại gốc rồi đẩy
  `SharedThreadBroadcastJob` (queue `critical`): mỗi thành viên còn trong nhóm nhận
  `message.created/updated` với payload theo dòng của họ. Tin mới (không phải hoạt động)
  của người khác mở lại dòng đã đóng/tạm ẩn của thành viên qua
  `Conversation::reopenForNewMessage()` (cùng luật tin đến 1-1), phát
  `conversation.status_changed`; dòng của người gửi giữ nguyên.
- **Tìm kiếm:** scope `Conversation::threadViewsOf()` (trong `SharesThread`) cho dòng nhóm
  của account người tìm; mỗi dòng thành một `App\Search\ThreadWindow` (hội thoại gốc +
  mốc `left_at`) gửi xuống engine qua `SearchQuery::$threadWindows`. Engine chỉ cộng
  thêm `conversation_id = gốc [AND created_at <= left_at]` vào phạm vi account/hộp thư
  (pgsql: `ThreadWindow::orWhereVisible`, Meilisearch: filter OR, không đổi chỉ mục).
  `SearchService` map kết quả về dòng của người tìm (`presentMessage`), ô tìm danh sách
  gộp ghi chú riêng và tin chung về một dòng.
- **Account ẩn ở Super Admin:** `Account::scopePersonal()` / `Account::wherePersonal()`
  loại account có trong `yona_groups.account_id` khỏi mọi chỉ số, danh sách account,
  tìm kiếm admin. Mở account ẩn theo id (`/admin/accounts/{id}`) vẫn được để điều tra.
- **Nghiệp vụ:** `App\Services\Groups\GroupService` (tạo, thêm, rời, đưa ra, vai trò,
  đổi tên, link mời) + `GroupPermissions` (thành viên, quản trị, ai thu hồi được tin
  chung). Lỗi trả `GroupActionRejected` → `{error, code}`. Mỗi thay đổi thành viên để
  lại tin hoạt động trong hội thoại gốc, rồi (sau commit) báo `conversation.updated` tới
  dòng nhóm của mọi thành viên để tên, số thành viên, vai trò đổi ngay; đổi tên đi qua
  model `Contact` nên mọi hộp thư nhận `contact.updated`. Trần `YonaGroup::MAX_MEMBERS` = 500. Link mời
  dùng chung trait `InviteToken` với `AccountInviteLink`.
- **Danh bạ nhóm:** `YonaGroupMembers` đăng ký ở `ChannelActionRegistry::GROUP_MEMBER_DRIVERS`.

| Route | Ghi chú |
|---|---|
| `POST /api/v1/accounts/{account}/yona/groups` (`name`, `user_ids[]`) | Tạo nhóm; trả nhóm theo góc nhìn người tạo, `conversation_id` là dòng của họ |
| `GET/PATCH /api/v1/accounts/{account}/yona/groups/{id}` | Xem kèm thành viên · đổi tên (quản trị) |
| `POST /…/yona/groups/{id}/members` · `PATCH/DELETE /…/members/{userId}` | Thêm bạn bè · đổi vai trò · đưa ra (xoá chính mình = rời) |
| `GET/POST /…/yona/groups/{id}/invite_links` · `DELETE /…/invite_links/{linkId}` | Link mời (quản trị); token chỉ trả lúc tạo; tạo link mới thu hồi mọi link cũ (mỗi nhóm một link đang dùng) |
| `GET /api/v1/group_invites/{token}` · `POST /api/v1/group_invites/{token}/accept` | Xem trước · tham gia bằng link |
| `GET /g/{token}` · `POST /g/{token}` | Trang mở link mời (`Chat\GroupInvitesController`, trang `v3/views/groups/invite/Index`): ai cũng xem được; khách được giữ `url.intended` để đăng nhập/đăng ký xong quay lại; tham gia xong tải lại trọn trang vào hội thoại nhóm |
| `GET /api/v1/users/search?scope=friends` | Tìm trong bạn bè, ô tìm trống trả luôn danh sách bạn bè (chọn người thêm vào nhóm) |

**Giao diện:** payload hội thoại có `group` (`YonaGroupResource::summaryFor`: id, tên,
`avatar_url`, `avatar_members` tối đa 3 người, số thành viên, `my_role`, null khi
đã rời; danh sách nạp sẵn `threadMembership.group.avatarMembers` + `.avatar` theo lô). Ảnh nhóm:
NULL = ghép ảnh thành viên (`Avatar` chế độ `stack` → `shared/avatar/AvatarStack`); quản trị tải ảnh từ
máy qua `POST /…/yona/groups/{id}/avatar` (`GroupService::uploadAvatar`) hoặc quay về ảnh ghép qua `PATCH
/…/yona/groups/{id}` với `reset_avatar` (`GroupService::resetAvatar`), cả hai trong `AvatarPickerDialog`, nơi còn nguồn thứ ba là tự tạo hình/chữ (`shared/avatar/AvatarLookEditor`, dựng thành PNG bằng `avatarLookBlob` rồi đi đường tải ảnh). Ảnh tải lên lưu như
avatar người dùng: `YonaGroup` dùng `Avatarable` (bảng `attachments`, morph `YonaGroup`, disk
`public`), trình duyệt cắt vuông giữa và thu về 512px (`shared/avatar/squareAvatarImage`) trước
khi gửi; có ảnh thì ảnh thắng ảnh ghép, quay về ảnh ghép thì gỡ ảnh. Cột `avatar_seed` và `avatar_traits` của `yona_groups` không còn được đọc hay ghi (hình khối tự chỉnh đã bỏ), chờ một lần deploy riêng để xoá cột. Mỗi lần đổi đều ghi tin
hoạt động và làm mới dòng nhóm của mọi thành viên. Cột `yona_groups.avatar_path` bỏ trống. Một
chỗ quyết định: `conversationAvatar` (trả `src`, `seed`, `stack`). Tin nhóm của người khác mang
`content_attributes.sender` (`external_id`, `name`, `avatar`, `avatar_seed`) như tin nhóm
mọi kênh, nên bong bóng, trích dẫn, cảm xúc, dòng xem trước dùng chung đường hiển thị
nhóm sẵn có. Tạo nhóm và thêm bạn dùng `shared/people/PickPeopleDialog` (bọc
`PeoplePicker`, chế độ `friendsOnly`); panel phải của dòng nhóm là
`conversationbox/group/GroupInfo` thay cho khối hồ sơ người. Dòng nhóm đã rời:
`canReply()` false, chỉ còn ghi chú riêng.

### Chưa có

- **Mô tả nhóm, giải tán nhóm:** chưa có. Ảnh tải lên chỉ cắt vuông giữa tự động, chưa có khung cắt kéo tay.
- **Quay về link mời sau khi đăng ký mới:** `url.intended` giữ qua đăng nhập và màn chọn
  `@username`, nhưng đăng ký bằng email phải xác minh email trước nên có thể mất mốc này.
- **Tìm theo tên người gửi trong nhóm Yona:** tìm theo người gửi thật
  (`GROUP_SENDER_NAME_SQL`) chỉ áp cho nhóm của kênh ngoài; tin nhóm Yona tìm theo nội
  dung và tệp. Đếm tin vào/ra ở chỉ số Super Admin vẫn tính tin chung của nhóm (một bản).
- **Gọi 1-1 có đổ chuông, meeting:** chưa có (mục 12 đã chừa chỗ). Phòng thoại nhóm đã có.
- **Tin chờ và chặn cho người lạ** trên kênh Yona: chưa có; ai biết username đều
  mở được hội thoại.
- **Sửa tin** trên kênh Yona: kênh không khai năng lực sửa.

## 12. Cuộc gọi: lõi trung tính, module dùng lõi, nhà cung cấp media là driver

Ba tầng, mỗi tầng chỉ biết tầng ngay dưới:

1. **Module dùng lõi** (theo chức năng): phòng thoại nhóm và cuộc gọi nhóm có đổ chuông ở
   `App\Services\Groups\Calls` (`GroupRooms` + `GroupRoomPolicy`, `GroupCalls` +
   `GroupCallPolicy`), gọi 1-1 ở `App\Services\Yona\Calls` (`DirectCalls` +
   `DirectCallPolicy`); meeting sẽ là module anh em. Module tự
   tạo dòng `calls` của mình và khai luật của loại đó.
2. **Lõi `App\Services\Calls`**: không biết nhóm, 1-1, meeting hay nhà cung cấp nào.
   `CallService` (cấp phép, mở phòng, cấp vé, điều hành), `CallPresenceRecorder` (ghi vào/ra
   từ sự kiện phòng), sổ loại cuộc gọi `Kinds\CallKinds`.
3. **Driver media** `App\Services\Calls\Media\LiveKit` sau các contract `Media\*`.

```
GroupRooms (module nhóm) ─► CallService ─► CallKinds ─► CallPolicy / CallTrail của module
                                │                        (config/calls.php `kinds`)
                                └─► MediaRooms · MediaTickets · MediaModeration ◄─ LiveKitDriver
POST /webhooks/media/{provider} ─► MediaDrivers ─► MediaWebhooks ─► RoomEvent ─► CallPresenceRecorder
                                                                                 └─► CallTrail
```

- **Loại cuộc gọi = một dòng sổ:** `config/calls.php` `kinds` map `calls.kind` →
  `policy` (`Kinds\CallPolicy`: trần người, `admit`, ai điều hành), `trail`
  (`Kinds\CallTrail`, tuỳ chọn: phòng bắt đầu/kết thúc thì để lại tin hệ thống hay lịch
  sử) và `presence` (`Kinds\CallPresenceObserver`, tuỳ chọn: người vào/ra, bật/tắt chia sẻ
  màn hình thì module tự đẩy cập nhật). Lõi không có `if` theo loại. Thêm loại = một module
  + một mục sổ.
- **Phòng nhóm (module `App\Services\Groups\Calls`):** nhóm có nhiều phòng thoại đặt tên
  (`yona_group_voice_rooms`, `GroupVoiceRooms`: quản trị tạo/đổi tên/xoá, nhóm chưa có phòng được
  tạo phòng mặc định lúc đọc); phòng trỏ tới cuộc gọi đang mở của nó (`open_call_id`, khoá dòng
  phòng lúc mở), bảng `calls` và lõi không biết phòng. `GroupRoomPolicy` (≤25 mỗi phòng, quản trị
  nhóm điều hành), `GroupRoomTrail` (tin "X đã mở phòng thoại" khi người đầu tiên vào; phòng đóng thì
  chính tin đó được ghi đè thành "Phòng thoại đã kết thúc · thời lượng · số người", giữ
  mốc thời gian nên thẻ đứng đúng chỗ cuộc gọi diễn ra; phòng không ai vào thì
  không ghi; tin nhóm lưu một bản cho mọi thành viên nên `content_attributes.call` mang dữ
  liệu có cấu trúc (người mở phòng, thời lượng, số người, tối đa 5 người tham gia) và giao diện
  dịch theo người đọc, `content` chỉ là bản ngôn ngữ mặc định cho tìm kiếm; đi qua
  `GroupService::postCallNotice` (một cuộc gọi một tin, phát `message.updated`), người mở phòng là người gửi để mỗi thành viên thấy tin nằm theo người khởi tạo), `GroupRoomPresence` → job
  `BroadcastGroupVoiceRoomJob` (duy nhất theo nhóm tới khi chạy, trễ 2 giây để gom; đẩy
  `voice_room.updated` tới từng thành viên với `account_id`/`conversation_id` của dòng họ).
  `GroupRoomSummaries` dựng ảnh chụp `voice_room` (người đang ngồi, ai chia sẻ màn hình, mở
  từ lúc nào) kèm `as_of`, cache theo nhóm (dòng nhóm của mọi thành viên dùng chung một lần
  tính) và xoá khi trong phòng có thay đổi; gắn vào `group` trong payload hội thoại
  (`voice_room`, `voice_room_as_of`) và vào sự kiện `voice_room.updated` (mỗi thành viên một
  `ActionCableBroadcastJob`).
- **Gọi 1-1 (module `App\Services\Yona\Calls`, kind `direct`):** `DirectCalls` bắt đầu
  từ hội thoại 1-1 trên Yona (người kia tìm qua `YonaRelay::counterpartOf`, chỉ bạn bè,
  không ai đang bận; `pair_key` chặn hai cuộc sống giữa một cặp), người gọi vào phòng ngay
  lúc đổ chuông; nghe máy (`accept`), một nút cúp (`hangUp`: huỷ/từ chối/kết thúc theo vai
  và trạng thái), `ExpireDirectCallJob` hết giờ đổ chuông (`config('calls.ring_seconds')`,
  45 giây, chung mọi loại có chuông) thành `missed`. Người nhận chỉ bận khi đang trong một cuộc
  1-1; đang ở phòng thoại hay cuộc gọi nhóm thì vẫn đổ chuông. Đổi trạng thái thì đóng
  phòng và `DirectCallSignals` đẩy `direct_call.updated` tới mọi tab của hai người (mỗi bên
  một góc nhìn: vai, người kia, hội thoại trong hộp thư mình) và Web Push lúc đổ chuông
  (`PushIncomingDirectCallJob`). Không ghi `ended_at` ở module: sự kiện đóng phòng ghi, rồi
  `DirectCallTrail` để lại mỗi bên một tin nhật ký cuộc gọi như tin nhắn thường (người gọi tin
  đi, người nhận tin đến, chung `source_id` `yona-call:{id}` nên không gửi ra kênh, không ghi
  trùng); `content_attributes.call` theo hợp đồng nhật ký cuộc gọi chung mọi kênh (`media`,
  `direction`, `outcome`, `duration_seconds`, mốc `rang_at`/`answered_at`/`ended_at` cho hộp
  chi tiết; tin đóng phòng nhóm ghi `started_at`/`ended_at` và đủ `attendees`), thẻ
  `CallMessage`, hộp `CallDetailsDialog` và dòng xem trước đọc chung
  `resources/js/dashboard/calls/callLog.ts`; `DirectCallPresence`
  kết thúc cuộc khi một bên rời sau khi đã nghe máy, huỷ khi người gọi bỏ đi lúc còn đổ chuông.
  API: `GET|POST /yona/conversations/{id}/call`, `GET /yona/calls/current`,
  `POST /yona/calls/{id}/accept`, `DELETE /yona/calls/{id}`.
- **Gọi nhóm có đổ chuông (module `App\Services\Groups\Calls`, kind `group_call`):**
  `GroupCallPolicy` (≤50, thoại + camera + màn hình, quản trị nhóm điều hành). `GroupCalls`:
  thành viên nào cũng gọi được; nhóm chưa có cuộc đang diễn ra thì tạo dòng `calls` (`ringing`,
  `caller_id`) và mỗi thành viên khác một dòng `call_invitations` (`ringing`), có rồi thì vào
  cuộc đó (lời mời thành `accepted`, kể cả người đã nhỡ hay từ chối; cuộc thành `active` khi
  người đầu tiên nghe). Từ chối = `declined`; `ExpireGroupCallJob` sau 45 giây đổi lời mời còn
  đổ chuông thành `missed`. Chưa ai nghe mà hết người để đổ chuông thì cả cuộc `missed`, người
  gọi rời khi còn đổ chuông thì `cancelled`, người cuối cùng rời cuộc đã nghe thì `ended`
  (`GroupCallPresence`); một người rời không kết thúc cuộc gọi. Index một phần giữ mỗi nhóm
  tối đa một cuộc gọi nhóm chưa đóng. `GroupCallSummaries` (ảnh chụp cache theo nhóm: ai gọi,
  thoại/video, ai đang ở trong, `as_of`) gắn vào payload nhóm (`group_call`, kèm
  `my_invitation` của người xem) và vào sự kiện `group_call.updated` (`BroadcastGroupCallJob`,
  không trễ, mỗi thành viên một payload có lời mời của chính họ). `GroupCallTrail`: tin "X đã
  bắt đầu cuộc gọi nhóm" khi người đầu tiên vào (giao diện vẽ thẻ có nút Tham gia khi cuộc còn
  diễn ra); phòng đóng thì chính tin đó đổi thành kết quả (cùng `postCallNotice`). API: `POST|DELETE /yona/groups/{id}/group_call`
  (gọi/vào, từ chối), `GET /yona/group_calls/ringing`, điều hành
  `…/group_call/participants/{userId}`.
- **Mỗi người một cuộc gọi:** `CallService::join` cho người vào tự rời mọi cuộc khác đang ngồi
  (đưa khỏi phòng phía nhà cung cấp); hệ quả ở cuộc cũ do loại của cuộc đó xử lý khi sự kiện rời
  phòng về tới (1-1 kết thúc, phòng nhóm bớt người). Giao diện làm cùng việc đó trước khi nối
  phòng mới (`leaveCurrentCall` trong `CallSessionProvider`).
- **Phòng bắt đầu = người đầu tiên vào**, không phải lúc nhà cung cấp mở phòng trống.
- **Đối soát khi mất webhook:** `ReconcileCallsJob` (mỗi phút, chỉ khi đã cấu hình) →
  `Calls\CallReconciler` so người đang ngồi trong DB với người đang kết nối ở nhà cung cấp và
  đưa chỗ lệch qua `CallPresenceRecorder` như sự kiện thường: thiếu dòng thì ghi vào, dòng thừa
  (quá 30 giây) thì ghi rời, phòng trống quá 90 giây thì ghi kết thúc.
- **Ai đang chia sẻ màn hình:** `Calls\ScreenShares` giữ trong cache từ sự kiện
  `TrackPublished/Unpublished` nguồn `screen` (schema không lưu trạng thái nguồn phát).
- **Phòng đầy:** `CallService::join` đếm người đang ngồi, đủ trần thì từ chối trước khi cấp
  vé (`CallActionRejected` `ROOM_FULL`, 409); nhà cung cấp vẫn chặn ở `maxParticipants`.
- **Bật/tắt theo cấu hình:** `MediaDriver::isConfigured()`; `MediaDrivers::defaultIsConfigured()`
  ra `globalConfig.callsEnabled` (HandleInertiaRequests), thiếu thì giao diện ẩn mọi nút gọi.
- **Vé mang thông tin hiển thị:** `TicketRequest::$attributes` (ảnh đại diện), driver LiveKit
  ghi vào claim `attributes`.
- **Người vào phòng trung tính:** `CallAttendee` = định danh + tên hiển thị + `User` nếu có.
  `ParticipantIdentity` là `user:{id}` hoặc `guest:{key}` (khách không tài khoản), lõi tự
  dựng và tự đọc. Điều hành nhắm vào định danh, nên đưa được cả khách ra.
- **Cấp phép là bước riêng:** `CallService::admit` hỏi chính sách, trả `Admission` được vào
  (kèm `ParticipantPermissions`) hoặc chờ duyệt (phòng chờ); bị từ chối thì chính sách ném
  lỗi. Chờ duyệt thì `CallJoin` không có vé (`awaiting_approval`). Module gọi `admit` trước
  khi tạo dòng `calls` để người không có quyền không mở được phòng.
- **Thoại, video, chia sẻ màn hình là quyền phát nguồn** (`Media\MediaSource`: microphone,
  camera, screen, screen_audio), không phải ba hệ thống. Chính sách quyết định ai phát gì
  (phòng thoại nhóm: mic + màn hình, không camera); `CallJoinResource` trả
  `publishable_sources` để giao diện chỉ hiện nút của nguồn được phát.
- **Chọn nhà cung cấp:** `config/calls.php` (`provider` = `MEDIA_PROVIDER`, `drivers`).
  `AppServiceProvider` gắn `MediaRooms`/`MediaTickets`/`MediaModeration` vào driver đang
  chọn. Thêm nhà cung cấp = một driver cài `MediaDriver` + một dòng `drivers`.
- **Một dòng `calls` = một đời phòng.** Tên phòng phía nhà cung cấp là `calls.uuid`.
  `GroupRooms` dùng phòng nhóm đang mở hoặc tạo dòng mới (index một phòng mở mỗi nhóm chặn
  hai dòng khi hai người mở cùng lúc). `CallService::join` gọi `MediaRooms::open` (gọi lại an
  toàn, phòng phía nhà cung cấp lỡ đóng thì tự mở lại) rồi cấp vé 1 giờ. Phòng chưa ai vào
  đóng sau 60 giây, người cuối rời thì đóng sau 20 giây; lần vào sau mở dòng mới. "Phòng
  luôn mở" là khái niệm giao diện, không phải một phòng media sống mãi.
- **Ai đang trong phòng chỉ ghi từ sự kiện phòng**, không từ client: `CallPresenceRecorder`
  ghi `call_participants`, `started_at`, `ended_at`, `peak_participants`, khoá dòng `calls`,
  chịu được sự kiện gửi lại/lệch thứ tự; người đầu tiên vào cũng đánh dấu phòng đã bắt đầu
  (sự kiện bắt đầu có thể mất). Sau commit gọi `CallTrail` của loại. Khách chưa lưu được vì
  `call_participants.user_id` bắt buộc.
- **Vé không mang quyền điều hành:** không kênh dữ liệu (chat trong phòng đi qua hội thoại),
  không quyền quản trị phòng; tắt mic/đưa ra chỉ đi từ máy chủ qua `CallService::mute`/`remove`.
- **Driver LiveKit:** token HS256 ký bằng `firebase/php-jwt` (`iss` = API key, `sub` =
  identity, `name`, grant `video` có `room`, `roomJoin`, `canPublish`, `canPublishSources`,
  `canSubscribe`, `canPublishData`). API phòng qua Twirp JSON
  `POST {LIVEKIT_URL→http}/twirp/livekit.RoomService/{Method}` với token ngắn hạn mang
  `roomCreate` hoặc `roomAdmin`; tắt mic = tìm track theo nguồn rồi `MutePublishedTrack`.
  Webhook: header `Authorization` là JWT ký bằng API secret, claim `sha256` =
  base64(sha256(thân thô)); thân là protojson. Sai chữ ký → 401, nhà cung cấp lạ → 404.
- **Local:** `make livekit` (hoặc `make up`, launch.json `livekit`) chạy
  `services/livekit/dev.sh`: cổng `LIVEKIT_PORT` (8613), RTC TCP 7881, UDP 50000–50100, key
  và địa chỉ webhook (`APP_URL/webhooks/media/livekit`) đọc từ `.env`. `room.auto_create: false`:
  phòng chỉ mở qua `CreateRoom` (trần người, hẹn giờ đóng), vé cũ không dựng lại được phòng đã
  đóng; production phải đặt giống vậy.

| Route | Ghi chú |
|---|---|
| `GET /api/v1/accounts/{account}/yona/groups/{id}/call` | Phòng đang mở của nhóm (`voice_room`, null khi không ai ngồi) |
| `POST /api/v1/accounts/{account}/yona/groups/{id}/call` (`media`: audio\|video, `room_id` tuỳ chọn) | Vào một phòng thoại của nhóm (không có `room_id` thì phòng đầu danh sách; mở nếu chưa có); trả `call`, `ticket` (`server_url`, `token`, `expires_at`; null khi chờ duyệt), `awaiting_approval`; đầy thì 409 |
| `POST /api/v1/accounts/{account}/yona/groups/{id}/voice_rooms` (`name`), `PATCH|DELETE …/voice_rooms/{roomId}` | Quản trị nhóm tạo, đổi tên, xoá phòng thoại; danh sách phòng (kèm ai đang ngồi) đi trong payload nhóm `voice_rooms` và sự kiện `voice_room.updated` |
| `POST /…/yona/groups/{id}/call/participants/{userId}/mute` · `DELETE /…/call/participants/{userId}` | Quản trị nhóm tắt mic · mời ra khỏi phòng |
| `POST /webhooks/media/{provider}` | Sự kiện phòng từ nhà cung cấp, không session; driver tự kiểm chữ ký |

**Giao diện cuộc gọi (hai tầng):**
- `resources/js/dashboard/calls/`: giao diện trung tính, không biết LiveKit. Kiểu hiển thị
  `types.ts`, phiên gọi qua `useCallSession()` (`callSession.ts`), phòng đang mở của từng
  nhóm qua `useOpenRoom()` (`voiceRooms.ts`, nhận `voice_room.updated` từ realtime, mỗi thẻ
  chỉ đọc nhóm của mình). Thành phần: `VoicePanel` (đáy thanh bên), `CallBar` (điện thoại),
  `CallStage` + `CallTile` + `CallControls` + `DevicePicker` (màn phòng), `CallMiniPlayer`,
  `OpenRoomIndicator` + `OpenRoomPeople` (thẻ danh sách), `GroupRoomButton` (mũ khung chat),
  `CallActivityJoin` (nút dưới tin mở phòng).
- `resources/js/calls/`: **chỗ duy nhất import LiveKit** (`livekit-client`,
  `@livekit/components-react`, khoá phiên bản). `CallSessionProvider` gắn ở gốc app qua
  `children` của Inertia `App` (`resources/js/app.tsx`), nên chuyển trang không rớt phòng;
  `LiveKitSession` tải lười (chunk riêng) chỉ khi vào phòng, dịch người trong phòng sang kiểu
  trung tính, phát âm thanh qua các `AudioTrack` của cùng Room (Web Audio để chỉnh gain từng người, tắt âm thanh phòng = `muted`), nhận
  lệnh bật/tắt mic, camera, màn hình, đổi thiết bị qua `MediaSessionHandle` (`mediaSession.ts`).



### Số liệu và chất lượng cuộc gọi (22/10/2026)

- `CallStatistics` là external store trung tính. Driver `LiveKitStatistics` đọc số thực từ sender/receiver, tính delta bitrate/FPS, giữ null cho trường không hỗ trợ. Lớp phủ và telemetry dùng chung snapshot; timer không nằm trong state của toàn màn gọi. Khi bật lớp phủ đọc khoảng 1 giây/lần; bình thường khoảng 5 giây/lần; gửi server khoảng 15 giây/lần.
- `Calls\Telemetry` nhận mẫu và sự kiện qua contract trung tính, không biết LiveKit. Quyền gửi do `CallPolicy::mayReportTelemetry` của từng loại quyết định hoặc dựa vào participant đã vào; server tự xác định actor. Hai mặt tiền dùng chung controller/service: session `POST /api/v1/calls/{call}/telemetry`, token `POST /api/v1/telemetry/calls/{call}`. Mỗi request tối đa 64 KiB, giới hạn nhịp, whitelist trường và chống gửi lặp.
- Hai bảng đã được founder duyệt: `call_telemetry_events`, `call_telemetry_samples`; giữ số liệu để phân tích, không tự xóa sau 30 ngày. `call_participant_id` nullable vì lỗi trước khi webhook xác nhận vẫn cần ghi, `user_id` luôn do server xác định. Không lưu nội dung hình/tiếng, SDP, IP/ICE address, token, deviceId hoặc UA nguyên văn. Client gửi chỉ họ browser/OS, major browser, cờ môi trường và tên asset build.
- `/admin/call_quality` dùng guard quản trị hiện có: nhóm số liệu theo loại gọi, browser/OS, codec, nguồn và chiều; thời gian nối p50/p95 và lần phát audio đầu tiên; mở được từng cuộc xem tối đa 500 sự kiện và 100 mẫu gần nhất. Thiết bị không hỗ trợ trường thì hiển thị chưa có số liệu; long tasks của trang không phải FPS game.
- `dashboard/calls/qualityProfile.ts` là nguồn duy nhất cho yêu cầu capture/publish và nhãn kiểm chất lượng: màn hình tối thiểu 1920×1080, 60 fps; camera có profile riêng. Driver kiểm capture trước publish, chỉ một encoding màn hình và không tự gán chất lượng đạt khi số đo thấp. Codec ưu tiên tín hiệu `MediaCapabilities` cho H.264/VP8; encoder thực phải đối chiếu telemetry, không suy từ tên codec.
- `CallSettings`, `VolumeControl`, `ParticipantVolume` dùng lại Dialog/Button/Switch của portal. Tùy chọn lưu cục bộ: lọc ồn, hiện thống kê, âm lượng chung và gain từng người. Đầu ra chỉ hiện khi browser/AudioContext thực sự hỗ trợ đổi thiết bị; không dùng nút tắt âm thanh làm nút loa ngoài.
- Bộ lọc nâng cao chạy AudioWorklet/WASM với asset cùng origin; lỗi khởi tạo/bộ xử lý quay về NS browser. Bật lọc nâng cao thì tắt NS browser để tránh lọc kép; AEC/AGC vẫn tách riêng. Track âm thanh màn hình không qua bộ lọc giọng nói.
- Phòng đông giới hạn camera được gắn vào DOM: tối đa 8 trong lưới, 4 thumbnail khi xem màn hình, ưu tiên người nói gần đây; vẫn giữ mọi luồng audio. Adaptive stream ngừng video không được xem. Hiệu ứng quả cầu tối đa 30 lần vẽ/giây và ngừng vẽ khi tab ẩn.
- Tin có `content_attributes.call` luôn dùng `CallMessageBubble`. Khi snapshot phòng/cuộc gọi chưa tới thì thẻ dùng trạng thái đang cập nhật, không rơi về chữ và không giả kết thúc 0 giây.


## 15. Bot theo tài khoản (01/11/2026)

- Superadmin quản lý định nghĩa bot ở console và chọn `accounts.agent_bot_id` trên biểu mẫu sửa tài khoản. Chỉ được chọn bot hệ thống hoặc bot thuộc chính tài khoản đó; bot đang được tài khoản khác dùng không được chuyển sang sở hữu riêng.
- Kênh chỉ lưu `inboxes.agent_bot_enabled`. `Inbox::activeBot()` là nguồn quyết định bot có hoạt động hay không; quan hệ `Inbox::agentBot()` lấy bot qua tài khoản. Trang cấu hình kênh không còn chọn bot, URL hay khóa bí mật.
- `AccountBotConfiguration` tập trung chọn bot, đổi công tắc và gỡ phân công bot đã hết hiệu lực. API cũ không được dùng để gán bot riêng cho kênh. API quản lý bot của tài khoản chỉ cho phép ghi khi có phiên superadmin; người dùng thường không nhận token, secret hoặc cấu hình bot trong tài nguyên đọc.
- Webhook, hội thoại nhóm, phân công hội thoại và báo cáo cùng dùng nguồn mới. Tắt kênh còn chặn chuyển tin và đăng phản hồi của Yona Agent ở ranh giới job, để phản hồi đang chờ không vượt qua công tắc đã tắt.
- Migration giữ bảng `agent_bot_inboxes` cho lịch sử và chuyển các liên kết cũ sang tài khoản cùng trạng thái từng kênh. Tài khoản đang có nhiều bot khác nhau phải được chọn lại rõ ràng trước khi migration chạy; không tự chọn và làm mất cấu hình. Không dùng bảng cũ để định tuyến bot sau chuyển đổi.

## 16. Yona Theater: không gian 3D cùng xem, cùng ngồi (05/11/2026)

Sảnh `/app/accounts/{id}/theater` chọn một không gian; phòng 3D chạy trong trình duyệt (three.js, không thêm thư viện), mỗi người là một nhân vật đi lại, ngồi ghế, thả cảm xúc, nói bằng bóng thoại và cùng xem YouTube trên màn chiếu.

- **Lõi trung tính, kiểu không gian là driver:** lớp con của `App\Services\Theater\Venues\Venue` khai báo mặt bằng (kích thước, đồ vật, ghế, màn chiếu, điểm xuất hiện) và là nguồn duy nhất cho cả máy chủ lẫn cảnh 3D. Đang có duy nhất `CinemaVenue`; sổ ở `VenueCatalog`. Quán net và quán cà phê đã gỡ khỏi sản phẩm (27/11/2026, xem `plans/261104-yona-theater/reports/venue-consolidation.md`) cùng tư thế ngồi riêng của chúng (`game`/`play_video_game`) và đồ vật `cafe-table`/`net-desk`/`stool`. Thêm kiểu mới = thêm một lớp + một dòng ở sổ; phần trang trí không nghiệp vụ (tường, đèn, đồ lặt vặt) là một hàm dựng trong `resources/js/theater/engine/VenueDecor.ts` theo khoá `ambience`.
- **Hai loại màn chiếu:** `shared` (ai trong phòng cũng điều khiển) và `personal` (gắn với một ghế, chỉ người đang ngồi điều khiển; người khác đứng gần thì xem lén, không có tiếng).
- **Trạng thái sống trong Redis, không có bảng:** `App\Services\Theater\TheaterRooms` giữ thành viên (nhịp tim 15 giây, quá 45 giây coi như đã rời), ghế, màn chiếu. Phòng công khai tự chia `cinema.1`, `cinema.2`… khi đầy (sức chứa = số ghế + 8 chỗ đứng); phòng riêng có mã mời 8 ký tự, sống 7 ngày kể từ lần vào cuối. `TheaterRoom` là định danh phòng, suy ra tên kênh và khoá Redis.
- **Màn chiếu đồng bộ bằng mốc chuẩn:** `ScreenPlayback` chỉ giữ video, mốc bắt đầu (ms máy chủ), giây đang dừng; máy khách tự tính vị trí và kéo về khi lệch quá 1,5 giây. `YoutubeVideoId` nhận mọi dạng link YouTube.
- **Màn chiếu và hàng chờ:** trạng thái mỗi màn là một `ScreenPlayback` (nguồn, video, tên video, mốc bắt đầu, mốc dừng, người đổi, hàng chờ tối đa 200 video) lưu một bản JSON trong Redis; mọi thao tác (chiếu, thêm hàng chờ, tua, tạm dừng, tiếp theo, chiếu ngay một mục, bỏ mục, tắt) đi qua `PUT /api/v1/theater/rooms/{room}/screens/{screen}`. Hết video, mọi máy đang xem cùng xin `next` kèm mốc `after` của video vừa hết, máy chủ chỉ chuyển nếu màn vẫn ở video đó nên chỉ chuyển một lần. Link playlist được máy khách bung thành danh sách mã video bằng trình phát YouTube ẩn (không cần khoá API); tên video lấy qua oEmbed (`YoutubeTitles`, nhớ 30 ngày).

- **Phòng sống ở gốc ứng dụng:** trang `theater/Room` chỉ mở phòng vào `theater/dock/theaterDock.ts`; `TheaterDock` gắn trong `app.tsx` cạnh phiên gọi, dựng phòng (`theater/room/RoomView.tsx`) toàn màn hình hoặc thu nhỏ ở góc khi đi trang khác, nên chuyển trang Inertia không rớt khỏi phòng. Chỉ nút "Rời phòng" mới rời.

- **Realtime:** kênh presence `theater.{venue}.{instance}` (khai ở `routes/channels.php`, trước kênh `{pubsubToken}`). Máy chủ phát `seat.changed`, `screen.changed` (`App\Events\Theater\TheaterRoomEvent`); đi lại, cảm xúc, bóng thoại là whisper giữa các máy (`client-peer`), không qua máy chủ. Mỗi nhịp tim máy khách nhắc lại vị trí của mình để ai lỡ tin cũng tự khớp.
- **Route:** trang ở `web.php` (`theater`, `theater.room`), thao tác ở `web_api.php` dưới `/api/v1/theater` (`venues`, `private_rooms`, `heartbeat`, `leave`, `seats`, `screens`), giới hạn 120 lượt/phút.
- **Cảnh 3D:** `resources/js/theater/engine/` gồm `ModelLibrary` (nạp GLB nén meshopt, xoay thẳng mô hình Tripo xuất lệch, khoá hông tại chỗ cho mọi động tác), `Avatar`, `VenueDecor`, `ScreenSurface` + `YoutubePlayer` (iframe ở lớp CSS3D sau canvas, trong cảnh có mặt "đục lỗ" alpha 0 để người đứng trước màn vẫn che được hình), `TheaterStage` (máy quay bám nhân vật, bấm sàn để đi, bấm ghế để ngồi). Tường là mặt phẳng chỉ hiện từ trong phòng nên máy quay xoay ra ngoài vẫn nhìn được bên trong.
- **Thoại và chia sẻ màn hình:** `App\Services\Theater\TheaterMedia` mở phòng media `theater-{room}` qua nhà cung cấp chung (`MediaDrivers`, cùng LiveKit với cuộc gọi; tên không phải UUID nên `CallPresenceRecorder` bỏ qua) và cấp vé chỉ mic + chia sẻ màn hình (`POST /api/v1/theater/rooms/{id}/media_ticket`). Nhà cung cấp chưa cấu hình thì phòng vẫn chạy, chỉ không có thoại. Máy khách `resources/js/theater/TheaterVoice.ts` dùng chung `livekitProfiles` của cuộc gọi.
- **Quy tắc nghe khai ở mặt bằng:** `Venue::audio()` trả `falloffRadius` (null = cả phòng nghe như nhau) và `stage` (đứng trên thì cả phòng nghe); ghế có `zone` (cùng bàn nghe trọn, khác bàn chỉ rì rầm). Một hàm duy nhất `engine/audibility.ts` tính âm lượng mỗi người nghe mỗi người, cập nhật 4 lần/giây; nhãn tên mờ theo mức nghe được (`data-hearing`).
- **Nguồn màn chiếu:** `ScreenPlayback::source` là `youtube` (mốc thời gian chuẩn) hoặc `share` (gắn luồng hình người đang chia sẻ). Rời ghế thì màn máy của ghế đó tắt; rời phòng thì màn đang chiếu màn hình người đó tắt; không còn màn nào chiếu màn hình mình thì máy khách tự ngừng chia sẻ.
- **Nhân vật của tôi:** màu áo lưu ở `users.ui_settings.theater_outfit`, đi kèm thông tin người trên kênh presence (`TheaterPerson`); bảng màu và cách tô lại vùng áo trên texture ở `engine/outfits.ts`, sảnh có xem trước 3D (`CharacterPreview`).
- **Một người nhiều tab:** mỗi tab có mã phiên; tab vào sau phát `takeover`, tab cũ rút khỏi phòng và mời "Dùng ở tab này".
- **Tài sản:** `public/theater/models/` (nhân vật, bộ động tác dùng chung, đồ vật; làm bằng Tripo Studio, Retopo rồi nén webp 1024 + meshopt, tổng khoảng 2 MB), `public/theater/previews/` (ảnh sảnh chụp từ chính các phòng).

## 17. Lịch đã nối: lõi trung tính, nhà cung cấp là driver (13/11/2026)

Trang Lịch hiện chung ghi chú Yona (`notes`, lõi `App\Services\Notebook`) và sự kiện của các lịch ngoài người dùng nối vào (hiện có Google Calendar). Thêm nhà cung cấp khác = thêm một driver, không sửa lõi.

- **Lõi `App\Services\Calendars`** chỉ nói chuyện qua contract `CalendarProvider` (sổ ở `CalendarProviders`): cấp quyền, đọc danh sách lịch, đọc thay đổi, mở/đóng kênh báo thay đổi, đọc lời gọi webhook, đọc/tạo/sửa/xoá/chuyển sự kiện, trả lời lời mời, bảng màu sự kiện. Giá trị trao đổi là kiểu trung tính: `RemoteCalendarAccount`, `RemoteCalendar`, `RemoteEvent`, `EventDraft`, `CalendarChanges`, `CalendarWatch`, `CalendarNotification`. Lỗi là `CalendarProviderException` (`revoked` = mất quyền), `CalendarSyncTokenExpired`, `CalendarEventConflict`.
- **Driver Google** ở `App\Services\Calendars\Google`: `GoogleCalendarOAuthClient` (scope `calendar.calendarlist.readonly` + `calendar.events`, dùng chung OAuth client với đăng nhập Google), `GoogleCalendarApi` (giữ access token còn hạn, đổi lỗi HTTP thành ngoại lệ lõi), `GoogleEventMapper` / `GoogleEventPayload` (dịch hai chiều giữa Event của Google và kiểu trung tính).
- **Phần OAuth dùng chung** ở `App\Services\OAuth\AuthorizationCode` (`AuthorizationCodeClient`, `OAuthTokens`, `GoogleAuthorizationEndpoints`): hộp thư email và lịch cùng dùng, không chép logic đổi mã/làm mới token.
- **Bảng:** `calendar_accounts` (một tài khoản ngoài của một người, `credentials` mã hoá do driver tự quản, `status` active/needs_reauth), `calendars` (một lịch: màu, quyền, bật/tắt hiện, mốc đồng bộ, kênh báo thay đổi), `calendar_events` (bản sao cục bộ, mỗi lần lặp của sự kiện lặp là một dòng). `notes` không đổi.
- **Đồng bộ về** (`CalendarSync`): lần đầu đọc toàn bộ từ một năm trước, sau đó chỉ đọc thay đổi theo mốc; mốc hết hạn thì đọc lại toàn bộ và xoá sự kiện không còn. Ghi theo lô (upsert), bỏ qua sự kiện cùng etag; mỗi lịch một khoá Redis. Có thay đổi thì phát `calendar_events.changed` tới `pubsub_token` của chủ lịch.
- **Ba đường kích hoạt đồng bộ:** webhook `POST /webhooks/calendars/{provider}` (`CalendarPushController`, token kênh = HMAC của mã kênh bằng `APP_KEY`, không lưu bí mật); `PollCalendarsJob` mỗi 15 phút (đọc lại danh sách lịch, đồng bộ lịch đang hiện, đóng kênh của lịch đã tắt); và ngay sau mỗi lần nối tài khoản, bật lịch, hoặc ghi từ Yona. Kênh báo thay đổi (`CalendarWatches`) chỉ mở khi `APP_URL` là HTTPS, tự mở kênh mới khi kênh cũ còn dưới một ngày.
- **Ghi từ Yona** (`CalendarEventWriter`): tạo, sửa, xoá, chuyển lịch, trả lời lời mời. Sự kiện lặp có ba phạm vi: chỉ lần này (sửa lần đó), từ lần này trở đi (chuỗi cũ thêm UNTIL ngay trước, chuỗi mới giữ nhịp và số lần còn lại, `RecurrenceRule`), cả chuỗi (dời sự kiện gốc đúng bằng khoảng lần này vừa dời). Sửa bị từ chối khi sự kiện đã đổi ở nhà cung cấp sau lần đọc gần nhất (so mốc `updated`, vì etag của từng lần lặp trong danh sách khác etag khi ghi). Chỉ người tổ chức được sửa (`CalendarEvent::editable()`); khách được mời chỉ trả lời (`canRespond()`).
- **Nhắc giờ** (`EventReminders`, `RemindCalendarEventsJob` mỗi phút): nhắc ở mốc sớm nhất trong các mốc nhắc của sự kiện (theo mặc định của lịch thì driver gắn sẵn số phút mặc định lúc đồng bộ); sự kiện bị dời thì nhắc lại theo giờ mới. Dùng chung loại thông báo "Lịch: tới hạn" với ghi chú qua contract `App\Models\Contracts\CalendarReminderSubject` mà cả `Note` lẫn `CalendarEvent` cài; `Notification` không biết mục đó là gì.
- **Tìm kiếm:** `GET /api/v1/accounts/{id}/calendar_search?q=` gộp `Notebook::search` và `CalendarEvents::search` (gần hôm nay nhất trước, mỗi chuỗi lặp một kết quả). Mẫu ILIKE an toàn ở `App\Support\Database\LikePattern`.
- **Route:** nối tài khoản `GET /app/accounts/{id}/calendar/oauth/{provider}` → callback cố định `/app/calendar/oauth/{provider}/callback` (kết quả báo qua flash); `web_api.php`: `calendar_accounts` (xem, gỡ), `calendars/{id}` (bật/tắt, màu), `calendar_events` (theo khoảng ngày, xem, tạo, sửa, xoá, `response`), `calendar_search`.
- **Giao diện** (`resources/js/dashboard/notebook/`): ghi chú và sự kiện quy về một kiểu `CalendarEntry` (`calendarEntry.ts`); mọi kiểu xem (Tháng, Tuần, Ngày, Gantt, Danh sách) chỉ làm việc với kiểu này qua `EntryChip` và `EntryPreview`. `useCalendarEntries` nạp và nạp lại theo khoảng ngày, theo `onNotesChanged`/`onCalendarEventsChanged` và theo realtime. Kéo-thả dùng chung `useEntryDrag` (chuột kéo ngay, cảm ứng nhấn giữ) và lưu qua `useEntryMover`.

