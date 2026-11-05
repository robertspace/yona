# Quyết định UX có chủ đích

Những chỗ Yona cố ý làm khác cách làm quen thuộc của ứng dụng nhắn tin, kèm lý
do. Quyết định mới ghi vào đây cùng commit với code. Sửa ngược một quyết định ở
đây mà không có lý do mới = lỗi hồi quy.

Từ 19/10/2026 Yona là hộp thư cá nhân đa kênh cho người dùng cá nhân (xem
[brand-positioning.md](brand-positioning.md)): mỗi người một hộp thư, gom Zalo cá
nhân, Gmail/email và tin từ người dùng Yona khác. Quyết định chỉ dành cho đội ngũ
doanh nghiệp (phụ trách, team, báo cáo, widget, mời vào account) không còn hiện
trên giao diện; muốn tra lại thì xem lịch sử git của tệp này trước tag
`main-truoc-chat-ban-be`.

Kiến trúc: [system-architecture.md](system-architecture.md).

## Hộp thư cá nhân

| Màn | Quyết định | Lý do | Ngày |
|---|---|---|---|
| Toàn bộ app | **Mỗi người dùng một hộp thư** (account do chính họ làm quản trị, không có thành viên khác). Đăng ký tạo luôn account và hộp thư kênh Yona (`App\Services\Users\PersonalSignUpService` → `App\Services\Yona\YonaInboxes` → `App\Services\Users\PersonalAccounts`); `/app` đưa thẳng vào hộp thư đó, người cũ chưa có account thì được tạo khi mở `/app`. `SetCurrentAccount` chỉ cho vào account mình làm quản trị, nên không có bộ chuyển account | Sản phẩm cho cá nhân: không ai cần chọn "không gian làm việc", và hộp thư riêng không được để người khác mở | 19/10/2026 |
| Sidebar, Ctrl+K | **Phần B2B ẩn khỏi menu, không xoá code:** mục nhắc, đang tham gia, chưa phụ trách, team, phân khúc, báo cáo, chiến dịch, Help Center, cài đặt nhân viên/team/mẫu tin/automation/bot/macro/tích hợp/dữ liệu/bảo mật… Danh sách ở `HIDDEN_TEAM_ITEMS` trong `resources/js/dashboard/components-next/sidebar/menuItems.ts`; bảng lệnh sinh từ cùng danh sách menu nên cũng không thấy. Route vẫn còn | Người dùng cá nhân không có đội để phân công hay báo cáo; giữ code để không mất dữ liệu cũ và lấy lại được khi cần | 19/10/2026 |
| Danh sách hội thoại | **Chat giữa người dùng là một kênh trong hộp thư** (`Channel::Yona`), không phải màn riêng: hội thoại với bạn bè nằm chung danh sách với Zalo và email, mở bằng cùng khung chat, lọc theo kênh như kênh khác. Nhắn người mới: hộp tìm theo username (`resources/js/dashboard/friends/FindPeopleDialog.tsx`, dùng chung với Thêm Bạn); chọn một người là mở hồ sơ, đóng hồ sơ thì hộp tìm hiện lại với chữ đang tìm, hộp chỉ tắt bằng Esc/Huỷ. Nhắn tin từ hồ sơ mở màn soạn tin; hội thoại chỉ được tạo khi gửi tin đầu tiên, không tạo hội thoại rỗng. Thẻ hội thoại với người dùng Yona chưa kết bạn có nút thêm bạn ở góc dưới phải (cùng cỡ nút đầu cột), bấm mở hồ sơ | Một chỗ đọc mọi tin là lý do sản phẩm tồn tại; tách chat bạn bè ra màn riêng là hai hộp thư | 19/10/2026 |
| `@username` | Chưa chọn username thì `/app`, `/chat` và mọi trang hộp thư chuyển về màn chào mừng (`/chat/welcome`, middleware `EnsureUsername`) | Chưa có username thì không ai trên Yona tìm thấy mình | 19/10/2026 |
| `/contacts` (Bạn bè) | Menu "Khách hàng" đổi thành "Bạn bè". Màn theo mẫu: thanh trên có tab Trực tuyến / Tất cả / Đang chờ xử lý và nút Thêm Bạn (mở hộp tìm @username dùng chung với danh sách hội thoại); ô tìm rộng hết; tiêu đề "Tab — số"; mỗi dòng có ảnh với chấm trạng thái, tên kèm logo kênh, "Trực tuyến/Ngoại tuyến", nút Nhắn tin (mở hội thoại gần nhất, chưa có thì soạn mới) và ⋮ (Xem hồ sơ, Xoá). Bạn bè = người dùng Yona có @username đã chấp nhận lời mời kết bạn (bảng `friendships`); mọi người khác (Zalo, email, người Yona chưa kết bạn) là người lạ, chỉ nằm trong Hộp thư. "Đang chờ xử lý" là lời mời đã nhận (Chấp nhận/Từ chối) và đã gửi (Huỷ), có số đỏ trên tab; lời mời tới và được chấp nhận báo qua chuông. Thêm Bạn mở hộp tìm, chọn người là xem hồ sơ rồi kết bạn từ đó. Người lạ vẫn nhắn được trên kênh Yona (tin chờ/chặn để sau). Không có trạng thái "Chờ/Vắng" vì hệ thống chỉ biết trực tuyến hay không | Hộp thư cá nhân thì người mình nhắn là bạn bè, không phải khách hàng | 19/10/2026 |
| `/contacts/{id}` (Hồ sơ) | Hồ sơ là cửa sổ nổi giữa màn trên máy tính, toàn màn trên điện thoại, theo mẫu founder đưa: thẻ trái gồm ảnh bìa, ảnh đại diện lớn có chấm trạng thái, chip Bạn bè/Người lạ, tên, @username kèm logo kênh, nút Nhắn tin + nút kết bạn (Kết bạn / Chấp nhận / biểu tượng đã gửi hoặc đã là bạn) + ⋯ (huỷ lời mời/huỷ kết bạn, chặn, xoá khỏi danh sách), giới thiệu, ngày tham gia Yona, "Bạn bè từ", nhãn, kết nối; bên phải là tab Hoạt động / Ghi chú / Tệp. Người dùng Yona chưa kết bạn thì bên phải chỉ có lời nhắc kết bạn, không xem hoạt động, ghi chú, tệp, nhãn. Không có tab sửa thông tin hay thuộc tính: hồ sơ của ai thì chỉ người đó sửa. Không có tab Gộp hồ sơ. Hồ sơ mở thành lớp nổi trên trang đang xem (không chuyển trang); `/contacts/{id}` vẫn mở thẳng được. Giao diện không gọi người là "liên hệ" | Hộp thư cá nhân nói chuyện với người, không quản lý danh bạ khách | 19/10/2026 |
| Nút đóng | Mọi cửa sổ, hộp thoại, panel đóng được bằng phím Esc dùng chung `CloseButton` (`resources/js/dashboard/components-next/close-button/CloseButton.tsx`): chip "Esc" trên máy tính, dấu ✕ dưới 768px. Không tự vẽ nút ✕ riêng | Một kiểu nút đóng ở mọi nơi, và chip nhắc luôn phím tắt | 19/10/2026 |
| Sidebar, màn Cài đặt | Chân sidebar hiện ảnh + tên (không bấm được), chỉ bánh răng mở màn Cài đặt: trên máy tính là cửa sổ nổi giữa màn trên nền mờ (bấm nền, Esc để đóng). Mở từ trong app thì Cài đặt là lớp nổi trên trang đang xem, không chuyển trang (`settingsOverlay.tsx`); trang con như sửa một kênh vẫn chuyển trang, mở thẳng đường dẫn Cài đặt vẫn chạy, dưới 768px là toàn màn với cột trái thành ngăn mở bằng nút ☰. Cột trái: hồ sơ + Sửa hồ sơ, ô tìm, trạng thái và tự ngoại tuyến, nhóm Tài khoản và Hộp thư, rồi Phím tắt / Console quản trị / Đăng xuất ngay sau danh mục (không ghim đáy, để bấm đúp bánh răng không trúng Đăng xuất). Giao diện, ngôn ngữ, cỡ chữ chỉ ở trang Hồ sơ của tôi, không lặp ở cột trái. Menu hồ sơ bật lên đã gộp vào màn này | Một chỗ duy nhất cho mọi thiết lập, giống Discord; Cài đặt ít dùng nên không chiếm chỗ trong điều hướng | 19/10/2026 |
| Sidebar, nhóm Kênh | Nút ⇅ cạnh tiêu đề Kênh mở khung sắp xếp: kéo tay nắm để đổi thứ tự (chuột và cảm ứng), sửa tên ngay trên dòng, nút mắt để ẩn/hiện; bấm Xong để đóng. Biệt danh chỉ đổi tên hiển thị (rê chuột thấy tên thật), tên kênh thật giữ nguyên và vẫn là tên người gửi ở dòng xem trước. Kênh ẩn vẫn nhận tin và vẫn nằm trong Tất cả hội thoại. Hàng chip kênh trên điện thoại, bảng Lọc và tên kênh trên thẻ hội thoại theo cùng thứ tự, biệt danh và trạng thái ẩn. Lưu theo người dùng ở `users.ui_settings.sidebar_channels`, một nguồn: `useChannelPreferences.ts` | Mỗi người dùng một kiểu kênh khác nhau (nhiều hộp Gmail, kênh ít dùng); bày theo thói quen của mình mà không đụng cấu hình kênh | 20/10/2026 |
| Danh sách hội thoại (dưới 768px) | Bỏ hàng tab "Tất cả" (chỉ còn một tab), dải kênh "Mọi kênh" là đủ để lọc. Nút icon đầu cột 32px, ô tìm và nút soạn 40px, chip kênh 36px. Hàng tab "Tất cả / Đang chờ" dùng đúng kiểu gạch chân như máy tính (cao 40px), không làm thanh chia đều ô 44px | Founder thấy icon 44px quá to; hàng tab một mục là thừa; thanh chia đều trên điện thoại to và xấu hơn máy tính | 20/10/2026 |
| Danh sách hội thoại · đang chờ bạn trả lời | Dải vàng đầu danh sách (dưới ô tìm, thẳng hàng với ô tìm) gom **người đang chờ mình trả lời ở mọi kênh**: hội thoại một-một, tin cuối là của họ, chưa ai đáp quá 1 giờ, trong 7 ngày gần đây (`App\Services\Conversations\AwaitingReply`, mốc là `waiting_since`). Dòng 1 "N người chờ bạn trả lời" kèm tối đa 3 avatar, dòng 2 "lâu nhất X · tên…". Bấm dải là xem riêng những hội thoại đó (chờ lâu nhất trước, thẻ hội thoại như thường), nút ← quay lại. Trả lời là rời danh sách ngay; menu ⋯ của thẻ trong danh sách này có **Không cần trả lời** (xoá mốc chờ, tin đến kế tiếp đặt lại). Nhóm, người đã chặn, hội thoại chờ chấp nhận không vào dải. Không có dải khi không ai chờ, khi đang tìm hay lọc nâng cao | Tin Zalo, Gmail, Messenger đã đọc rồi trôi đi là quên trả lời; chỉ hộp thư gom mọi kênh mới nhắc được "ai đang chờ mình" ở một chỗ | 03/11/2026 |
| Nhóm giữa người dùng Yona | **Nhóm là một dòng trong hộp thư** như hội thoại 1-1 (nhãn, ghim, chưa đọc là của riêng từng người), tin nhóm lưu một bản chung. Thành viên nào cũng thêm được, nhưng **thêm trực tiếp chỉ bạn bè của người thêm**; người lạ vào bằng link mời do quản trị tạo/thu hồi. Đổi tên, đưa ra, đặt quản trị: chỉ quản trị. Quản trị cuối cùng rời thì thành viên vào lâu nhất lên làm quản trị. Người đã rời vẫn xem lại được lịch sử tới lúc rời, không gửi, không thả cảm xúc | Giống thói quen nhóm Zalo, chặn bị kéo vào nhóm lạ mà không chặn lan truyền bằng link | 20/10/2026 |
| Nhóm · ghi chú riêng | Ghi chú riêng trong nhóm chỉ người viết thấy (nằm ở dòng của họ, không vào tin chung) | Ghi chú là của riêng người dùng, không lộ cho cả nhóm | 20/10/2026 |
| Nhóm · thu hồi, bản dịch | Thu hồi tin chung: người gửi thu hồi tin của mình, quản trị thu hồi được mọi tin. Bản dịch một tin dùng chung cho cả nhóm | Tin chung chỉ có một bản, xoá là xoá với mọi người | 20/10/2026 |
| Nhóm · thông báo | Tin nhóm không đẩy thông báo từng tin, như hội thoại 1-1 Yona; chỉ có số chưa đọc và realtime | Giữ cùng mức với 1-1, tránh ồn ở nhóm đông | 20/10/2026 |
| Nhóm · lối vào | Nút "Tạo nhóm" (biểu tượng nhóm người) nằm cạnh nút nhắn tin mới ở đầu danh sách hội thoại; Ctrl+K có lệnh "Tạo nhóm". Hộp tạo nhóm hiện sẵn bạn bè khi ô tìm còn trống, cho tạo nhóm chưa chọn ai (mời bằng link sau) | Tạo nhóm nhanh như mở hội thoại mới; người chưa có bạn bè vẫn lập nhóm được | 20/10/2026 |
| Ô soạn · bảng gợi ý `@` và `/` | Gõ `@` + vài chữ rồi Tab là chốt luôn dòng đang tô sáng (như tự hoàn thành); mũi tên lên/xuống để đổi dòng, Shift+Tab lùi | Nhắc tên nhanh không cần rời bàn phím | 20/10/2026 |
| Nhóm · lối vào tạo nhóm | Nút "Tạo nhóm" là ô vuông ở hàng ô tìm kiếm, bên trái nút soạn tin; dòng tiêu đề chỉ còn Nhắn tin mới, Lọc, đổi bố cục | Tạo nhóm và soạn tin là hai việc "bắt đầu cuộc trò chuyện", để cạnh nhau | 20/10/2026 |
| Nhóm · panel phải | Dòng nhóm thay khối hồ sơ người bằng "Thông tin nhóm": ảnh, tên (quản trị đổi được), số thành viên và vai trò, Thêm bạn, link mời (chỉ quản trị), danh sách thành viên với menu ⋯ (xem hồ sơ; quản trị: đặt/gỡ quản trị, mời ra), Rời nhóm có hộp xác nhận. Chỉ giữ "Hành động của hội thoại" và "Ảnh/video, tệp và liên kết" | Nhóm không có một người để xem hồ sơ | 20/10/2026 |
| Nhóm · link mời | **Mỗi nhóm một link đang dùng**: tạo link mới thì link cũ hết hiệu lực. Link đang dùng **luôn hiện đầy đủ kèm nút Sao chép** cho quản trị nhóm (thành viên thường không thấy mục này), tải lại trang vẫn còn; máy chủ lưu token mã hoá bằng khoá app, tra link vẫn theo bản băm. Link tạo trước 27/10/2026 chỉ có bản băm: panel nhắc tạo link mới để có link chép được. Trang mở link hiện avatar nhóm như trong hộp thư | Founder 22/10/2026: chép lại link bất cứ lúc nào như link nhóm Zalo, không phải tạo link mới làm hỏng link đã phát | 27/10/2026 |
| Nhóm · avatar | Mặc định avatar nhóm **ghép ảnh tối đa 3 thành viên** (người khác trước, mình chỉ để lấp chỗ) + ô tổng số thành viên khi nhóm đông hơn 3, 2 người thì xếp chéo; nhìn qua là phân biệt được với hội thoại 1-1. Quản trị bấm avatar lớn ở panel nhóm, chọn một trong 3 nguồn: **Ghép ảnh thành viên** (mặc định), **Tải ảnh từ máy** (cắt vuông giữa ảnh, xem trước rồi mới lưu; ảnh thắng hình khối), **Tự tạo hình**: trình chỉnh hình khối giống editor của blobatar (tên + đảo tên ngẫu nhiên, xem trước lớn, hàng "tên khác, cùng cấu hình", ghim từng trục: dáng, thân, mắt, màu, trang trí; trục không ghim vẫn theo tên; trục chỉ có ở dáng khác thì ghi nhạt "chỉ dáng …"). Trình chỉnh là component dùng chung `shared/avatar/AvatarEditor`, sau dùng được cho avatar cá nhân. Thành viên thường không có nút đổi. Người gửi trong nhóm dùng đúng hình khối của người đó ở mọi màn khác | Nhận ra cùng một nhóm, cùng một người ở mọi chỗ; chọn hình vui nhộn nhanh hơn; ai muốn ảnh thật của nhóm thì tải lên, cắt vuông tự động để khỏi thêm bước | 20/10/2026 |
| Nhóm · đã rời | Dòng nhóm đã rời vẫn đọc được tin tới lúc rời; banner và ô soạn ghi "Bạn không còn ở trong nhóm này", chỉ còn viết ghi chú riêng | Không để người đã rời tưởng mình còn nhắn được | 20/10/2026 |

