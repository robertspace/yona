# Yona

> ## ⚠️ ĐỌC TRƯỚC MỌI THỨ KHÁC
> **Yona chạy Laravel 13 + Inertia/React 19 trên `main`.** Làm thẳng trên `main`. Mốc quay lại: tag `main-truoc-rewrite`.
> - **Nguồn chuẩn kiến trúc:** `docs/system-architecture.md`. Năng lực kênh khai DUY NHẤT ở `app/Channels/CapabilitySet.php` + `DeclaresCapabilities`. Triển khai production: `docs/deployment.md`.
> - **Việc đang mở theo dõi ở Công việc của dash.yona.vn** qua MCP `yona-dash` (skill `yona-issues`), không phải trong file này và không tạo GitHub issue nữa: `list_tasks` với `tag: "P0"`.
> - Thư mục `refs/` (không theo dõi trong git) chứa mã tham khảo bên ngoài: chỉ đọc lấy ý tưởng, **CẤM** mở mọi thư mục `enterprise/` trong đó (giấy phép thương mại). Code, comment, copy, commit, task không nhắc tên nguồn; nghĩa vụ giấy phép nằm ở `THIRD_PARTY_NOTICES.md`.
> - **UI theo portal hiện có** (founder chốt 22/10/2026): tái sử dụng component của portal/dashboard và token màu, kích thước, khoảng cách. Nguồn quy ước: `docs/portal-ui.md`. Skill `yona-ui` đã vô hiệu hóa, lưu tham khảo tại `.claude/disabled-skills/yona-ui/`; không dùng luật hoặc gate thị giác của skill cũ để quyết định UI mới. Nghiệm thu luồng thật trên máy tính và 375px, có ảnh.
> - **KHÔNG viết test tự động, dưới mọi hình thức** (Pest, vitest, `node --test`, e2e, snapshot): không tạo tệp `*.test.*`, không tạo lại `tests/`. Founder chốt 16/10/2026: test case không nói lên vấn đề gì. **Nghiệm thu = dùng thật trên UI** như người dùng cuối (máy tính và 375px khi đụng giao diện), **có ảnh chụp trước/sau làm bằng chứng** đính kèm vào báo cáo và việc trên dash.yona.vn. Chưa có ảnh = chưa xong.
> - **DoD:** tsc + pint + i18n-check + build xanh, ảnh chụp nghiệm thu trên UI, bảng đối chiếu hành vi khi dựng tính năng từ mã tham khảo trong `refs/` (ghi ở báo cáo, không vào code), nghiệm thu trên trình duyệt như người dùng cuối. Thiếu 1 = chưa done.
> - DB dev = `yona_rw`. **Cấm** `migrate:fresh/refresh/wipe`. Cổng dev lấy từ `.env`: app **8610**, Reverb **8611**, Zalo bridge **8612**.
> - **Cấm tạo tài khoản thử trên production.** Thử luồng khách thì làm ở local (xem docs/development.md, mục Run locally).

**Repo:** github.com/locflamedia/yona · **Domain:** yona.vn · **Team:** bootstrapped, 3 dev
**Định vị (30/10/2026):** Nền tảng hợp nhất giao tiếp, mục tiêu mang các nền tảng giao tiếp về một nơi. Tên Yona lấy cảm hứng từ Yoneda Lemma; “từ phân mảnh đến hợp nhất” là cách thương hiệu chuyển hóa cảm hứng đó thành sản phẩm. Nguồn chuẩn: `docs/brand-positioning.md`. Hộp thư là cách tổ chức trải nghiệm; Zalo cá nhân, Gmail và người dùng Yona là các kết nối hiện có, không định nghĩa toàn bộ thương hiệu. Sản phẩm vẫn B2C, không có nhân viên/team/phân công/báo cáo. Không diễn đạt mục tiêu dài hạn thành tuyên bố đã hỗ trợ mọi nền tảng.
**Đối tượng:** người dùng cá nhân. Mỗi user = một hộp thư (một account do chính họ làm quản trị), không có thành viên bên trong.

---

## Sản phẩm hôm nay thực sự là gì (19/10/2026)

