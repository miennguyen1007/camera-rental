# Máy Ảnh Bảo Lộc — Hợp đồng thuê máy

Ứng dụng React/Vite độc lập để tổng hợp tin nhắn đặt thuê và ảnh, kiểm tra thông tin, chỉnh hợp đồng rồi in từ trình duyệt. Ứng dụng không có giỏ hàng, thanh toán trực tuyến, tài khoản hay đồng bộ giữa thiết bị.

## Chạy local

```sh
npm install
npm run dev
```

Vite sẽ chọn cổng local khả dụng. Để dùng trên điện thoại hoặc laptop khác, cần chạy máy chủ truy cập được trong mạng nội bộ hoặc triển khai lên hosting; ứng dụng hiện không tự đồng bộ bản nháp.

## Luồng sử dụng

1. Dán tin nhắn và/hoặc tải một hay nhiều ảnh chat, CCCD.
2. Chọn loại ảnh nếu cần, rồi chạy phân tích. OCR CCCD thực hiện trong trình duyệt với Tesseract.js; ảnh được phóng to, tăng tương phản và tách vùng đọc số, họ tên, địa chỉ.
3. Kiểm tra nội dung tổng hợp và các trường đã nhận diện; sửa thông tin khách thuê, ngày, model, số lượng và giá. Số lượng không được suy đoán: nếu nguồn không nêu, ô số lượng để trống.
4. Chỉ CCCD 12 số được nhận diện; số điện thoại không được dùng thay cho số CCCD. Đối chiếu dấu tiếng Việt và địa chỉ với ảnh gốc trước khi sử dụng.
5. Chọn **Xem trước hợp đồng**, chỉnh sửa trực tiếp nếu cần, rồi chọn **In hợp đồng** để mở hộp thoại in của trình duyệt.

Bản nháp chỉ nằm trong bộ nhớ của tab hiện tại; ứng dụng không ghi nội dung CCCD vào localStorage hay backend, và ảnh không được gửi lên máy chủ. Lần đầu OCR tải worker và dữ liệu ngôn ngữ từ CDN nên cần kết nối mạng; có thể self-host các tài nguyên này nếu cần vận hành không phụ thuộc CDN. Đóng hoặc tải lại tab sẽ xóa bản nháp.

Điều khoản mặc định hiện là nội dung nháp để trình bày hợp đồng, chưa được đối chiếu nguyên văn với PDF mẫu. Cần rà soát và thay bằng nội dung đã duyệt trước khi sử dụng ký kết.

## Danh mục khởi tạo

Giá thuê theo ngày được khai báo trong `src/rental.ts`. Ảnh CCCD chỉ được dùng để trích xuất họ tên, số CCCD và địa chỉ; các trường OCR khác không hiển thị trong nội dung tổng hợp hoặc hợp đồng.

Danh mục có trang quản lý riêng, cho phép thêm, sửa, xóa model và giá. Thay đổi danh mục được lưu trong localStorage của trình duyệt; dữ liệu khách thuê và hợp đồng không được lưu ở đó.

## Cấu hình bên cho thuê

Thông tin cố định của bên cho thuê được đọc từ `.env.local`, tệp này bị loại khỏi Git. Khi thiết lập máy khác, sao chép `.env.example` thành `.env.local` và điền thông tin. Các biến `VITE_` được đóng gói vào mã phía trình duyệt; chỉ triển khai ứng dụng trong môi trường riêng tư đáng tin cậy, không đưa CCCD lên trang công khai.

## Kiểm tra

```sh
npm run lint
npm run build
npm test
```

Playwright cần Chromium cài sẵn (`npx playwright install chromium` nếu thiếu).