## Bong bóng tin, avatar

| Màn | Quyết định | Lý do | Ngày |
|---|---|---|---|
| Mọi avatar | Người chưa có ảnh hiện **avatar hình khối tất định** (Blobatar) thay ô chữ cái đầu. Hình dựng theo **định danh bền** `loại:id` (`user:3`), không theo tên: đổi tên không đổi hình, cùng một người ra cùng một hình ở mọi màn. Chỉ khi không có id mới dựng theo tên. Thứ tự: ảnh thật → icon riêng → hình khối; ảnh lỗi rơi về hình khối. Không animate (danh sách dài). Nguồn duy nhất: `resources/js/shared/avatar/` (`avatarSeed`, `GeneratedAvatar`) | Chữ cái đầu trùng nhau rất nhiều, đổi tên là đổi màu; hình khối theo id phân biệt bằng mắt nhanh hơn và ổn định | 08/10/2026 |
| Avatar hình khối · biểu cảm và ánh mắt | Mỗi avatar mang **một biểu cảm cố định theo định danh**, chỉ trong nhóm thân thiện (bình thường, vui, nháy mắt, tự tin, yêu, ngại, ngạc nhiên, buồn ngủ). Mắt nhìn theo con trỏ khi con trỏ ở gần (360px); chớp, liếc, nhún chỉ chạy khi trỏ vào một hội thoại trong danh sách; thiết bị cảm ứng và người bật giảm chuyển động thì đứng yên. Cỡ: danh sách hội thoại 40px, header 36px, bong bóng tin 32px | Avatar sống động giúp nhận ra người quen nhanh; mặt tiêu cực không hợp để đại diện bạn bè | 08/10/2026 |
| Bong bóng · thanh hành động khi rê chuột | Thứ tự cố định: Trả lời → Cảm xúc (❤️ 👍 😆 😮 😢 😡) → … → Thu hồi/Xoá. Cờ nút ở `dashboard/components-next/message/helpers/messageActions.ts` | Việc thường làm phải ≤ 2 click từ khung chat, không giấu trong menu chuột phải | 07/09/2026 |
| Thao tác tin trên máy cảm ứng | Máy không rê chuột được (`(hover: none)`) không có thanh nút cạnh bong bóng. **Vuốt bong bóng sang phải** quá 56px (rung nhẹ, icon trả lời đổi màu) rồi nhả tay là trả lời tin đó; chỉ nhận khi chiều ngang trội gấp 1,5 lần chiều dọc để cuộn không bị bắt nhầm. **Nhấn giữ 450ms** mở bottom sheet (hàng cảm xúc + mọi thao tác); cú click lúc nhả tay bị nuốt để không bấm nhầm mục nằm dưới ngón tay. Một chỗ: `components-next/message/MessageActions.tsx` | Trả lời là việc thường làm nhất, phải một cử chỉ như các ứng dụng nhắn tin quen thuộc | 31/10/2026 |
| Bong bóng · trái/phải | Tin đến (`incoming`) luôn ở bên trái kể cả khi người gửi là người dùng Yona (tin người khác trong nhóm); chỉ tin của chính mình ở bên phải. Một chỗ: `isBotOrAgentMessage` trong `components-next/message/Message.tsx` | Phân biệt "mình" và "người khác" theo chiều tin, không theo loại người gửi | 20/10/2026 |
| Trạng thái gửi · kênh Yona | Tin Yona gửi đi: một tick khi đã gửi, hai tick khi bản tin đã vào hộp thư người nhận (`event_delivered`); không còn đồng hồ treo | Kênh biết chắc tin đã tới nên báo đúng sự thật | 20/10/2026 |
| Đã xem · kênh Yona | Người bên kia đọc tới đâu thì **ảnh nhỏ 16px của họ nằm dưới tin cuối họ đã đọc**, sát mép phải, trượt xuống theo realtime như các ứng dụng nhắn tin quen thuộc; 1-1 kèm hai tick xanh. Nhóm: mỗi thành viên một ảnh, tối đa 4 mặt + "+N", rê chuột thấy "Đã xem: …". Tin cuối người đó đã đọc là tin của chính họ thì không đặt ảnh. Người lạ còn chờ chấp nhận không thấy mình đã xem. Không có công tắc tắt | Nhắn mà không biết người kia đọc chưa là chỗ kênh Yona kém Zalo/Messenger; ảnh người đọc nói được cả "ai" lẫn "tới đâu" trong nhóm | 03/11/2026 |
| Hàng cảm xúc dưới bong bóng | Đọc dạng `[{emoji, by, at}]`, gom theo emoji + đếm, viền sáng emoji do chính mình thả, bấm lại là gỡ | Biết ngay mình đã thả gì và gỡ được một chạm | 07/09/2026 |
| Ngày giờ | Theo locale: tiếng Việt giờ 24, ngày trước tháng ("7 thg 9, 22:37"). Một chỗ: `shared/helpers/timeHelper.ts` (`PATTERN_BY_LOCALE`) | Giao diện tiếng Việt lẫn ngày giờ tiếng Anh là lỗi hiển thị | 08/09/2026 |
| Mốc thời gian rút gọn | Đơn vị ngắn lấy từ `lang/{locale}/time_ago.php`: "vừa xong", "3 phút", "2 giờ"… kèm "trước" khi cần. Thời gian nằm cùng hàng với tên thay vì lớp nổi | Không hiện "now", "26m" giữa giao diện tiếng Việt; chữ tiếng Việt rộng đè lên tên | 24/09/2026 |

## Ô soạn tin, trả lời, sticker

