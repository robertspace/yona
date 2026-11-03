// Tải bytes của ảnh đính kèm để xử lý trong trình duyệt (làm sticker, chép vào clipboard).
// Link `/attachments/...` đã mang chữ ký nên không gửi cookie: link chuyển hướng sang kho tệp ở
// tên miền khác, và kho chỉ cần CORS đơn giản khi request không mang thông tin đăng nhập.
export async function fetchStoredImage(url: string): Promise<Blob> {
    const response = await fetch(url, { credentials: 'same-origin' });
    if (!response.ok) throw new Error(`image ${response.status}`);

    return response.blob();
}
