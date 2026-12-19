# Đặc tả luckgage — Full-stack Edition

**Trạng thái:** Draft làm nguồn sự thật cho phiên bản v2

**Phiên bản tài liệu:** 0.1

**Ngày cập nhật:** 2026-12-10

**Phạm vi:** Expo mobile, backend tự xây và web quản trị

Tài liệu này mô tả phiên bản v2 của luckgage. Tài liệu
[PROJECT_SPEC_CLASSROOM_EDITION.md](PROJECT_SPEC_CLASSROOM_EDITION.md) tiếp tục mô tả bản
Android/Compose hiện tại và không bị thay thế hồi tố.

## 1. Tầm nhìn

luckgage giúp một cá nhân hoặc một nhóm nhỏ biến thông tin chuyến đi thành một checklist hành
lý rõ ràng, cùng chuẩn bị và biết chính xác còn thiếu gì trước ngày khởi hành.

Phiên bản v2 có ba bề mặt:

- Ứng dụng Expo cho người đi du lịch.
- REST API và cơ sở dữ liệu máy chủ do nhóm tự xây.
- Web quản trị để quản lý người dùng và nội dung gợi ý.

Ứng dụng mới không sao chép giao diện Compose. Bản Compose là baseline nghiệp vụ và kiểm thử;
v2 được thiết kế lại theo ngôn ngữ “Travel Tag” giàu cá tính hơn.

## 2. Quyết định nền tảng

| ID | Quyết định |
|---|---|
| D-001 | Mobile dùng React Native với Expo và TypeScript. |
| D-002 | Backend là modular monolith viết bằng TypeScript; không dùng microservice trong MVP. |
| D-003 | Giao tiếp client–server dùng REST và có OpenAPI làm hợp đồng. |
| D-004 | Dữ liệu cộng tác sau tích hợp lấy backend/PostgreSQL làm nguồn sự thật. |
| D-005 | MVP đồng bộ bằng request/refresh; chưa có WebSocket hoặc realtime presence. Ngoại lệ: màn Checklist đang mở tự tải lại định kỳ (xem D-005a). |
| D-005a | Khi màn Checklist đang mở ở foreground, mobile tải lại checklist mỗi 5 giây (lỗi thì giãn dần tới 40 giây) và báo món người khác vừa xếp. Tạm dừng khi đang sửa hoặc đang lưu; kết quả về muộn bị bỏ để không làm mất kiểm tra version. |
| D-006 | Web quản trị là ứng dụng React riêng và chỉ gọi cùng REST API. |
| D-007 | Gợi ý hành lý là deterministic rule engine, không được giới thiệu là AI. |
| D-008 | Smart List luôn preview, cho chỉnh sửa và yêu cầu xác nhận trước khi append. |
| D-009 | Thời tiết là dữ liệu bổ trợ; lỗi thời tiết không chặn trip/checklist. |
| D-010 | Bản cài Compose hiện có không cần tự động chuyển dữ liệu người dùng sang v2 trong MVP. |
| D-011 | Chi phí chung chỉ là sổ ghi chép trong nhóm: app không giữ, chuyển hay thanh toán tiền thật. Số tiền là số nguyên đồng (VND); không quy đổi ngoại tệ. |
| D-012 | Quét hóa đơn nhận dạng chữ ngay trên điện thoại (ML Kit trên Android, Apple Vision trên iOS); ảnh không gửi lên server và không được lưu. Kết quả chỉ điền sẵn form, không tự tạo khoản chi, và không được gọi là AI. |

## 3. Người dùng và vai trò

### 3.1. Guest

- Xem onboarding.
- Đăng ký hoặc đăng nhập.
- Chưa được đọc dữ liệu trip riêng tư.

### 3.2. User

- Quản lý hồ sơ cá nhân: đổi tên hiển thị, đổi mật khẩu, xem tóm tắt hành trình.
- Tạo trip.
- Tạo mã mời và tham gia trip bằng mã.
- Quản lý checklist của trip mà mình là thành viên.
- Xem và áp dụng gợi ý hành lý.
- Xem gợi ý chuyến đi đã được admin xuất bản.
- Đọc và lưu cẩm nang đã xuất bản theo tài khoản.
- Ghi khoản chi chung, xem ai nợ ai và ghi nhận đã trả trong trip mà mình là thành viên.