| Màn | Quyết định | Lý do | Ngày |
|---|---|---|---|
| Ô soạn tin, mọi cỡ màn | Chiều cao bám nội dung (44px khi rỗng), tự giãn tới 200px, kéo tay vượt trần được và nhớ lựa chọn. Công thức: `dashboard/conversation/composerHeight.ts`; luật tự giãn ở `shared/helpers/autoGrowField.ts`. Thanh cuộn luôn ẩn, chỉ cuộn khi chạm trần | Ô soạn cao cố định ăn hơn 1/4 màn điện thoại cho một ô trống | 25/09/2026 |
| Khung chat · đọc tin cũ | Cuộn cách đáy quá 200px thì hiện nút tròn "Xuống tin mới nhất" ở góc phải trên ô soạn (cột avatar, không đè chữ của bong bóng; đo 21/10: giữa đè chữ 17/30 vị trí cuộn, góc phải 0/30); tin mới của người khác đến lúc đó **không** kéo khung xuống mà cộng vào số trên nút; tin chính mình gửi vẫn kéo xuống. Quy tắc ở `dashboard/conversation/conversationbox/useScrollToLatest.ts` | Đang đọc lại tin cũ mà bị giật xuống đáy là mất chỗ đang đọc | 02/10/2026 |
| Trả lời trích dẫn · điểm vào | Nút Trả lời đứng đầu thanh hành động của bong bóng (điện thoại: sau ⋯) | Thanh hành động là chỗ người dùng đã quen và dùng được trên điện thoại | 24/09/2026 |
| Trả lời trích dẫn · khung soạn | Tin đang trả lời lưu theo hội thoại ở localStorage (`dashboard/conversation/replyToStore.ts`), tải lại trang vẫn còn | Soạn dở không mất ngữ cảnh | 24/09/2026 |
| Chuyển tiếp email sang kênh chat | Hộp thư đích không hiển thị được HTML thư (Zalo, Messenger, kênh Yona…) nhận **một tệp PDF của cả bức thư** (tiêu đề, người gửi/nhận, ngày, thân thư giữ bố cục và ảnh), không kèm tin tóm tắt; tệp đính kèm thật của thư đi kèm, ảnh đã nằm trong thân thư thì không gửi lặp. Bấm Chuyển tiếp là xong ngay: tin hiện liền với thẻ tệp mang tên PDF và biểu tượng đang tạo, PDF dựng ở worker rồi thay vào qua realtime (người nhận có thể nhận chậm vài giây, người gửi không phải chờ). Hộp thư đích không gửi được tệp thì làm mờ trong danh sách đích. Sang hộp thư email vẫn đi thành thư. Luật ở `ForwardRequirements::forwardsAsDocument` | Zalo từ chối tin chữ dài (2.258 ký tự qua, 4.991 bị từ chối), chữ trơn làm mất ảnh và bố cục; chia nhỏ thành nhiều tin thì người nhận đọc rời rạc; người gửi không được khựng lúc bấm (founder chốt) | 20/10/2026 |
| Sticker · làm từ ảnh | Sticker làm từ ảnh người dùng tải lên (PNG, JPG, WebP, GIF/WebP động): cắt, xoá nền không AI (nền trong suốt tuyệt đối, không quầng), luôn ra **64×64** | Tải Lottie hay tạo sticker bằng AI quá khó với người dùng cuối; 64px là cỡ sticker (founder chốt) | 28/09/2026 |
| Sticker · hiển thị | Sticker hiện bằng `<img>` cạnh 64px; WebP động tự chạy, không cần trình phát riêng | Nhẹ là ưu tiên số một: không tải thêm thư viện hay wasm | 28/09/2026 |
| Sticker · bong bóng | Không khung, không mở thư viện ảnh, không nút tải; xem trước ghi "Sticker". Sticker không mang trích dẫn (khối "Đang trả lời" giữ cho tin chữ kế tiếp) | Sticker là cảm xúc, không phải tệp | 24/09/2026 |
| Sticker · lưu từ tin nhắn | Tin có đúng một ảnh (ảnh bạn gửi, kể cả sticker người khác tự làm) có thao tác **Lưu thành sticker** trong menu ⋯ / bottom sheet: mở đúng trình chỉnh của kho sticker với ảnh đó, lưu vào bộ "Sticker từ tin nhắn" trong kho riêng (chưa có hoặc đầy thì tạo bộ mới), bộ tự xuất bản khi sticker đầu tiên dựng xong để bảng sticker thấy ngay, rồi báo "Đã thêm vào sticker của bạn" kèm nút **Gửi ngay**. Ảnh đã có trong kho thì dùng lại sticker cũ. Nguồn: `conversation/conversationbox/MakeStickerFromImage.tsx`. Kèm theo: **mọi toast có nút** (Gửi ngay, Mở, Hoàn tác) hiện 6 giây thay vì 2,5 giây, bấm nút là đóng (`v3/components/SnackBar/Container.tsx`) | Muốn có sticker bạn vừa gửi là thói quen của người dùng Zalo; đi vòng qua tải ảnh về rồi vào Cài đặt là mất hứng | 03/11/2026 |
| Chụp đoạn chat | Thao tác **Chụp đoạn chat** trong menu ⋯ / bottom sheet của mọi tin chat đã gửi xong: hộp thoại vẽ tin đó và các tin liền sau thành **một ảnh PNG** (khung thẻ bo góc trên nền chuyển màu, đầu ảnh là tên + kênh + ngày, chân ảnh "Chụp từ Yona · yona.vn"). Chọn số tin 1–30 (mặc định 6; hết tin phía sau thì lấy thêm tin phía trước), màu Sáng/Tối, công tắc **Ẩn tên và ảnh đại diện** (người bên trái thành "Người 1, 2…", avatar hình khối không gắn với ai, bỏ tên kênh). Nút Tải ảnh, Sao chép ảnh (khi trình duyệt cho), Chia sẻ (khi máy có bảng chia sẻ tệp). Ảnh vẽ bằng canvas ngay trên máy, không gửi lên máy chủ; bong bóng dùng đúng màu của khung chat ở hai theme; ảnh không đọc chéo nguồn được thì vẽ ô "Ảnh". Kết quả sao chép báo ngay trong hộp thoại vì toast nằm dưới lớp hộp thoại. Nguồn: `conversation/conversationbox/snapshot/` | Người dùng chụp màn hình đoạn chat để gửi đi nơi khác hằng ngày (làm bằng chứng, khoe, hỏi ý), nhưng ảnh chụp màn hình lộ cả danh sách hội thoại, tên người và bị cắt dở; một ảnh gọn, đẹp, che được danh tính thì gửi đi yên tâm hơn | 03/11/2026 |
| Phím tắt | Phím bổ trợ theo hệ điều hành (`⌘` trên macOS, `Ctrl` nơi khác) qua một helper `shared/helpers/kbd.ts` | Phần lớn người dùng Việt dùng Windows/Linux | 07/09/2026 |
| Bảng lệnh (Ctrl+K) · chân bảng | Chân bảng gợi ý phím bằng tiếng Việt; không khớp gì thì báo "Không tìm thấy kết quả nào"; icon Lucide | Thư viện bảng lệnh nhúng chuỗi tiếng Anh và không có thông báo rỗng | 07/09/2026 |
| Ô soạn tin · nhắc cả nhóm | Trong hội thoại nhóm, gõ `@` thì mục **@All** ("Nhắc cả nhóm") đứng đầu bảng thành viên; tìm được bằng `all` hoặc tên gọi theo ngôn ngữ giao diện ("Tất cả"/"Everyone"). Chữ chèn vào tin là `@All`. Chỉ hiện khi kênh khai `outbound_mention_all` (Zalo cá nhân, nhóm Yona); nhóm Yona báo "nhắc tên" cho mọi thành viên còn trong nhóm trừ người gửi | `@All` trùng đúng chữ Zalo dùng, nên tin qua lại giữa hai bên đọc như nhau | 20/10/2026 |

## Kho sticker (console Super Admin)

| Màn | Quyết định | Lý do | Ngày |
|---|---|---|---|
| Lưới sticker | Ô 88px chỉ có ảnh, **không có chữ** trên ô: nhãn và số từ khoá nằm ở `aria-label`/`title`; sticker chưa có từ khoá chỉ mang chấm vàng 6px. Sửa nhãn, từ khoá, thứ tự, xoá gom vào menu ⋯ và ngăn chi tiết (320px ≥1280px, ngăn phủ bên phải dưới 1280px, bottom sheet dưới 768px) | Kho là bảng ảnh, người quản trị nhận sticker bằng mắt | 28/09/2026 |
| Header bộ | Xuất bản là **Switch** cạnh huy hiệu trạng thái, khoá khi bộ chưa có sticker sẵn sàng; tắt Switch thì toast "Đã chuyển về nháp" có nút **Hoàn tác**. Nút chính duy nhất là "+ Thêm sticker"; Đổi tên/Xoá bộ trong menu ⋯ | Xuất bản được bộ rỗng là lỗi; gỡ xuất bản làm người dùng mất sticker nên phải lấy lại được một chạm | 28/09/2026 |
| Điện thoại | **Hai màn** điều khiển bằng `?pack=` (danh sách bộ → chi tiết bộ, nút ‹ và Back của trình duyệt quay lại); "+ Thêm sticker" là thanh cố định đáy. Kéo đổi chỗ chỉ có trong chế độ **Sắp xếp** (menu ⋯, nhấn giữ 250ms, bấm Xong mới lưu) | Chạm giữ ngoài chế độ riêng sẽ tranh cử chỉ cuộn | 28/09/2026 |
| Trình chỉnh · vùng lấy Tuỳ chỉnh | Khung Tuỳ chỉnh gửi `fit: contain` (lấy đúng khung người dùng kéo, phần vượt biên là lề trong suốt) thay vì cover | Cover tự ôm chủ thể nên kéo khung không đổi kết quả, người dùng tưởng công cụ hỏng | 28/09/2026 |

## Bố cục theo cỡ màn

| Màn | Quyết định | Lý do | Ngày |
|---|---|---|---|
| Hai mức ngắt | `SMALL_SCREEN_BREAKPOINT = 1024`, `LARGE_SCREEN_BREAKPOINT = 1280` (một chỗ: `dashboard/constants/globals.ts`) | Ở tablet dọc 820px, danh sách + khung chat + panel ép khung chat còn 1px | 08/09/2026 |
| Màn chat dưới 1024px | **Hai màn bắt buộc**: danh sách chiếm hết bề rộng; mở hội thoại thì danh sách ẩn, header có nút "Trở về". Một chỗ: `dashboard/conversation/layoutMode.ts` | Ở 390px cột danh sách 340px đè khung chat, không mở nổi hội thoại | 08/09/2026 |

## Chủ đề màu

| Màn | Quyết định | Lý do | Ngày |
|---|---|---|---|
| Trang công khai, đăng nhập/đăng ký, console Super Admin | **Chỉ một giao diện sáng.** Không theo chế độ tối của hệ điều hành, không có nút đổi giao diện; `darkMode: []` ở cấu hình Tailwind của các bề mặt này, trang đặt cố định `color-scheme: light` | Hai bộ màu nhân đôi công nghiệm thu mà không đáng ở bề mặt ít dùng | 26/09/2026 |
| Màn chat | **Có chế độ Sáng / Tối**, mỗi người tự chọn (Hồ sơ, menu avatar, hoặc Ctrl+K); không theo chế độ hệ điều hành, lưu `users.ui_settings.color_scheme`, mặc định Sáng. Tối chỉ đổi giá trị biến màu ở `resources/scss/_dark-colors.scss`, không dùng biến thể `dark:` trong component; class `dark` đặt trên `<html>` ngay khi render để không nháy nền | Người dùng nhắn tin cả ban đêm; màu đã gom về biến nên giữ một bộ màu tối là rẻ | 09/10/2026 |
| Màn chat · phân lớp không viền | **Không dùng đường viền hay đường kẻ để tách khối.** Vùng phân biệt bằng bậc nền + khoảng cách; hover, đang chọn, ô nhập là lớp phủ trong suốt; lớp nổi (menu, popover, dialog) dùng nền trắng + `shadow-overlay`, không viền, không làm mờ nền sau. Nguồn duy nhất: biến `--surface-*`, `--shadow-overlay` ở `resources/scss/_next-colors.scss`. Ngoại lệ còn giữ đường kẻ: viền control nhỏ (checkbox, radio, công tắc), vòng trạng thái (tiêu điểm, lỗi, đang chọn), vùng thả tệp nét đứt | Giao diện nhiều khung kẻ nhìn rối và nặng; ngoại lệ là chỗ đường kẻ mang thông tin, không phải trang trí | 09/10/2026 |
| Màn chat · hình nền hội thoại | ⋮ ở đầu hội thoại → **Đổi hình nền**: 10 nền vẽ bằng CSS từ biến màu (tự đổi theo Sáng/Tối) hoặc **tải ảnh riêng** (JPG/PNG/WebP ≤ 5 MB; máy chủ thu nhỏ về cạnh dài 1920px, bỏ EXIF, lưu WebP). Hai mức: **nền mặc định cho mọi hội thoại** và **nền riêng từng hội thoại** (ghi đè mặc định); chọn là áp ngay. Bỏ nền ở mức hội thoại thì về nền mặc định. **Chỉ mình thấy**, không đồng bộ sang người kia hay cả nhóm. Nền ảnh có lớp phủ màu canvas 55%; khi có nền, vạch ngày thành viên nền đặc để luôn đọc được. Lưu ở `users.ui_settings.chat_wallpaper`, không thêm bảng; nguồn: `dashboard/conversation/wallpaper/`, `App\Services\Users\ChatWallpaperService` | Người dùng Zalo/Messenger quen cá nhân hoá khung chat; đồng bộ nền cho cả nhóm cần quyền và schema riêng nên để sau | 29/10/2026 |