Production https://yona.vn vẫn chạy bản trước đổi hướng cho tới khi deploy `main`. Mốc quay lại: tag `main-truoc-chat-ban-be`. Repo không còn test tự động; nghiệm thu bằng UI có ảnh.

**Trên `main`:** giao diện hộp thư giữ nguyên 100% (khôi phục từ git sau một lần gỡ nhầm) · kết nối Zalo cá nhân, Gmail/email, các kênh khác như cũ · đăng ký (email/Google) tự tạo hộp thư cá nhân và kênh Yona · bắt buộc chọn `@username` ở `/chat/welcome` trước khi vào hộp thư · **kênh Yona** (`Channel::Yona`, bảng `channel_yona`): người dùng nhắn cho nhau, tin gửi từ hộp thư A thành tin đến trong hộp thư B, trả lời/cảm xúc/thu hồi/sticker/đính kèm dùng lại tính năng hộp thư · nút "Nhắn tin mới" ở đầu danh sách tìm người theo username · mỗi user chỉ vào được account mình làm quản trị (`SetCurrentAccount`) · **CRM đã gỡ khỏi UI 100% ngày 27/10/2026** (menu, Ctrl+K, phân công, team, cài đặt nhân viên/báo cáo…; công tắc `productVisibility.ts`, URL trực tiếp về hộp thư qua `RedirectHiddenPages`), backend và bảng giữ nguyên · thẻ có cấu trúc chỉ còn VietQR · PWA mở `/app` · **nhóm giữa người dùng Yona:** tạo nhóm, panel thông tin nhóm, link mời `/g/{token}`; tin lưu một bản ở hội thoại gốc của account ẩn, mỗi thành viên một dòng trong hộp thư (`conversations.thread_conversation_id`, trait `SharesThread`), nghiệp vụ ở `App\Services\Groups\GroupService` (xem `docs/system-architecture.md`).

**Cuộc gọi (đang làm, kế hoạch `plans/261020-group-calls-livekit/`):** lõi `App\Services\Calls` trung tính + driver LiveKit (phase 4) và phòng thoại nhóm (phase 5: mic, camera, chia sẻ màn hình, quản trị tắt mic/mời ra, người đang ngồi trong danh sách) đã lên `main`; nút gọi chỉ hiện khi LiveKit đã cấu hình, production chưa cài LiveKit (phase 7).

**Chưa có:** gọi 1-1 có đổ chuông (phase 6), LiveKit trên production (phase 7), meeting (schema chờ duyệt) · tin chờ/chặn cho người lạ trên kênh Yona. Nội dung giới thiệu và nhận diện theo định vị nền tảng tại `docs/brand-positioning.md`, không quay lại mô tả Yona chỉ bằng một kênh hoặc hộp thư.

**5 kiểu gọi (chốt 21/10/2026):** voice room của nhóm (luôn mở, không chuông, thoại + chia sẻ màn hình, không camera, ≤25) · voice call 1-1 · video call 1-1 · call group thoại/video (ai cũng gọi, đổ chuông cả nhóm, ≤50, 45 giây là nhỡ) · meeting. Màn đổ chuông: Nghe · Video · Từ chối; nghe máy là mở màn gọi lớn, chỉ thu nhỏ khi bấm. Chốt thêm 21/10: mọi cuộc gọi đổ chuông 45 giây là nhỡ (cả 1-1); mỗi người chỉ ở một cuộc gọi/phòng tại một lúc, vào cái này thì tự rời cái kia; nhóm >50 người vẫn đổ chuông cả nhóm, ai vào trước được; người nhỡ tự vào lại thì tính đã nghe; điện thoại dùng một nút Gọi mở sheet (voice room / gọi thoại / gọi video). Schema gọi nhóm đã duyệt: `calls.kind = group_call` + bảng `call_invitations`. **Meeting tạm hoãn** (21/10): ưu tiên kiểm kỹ các tính năng gọi đã làm trước.