### 3.3. Trip owner

Trip owner có toàn bộ quyền của user và thêm:

- Sửa/xóa trip.
- Tạo hoặc thu hồi mã mời.
- Xem và loại thành viên khỏi trip.
- Sửa/xóa mọi khoản chi chung của trip (thành viên thường chỉ sửa/xóa khoản mình tạo).
- Không được chuyển quyền owner trong MVP.

### 3.4. Admin

- Truy cập web quản trị.
- Xem, tìm kiếm, khóa/mở khóa tài khoản.
- Quản lý trip suggestions.
- Biên tập và xuất bản cẩm nang song ngữ.
- Quản lý packing rules và packing items.
- Xem thống kê tổng hợp.
- Không xem mật khẩu, refresh token hoặc secret.

## 4. Thuật ngữ chuẩn

| Thuật ngữ | Định nghĩa |
|---|---|
| Trip suggestion | Nội dung địa điểm/ý tưởng chuyến đi do admin biên soạn và xuất bản. |
| Luki guide | Bài cẩm nang có nội dung theo section, có thể liên kết một trip suggestion. |
| Packing suggestion | Vật dụng được rule engine đề xuất từ thông tin trip, hoạt động và thời tiết. |
| Checklist | Danh sách chuẩn mà người dùng thực sự dùng để chuẩn bị hành lý. |
| Preview | Bản nháp gợi ý chưa được ghi vào checklist. |
| Apply | Thao tác có xác nhận, append các item được chọn từ preview vào checklist. |
| Join code | Mã mời có thời hạn để một user trở thành thành viên của trip. |
| Sync | Đọc/ghi trạng thái dùng chung qua API; không đồng nghĩa realtime trong MVP. |

Không tạo entity “luggage” riêng chỉ để đổi tên checklist. Checklist category và checklist item
đã biểu diễn hành lý; thêm entity trùng nghĩa sẽ tạo hai nguồn sự thật.

## 5. Phạm vi chức năng

### 5.1. Tài khoản

- Đăng ký bằng email, mật khẩu và tên hiển thị.
- Đăng nhập, refresh phiên và đăng xuất.
- User bị khóa không thể đăng nhập hoặc gọi API được bảo vệ.
- Mobile lưu credential nhạy cảm trong secure storage.
- Admin web dùng phiên bảo mật do server quản lý; không lưu secret dài hạn trong localStorage.

### 5.2. Trip

- Liệt kê trip sắp tới, đang diễn ra và đã qua.
- Tạo, xem, sửa, xóa trip.
- Thông tin gồm tên, điểm đến, ngày, loại trip, ghi chú và dữ liệu địa điểm.
- Ngày bắt đầu/kết thúc là calendar date theo định dạng YYYY-MM-DD, không tự đổi theo timezone.
- Trip detail hiển thị readiness, thời tiết, thành viên và hành động chính.

### 5.3. Join trip

- Owner tạo join code có hạn sử dụng.
- Owner có thể hiển thị QR chứa chính join code đó; QR hết hiệu lực cùng code khi hết hạn, hết lượt
  hoặc bị thu hồi. QR không chứa snapshot dữ liệu trip và không tạo loại invite riêng.
- User quét QR trong app hoặc nhập code, rồi xem preview tối thiểu: tên trip, điểm đến, ngày và owner.
- Bottom navigation có hành động quét QR để mở thẳng camera của luồng join; không tự tham gia sau quét.
- Sau xác nhận, backend thêm membership trong transaction.
- Join cùng một trip nhiều lần không tạo membership trùng.
- Owner có thể thu hồi code.
- MVP không có link mời/deep link, email invite, chat, presence hoặc con trỏ realtime.

### 5.4. Checklist

- Trip có nhiều category; category có nhiều item.
- CRUD category và item.
- Item có tên, số lượng, ghi chú, trạng thái packed và thứ tự.
- Tìm kiếm, lọc packed/unpacked và thao tác cả category.
- Thành viên có thể giao một vật dụng cho một thành viên đang tham gia trip, xem đồ được giao cho
  mình và xem tiến độ theo người. Khi thành viên rời trip, các vật dụng được giao cho họ trở về
  trạng thái chưa phân công; trạng thái packed không tự thay đổi.