## Thông báo đẩy

| Màn | Quyết định | Lý do | Ngày |
|---|---|---|---|
| Hồ sơ · Thông báo đẩy | **Ẩn** công tắc khi máy chủ không có khoá VAPID hoặc trình duyệt thiếu Push API (`isPushSupported()` ở `dashboard/helper/pushHelper.ts`) | Không hứa tính năng không chạy | 24/09/2026 |
| Tắt công tắc đẩy | Xoá luôn bản ghi phía máy chủ (DELETE `/api/v1/notification_subscriptions` theo `endpoint`) | Không đẩy tiếp vào đăng ký đã chết | 24/09/2026 |
| Đăng xuất | Gỡ đăng ký đẩy của trình duyệt (chờ tối đa 2 giây), xoá badge biểu tượng app, bỏ số ở tiêu đề tab, đóng mọi thông báo trong khay. Mọi lối đăng xuất đi qua `dashboard/helper/logout.ts` | Máy dùng chung: người sau không được nhận thông báo kèm trích tin của người trước | 24/09/2026 |
| Nội dung thông báo tin mới | Tiêu đề và nội dung cắt ngắn trước khi gửi (Web Push chở tối đa khoảng 4 KB); `tag` theo hội thoại nên mỗi hội thoại một ô trong khay, cái sau thay cái trước. Nguồn: `app/Services/Notification/PushNotificationService.php` | Bạn nhắn năm tin không thành năm thông báo; tin dài không làm hỏng cả lượt đẩy | 19/10/2026 |
| Bấm thông báo đẩy | Đưa tab Yona sẵn có lên rồi điều hướng tới hội thoại thay vì mở cửa sổ mới; thông báo tự đóng | Không mở chồng nhiều cửa sổ | 24/09/2026 |
| Kênh đẩy | Chỉ Web Push; `subscription_type: fcm` trả 422 | Chưa có app gốc | 24/09/2026 |
| Khoá VAPID | Env `VAPID_PUBLIC_KEY` + `VAPID_PRIVATE_KEY` thắng bản đã lưu; không có thì tự sinh một lần, lưu `installation_configs` (`VAPID_KEYS`, locked). Một chỗ: `VapidService` | Đổi khoá bằng env, không sửa DB tay | 24/09/2026 |
| Endpoint đăng ký đẩy | Kiểm đầu vào (`url:https`, p256dh/auth bắt buộc) + chặn SSRF (`SafeHttp`, không theo chuyển hướng) | Endpoint trình duyệt gửi lên là URL máy chủ sẽ gọi ra | 24/09/2026 |
| Bật đẩy thất bại | Câu lỗi "Không bật được thông báo đẩy…"; dịch vụ đẩy từ chối (`AbortError`) thì hiện hướng dẫn cố định dưới công tắc (Brave: bật "Use Google services for push messaging") | Brave tắt dịch vụ đẩy theo mặc định; hướng dẫn dài không đọc kịp trong toast | 24/09/2026 |
| Tiêu đề tab · biểu tượng app | Tiền tố `(N)` (quá 99 thì `99+`) và badge PWA; về 0 thì xoá. Số chưa đọc một nguồn: `dashboard/notifications/useUnreadCount.ts` | Để Yona ở tab nền vẫn thấy có tin | 24/09/2026 |

## Trang công khai, đăng ký, đăng nhập

| Màn | Quyết định | Lý do | Ngày |
|---|---|---|---|
| `/` | Trang giới thiệu hộp thư cá nhân (gom Zalo, email và bạn bè trên Yona), có nút Tạo tài khoản / Đăng nhập (người đã đăng nhập thấy "Mở Yona"). Bề mặt riêng: `resources/js/landing/**`, `resources/css/landing.css`, `tailwind.landing.config.js`, `landing.blade.php`. Chữ hiển thị ở `resources/js/landing/copy.ts` (vi + en); thẻ meta và JSON-LD chỉ lấy từ `lang/{locale}/landing.php`, trình duyệt không ghi đè. Có một câu nói thật về rủi ro kết nối Zalo không chính thức. Không ảnh chụp màn hình, không bảng giá vì chưa có gói cước | Gốc tên miền phải giới thiệu sản phẩm; hứa điều không có (giá, nhóm chat, "an toàn tuyệt đối") là mất lòng tin | 19/10/2026 |
| `/zalo-ca-nhan`, `/dat-lich-demo` | Route còn nhưng giao diện hiện trang chủ | Link cũ đã chia sẻ không thành trang lỗi, cũng không còn nói về sản phẩm cũ | 19/10/2026 |
| `/app/login`, `/app/auth/signup` | Logo là liên kết về `/`, thêm "← Về trang chủ" dưới form | Có trang chủ thì phải quay lại được | 07/09/2026 |
| Đăng ký | Bằng email hoặc Google, một lối duy nhất `PersonalSignUpService`; tạo người dùng kèm hộp thư cá nhân và kênh Yona. Email chưa xác minh thì gửi thư xác nhận | Đăng ký xong là dùng được ngay, không có bước tạo không gian làm việc | 19/10/2026 |
| Mọi mặt tiền công khai | `SetLocale` đọc `Accept-Language` cho khách vô danh, rút `vi-VN` → `vi` | Khách chưa đăng nhập không có hồ sơ để hỏi ngôn ngữ | 07/09/2026 |
| Đăng nhập bằng Google | Tài khoản đã bật 2FA vẫn phải nhập mã 2FA | 2FA là lớp bảo vệ người dùng tự bật; một lối đăng nhập không được lách qua nó | 25/09/2026 |

## Trạng thái đang tải

| Màn | Quyết định | Lý do | Ngày |
|---|---|---|---|
| Mọi bề mặt | Chờ tải dùng **một** hiệu ứng: ba khối nảy, màu theo chữ xung quanh, không vòng quay. Nguồn duy nhất `resources/js/shared/components/loader/LoaderIcon.tsx`; `Loader` là bản mang nhãn "Đang tải" (`role="status"`), `LoaderIcon` không nhãn chỉ dùng cạnh chữ "Đang…" đã hiện sẵn. Người bật giảm chuyển động thấy ba khối đứng yên so le. Skeleton giữ chỗ, chấm "đang gõ" và biểu cảm avatar không thuộc loại này | Mỗi vùng tự vẽ một kiểu quay riêng thì rối; đổi kiểu tải về sau chỉ sửa một tệp | 08/10/2026 |

## Phòng thoại nhóm

| Màn | Quyết định | Lý do | Ngày |
|---|---|---|---|
| Bố cục chung | **Tính năng và bố cục theo Discord, phong cách của Yona:** người đang ngồi liệt kê dưới dòng nhóm trong danh sách hội thoại; khối "Đã kết nối" ở đáy thanh bên (điện thoại: dải ngay trên thanh tab); màn phòng phủ vùng nội dung, thanh bên còn; thu nhỏ phòng mà có người chia sẻ màn hình thì có khung xem nhỏ. Không làm nút Hoạt động, Soundboard, không dựng bảng chọn cửa sổ riêng (trình duyệt tự hiện) | Founder duyệt mockup v6: quen tay như Discord nhưng không nhái giao diện | 20/10/2026 |
| Màu và đường nét | Theo chế độ sáng/tối người dùng chọn (màn phòng không ép tối). **Không viền, không bóng đổ ở mọi màn cuộc gọi**, chỉ bo góc theo ba bậc: nút `rounded-lg` (mặc định `Button`), khối (ô người, ô màn hình, khung xem nhỏ, hàng nút) `rounded-xl`, nhãn nhỏ `rounded-md`. Người đang nói: nhãn tên chuyển nền xanh + sóng âm, không viền quanh ô | Founder chốt "tuyệt đối không viền, toàn bộ" | 20/10/2026 |
| Không camera | Phòng thoại nhóm chỉ có mic, chia sẻ màn hình, tắt âm thanh phòng, rời phòng; **không nút camera, không chọn camera**, máy chủ không cấp quyền phát camera. Gọi có hình là cuộc gọi nhóm có chuông, loại riêng | Founder chốt 5 kiểu gọi | 21/10/2026 |
| Chia sẻ màn hình | **Chỉ là hình trực tiếp:** không phải video, không lưu, không ghi hình, không vào kho Ảnh/video của hội thoại. Khung xem nhỏ đặt góc dưới cột danh sách, xa panel Ảnh/video. Điện thoại không có nút chia sẻ (trình duyệt di động không có `getDisplayMedia`) | Lưu luồng trực tiếp thì dung lượng rất lớn; đặt cạnh kho ảnh dễ hiểu nhầm là tệp | 20/10/2026 |
| Chỉ báo phòng mở | Chỉ hiện trong danh sách (loa xanh + thời lượng, người đang ngồi, nhãn "Trực tiếp") và nút ở mũ khung chat; **không đẩy thông báo**. Cập nhật realtime gom theo nhịp 2 giây | Phòng luôn mở kiểu nhóm Zalo, không phải cuộc gọi đổ chuông | 20/10/2026 |
| Nút gọi | Ẩn mọi nút gọi khi máy chủ cuộc gọi chưa cấu hình đủ (`globalConfig.callsEnabled`) | Không hiện tính năng chưa chạy | 20/10/2026 |
| Tin phòng trong chat | **Một sự kiện một mục:** phòng đang mở là thẻ "Phòng thoại nhóm · Đang mở" (số người đang ngồi, avatar, nút Tham gia; đang ngồi trong phòng thì "Mở phòng"); phòng đóng thì chỉ còn thẻ kết thúc (tên nhóm · số người tham gia, thời lượng, hàng avatar tối đa 5 + "+N", "Xem chi tiết"), tin lúc mở phòng không vẽ nữa. Thẻ phòng đã đóng không có nút: phòng luôn mở, không phải cuộc gọi. Tin cũ chỉ lưu tổng số người thì hàng avatar dùng ô hình người trống | Founder: cùng một sự kiện thì một mục là đủ | 21/10/2026 |
| Panel thông tin khi vào phòng | Dưới 1280px panel Thông tin là lớp phủ; khi màn phòng mở thì panel nhường chỗ (không lưu là đã đóng), về lại chat thì hiện như cũ | Lớp phủ che thanh nút điều khiển phòng | 21/10/2026 |
| Nhiều phòng có tên | **Một nhóm có nhiều phòng thoại đặt tên** (tối đa 20, mỗi phòng ≤25 người, mỗi người một phòng tại một lúc). Danh sách phòng nằm ở mục "Phòng thoại" trong panel Thông tin nhóm: loa + tên, số người và ai đang ngồi, bấm dòng để vào, dòng mình đang ngồi được tô nền. **Chỉ quản trị nhóm** (trưởng/phó) có nút + tạo phòng và menu ⋯ đổi tên, xoá; không xoá được phòng đang có người hay phòng cuối cùng. Nhóm cũ có sẵn "Phòng thoại chung". **Bỏ nút "Vào phòng thoại" ở mũ khung chat**; điện thoại vào phòng qua sheet nút Gọi (liệt kê từng phòng) hoặc panel. Thẻ phòng trong chat mang tên phòng | Founder 22/10/2026: nhiều hoạt động song song không dẫm lên nhau | 27/10/2026 |
| Tắt âm thanh phòng | Có nút tai nghe tắt toàn bộ tiếng phòng phía mình (mic vẫn theo nút mic) | Thói quen Discord; ngồi phòng mà tạm không nghe | 20/10/2026 |
| Quản trị nhóm | Rê chuột vào ô người khác: tắt mic, mời ra khỏi phòng. Người bị tắt mic tự bật lại được; người bị mời ra thấy thông báo và có thể vào lại | Đúng quyết định "quản trị tắt mic hoặc đưa ra" | 20/10/2026 |