**Gọi đã chốt (20/10/2026):** nhóm chat + gọi kiểu nhóm Zalo (không phải server Discord), tin nhóm lưu một bản chung nhưng vẫn là một dòng trong hộp thư từng thành viên · nhóm tối đa 500, vai trò quản trị + thành viên, thêm trực tiếp chỉ bạn bè, link mời ai cũng vào · phòng thoại nhóm luôn mở, tối đa 25 người, không đổ chuông · gọi 1-1 có đổ chuông, chỉ giữa bạn bè · không ghi âm/ghi hình · LiveKit tự cài cùng server yona.vn, lõi cuộc gọi trung tính, LiveKit chỉ là driver · **meeting** (bổ sung cùng ngày): phòng họp có link kiểu Google Meet, ai có link cũng vào, đặt lịch trước, khách không tài khoản vào bằng tên, phòng chờ người tạo duyệt, tối đa 50 người; là tính năng riêng có mục riêng trên sidebar dưới "Bạn bè", chỉ dùng chung lõi cuộc gọi (lõi không biết nhóm/1-1/meeting); schema chưa duyệt.

**KHÔNG có:** gói cước, thanh toán · app gốc iOS/Android.

**Pháp lý chưa xong:** Nghị định 147/2024/NĐ-CP (founder đang hỏi luật sư); `users.phone` + `phone_verified_at` đã có sẵn.

---

## Quy ước kiến trúc — ĐỌC TRƯỚC KHI VIẾT CODE

Module chia theo **chức năng**, không có module "Integration" gom đồ bên ngoài — Zalo là adapter của chức năng nhắn tin. `app/Http/` + `app/Models/` ở gốc; module chỉ chứa nghiệp vụ. Ba mặt tiền route `web.php` / `web_api.php` / `api.php` cùng gọi một lõi — mọi tính năng phải mở ra API được mà không viết lại. Thêm kênh mới = thêm driver, **không sửa lõi**. UI gom theo chức năng.

Stack: PHP 8.3+ / Laravel 13 · Inertia + React 19 (TypeScript), Tailwind + Radix — KHÔNG Vue/Next · PostgreSQL · Redis · Reverb · bridge Node cho Zalo (`services/zalo-bridge`, zca-js).

## 4 quy tắc xuyên suốt

1. **Một người = một hộp thư cá nhân** (account do người đó làm quản trị) và một `@username`. Không có thành viên/team.
2. **Mọi tin đi qua hộp thư:** Zalo, email, người dùng Yona đều là kênh của cùng một hộp thư; thêm cách nhắn mới = thêm driver kênh, không dựng lõi chat thứ hai.
3. **Ghi nguồn:** mỗi liên hệ/hội thoại lưu rõ kênh; liên hệ kênh Yona có `source_id` = `yona:{user_id}`, tin Yona mang `source_id` = `yona-msg:{id}` ở cả hai bên.
4. **Tôn trọng nền tảng:** chỉ gửi khi còn trong cửa sổ cho phép của kênh. Luôn nhận inbound.

## Quyết định đã chốt — đừng làm sai lại

- **Giữ toàn bộ hộp thư, Zalo cá nhân, Gmail** (19/10/2026). Không bao giờ gỡ kênh, bridge Zalo, IMAP. Phần B2B chỉ ẩn khỏi menu, không xoá code.
- **CRM đã gỡ khỏi UI 100% ngày 27/10/2026**, backend và bảng giữ nguyên. Tự gán hội thoại đã tắt hẳn (28/10, gỡ `AssignmentJob`); báo hội thoại mới và tin đến gửi thẳng cho chủ hộp thư (`Account::owner()`), xem `docs/ux-decisions.md`.
- **Account = hộp thư cá nhân**, không đổi tên bảng; dữ liệu production giữ nguyên. Dòng thành viên cũ ở account người khác giữ trong DB nhưng không mở được.
- **Chat giữa người dùng = kênh `Channel::Yona`** trong hộp thư, gộp chung danh sách với Zalo/email. Lõi chat riêng (`Chat*`, `/chats`) đã bị gỡ.
- **Zalo CÁ NHÂN, không phải Zalo OA.** QR login qua zca-js; rủi ro ToS phải nói trước.
- **Giữ thẻ chuyển khoản VietQR**; bỏ thẻ sản phẩm, đặt mua, form.
- **Gate hạn mức không tồn tại** — dùng không giới hạn.
- Quyết định UX có chủ đích phải ghi `docs/ux-decisions.md`.