- Vật dụng có thể được đánh dấu quan trọng. Trip detail nêu rõ những vật dụng quan trọng chưa xếp.
- Người dùng có thể chia sẻ bản văn bản checklist bằng tính năng chia sẻ của điện thoại; bản chia sẻ
  không chứa mã mời hoặc dữ liệu riêng của người khác ngoài tên thành viên được giao.
- Checklist là nguồn sự thật; mọi suggestion chỉ là đầu vào tùy chọn.
- Xóa trip phải xóa membership, invite, checklist, chi phí chung và weather cache liên quan.

### 5.4a. Dùng lại checklist

- Thành viên có thể chọn một trip cũ mà họ có quyền xem, xem trước checklist của trip đó, bỏ chọn
  hoặc sửa tên, số lượng và ghi chú trước khi thêm vào trip hiện tại.
- Chỉ các vật dụng được chọn được thêm vào category mới trong một transaction. Danh mục và vật dụng
  hiện có không bị ghi đè; vật dụng nhập vào luôn ở trạng thái chưa xếp, chưa phân công.
- Trip nguồn và trip đích phải khác nhau và người thao tác phải là thành viên của cả hai.

### 5.5. Packing suggestions

- Rule engine xét loại trip, số ngày, hoạt động, ghi chú và thời tiết nếu có.
- Admin quản lý rule ở trạng thái draft, published hoặc archived.
- Rule đã published phải có version để có thể truy vết preview được tạo từ nội dung nào.
- Preview giải thích ngắn gọn vì sao item được gợi ý.
- User có thể bỏ chọn, đổi tên, đổi số lượng, ghi chú hoặc category.
- Apply chạy trong transaction và chỉ append item đã chọn.
- Không silently overwrite category/item hiện có.
- Lỗi rule hoặc weather không ngăn người dùng chỉnh checklist thủ công.

### 5.6. Trip suggestions

- Admin tạo nội dung gợi ý điểm đến/chuyến đi bằng tiếng Việt và tiếng Anh.
- Nội dung có title, summary, destination, image, tags và trạng thái xuất bản.
- User chỉ thấy nội dung published.
- Chọn một suggestion có thể prefill form tạo trip; không tự tạo trip.
- Cá nhân hóa bằng thuật toán hoặc AI nằm ngoài MVP.

### 5.7. Cẩm nang từ Luki

Phase 4E bổ sung cẩm nang Luki: admin tạo draft, sửa, xem trước VI/EN, publish, archive và xóa
vĩnh viễn bài draft/archived. Bài viết gồm slug, tiêu đề, tóm tắt, ảnh bìa với alt, tags và các
section có cấu trúc. Section chỉ
gồm heading, paragraph, image, bullet list hoặc callout; mobile render native, không dùng HTML hay
WebView. Bài có thể liên kết một Trip Suggestion đã publish. User có thể lưu/bỏ lưu bài trên server;
bookmark gắn với tài khoản. CTA trên bài mở suggestion liên quan khi còn published, nếu không thì
mở form tạo trip. Trips Hub và tab Khám phá đều dẫn tới “Cẩm nang từ Luki”.

### 5.8. Thời tiết và địa điểm

- Tìm địa điểm và lấy forecast qua Open-Meteo.
- Sau giai đoạn tích hợp, backend đứng giữa mobile và Open-Meteo để thống nhất mapping/cache.
- Có cache với thời điểm tải; UI phải phân biệt fresh, cached và unavailable.
- Weather failure không được rollback thao tác trip/checklist.

### 5.9. Nhắc chuẩn bị

- Mobile hỗ trợ local reminder trước ngày đi.
- Push notification cho thay đổi cộng tác là giai đoạn sau, không phải điều kiện hoàn thành MVP.
- Người dùng phải chủ động cấp quyền; từ chối quyền không chặn chức năng khác.

### 5.10. Settings

- Theme sáng, tối hoặc theo hệ thống.
- Tiếng Việt hoặc tiếng Anh.
- Đơn vị °C hoặc °F.
- Đăng xuất.
- Lối vào màn Hồ sơ cá nhân (5.17) từ khối tên người dùng.
- Xóa tài khoản không nằm trong MVP nếu chưa chốt chính sách giữ/xóa dữ liệu.