## Gọi 1-1

| Màn | Quyết định | Lý do | Ngày |
|---|---|---|---|
| Ai gọi được | Nút gọi chỉ hiện ở hội thoại 1-1 trên Yona khi hai người là bạn bè (máy chủ trả lời, kiểm lại lúc gọi). Mọi bề rộng đều có hai nút thoại và video ở mũ; trên điện thoại nút "Tìm trong hội thoại" vào menu ⋮ để tên người không bị cắt | Gọi 1-1 chỉ giữa bạn bè, một chạm như Zalo/Messenger; menu chọn kiểu gọi làm thiếu nút gọi video | 21/10/2026 |
| Đang gọi đi | **Một dải gọn, không phải màn hình:** máy tính dưới mũ khung chat (đang xem trang khác thì nổi góc dưới phải), điện thoại ở đáy màn trong tầm ngón cái. Bấm tên trên dải mở màn gọi lớn | Khung chat vẫn đọc, gõ được trong lúc chờ; màn lớn trống không có nghĩa | 20/10/2026 |
| Cuộc gọi đến | Máy tính: thẻ nổi góc dưới phải; điện thoại: bottom sheet sẵn có, **vuốt lên** mở màn gọi lớn. Hàng trên: ảnh, tên, kiểu gọi, nút phụ Nhắn tin mờ; hàng dưới **ba nút bằng nhau có chữ Nghe · Video · Từ chối**, Từ chối ngoài cùng bên phải (32px máy tính, 44px điện thoại) | Founder duyệt mockup màn đổ chuông; nút cúp máy vẫn bên phải | 21/10/2026 |
| Màn gọi lớn | Gọi đến: quả cầu ôm ảnh người gọi, bảng dưới có tên, nút phụ Nhắn tin và ba nút 64px có chữ **Nghe · Video · Từ chối** (Nghe vào bằng tiếng, Video vào và bật camera; bỏ nút "Chỉ nghe tiếng"). Đang nói: tên, số đếm kèm sóng âm ở giữa, quả cầu ôm ảnh tròn, lưới 3×2 (Tắt tiếng, Camera, Loa / Nhắn tin, Kết thúc, Thiết bị), Kết thúc ở giữa hàng dưới | Founder đưa mẫu bố cục | 20/10/2026 |
| Quả cầu âm thanh | Hàng trăm sợi mảnh, mờ, gấp thành dải dọc mép trong; sáng và lún sâu theo âm lượng người đang nói; màu teal theo nền sáng/tối. Vẽ bằng three.js, tải lười riêng màn gọi; máy không có WebGL hoặc chọn giảm chuyển động thì hiện quầng tĩnh | Founder chọn kiểu "mỏng, mờ, thanh lịch"; không để trang khác tải three.js | 20/10/2026 |
| Thẻ cuộc gọi | **Một thẻ `CallMessage` theo mẫu founder:** tin đi (bên phải, nền tin của mình) / tin đến (bên trái), ô biểu tượng tròn 38px, tiêu đề, dòng phụ, nhãn trạng thái góc phải, rộng 320px và co theo chỗ trống (nhãn tự xuống dòng khi thẻ hẹp). Đã nói: "Cuộc gọi đến" / "Bạn đã gọi đi" · "Đã kết nối · 12 phút 46 giây", nhãn xanh lá. Nhỡ (mình nhỡ, hoặc người nhận không trả lời) và thất bại (người nhận từ chối/bận): thẻ đỏ rất nhạt, nút "Gọi lại" đỏ cả hàng. Mình từ chối / mình huỷ: thẻ trung tính, Gọi lại xám. Cuộc gọi không rõ hướng (tin cũ) dùng biến thể "Đã kết thúc" xanh dương. Thời lượng chỉ hiện khi đã kết nối; giờ gửi theo lịch sử chat (rê chuột) | Đỏ chỉ dành cho nhỡ/thất bại; một thẻ chung mọi kênh (Yona, Zalo) | 21/10/2026 |
| Màu cuộc gọi 1-1 | Cuộc gọi 1-1 đã kết nối dùng **xanh lá** (ô biểu tượng và nhãn "Đã kết nối" `n-teal`); xanh dương chỉ cho cuộc gọi cũ không rõ hướng, tím cho phòng nhóm, đỏ cho nhỡ/thất bại | Founder chốt | 21/10/2026 |
| Chi tiết cuộc gọi | Hàng "Xem chi tiết ›" trên thẻ (cuộc gọi đã kết nối, phòng nhóm) mở hộp `Dialog`: người gọi → người nhận, thoại/video, ngày, giờ đổ chuông, giờ nghe máy, giờ kết thúc, thời lượng, kết quả; phòng nhóm thay bằng tên nhóm, giờ mở phòng và danh sách người đã vào. Cuộc gọi 1-1 có nút Gọi lại cạnh Đóng (bấm thì hộp đóng, màn gọi mở). Thẻ nhỡ/thất bại giữ hàng "Gọi lại". Tin cũ thiếu mốc giờ hiện "—" | Theo mẫu founder | 21/10/2026 |
| Lời trên thẻ | Máy chủ lưu dữ liệu có cấu trúc (`content_attributes.call`: hướng, kết cục, thời lượng); lời dịch lúc hiển thị theo ngôn ngữ người đọc. `content` chỉ còn cho tìm kiếm | Tin nhóm lưu một bản cho mọi thành viên, ghi sẵn một ngôn ngữ là sai với người đọc khác | 21/10/2026 |
| Danh sách hội thoại | Dòng xem trước tin cuộc gọi có biểu tượng theo loại (gọi đến/đi, video, nhỡ, phòng nhóm); mình nhỡ thì chữ và biểu tượng đỏ "Đã nhỡ cuộc gọi" | Theo mẫu; cuộc gọi nhỡ phải nổi bật | 21/10/2026 |
| Đổ chuông | 45 giây không nghe thành cuộc gọi nhỡ, chung cho gọi 1-1 và gọi nhóm (khai một chỗ: `config/calls.php` `ring_seconds`). Người nhận còn được báo bằng Web Push khi tab ẩn/đóng; mở app hoặc tải lại trang giữa lúc đổ chuông thì chuông hiện lại | Đúng kế hoạch phase 6; tải lại trang không làm lỡ cuộc gọi | 20/10/2026 |
| Thẻ đổ chuông | Thẻ gọn (máy tính góc dưới phải, điện thoại bottom sheet) và màn lớn dùng chung cho gọi 1-1 và gọi nhóm (`RingingCall.tsx`): ảnh, tên, kiểu gọi, ai đã vào (gọi nhóm), ba nút bằng nhau Nghe · Video · Từ chối | Founder duyệt mockup | 21/10/2026 |
| Mỗi người một cuộc gọi | Vào phòng thoại, cuộc gọi nhóm hay cuộc 1-1 thì tự rời chỗ đang ở, không hỏi; rời cuộc 1-1 là cúp máy. Đang ở phòng thoại hay cuộc gọi nhóm vẫn nhận chuông 1-1; chỉ đang trong một cuộc 1-1 khác mới báo bận | Founder chốt "join kênh này thì kênh kia tự out" | 21/10/2026 |
| Gọi video | Người kia bật camera: hình họ phủ toàn màn, lớp tối mờ trên/dưới giữ chữ và nút đọc được, nút thường thành kính mờ, quả cầu ẩn. Camera của mình là ô nhỏ góc dưới phải ngay trên lưới nút (lật gương). Người kia tắt camera thì quay về quả cầu | Theo mẫu bố cục founder đưa | 20/10/2026 |

## Gọi nhóm có đổ chuông

| Màn | Quyết định | Lý do | Ngày |
|---|---|---|---|
| Lối vào | Máy tính: mũ khung chat nhóm có ba nút cạnh nhau: tai nghe (phòng thoại), gọi thoại, gọi video. Điện thoại: một nút Gọi mở sheet ba lựa chọn (Gọi thoại cả nhóm · Gọi video cả nhóm · Vào phòng thoại) để tên nhóm còn chỗ. Cuộc gọi đang diễn ra thì nút nổi màu teal và bấm là vào cuộc đó | Founder duyệt phương án B | 21/10/2026 |
| Ai gọi, ai nghe | Thành viên nào cũng gọi được, chuông đổ tới cả nhóm, ai vào trước được trước (tối đa 50). 45 giây không nghe là nhỡ với người đó; cuộc gọi còn thì vẫn tự vào sau được và thành "đã nghe". Một người rời không kết thúc cuộc gọi | Founder chốt | 21/10/2026 |
| Người gọi | Bấm gọi là vào màn gọi lớn ngay (như phòng thoại), có camera; thu nhỏ thì thành khối "Đã kết nối" | Luôn mở màn gọi lớn trước, chỉ thu nhỏ khi bấm | 21/10/2026 |
| Tin trong chat | **Một sự kiện một mục:** đang diễn ra là thẻ "Cuộc gọi nhóm thoại/video" nền teal ("N người trong cuộc gọi", avatar người đang ở trong, nút Tham gia; đang ở trong thì "Mở cuộc gọi"); xong thì chỉ còn thẻ kết quả (tên nhóm · số người tham gia · thời lượng, avatar, Xem chi tiết có Gọi lại; không ai nghe thì chỉ nhãn "Không ai nghe", không đếm người). Dòng trên thẻ không nhắc tên người khởi tạo vì tên đã đứng đầu cụm | Founder: bỏ lặp tên, lặp thông tin | 21/10/2026 |
| Vị trí tin cuộc gọi nhóm | Tin "X đã mở phòng thoại", thẻ phòng thoại nhóm, tin và thẻ cuộc gọi nhóm **nằm theo người khởi tạo như tin nhắn thường**: mình khởi tạo thì bên phải, người khác thì bên trái kèm avatar và tên. Không căn giữa; tin liên tiếp của cùng người gộp cụm như tin nhắn thường (tên ở mục đầu, avatar ở mục cuối). Máy chủ ghi người mở phòng / người gọi làm người gửi của tin hoạt động đó | Founder: "các tin nhóm vẫn hiển thị ở đúng vị trí của người khởi tạo" | 21/10/2026 |


## Chất lượng cuộc gọi và chuẩn portal (22/10/2026)

| Phần | Quyết định | Cơ sở |
|---|---|---|
| Chuẩn UI | Vô hiệu hóa skill `yona-ui`; dùng component và token portal hiện có. Nguồn danh sách token là `docs/portal-ui.md` | Founder yêu cầu trong phiên triển khai |
| Chia sẻ màn hình | Tối thiểu 1080p60. Nguồn không capture được thì báo không đáp ứng, không âm thầm hạ profile. Số thực gửi/nhận dưới yêu cầu được thể hiện bằng lớp phủ cảnh báo | Founder chốt mức tối thiểu |
| Phòng đông | Hiện avatar cho camera ngoài ngân sách 8 video hoặc 4 thumbnail khi xem màn hình; vẫn giữ âm thanh mọi người. Ưu tiên người nói gần đây, tránh đổi video theo từng frame âm lượng | Giảm số decoder và giữ chất lượng màn hình chính |
| Thiết bị phát | Dùng lựa chọn thiết bị thật từ browser. Nơi không hỗ trợ thì chỉ dẫn dùng lựa chọn của hệ điều hành; không gắn nhãn loa ngoài cho thao tác tắt âm thanh | Năng lực web khác app native; không có nút giả |
| Cài đặt | Một component CallSettings dùng chung màn phòng và màn 1-1; VolumeControl dùng cho đầu ra chung và từng người | Không lặp cấu trúc UI theo kiểu gọi |
| Thẻ hoạt động gọi | Mọi tin có dữ liệu call đều là thẻ; snapshot chưa có thì đang cập nhật. Tin hoạt động khác vẫn dùng component Activity | Founder chỉ ra dòng chữ thay cho thẻ ở local, task 270 |
| Dữ liệu phân tích | Giữ số liệu kỹ thuật đã duyệt, không tự xóa sau 30 ngày; không ghi nội dung media | Founder duyệt schema và yêu cầu giữ lại để phân tích |

