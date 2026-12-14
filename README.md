# Yona

Hộp thư cá nhân gom Zalo, email và tin nhắn bạn bè về một chỗ. Đăng ký là có ngay hộp thư riêng và một `@username`. Chạy trên trình duyệt, cài lên điện thoại như ứng dụng (PWA).

**Stack:** Laravel 13 · React 19 + Inertia · PostgreSQL · Redis · Reverb

## Chạy local

Cần PHP 8.4, PostgreSQL, Redis, Node 22.

```bash
make setup     # cài đặt, tạo DB, migrate, seed, build
make up        # chạy app, queue, websocket
```

Mở http://localhost:8610, đăng nhập bằng `john@acme.inc` / `Password1!`.

Kiểm tra trước khi commit: `make check`.

## Tài liệu

- [Hướng dẫn phát triển](docs/development.md): trạng thái tính năng, cấu hình local, i18n, bố cục repo, deploy
- [Kiến trúc](docs/system-architecture.md) · [Quyết định UX](docs/ux-decisions.md) · [Định vị](docs/brand-positioning.md) · [Triển khai](docs/deployment.md)