### 5.11. Admin web

- Dashboard tổng hợp.
- User management.
- Packing rule management kèm công cụ preview rule với input mẫu.
- Trip suggestion management.
- Trip list chỉ phục vụ hỗ trợ/thống kê; không mặc định hiển thị nội dung checklist riêng tư.

### 5.12. Kiểm tra trước khi đi

Nguyên tắc chung cho 5.12–5.14: tính năng mới không thêm bước bắt buộc, form hay hộp xác nhận vào
luồng hiện có. Mỗi tính năng bắt đầu bằng tối đa một lần chạm và tự dùng dữ liệu đã có.

- Trip detail hiện lối vào “Kiểm tra nhanh” khi còn vật dụng chưa xếp; lối vào được nhấn mạnh khi
  còn 3 ngày trở xuống tới ngày đi.
- Màn kiểm tra hiện từng vật dụng chưa xếp dưới dạng thẻ: đồ quan trọng trước, rồi đồ được giao cho
  người dùng, rồi phần còn lại theo thứ tự checklist.
- Vuốt phải hoặc chạm “Có rồi” đánh dấu đã xếp và lưu ngay; vuốt trái hoặc chạm “Để sau” bỏ qua.
  Có hoàn tác thao tác gần nhất. Không có hộp xác nhận.
- Thiết bị rung nhẹ khi xếp nếu hỗ trợ. Nút luôn có sẵn thay cho cử chỉ vuốt; giảm chuyển động khi
  hệ thống yêu cầu.
- Kết thúc hiện số món đã xếp và danh sách món để sau, kèm một lần chạm mở checklist.
- Nếu vật dụng đã bị người khác xếp, sửa hoặc xóa, thẻ đó được bỏ qua và dữ liệu được tải lại; không
  hiện lỗi chặn.

### 5.13. Thêm chuyến đi vào lịch điện thoại

- Trip detail có một hành động “Thêm vào lịch”. Lần đầu, app xin quyền lịch; từ chối quyền chỉ hiện
  thông báo ngắn và không chặn chức năng khác.
- App tạo một sự kiện cả ngày từ ngày đi tới ngày về trong lịch mặc định, tiêu đề là tên trip và địa
  điểm là điểm đến.
- Sau khi thêm, app tự cập nhật sự kiện khi tên, ngày hoặc điểm đến thay đổi (do người dùng sửa hoặc
  phát hiện khi mở Trip detail) và tự xóa sự kiện khi trip bị xóa hoặc người dùng rời trip. Người
  dùng có thể gỡ sự kiện bằng một lần chạm.
- Liên kết trip–sự kiện chỉ lưu cục bộ trên thiết bị, không gửi lên server.

### 5.14. Hành trình đã đi

- Trips Hub hiện một dòng tóm tắt khi người dùng có ít nhất một trip đã bắt đầu; chạm vào mở màn
  “Hành trình”. Không cần người dùng nhập thêm dữ liệu.
- Màn Hành trình có bản đồ Việt Nam theo 34 đơn vị hành chính cấp tỉnh từ ngày 1/7/2025, luôn thể
  hiện quần đảo Hoàng Sa và Trường Sa. Tỉnh được tô khi có trip đã bắt đầu với tọa độ điểm đến nằm
  trong tỉnh đó.
- Thống kê gồm số tỉnh, số chuyến, số ngày đã đi và số món đã xếp trong các chuyến đó. Trip chưa có
  tọa độ vẫn được tính vào số chuyến, số ngày và số món nhưng không tô trên bản đồ.
- Backend cung cấp `GET /api/v1/me/travel-stats` cho các trip người dùng đang là thành viên; app tự
  đối chiếu tọa độ với ranh giới tỉnh đóng gói sẵn.

### 5.15. Sổ tem

- Màn Hành trình có sổ 34 tem, mỗi tỉnh một tem; nội dung và ảnh theo
  `docs/gamification/province-stamps.json`.
- Tem tự mở khi tỉnh đó được tô trên bản đồ (5.14); ngày nhận là ngày bắt đầu của chuyến đầu tiên tới
  tỉnh. Không check-in, không xin quyền vị trí.