### Scene cuộc gọi khi điều hướng và số đo video (22/10/2026)

Chuyển kênh/hội thoại thu nhỏ màn gọi, giữ phiên media; mini player mở lại màn live. Gọi 1-1 có chia sẻ dùng cùng scene live với nhóm. Các nút lớn dùng chung CallActionGrid; chọn thiết bị dùng SelectInput của portal. Trên điện thoại, ô người tham gia giữ tỷ lệ vuông và cuộn khi nhiều hàng.

Số FPS preview được đo từ video đang hiển thị, độc lập với FPS/bitrate RTP gửi hoặc nhận. Khi không có người xem hoặc encoding tạm ngừng, giữ số truyền thực tế và ghi rõ trạng thái; không coi FPS gửi 0 là preview đứng. Mục tiêu 1080p60 không đổi; mẫu active chưa đạt vẫn cảnh báo. Chi tiết nghiệm thu và giới hạn nằm ở reports/call-scenes-audit-20261022.md.

Bố cục người tham gia trên phone: hai người xếp dọc và tự giới hạn kích thước theo chiều cao vùng nội dung để giữ ô vuông; 3–4 người dùng hai cột, từ 5 người dùng ba cột. Hàng cuối căn giữa; khi không đủ chỗ thì cuộn. Kích thước dùng CSS container của vùng gọi, không thêm timer đo layout.

## Khung ứng dụng (27/10/2026)

**Màu nút chính:** nền `n-brand` là `#086DE0` ở cả hai theme để chữ trắng đạt 4.91:1 (WCAG AA). Chữ màu brand trên bề mặt dùng thang `blue-11` (tối là `#7EB6FF`), vì một màu xanh không thể vừa làm nền cho chữ trắng vừa làm chữ trên nền tối đạt 4.5:1.

**Thanh tab điện thoại:** 5 ô theo thứ tự Hộp thư · Bạn bè · Tìm kiếm · Thông báo · Cài đặt (tối đa 5 để mỗi ô rộng 75px ở 375px). Tìm kiếm mở bảng lệnh Ctrl+K; Thông báo mở bảng của chuông và mang số chưa đọc; Cài đặt mở màn Cài đặt ở danh mục (hồ sơ, trạng thái, các trang cài đặt, phím tắt, đăng xuất), chọn mục nào mới vào trang đó, ✕ ở danh mục thoát Cài đặt. Bỏ ô "Thêm": ngăn kéo sidebar không còn mở trên điện thoại vì mọi thứ trong đó đã có chỗ khác (lọc kênh ở hàng chip của danh sách). Riêng sắp xếp, ẩn, đổi tên kênh hiện chỉ có ở sidebar máy tính. Thứ tự tab có thể đổi khi founder muốn.

**Ô tìm kiếm:** mọi ô tìm trong app dùng một `SearchField` (cao 36px, 40px trên điện thoại, chữ 15px, icon 18px, ESC xoá từ khoá, ô rỗng thì ESC đi tiếp). Mỗi ô nói rõ tìm gì: sidebar "Tìm kiếm" + Ctrl K là tìm toàn cục (bảng lệnh), danh sách "Tìm hội thoại", trong hội thoại "Tìm trong hội thoại này" (hiện "Đang tìm…", số kết quả, tô vàng từ khớp), Bạn bè "Tìm bạn bè", Cài đặt "Tìm mục cài đặt". Phím "/" đặt con trỏ vào ô tìm hội thoại khi không đang gõ.

**Hộp báo tin mới trong trang:** khi tab Yona đang hiện, thông báo mới (theo các tick "Thông báo đẩy" ở Tuỳ chọn thông báo; lời mời kết bạn luôn báo) hiện thành hộp báo của Yona: logo + tên Yona, ảnh và tên người gửi, đoạn trích, nút "Mở hội thoại", tự ẩn sau 8 giây (rê chuột thì giữ), tối đa 3 hộp. Người dùng chọn góc (mặc định trên phải) hoặc **Tắt hộp báo trong trang** ở Tuỳ chọn thông báo, lưu `ui_settings.message_toast_position` (giá trị `off`); tắt thì chỉ còn chuông và thông báo đẩy khi tab ẩn. Điện thoại luôn hiện trên cùng để không che thanh tab. Đang mở đúng hội thoại đó thì không báo. Service worker bỏ thông báo hệ điều hành khi có tab `/app/` đang hiện; tab ẩn hoặc đã đóng thì thông báo đẩy như cũ.

**Trang đăng nhập/đăng ký:** nền sáng chuyển nhẹ từ `n-blue-3` xuống `n-surface-canvas` (bỏ ảnh nền mờ tối), thẻ `bg-n-surface-panel rounded-xl shadow-overlay` không viền, rộng tối đa 440px. Trong thẻ: logo, tiêu đề, một dòng mô tả, nút Google, "hoặc", ô nhập có nhãn, nút chính rộng hết thẻ, dòng chuyển trang ("Chưa có tài khoản? Tạo tài khoản") và "Về trang chủ" ở cuối. Giữ đúng trường của Yona; đăng ký đổi "Email công việc" thành "Email" vì Yona là hộp thư cá nhân. Mọi trang auth dùng chung `authCard` nên quên mật khẩu, đặt lại mật khẩu, lời mời cùng đổi theo.

## Gỡ CRM khỏi giao diện (27/10/2026)

Founder chốt: tính năng dành cho đội ngũ doanh nghiệp (nhân viên, team, phân công, chính sách chỉ định, báo cáo, chiến dịch, tự động hoá, macro, bot, tích hợp, trung tâm trợ giúp, thư mục/phân khúc) không còn bề mặt nào người dùng thấy hoặc chạm được. Chỉ gỡ giao diện; backend, route API và bảng giữ nguyên.

- **Một công tắc giao diện:** `PRODUCT_FEATURE_VISIBILITY` trong `resources/js/shared/helpers/productVisibility.ts`. Mọi chỗ ẩn (menu, Ctrl+K, tab cài đặt hộp thư, bước wizard, tuỳ chọn thông báo, ảnh người phụ trách trên thẻ, tin hoạt động) đọc cờ ở đây; bật lại cờ là hiện lại.
- **URL trực tiếp:** middleware `RedirectHiddenPages` (alias `account.hidden_pages`) đưa trang CRM về hộp thư `/app/accounts/{id}/dashboard`, kể cả trang chờ port (`account_view`). Bước "gán nhân viên" của wizard tạo hộp thư chuyển thẳng sang bước Hoàn tất.
- **Không còn tự gán (28/10/2026):** hội thoại mới không gán cho ai. Báo hội thoại mới (`conversation_assignment`) và báo tin đến (`assigned_conversation_new_message`) gửi thẳng cho chủ hộp thư (`Account::owner()`, quản trị đầu tiên của account); giữ hai loại này để tuỳ chọn email/push đã lưu vẫn đúng. Hội thoại do chính chủ hộp thư mở và tin đi không báo; hội thoại ở mục Yêu cầu chỉ báo tin đến. Người dùng chỉ thấy lời "Có hội thoại mới" / "Có tin nhắn mới"; báo cho cả hộp thư, nhắc tên và hội thoại tham gia (tính năng nhiều người) ẩn khỏi Tuỳ chọn thông báo; "Kêu với: chỉ hội thoại giao cho tôi" bỏ, tuỳ chọn cũ rơi về "mọi hội thoại".
- **Tin hoạt động:** không sinh tin "Chỉ định/Phân công … bởi …" nữa (cờ tài khoản `assignment_activity_messages`, mặc định tắt). Tin đã lưu của gán người, team, trạng thái, độ ưu tiên ẩn khỏi dòng chat bằng `withoutHiddenActivities`: tin cũ không mang `content_attributes` nên nhận theo mẫu câu của mọi ngôn ngữ (heuristic theo `CONVERSATIONS.activity.*`); dữ liệu không xoá.
- **Giữ lại (founder chốt 29/10/2026):** trạng thái sẵn sàng (Trực tuyến/Bận/Ngoại tuyến) và "Tự động đánh dấu ngoại tuyến" ở đầu Cài đặt là tính năng của hộp thư cá nhân, không thuộc phần CRM đã gỡ. Tab "Giờ làm việc" của hộp thư để nguyên.

## Kênh tài khoản cá nhân (29/10/2026)

- **Một người, một hội thoại liền mạch:** bỏ hẳn "Điều hướng hội thoại" (tạo hội thoại mới hay mở lại hội thoại cũ) ở mọi kênh. Tin mới luôn vào hội thoại gần nhất của người đó, hội thoại đã xong thì tự mở lại, như app chat. Cột `inboxes.lock_to_single_conversation` còn trong DB nhưng không còn được đọc.
- **Tên hộp thư theo tên tài khoản:** với Zalo và Messenger cá nhân, ô tên hộp thư không bắt buộc; để trống thì hộp thư lấy tên tài khoản và đổi theo khi tài khoản đổi tên. Tên chủ hộp thư tự đặt thì giữ nguyên.
- **Ảnh hộp thư theo ảnh tài khoản:** kênh khai `profile_avatar` không còn ô "Hình đại diện kênh" để tải tay; ảnh lấy từ tài khoản và hiện ở thẻ phiên đầu trang cài đặt.
- **Messenger cá nhân đăng nhập bằng mật khẩu:** Meta không có đăng nhập QR cho tài khoản cá nhân; màn kết nối bắt đọc cảnh báo (phiên không chính thức, có thể bị khoá, mật khẩu chỉ dùng một lần, nên bật 2FA) trước khi nhập email/SĐT và mật khẩu; bước tiếp theo (mã 2FA, duyệt trên thiết bị khác, xác minh) vẽ theo bước Meta trả về.


## Dọn thông báo theo kênh (29/10/2026)

- **Bộ lọc kênh trong chuông:** hàng chip kênh (dùng chung `FilterChip`/`InboxFilterChip` với hàng chip của danh sách hội thoại) nằm ngay dưới tiêu đề bảng Thông báo, chọn được nhiều kênh; "Mọi kênh" = không lọc. Chọn chip thay vì menu thả xuống vì bảng chuông cuộn bên trong, menu nổi bị cắt khi danh sách ngắn, và chip chạm 44px trên điện thoại. Bộ lọc giữ nguyên khi đổi tab Chưa đọc/Tất cả và khi đóng mở lại chuông trong phiên.
- **Hai nút áp đúng bộ lọc:** "Đánh dấu đã đọc" và "Xóa" ở đầu bảng; không lọc thì áp mọi kênh như trước. Đánh dấu đã đọc tắt cả chấm chưa đọc của hội thoại trong các kênh đó (chuông đếm cả hai), kênh khác giữ nguyên. Xóa chỉ xoá thông báo, chấm chưa đọc của hội thoại vẫn còn cho tới khi đọc. Không hỏi xác nhận, giống trang thông báo đầy đủ.
- **Menu từng kênh ở sidebar máy tính:** chuột phải vào kênh, hoặc nút ba chấm hiện khi rê chuột (luôn hiện trên màn cảm ứng), có "Đánh dấu đã đọc thông báo của kênh này". Điện thoại không mở ngăn kéo sidebar nên dùng bộ lọc trong chuông.

## Hồ sơ người dùng Yona trong hộp thư người khác (01/11/2026)