## Nhánh mới = worktree mới (bắt buộc với mọi phiên AI)

Nhiều phiên AI chạy song song trên cùng một checkout. Đổi nhánh trong `~/Documents/GitHub/yona` là kéo nhánh dưới chân phiên khác: cây làm việc đổi, commit bị rebase mất SHA, tiến trình đang chạy đọc nhầm mã. **Đã xảy ra thật 20/09/2026.**

Luật: **phiên AI nào cần nhánh mới để code thì tạo worktree, không `git checkout -b` trong checkout chính.**

```bash
git worktree add /Users/beru/Documents/GitHub/worktrees/<slug> -b <ten-nhanh>
cd /Users/beru/Documents/GitHub/worktrees/<slug>
```

Hoặc gọi skill `ck:worktree` — nó dùng đúng gốc `/Users/beru/Documents/GitHub/worktrees` này.

- Checkout chính `~/Documents/GitHub/yona` **luôn ở `main`**; sửa lặt vặt và tài liệu thì commit thẳng trên đó.
- **Cổng dev là tài nguyên dùng chung:** 8610/8611/8612 lấy từ `.env`. Chỉ MỘT worktree được `make up` tại một thời điểm; worktree khác muốn chạy song song phải đổi `SERVER_PORT`/`REVERB_SERVER_PORT`/`ZALO_BRIDGE_URL` trong `.env` riêng của nó. **DB `yona_rw` cũng dùng chung** — worktree này migrate là worktree kia thấy ngay.
- Xong việc: merge rồi `git worktree remove <path>`, đừng để worktree chết nằm lại.
- Trước khi đụng vào checkout chính: `git worktree list` và `git status` xem có phiên khác đang làm dở không.

## Theo dõi việc

Công việc (kanban) của dash.yona.vn qua MCP `yona-dash` (skill `yona-issues`) là nơi DUY NHẤT; không dùng GitHub Issues. Nhãn: mức độ `P0`/`P1`/`P2` · loại `type:fix|feat|docs|chore`, `ops` hạ tầng, `legal` pháp lý, `gtm` bán hàng · vùng `module:*`. Việc ngoài code nằm cùng chỗ với việc code, vì phần lớn thứ đang chặn bán hàng không nằm trong repo. **Từ 01/10/2026 phiên AI chỉ làm issue về code:** việc có thẻ `vận hành` (thủ tục nền tảng, pháp lý, giá, hợp đồng, nội dung) do founder tự lo, AI bỏ qua khi lấy việc; tạo việc thủ tục mới thì gắn thẻ này ngay.

## Ghi chú công cụ

Figma FigJam board (file key `YAvnMFXP9hAHb2CSaLy7sB`) — board vẫn mang tên cũ "Chó rách CRM"; mỗi lần tạo diagram là một node mới, phải xóa bản cũ thủ công.

---

# Memory

## Me
Technical founder & kỹ sư phần mềm. Nền tảng PHP/Laravel, Vue/Next.js. GitHub **locflamedia**. Dẫn team 3 dev bootstrapped; tự chạy phần lớn việc và là người định hướng sản phẩm.

## Terms
| Term | Nghĩa |
|------|-------|
| **Tenant** | Một khách hàng (doanh nghiệp) dùng SaaS, có không gian dữ liệu riêng |
| **Liên hệ nháp** | Người lạ nhắn lần đầu, chưa xác nhận nhu cầu |
| **Conversation metering** | Đếm hội thoại theo từng kênh — quyết định cho gói cước sau này; **chưa có trong code** (bỏ khi viết lại), không chặn, không tính tiền |
| **Zalo cá nhân** | Kênh chính hiện tại, không phải OA |
| ~~Lead / Pipeline / Entitlements~~ | **Chưa tồn tại trong code.** Là dự định, không phải hiện trạng |

## Preferences
- Tiếng Việt xuyên suốt.
- Trả lời kỹ thuật trực tiếp, súc tích, không vòng vo.
- Luôn tạo artifact theo dõi tiến độ khi planning.