- Tem chưa mở hiện dạng bóng mờ; chạm vào tem bất kỳ xem ảnh lớn, chú thích và ngày nhận hoặc gợi ý.
- Lần đầu mở Hành trình sau khi có tem mới, app hiện một lần khoảnh khắc “Tem mới” kèm rung nhẹ.
  Danh sách tem đã xem lưu cục bộ; mất dữ liệu này chỉ làm khoảnh khắc hiện lại.
- Không có điểm, bảng xếp hạng hay chuỗi ngày.

### 5.16. Chi phí chung

Nguyên tắc: chi phí là sổ ghi chép của nhóm (D-011). Không liên kết ngân hàng, ví hay cổng thanh
toán; không nhắc nợ tự động.

- Trip detail có lối vào “Chi phí chung” hiện tổng đã chi và số dư của người dùng (được trả lại,
  cần trả hoặc đã đủ). Chạm vào mở màn Chi phí chung.
- Màn Chi phí chung có ba phần: tóm tắt (tổng chi, số dư của tôi), “Ai trả ai” và danh sách khoản
  chi mới nhất trước. Trống thì hiện một lời gọi hành động “Thêm khoản chi”.
- Khoản chi gồm tên (bắt buộc), số tiền (1 đến 1.000.000.000 đồng), người trả, những người cùng
  chia (ít nhất một), ngày chi và ghi chú tùy chọn. Mặc định người trả là người dùng hiện tại,
  người chia là mọi thành viên đang tham gia, ngày chi là hôm nay.
- Số tiền chia đều cho người cùng chia; phần lẻ đồng chia thêm 1 đồng cho từng người theo thứ tự
  tham gia trip cho tới hết, nên tổng phần chia luôn bằng số tiền. Server tính phần chia; client
  không gửi số tiền từng người.
- Người trả và người cùng chia phải là thành viên đang tham gia trip tại thời điểm ghi hoặc sửa.
- Số dư mỗi người = tổng đã trả − tổng phần phải chịu. “Ai trả ai” gợi ý số lần chuyển ít nhất
  bằng cách ghép người nợ nhiều nhất với người được nợ nhiều nhất cho tới khi cân bằng.
- “Đánh dấu đã trả” trên một dòng gợi ý tạo khoản hoàn tiền: người nợ là người trả, người được nợ
  là người duy nhất cùng chia, số tiền mặc định bằng gợi ý và sửa được. Khoản hoàn tiền không tính
  vào tổng chi của chuyến.
- Người tạo khoản chi hoặc owner được sửa/xóa khoản đó; sửa dùng `version` và trả 409 khi khoản đã
  đổi. Xóa có hộp xác nhận.
- Thành viên đã rời trip vẫn xuất hiện trong số dư nếu còn khác 0 và được đánh dấu “đã rời”; không
  thể chọn họ cho khoản chi mới.
- Màn Chi phí chung tải lại khi mở, sau mỗi thay đổi và khi kéo để làm mới; không có realtime.
- Form thêm khoản chi có nút “Quét hóa đơn” (D-012): chụp ảnh hoặc chọn ảnh có sẵn, app đọc chữ
  trên máy rồi điền sẵn số tiền (ưu tiên dòng tổng như “Tổng cộng”, “Thành tiền”, “Total”; không có
  thì lấy số tiền lớn nhất hợp lệ) và tên khoản chi (dòng chữ đầu tiên giống tên quán) nếu ô đó còn
  trống. Người dùng xem lại, sửa và bấm lưu như bình thường.
- Không đọc được số tiền thì báo ngắn và giữ nguyên form. Từ chối quyền camera hoặc ảnh chỉ báo
  ngắn; nhập tay vẫn dùng được. Thiết bị hoặc bản chạy không hỗ trợ nhận dạng chữ (ví dụ Expo Go)
  thì ẩn nút.

### 5.17. Hồ sơ cá nhân

- Màn Settings mở màn Hồ sơ từ khối tên người dùng.
- Hồ sơ hiện tên hiển thị, email (chỉ đọc), ngày tham gia và tóm tắt hành trình (số tỉnh, số chuyến,
  số ngày đã đi) dùng chung `GET /api/v1/me/travel-stats`; chạm vào tóm tắt mở màn Hành trình.
- Đổi tên hiển thị (1–80 ký tự, bỏ khoảng trắng đầu/cuối) qua `PATCH /api/v1/me`; tên mới hiện ngay
  trong app và với thành viên khác ở lần tải tiếp theo.