- Người dùng đổi tên, `@username` hoặc ảnh thì mọi hộp thư đang có họ đổi theo, kể cả hội thoại cũ. Ảnh đọc thẳng từ hồ sơ nên hiện ngay; tên cập nhật theo lô ở nền và **không đẩy realtime**: người đang mở hộp thư thấy tên mới ở lần tải danh sách kế tiếp. Chấp nhận độ trễ này để một người có hàng nghìn bạn đổi tên không bắn hàng nghìn sự kiện.

## Màu bong bóng tin đến (03/11/2026)

- Tin đến hiện trên bong bóng **trắng có viền mảnh** (`bg-n-solid-1 border border-n-weak`), thay cho nền xám. Founder chốt: nền khung chat gần như trắng, nên bong bóng xám trông lệch, còn bong bóng trắng làm nội dung nổi hơn. Viền mảnh để bong bóng không chìm vào nền. Chế độ tối dùng cùng token nên vẫn sáng hơn nền một bậc. Bong bóng email chưa đổi.

## Nén ảnh khi lưu (03/11/2026)

- Ảnh tĩnh nặng hơn 500 KB hoặc cạnh dài hơn 2560 px được thu về 2560 px và nén **JPEG chất lượng 82** khi lưu; ảnh có vùng trong suốt giữ PNG. Không giữ bản gốc. Founder chốt JPEG thay vì WebP vì kênh nào cũng nhận (WhatsApp, email Outlook không nhận WebP), nên gửi ra kênh ngoài không phải chuyển đổi. GIF và ảnh động giữ nguyên. Thông tin EXIF (gồm vị trí chụp) bị bỏ sau khi xoay ảnh theo EXIF. Thông số đổi bằng env `ATTACHMENT_IMAGE_*`.

## Lịch trò chuyện (03/11/2026)

- **Nằm trong thanh tìm của hội thoại:** nút lịch đứng cạnh nút đóng của thanh "Tìm trong hội thoại", như các app chat lớn đặt "nhảy tới ngày" cạnh ô tìm. Không thêm nút riêng lên đầu hội thoại để đầu hội thoại trên điện thoại không chật thêm. Máy tính mở popover dưới thanh tìm, điện thoại mở bottom sheet.
- **Ngày tô theo số tin:** bốn mức xanh, so với ngày nhắn nhiều nhất của chính hội thoại đó, để hội thoại ít tin cũng có ngày đậm. Ngày không có tin bấm không được. Lịch mở sẵn ở tháng có tin gần nhất, không lùi quá tháng có tin đầu tiên, không tiến quá tháng hiện tại.
- **Bấm ngày là nhảy tới tin đầu tiên của ngày đó** (tô sáng như kết quả tìm), tin cũ chưa tải vẫn tới được. Ngày tính theo múi giờ trình duyệt, cùng múi giờ với mốc thời gian trên dòng chat. Tin hoạt động không tính.
- **Tóm tắt dưới lịch:** "Nhắn với nhau từ …" (bấm để về tin đầu tiên), tổng số tin và số ngày có nhắn, chuỗi ngày nhắn liền dài nhất. Không đặt tên thành "thống kê" vì đây là kỷ niệm của cuộc trò chuyện, không phải báo cáo.

## Nháp trong danh sách hội thoại (03/11/2026)

- Hội thoại còn chữ soạn dở chưa gửi thì dòng xem trước đổi thành **"Nháp: …"** (chữ "Nháp" màu đỏ), thay cho tin cuối, như các app chat quen dùng. Chỉ nháp trả lời mới hiện; ghi chú riêng soạn dở thì không.
- Hội thoại đang mở không hiện "Nháp" vì ô soạn đã nằm ngay đó; ô tìm hội thoại đang khớp theo tin thì dòng xem trước vẫn là tin khớp.
- Nháp giữ trong trình duyệt như trước (không đồng bộ giữa máy), nhưng tab khác của cùng trình duyệt thấy ngay. Nháp chỉ lưu chữ người dùng gõ: chữ ký tự gắn khi mở lại, nên ô soạn chỉ có chữ ký không tính là nháp.

## Tạm dừng thông báo và giờ yên lặng (03/11/2026)

- **Nút tạm dừng nằm trong chuông**, không trong menu hồ sơ: chuông là nơi người dùng nghĩ tới khi thông báo làm phiền. Chọn nhanh 30 phút, 1 giờ, 2 giờ, hoặc tới 8 giờ sáng (hôm nay nếu chưa tới 8 giờ, không thì sáng mai). Không có tuỳ chọn "cho tới khi tôi bật lại" để không ai quên bật và lỡ tin cả ngày.
- **Giờ yên lặng hằng ngày** ở Hồ sơ → Tuỳ chọn thông báo, chọn giờ theo bước 30 phút, khung qua nửa đêm được (22:00 → 07:00). Múi giờ lấy theo máy lúc chỉnh, đi công tác thì chỉnh lại là theo giờ nơi mới.
- **Im lặng chứ không chặn:** trong lúc tạm dừng Yona không đẩy thông báo ra máy, không gửi email báo tin, không kêu âm báo; thông báo vẫn vào chuông, tin vẫn vào hộp thư, hộp báo tin mới trong trang vẫn hiện vì người dùng đang tự nhìn vào Yona. Cuộc gọi vẫn đổ chuông như thường.
- **Luôn thấy là đang im lặng:** chuông (sidebar và thanh tab điện thoại) đổi sang chuông gạch, bảng chuông và thẻ cài đặt có dải vàng "Tạm dừng thông báo đến …" kèm "Bật lại"; trong giờ yên lặng dải có "Đổi giờ" mở thẳng thẻ giờ yên lặng (kể cả trên điện thoại).

## Nhắc tôi sau (04/11/2026)

- **Hẹn nhắc thay cho "tạm ẩn" kiểu đội ngũ:** menu ⋯ của thẻ hội thoại và menu ⋮ của khung chat có **"Nhắc tôi sau…"**. Hộp chọn hiện mốc nhanh kèm giờ cụ thể (Sau 1 giờ, Sau 3 giờ, Tối nay 20:00, Sáng mai hoặc sau nửa đêm là Sáng nay 09:00, Cuối tuần này, Đầu tuần sau), xếp theo thời gian, mốc đã qua hay trùng nghĩa thì ẩn; dưới cùng là ô chọn ngày giờ. Mọi hẹn đều có giờ: không có "tới khi họ trả lời" vì như vậy là quên luôn.
- **Hẹn xong hội thoại rời hộp thư**, sang mục **"Đã hẹn nhắc"**: một dòng nhẹ (nền xám, đồng hồ vàng) dưới dải "chờ bạn trả lời", vì đây là việc mình tự gác lại chứ không phải ai đang chờ. Bấm để xem riêng, sắp tới giờ trước, thẻ có nhãn "Nhắc …". Danh sách thường dùng trạng thái lọc `active` (không chờ chấp nhận, không đang hẹn).
- **Tới giờ** hội thoại quay lại **đầu** danh sách như vừa có tin, kèm thông báo "Đến giờ nhắc" ở chuông, hộp báo tin mới và thông báo đẩy. Thông báo này **luôn được đẩy, không cần bật trong cài đặt**, vì chính người dùng đã hẹn; tạm dừng thông báo / giờ yên lặng vẫn chặn như mọi thông báo khác. Người nhận là người phụ trách hội thoại, không có thì chủ hộp thư.
- **Tin mới của họ đến trước giờ hẹn thì hội thoại về sớm** (giữ cách mở lại khi có tin đến sẵn có). Tin trong nhóm Yona lưu một bản chung nên không gọi dòng nhóm của mình về sớm; nhóm chờ đúng giờ.
- Đổi giờ hoặc **Bỏ hẹn nhắc** từ menu ⋯ của thẻ trong mục Đã hẹn nhắc hoặc menu ⋮ khung chat. Lời báo lỗi giờ đã qua là chữ của Yona, không dùng bong bóng kiểm tra của trình duyệt (lệch ngôn ngữ).

## Hoàn tác gửi (04/11/2026)

- **Tắt mặc định, người dùng tự bật** ở Hồ sơ → **Hoàn tác gửi** (5, 10 hoặc 30 giây). Hộp thư là nơi trò chuyện thời gian thực, giữ mọi tin vài giây mà không hỏi là đổi nhịp chat của mọi người; ai hay gửi nhầm, nhất là email, thì bật.
- **Khác thu hồi:** thu hồi chỉ xoá tin đã tới (bên kia có thể đã đọc, đã nhận thông báo trên điện thoại, email thì không thu hồi được). Hoàn tác gửi giữ tin ở máy, rút lại trong lúc chờ thì không có gì rời Yona, kênh nào cũng vậy.
- Bấm Gửi: bong bóng hiện ngay như mọi tin đang gửi, ô soạn trống ngay; trên ô soạn có dải đếm lùi **"Tin sẽ gửi sau N giây"** kèm chữ của tin, **Gửi ngay** và **Hoàn tác**. Gửi nhiều tin liền thì dải làm việc với tin mới nhất, ghi số tin đang chờ.
- **Hoàn tác** bỏ bong bóng, trả chữ và tệp đính kèm về ô soạn; đang gõ dở tin khác thì chữ cũ đứng trước, phần đang gõ nối sau. Tin đang trả lời (trích dẫn) và cc/bcc của email không được trả lại.
- Rời hội thoại trong lúc chờ thì tin vẫn đi đúng hội thoại của nó. Đóng tab khi còn tin đang chờ thì trình duyệt hỏi lại, vì đóng là tin đó mất.
- Ghi chú riêng và ghi âm luôn gửi ngay: ghi chú không tới ai, ghi âm đã có bước nghe lại trước khi gửi.

## Bạn đang đợi họ (04/11/2026)

- **Chiều ngược của "chờ bạn trả lời":** hội thoại một-một mà tin cuối là của mình và là **câu hỏi hay lời nhờ** (có dấu "?", kết bằng "không/chưa/nhỉ/hả/à…", hoặc "giúp mình/em…", "cho em biết", "báo lại"), quá **4 giờ** chưa được đáp, trong 7 ngày gần đây. Tin cảm ơn, chào, báo xong việc không tính: dữ liệu thật cho thấy phần lớn tin đi cuối là lời khép lại tự nhiên, đưa hết vào thì danh sách thành nhiễu. Nhóm không tính (giống chờ trả lời), tin của bot, tự động hoá, chiến dịch không tính.
- **Một dòng nhẹ, không phải dải màu:** "Bạn đang đợi Lan · 2 ngày" nằm giữa dải vàng chờ bạn trả lời và dòng Đã hẹn nhắc, nền xám như dòng hẹn nhắc, vì đây là việc của người khác, không gấp bằng người đang chờ mình. Bấm để xem riêng, đợi lâu nhất trước.
- **Hỏi lại** (menu ⋯ của thẻ trong danh sách này): mở hội thoại với lời nhắc khéo soạn sẵn trong ô soạn ("Bạn xem giúp mình tin nhắn trên chưa?"). **Không tự gửi**: người dùng sửa giọng cho hợp người nhận rồi tự bấm Gửi. Đã có nháp thì giữ nguyên nháp, không ghi đè. Ở thẻ của hội thoại đang mở thì không có Hỏi lại vì ô soạn đã nằm ngay đó.
- **Không đợi nữa** bỏ hội thoại khỏi danh sách, nhớ theo **tin đang đợi** (lưu trong cài đặt của người dùng, không đổi dữ liệu hội thoại): mình hỏi câu mới thì hội thoại quay lại. Họ trả lời là tự rời danh sách ngay, không cần bấm gì.

## Mã QR và link kết bạn (04/11/2026)

- **Mỗi người có một link kết bạn `yona.vn/@username`** và mã QR của link đó. Nút **"Mã QR của tôi"** nằm cạnh "Thêm Bạn" ở trang Bạn bè (điện thoại chỉ hiện biểu tượng QR). Hộp mở ra có mã QR lớn (logo Yona ở giữa, mức sửa lỗi cao), tên, @username, link; nút **Sao chép link**, **Tải ảnh** và **Chia sẻ** (chỉ hiện trên máy có bảng chia sẻ). Ảnh tải về/chia sẻ là một thẻ trắng có QR, tên, @username và dòng "Quét để kết bạn trên Yona", để in hay gửi qua kênh khác vẫn đọc được.
- **Người quét mã bằng camera điện thoại là tới trang `/@username`**, cùng khung với trang mời vào nhóm: ảnh, tên, @username và đúng một việc tiếp theo theo quan hệ hai người: **Kết bạn** / **Chấp nhận kết bạn** (họ đã mời mình trước) / đã gửi lời mời / đã là bạn bè, luôn kèm **Nhắn tin** (mở hội thoại gần nhất, chưa từng nhắn thì mở khung soạn tin mới). Mở link của chính mình thì thấy lời nhắc gửi link cho người khác và nút Mở Yona.
- **Khách chưa có tài khoản** thấy "Tạo tài khoản để kết bạn" / "Tôi đã có tài khoản"; đăng nhập (hoặc đăng ký rồi chọn @username) xong quay lại đúng trang đó để bấm Kết bạn. Không tự gửi lời mời thay người dùng sau khi đăng nhập.
- **Riêng tư:** trang chỉ lộ tên, ảnh và @username, đúng những gì ô tìm người đã trả cho mọi người dùng; không có giới thiệu, ngày tham gia hay bạn bè. Trang gắn `noindex` để máy tìm kiếm không gom danh bạ. Link sai hoặc người đã đổi @username thì báo "Không tìm thấy người này" và xin link mới.
- Lời báo sao chép nằm ngay trong hộp (dưới link), không dùng toast vì toast nằm dưới lớp hộp thoại.

## Bạn chung (04/11/2026)

- **Bạn chung hiện ở nơi cần quyết định có nhận lời một người hay không:** dòng lời mời kết bạn (đã nhận và đã gửi), hồ sơ người dùng Yona (dưới @username) và trang link kết bạn `/@username` khi đã đăng nhập. Hiện mặt tối đa 3 người chồng lên nhau và câu "Lan và Minh là bạn chung" / "Lan, Minh và 3 người khác là bạn chung".
- **Trong danh sách lời mời, có bạn chung thì dòng phụ là "2 bạn chung"** thay cho "Muốn kết bạn với bạn": tiêu đề nhóm đã nói đây là lời mời, và điện thoại chỉ đủ chỗ cho một ý.
- **Chỉ lộ người mà người xem vốn đã là bạn**, không mở danh sách bạn bè của ai; khách chưa đăng nhập không thấy bạn chung.
- Trang căn giữa (link kết bạn) xếp mặt ở trên, câu ở dưới, căn giữa; hồ sơ xếp cùng một hàng.

## Ô soạn tin một hàng (04/11/2026)

- **Một hàng duy nhất:** (+) · ô gõ · emoji · sticker · ghi âm · gửi, mọi nút tròn. Ô soạn thu gọn cao khoảng 50px thay vì khoảng 100px khi các nút nằm ở hàng riêng bên dưới, dành chỗ cho tin nhắn. Gõ nhiều dòng thì ô cao lên, nút bám đáy theo dòng cuối.
- **Emoji và sticker giữ hai nút riêng** (founder chốt), vì đều dùng thường xuyên.
- **Kéo thanh phía trên để ô cao hơn thì thành khung soạn lớn:** chữ trải hết bề ngang từ mép trái, hàng nút xuống đáy; bấm đúp thanh kéo để về một hàng. Đổi qua lại bằng hiệu ứng trượt 200ms, không giật (tắt khi hệ điều hành bật giảm chuyển động). Chỉ đổi theo chiều cao người dùng kéo, không theo số dòng đang gõ, để bố cục không nhảy khi gõ.
- **Việc ít dùng vào menu (+):** đính kèm tệp, thẻ chuyển khoản, câu trả lời mẫu (chèn "/" vào ô gõ để mở bảng chọn), chữ ký và kèm thư trích dẫn (chỉ có ở kênh email). Kéo thả và dán ảnh vào ô gõ vẫn đính kèm như cũ.
- **Nút gửi luôn hiện** (founder chốt), tròn xanh đặc, mờ khi ô trống; ghi âm là nút riêng cạnh nó. Nút gửi chỉ có biểu tượng, phím tắt nằm trong tooltip.
- **Chữ ký chỉ ở kênh email.** Kênh khác chỉ hiện công tắc chữ ký khi đang bật sẵn, để người dùng còn tắt được.
- Placeholder ngắn: "Nhập tin nhắn…" / "Ghi chú riêng, chỉ mình bạn thấy".

## Yona Theater (05/11/2026)

- **Ba không gian, cùng một lõi:** rạp phim (màn lớn chung, 40 ghế), quán net (mỗi máy một màn riêng + TV treo tường chung, 12 máy), quán cà phê (6 bàn hai ghế, sân khấu có màn chiếu nhạc). Phòng công khai tự chia khi đầy, phòng riêng có link mời.
- **Bấm sàn để đi, bấm ghế để ngồi**, kéo để xoay, cuộn hoặc chụm để phóng to; lần đầu vào có một dòng hướng dẫn tự ẩn sau 7 giây. Rời phòng (đóng tab, bấm quay lại) là trả ghế.
- **Cảm xúc khi đứng thì chạy động tác** (vẫy tay, vỗ tay, cười, nhảy), khi đang ngồi chỉ bay biểu tượng lên đầu, để không đứng bật dậy giữa phim. Thả tim chỉ bay biểu tượng. Bỏ động tác giơ tay qua đầu vì tay xuyên qua đầu nhân vật chibi.
- **Màn máy của người khác luôn câm, ở xa chỉ hiện ảnh bìa**, tới gần (khoảng 2,6 m) mới phát hình: xem lén như ngoài quán net mà không ồn và không tải hàng chục video cùng lúc.
- **Trình duyệt chặn tự phát có tiếng** thì video vẫn chạy câm và hiện nút "bấm để bật tiếng", không dừng hình.
- **Nút trên cảnh 3D dùng nền đặc** (`HudButton`): nền bán trong của nút thường lẫn vào cảnh tối. Trên điện thoại các nút đầu phòng chỉ còn icon để tên phòng không bị cắt.
- **Không thêm tab Theater vào thanh tab điện thoại:** sáu tab làm nhãn "Thông báo" bị cắt. Trên điện thoại vào Theater bằng nút Tìm kiếm (bảng lệnh có mục Theater); trên máy tính có mục riêng ở sidebar.
- **Vào phòng là nghe được mọi người, mic tắt sẵn**; bấm nút mic để nói. Người đang nói có vòng sáng quanh nhãn tên. Rạp: cả rạp nghe như nhau. Quán net: nghe người ở gần, xa nhỏ dần tới hết khoảng 4,5 m. Quán cà phê: cùng bàn nghe trọn, bàn khác chỉ nghe rì rầm, người đứng trên sân khấu thì cả quán nghe. Nhãn tên người mình nghe không rõ mờ đi, nhìn là biết ai đang trong tầm nghe.
- **Màn chiếu có hai nguồn**: link YouTube hoặc chia sẻ màn hình (không camera, nhân vật 3D thay mặt). Bảng màn chiếu luôn ghi ai đang chiếu ("An đang chiếu", "An đang chia sẻ màn hình") để phòng công khai biết ai vừa đổi; ai trong phòng cũng đổi được màn chung, màn máy riêng chỉ người ngồi máy đó.
- **Nhân vật của tôi ở sảnh**: chọn một trong 8 màu áo, lưu ngay, cả phòng thấy đúng màu. Điện thoại xếp ô màu lưới 4 cột, ô 40px.
- **Bóng thoại không đè nhau**: bóng nói sau tự đẩy lên trên bóng nói trước khi hai người đứng sát nhau.
- **Mở cùng phòng ở tab khác**: tab mới giữ phòng, tab cũ báo "Bạn đã mở phòng này ở một tab khác" kèm nút "Dùng ở tab này".
- **Đầu phòng trên điện thoại**: nút chỉ icon 40px; dòng phụ rút gọn ("Công khai · 3 người") để không bị cắt.
- **Mỗi người xuất hiện ở một chỗ cố định theo id** quanh cửa vào, người vào cùng lúc không chồng lên nhau.
- **Đi bằng WASD hoặc phím mũi tên** theo hướng máy quay đang nhìn (gõ trong ô chữ thì không đi); đang ngồi mà bấm phím đi là đứng dậy rời ghế. **Phím V hoặc nút mắt** đổi sang góc nhìn thứ nhất: máy quay ở mắt nhân vật, ẩn thân mình, kéo chuột/ngón tay để nhìn quanh; đứng yên thì nhân vật quay theo hướng nhìn để người khác thấy mình nhìn về đâu.
- **Màn chiếu điều khiển như trình phát YouTube**: thanh tiến trình kéo để tua, lùi/tới 10 giây, tạm dừng, video tiếp theo. Dán link rồi chọn "Chiếu" (chiếu ngay) hoặc "Thêm hàng chờ"; link playlist được bung thành cả danh sách. Hết video thì tự chiếu video kế tiếp; hàng chờ trống thì màn hiện ảnh bìa mờ với dòng "Đã chiếu xong" thay vì để trình phát YouTube tự gợi ý video khác. Ai trong phòng cũng thêm, bỏ, chuyển được, như quán karaoke.
- **Đồng bộ video không tua liên tục**: chỉ kéo về mốc chung khi lệch quá 2 giây lúc video đang chạy (không phải lúc đang tải), tua xong để yên 5 giây cho video tải kịp. Trước đây tua cả khi đang tải và tua quá cuối video nên hình giật mãi.
- **Kéo cửa sổ thu nhỏ**: kéo cửa sổ rạp đi đâu cũng được, thả tay thì bám vào góc gần nhất (kiểu hình trong hình), nhớ góc theo trình duyệt. Bấm mà không kéo vẫn mở lại phòng. Hàng chờ có nút **Xoá hết** cạnh tiêu đề "Tiếp theo".
- **Tải lại trang không rớt khỏi phòng**: phòng đang ở được nhớ theo tab; tải lại khi đang thu nhỏ ở trang khác thì phòng mở lại ở cửa sổ nhỏ. Trình duyệt chặn phát tiếng sau khi tải lại (chưa bấm gì) thì video chạy câm, cửa sổ nhỏ có nút loa để bật; lần bấm hoặc gõ phím đầu tiên ở bất kỳ đâu trong ứng dụng cũng tự bật lại tiếng.
- **Hết video không dựng lại trình phát**: màn che ảnh bìa lên trình phát cũ, video kế tiếp chạy trong cùng khung. Dựng khung mới làm trình duyệt xin lại quyền phát tiếng và video sau chạy câm (lỗi "thu nhỏ đôi khi mất tiếng").
- **Phụ đề là lựa chọn riêng của từng người xem**, không đồng bộ cả phòng: chọn ngôn ngữ video có sẵn (kể cả phụ đề tự tạo) và cỡ chữ ở bảng Màn chiếu; trình duyệt nhớ cho lần sau.
- **Nút nổi trên cảnh 3D dùng bề mặt `surface-floating`**: ở chế độ tối là xám sáng hơn bề mặt thường, vì cảnh rạp luôn tối nên bề mặt tối của portal làm nút chìm hẳn.
- **Thu nhỏ rạp để đi trang khác**: nút thu nhỏ ở đầu phòng (hoặc rời trang phòng bằng bất kỳ cách nào khác ngoài "Rời phòng") đưa phòng xuống cửa sổ nhỏ ở góc màn hình, máy quay nhìn thẳng vào màn chiếu như cửa sổ video nổi; vẫn ở trong phòng, vẫn nghe thoại, có nút mic. Bấm vào cửa sổ để quay lại phòng, nút X để rời phòng. Trên điện thoại cửa sổ nằm trên thanh tab.