- Đổi mật khẩu cần mật khẩu hiện tại và mật khẩu mới 10–128 ký tự, khác mật khẩu cũ. Server xác
  minh mật khẩu hiện tại, lưu hash mới và thu hồi mọi phiên khác của người dùng; phiên đang dùng
  vẫn đăng nhập. Sai mật khẩu hiện tại báo lỗi tại ô nhập, không đăng xuất.
- Đổi email, tải ảnh cá nhân và xóa tài khoản vẫn nằm ngoài phạm vi.

### 5.18. Khám phá và kỷ niệm

- Travel DNA gồm sáu câu hỏi. Mỗi lựa chọn cộng một điểm cho một trong sáu kiểu du khách.
  Nếu hòa, ưu tiên câu trả lời gần nhất trong nhóm đồng điểm. Có thể chọn Luki làm avatar trên máy.
- Surprise Me lọc gợi ý đã xuất bản theo thời lượng và ngân sách tại điểm đến. Chi phí ước tính
  theo thẻ nội dung và quy mô nhóm, chưa gồm vận chuyển đến nơi. Gu du lịch và nhóm đi cùng
  điều chỉnh xác suất quay. Kết quả chỉ điền trước biểu mẫu tạo chuyến.
- Travel Passport mở một trang mỗi chuyến đã khởi hành, dùng tem tỉnh nếu có tọa độ phù hợp.
  Màu bìa mở theo mốc 0, 1 và 3 chuyến. Số hộ chiếu là mã lưu niệm.
- Luckgage Wrapped xem theo chuyến, năm khởi hành hoặc toàn bộ hành trình. Poster PNG chỉ gồm
  danh hiệu, khoảng xem và các số liệu tổng, không đưa tên thành viên, chi phí hay mã mời lên ảnh.
- Vé chuyến đi dùng mã mời và QR hiện có. Chỉ chủ chuyến mới có thể tạo hoặc thu hồi mã.
- Travel Bingo có chín thử thách cá nhân. Một hàng ngang, dọc hoặc chéo đủ ba ô tạo một Bingo.
- Luki phản hồi theo tiến độ, loại chuyến và dự báo nếu có. Chạm ba lần để Luki ăn mừng.
- Kết quả DNA, avatar, màu bìa và Bingo lưu trên thiết bị theo tài khoản. Bingo còn tách theo chuyến.

## 6. Luồng cốt lõi

### 6.1. Người dùng mới

~~~text
Onboarding
  -> Register/Login
  -> Create trip hoặc Join trip
  -> Thành công
  -> Trips Hub
~~~

Cờ hoàn tất onboarding chỉ được lưu sau khi create hoặc join thành công.

### 6.2. Chuẩn bị hành lý

~~~text
Trip Detail
  -> Build packing suggestions
  -> Preview + giải thích
  -> Chỉnh/chọn item
  -> Confirm apply
  -> Checklist được append
~~~

### 6.3. Cộng tác

~~~text
Owner tạo join code
  -> Member nhập code và xác nhận
  -> Server tạo membership
  -> Member đọc/ghi cùng checklist qua REST API
  -> Giao vật dụng cho thành viên và theo dõi tiến độ theo người
  -> Ghi khoản chi chung, xem ai trả ai và ghi nhận đã trả
~~~

### 6.4. Quản trị nội dung

~~~text
Admin tạo rule ở Draft
  -> Preview bằng trip mẫu
  -> Publish version mới
  -> Mobile dùng rule published ở lần generate tiếp theo
~~~

## 7. Product invariants

1. Checklist luôn là nguồn sự thật.
2. Suggestion không tự ghi dữ liệu.
3. Apply suggestion phải có preview và xác nhận.
4. Apply chỉ append; không ghi đè âm thầm.
5. Rule engine deterministic và giải thích được.
6. Weather không chặn trip/checklist.
7. Mọi API trip/checklist đều kiểm tra membership phía server.
8. Quyền admin không được tin từ payload phía client.
9. Join code có hạn dùng và có thể thu hồi.
10. Không commit API key, token, password hoặc secret.
11. UI không dùng màu sắc làm tín hiệu trạng thái duy nhất.
12. Mọi icon-only action có accessible label.
13. Phân công vật dụng chỉ trỏ tới thành viên đang tham gia trip; rời trip sẽ gỡ phân công.
14. Dùng lại checklist chỉ append atomically sau khi người dùng xem trước và xác nhận.
15. Tổng phần chia của một khoản chi luôn bằng số tiền của khoản đó; tổng số dư trong một trip luôn bằng 0.
16. Chi phí chung không di chuyển tiền thật và chỉ thành viên của trip được đọc/ghi.

## 8. Yêu cầu phi chức năng

### Bảo mật

- Mật khẩu được hash bằng thuật toán password hashing phù hợp; không mã hóa hai chiều hoặc lưu
  plaintext.
- Access token ngắn hạn; refresh credential có thể thu hồi.
- Rate limit endpoint đăng nhập, refresh và join.
- Validate input tại API boundary.
- Log không chứa mật khẩu, token hoặc full join code.
- CORS chỉ cho phép origin đã cấu hình.

### Tin cậy dữ liệu

- Tạo trip + owner membership chạy trong một transaction.
- Join trip chạy trong một transaction.
- Apply Smart List chạy trong một transaction.
- Các quan hệ có foreign key và index cho truy vấn chính.
- Migration database được version-control và review.

### UX và accessibility

- Touch target tối thiểu 48 x 48 dp.
- Hỗ trợ dynamic text ở mức thực tế và không cắt nội dung quan trọng.
- Có empty, loading, retry, offline và success state.
- Hỗ trợ reduce motion.
- Tương phản màu phải được audit trước khi chốt token.

### Hiệu năng

- Không tải toàn bộ user/trip trên admin; mọi danh sách lớn có pagination.
- Mobile không block render bằng request không cần thiết.
- Ảnh suggestion có kích thước và fallback rõ ràng.
- API response list chỉ trả field cần thiết; detail endpoint trả dữ liệu sâu hơn.

### Quan sát và hỗ trợ

- Mỗi request có request ID.
- API trả error code ổn định cho client mapping.
- Có health endpoint cho demo/deploy.
- Production log không lộ PII không cần thiết.

## 9. Ngoài phạm vi MVP

- Booking vé, khách sạn hoặc thanh toán (chi phí chung 5.16 chỉ là sổ ghi chép, xem D-011).
- Chat trong trip.
- Realtime presence/WebSocket.
- Chỉnh sửa offline rồi tự hòa giải xung đột phức tạp.
- Đăng nhập social, MFA, email verification và forgot-password hoàn chỉnh.
- AI/LLM suggestions.
- Chuyển owner hoặc nhiều owner.
- File export.
- Public social feed.
- Cổng quản trị đa tenant.

Những mục trên chỉ được đưa vào khi giảng viên yêu cầu hoặc MVP đã đạt toàn bộ quality gate.

## 10. Tiêu chí hoàn thành v2

- Mobile Expo có UI mới và hoàn thành create/join trip, checklist và Smart List.
- Backend tự xây có auth, RBAC, trip membership, checklist, suggestions và OpenAPI.
- PostgreSQL migration/seed chạy lặp lại được.
- Mobile tích hợp API; backend là nguồn sự thật cho dữ liệu cộng tác.
- Web admin quản lý user, trip suggestions và packing rules.
- Luồng demo end-to-end chạy được với hai user và một admin.
- Các thao tác transaction quan trọng có integration test.
- Không có secret trong Git.
- Tài liệu kiến trúc, API, data model, test và demo khớp với code cuối.

## 11. Giả định cần xác nhận với giảng viên

Tài liệu dùng các mặc định sau cho đến khi có câu trả lời khác:

- “Trip suggestion” là nội dung chuyến đi do admin biên soạn, không phải AI.
- Web quản trị cần auth và role admin.
- Backend phải do nhóm viết; dịch vụ hosting/managed PostgreSQL vẫn được phép.
- Chỉ cần chứng minh shared state qua REST; realtime không bắt buộc.
- Không bắt buộc migrate dữ liệu từ APK Compose đang cài.
- Không bắt buộc phát hành App Store; Android development/release build đủ cho bảo vệ.

Nếu một giả định thay đổi, cập nhật tài liệu này trước rồi mới thay đổi code.
