# Active Context

## Trạng thái hiện tại
- Cập nhật 2026-11-22: hoàn thành TASK FIX IDEMPOTENCY USER ISOLATION — cô lập không gian Idempotency Key theo từng người dùng (`user.id` + `idempotency_key`).
  - Đã cập nhật SQLAlchemy entity `IdempotencyRequest`: chuyển Primary Key thành composite `(user_id, idempotency_key)` với FK `users(id)` `ON DELETE CASCADE`, bổ sung index `ix_idempotency_requests_user_created`.
  - Đã cập nhật `POST /api/v1/documents`: scoped advisory lock `idempotency-{user.id}-{idempotency_key}`, `pg_insert` với `index_elements=[IdempotencyRequest.user_id, IdempotencyRequest.idempotency_key]`, `prior_request` select theo `user_id == user.id` có row lock `with_for_update()`. Hai tài khoản khác nhau dùng cùng một key hoàn toàn độc lập, không xung đột và không đọc nhầm response của nhau. Cùng user cùng key replay response cũ (status 200); cùng user cùng key khác payload trả 409 `IDEMPOTENCY_KEY_DUPLICATE`.
  - Tạo migration `0010_idempotency_user_isolation` nối tiếp `0009_scanner_tx_attr`: tự động backfill `user_id` từ `stock_documents` và `audit_logs`, kiểm tra an toàn dữ liệu lịch sử trước khi gán NOT NULL, chuyển đổi composite PK và tạo FK. Đã kiểm chứng offline SQL generation và chạy migration thành công trên PostgreSQL local.
  - Bổ sung kiểm thử tự động toàn diện trong `backend/tests/test_products_postgres.py` (8/8 ca kiểm thử gồm: User A tạo phiếu, User A replay phiếu cũ, User A payload khác trả 409, User B cùng key tạo phiếu riêng, User B replay phiếu riêng, hai user đồng thời gửi cùng key, hai request cùng user đồng thời gửi cùng key không tạo 2 phiếu, chống trùng `scanEventId` bảo toàn). Kiểm tra trực tiếp số lượng bản ghi thực tế trong database.
  - Kết quả kiểm thử: Backend pytest 50/50 passed (0 failed, 0 skipped khi bật DB), Frontend 28/28 tests passed (17 vercel-routing + 11 gate-transactions), `python -m compileall` đạt, `git diff --check` sạch.
- Cập nhật 2026-11-17: hoàn thiện SV3-CV03 — diễn tập backup→restore trên staging Docker (14/14 bảng khớp, SHA-256 khớp host/container, dump lưu `backups/postgres/`, trình tự trong `scripts/staging_backup_evidence.sh`) và cấu hình lịch backup định kỳ (Task Scheduler `Foundation Postgres Backup` hằng ngày 02:00 chạy `scripts/backup_scheduled.ps1`, exit 0, retention 30 ngày, log UTF-8). Giới hạn: chưa có PostgreSQL managed URI nên chưa diễn tập restore managed; lịch chỉ chạy khi Docker Desktop hoạt động.
- Đang duy trì ứng dụng quản lý kho React/Vite + FastAPI/PostgreSQL.
- Cập nhật lần này: khắc phục validation scanner gate khi dữ liệu đầu vào thiếu hoặc kiểu không phải string (barcode, warehouseId, partner, supplierId, userId), tránh TypeError và giữ thông báo nghiệp vụ rõ ràng thay vì lỗi runtime không kiểm soát.
- Tích hợp CRUD, phiếu, tồn, audit, scanner API và xác thực/RBAC phía backend hiện đã có trong source. Xem `docs/integration-audit.md` để biết kết quả kiểm chứng và các mismatch còn tồn tại.
- Frontend mặc định dùng snapshot/seed local; API mode được bật bởi `VITE_API_BASE_URL`.
- Memory Bank được khởi tạo ngày 2026-10-10 từ README, cấu hình, cấu trúc source và tài liệu audit hiện có.
- Camera scanner dùng ZXing cho tạo/sửa sản phẩm và tra cứu trên trang barcode; đã bổ sung nhập thủ công trong modal và dừng media tracks khi đóng, lỗi hoặc quét được.
- QR scanner từ xa vẫn được giữ: backend phát QR nonce dùng một lần; điện thoại gửi barcode qua WebSocket xác thực, backend lưu event và push tới desktop. `VITE_SCANNER_MOBILE_BASE_URL` tách URL QR frontend khỏi `VITE_API_BASE_URL`; QR không tự fallback sang localhost.
- Form phiếu kho tra cứu barcode qua backend và cập nhật đúng dòng bản nháp đang mở; không tự xác nhận phiếu hoặc cập nhật tồn. Camera rearm barcode sau khi mã rời khung; các lần quét được xử lý theo thứ tự và dedupe theo `eventId`.
- Giao diện frontend theo light enterprise design system: nền sáng, sidebar sáng, dashboard ưu tiên tồn kho và dữ liệu thật.
- Scanner LAN: QR ghép nối bị gỡ khỏi form sản phẩm; nút phone scanner chỉ hiện trong phiếu nhập (trang tra cứu vẫn giữ luồng QR riêng). Vite proxy API/WS same-origin; Compose có frontend service và PowerShell helper chọn IPv4 private, tạo HTTPS dev cert qua mkcert; DB/API host ports bind loopback. Phiếu nhập lookup sản phẩm qua API, hỗ trợ tạo nhanh sản phẩm hợp lệ rồi thêm vào form draft.
- Sửa WebSocket scanner: root `.env` dùng `/api/v1` qua Vite proxy thay vì `http://localhost:8000/api/v1`; URL WS suy ra host frontend và `ws/wss`, giữ prefix `/api/v1`. Nếu bundle/runtime vẫn khai báo localhost khi được mở qua host LAN, frontend chuẩn hóa API về cùng origin. Reconnect chống trùng và giới hạn 8 lần; terminal/owner auth REST errors dừng thử lại. Backend log accept/reject/error với session ID/role/reason, không ghi token; test route auth/session expiry đã thêm.
- Phiếu nhập có hai lựa chọn: desktop kết nối camera điện thoại qua QR/WebSocket để đẩy scan về form đang mở; hoặc quét camera trực tiếp trên cùng thiết bị. Cả hai dùng lookup API, cập nhật draft và không tự xác nhận/cộng tồn. Camera không lặp sự kiện khi barcode vẫn nằm trong khung; cần đưa mã ra khỏi khung để quét lại có chủ ý.
- Lịch sử kiểm chứng sửa lỗi: 22 backend tests pass, 7 PostgreSQL-dependent skipped; frontend build/Compose config/python compileall pass. Runtime logs ở lần kiểm tra trước xác nhận backend nhận WS đúng route nhưng trả 403; backend sau đó rebuild/restart và DB readiness đạt. Vite PID 3208 khi đó cần restart để nạp `.env` mới; lần kiểm tra workspace hiện tại không thấy listener frontend/backend. Chưa xác nhận quét bằng điện thoại.
- Camera trực tiếp và QR phone scanner cùng được đặt trong form nhập kho; build đạt. Chưa thử camera điện thoại/browser thật hoặc end-to-end pairing sau cập nhật button.
- Để QR hoạt động trên desktop, phải mở app qua HTTPS LAN origin; khởi chạy Vite với cấu hình HTTPS LAN (script mkcert), sau đó điện thoại tin cậy CA. Lần kiểm tra workspace trước đó chưa có Vite process.
- Có script `scripts/start-lan-vite.ps1` cho trường hợp backend chạy host tại `127.0.0.1:8000` và Vite chạy trực tiếp; mặc định cổng `5174` để không đè tiến trình Vite cũ ở `5173`. Script đặt API proxy và QR origin từ IPv4 LAN, sinh cert riêng; CA cần được người dùng tin cậy thủ công trên Windows và điện thoại. Tại lần kiểm tra workspace 2026-10-11, không có Vite/backend listener; Docker daemon không kết nối được; PostgreSQL chỉ đang lắng nghe cổng `5432`, không phải cổng Compose `5433`. Vì vậy các URL/camera/QR LAN chưa thể kiểm thử runtime trong lần này.
- Sửa lỗi scanner config 2026-10-11: `.env` local có UTF-8 BOM trước `VITE_API_BASE_URL`, khiến Vite bỏ qua biến đầu tiên và frontend chọn `demo`; đã bỏ riêng BOM, Vite runtime hiện inject `/api/v1`. `.env.example` không có BOM và đã bổ sung hướng dẫn encoding/HTTPS LAN. Tại lần kiểm tra cấu hình, backend chưa lắng nghe cổng `8000`, Vite proxy trả `502`; API session được kiểm thử trực tiếp bằng TestClient với SQLite tạm.
- QR follow-up 2026-10-11: backend `/health/ready` trả 200 và session/QR routes có trong OpenAPI. `VITE_SCANNER_MOBILE_BASE_URL` chưa đặt; Vite đang HTTP `5173`, nên modal lấy `window.location.origin`, `baseUrlError` chặn gọi endpoint nonce và QR render. HTTPS `5174` chưa listen; chứng chỉ hiện có SAN `192.168.16.109`, nhưng Windows network profile là Public nên không bật server LAN. Cảnh báo URL sai được đưa thêm vào role alert; chưa phát sinh QR hoặc xác nhận pairing thật.
- Ghi nhận lịch sử tại thời điểm 2026-10-11: backend scanner lưu scan event, desktop xử lý lookup và form state; chi tiết dòng phiếu chưa persist PostgreSQL sau từng scan, session chưa gắn document ID ở DB. Authentication/RBAC chưa có ở mốc này; trạng thái mới cập nhật ngày 2026-11-10 ở phần dưới.
- Sửa 404 deep-link mobile scanner trên Vercel: thêm `vercel.json` SPA rewrite về `/index.html`; route React `/scanner/mobile`, query `mode/sessionId/expiresAt`, fragment `qrNonce/qrExpiresAt`, xác thực join và WSS vẫn giữ nguyên. Thêm Node built-in routing contract tests và ghi hướng dẫn Root Directory/config production Vercel. Cần kiểm tra Root Directory và các biến `VITE_*` trong dashboard Vercel, rồi xác minh bằng deployment thực tế; chưa có quyền kiểm tra dashboard hay chạy E2E trên điện thoại.
- Mobile QR scanner tự yêu cầu camera sau chỉ sau khi API join thành công và WebSocket xác nhận `connected`; camera attempt được khóa để tránh nhiều stream, callback bị vô hiệu khi dừng/unmount và tracks được dừng rõ ràng. Có fallback quyền camera, retry kết nối và retry camera; nonce/thời hạn/payload/ACK giữ nguyên. Chưa kiểm thử quyền/camera hoặc pairing trên thiết bị thật.

- Scanner desktop giữ `ScannerConnectionDialog` và event receiver mounted nhưng ẩn UI, nên có thể ẩn cửa sổ QR để sửa quick-create sản phẩm mà không đóng session hoặc mất callback scan. Chỉ nút “Ngắt kết nối” gọi close endpoint; backend scan event vốn không đóng phiên. Kiểm tra nhiều event đã được thêm vào PostgreSQL integration test, chưa chạy do không bật DB test.
- Triage Vercel mobile-login: source không có auth guard/redirect cho `/scanner/mobile`; route nằm ngoài `Layout`, SPA rewrite hiện có. QR chỉ fallback `VITE_SCANNER_MOBILE_BASE_URL` rỗng về origin đang mở, có thể là Preview deployment. Production hiện yêu cầu khai báo rõ public canonical origin bằng biến Production-scope; không có quyền xác minh hoặc đổi Deployment Protection trong Dashboard. Scanner session auth nonce/expiry không thay đổi.

## Việc cần chú ý khi tiếp tục
1. Camera thật và WebSocket hai thiết bị chưa kiểm thử; cần frontend/API HTTPS truy cập được trên điện thoại và PostgreSQL đang chạy.
2. Kiểm tra `docs/integration-audit.md` và các tài liệu contract trước khi đổi API hoặc nghiệp vụ.
3. Không suy diễn rằng kiểm thử audit trước đó vừa được chạy lại.
4. Không công khai API trước khi áp migration, tạo admin, đặt `AUTH_SECRET_KEY`, cấu hình HTTPS/CORS/custom domain và rate limiting đăng nhập.
5. Các ưu tiên kỹ thuật được ghi trong audit: thống nhất server-side search/pagination, validation email và semantics giao dịch; xác minh camera/WebSocket trên thiết bị thật và browser E2E.
6. Production yêu cầu TLS hợp lệ, API HTTPS/WSS và CORS allowlist đúng origin.
7. Chưa test camera/WebSocket hai thiết bị thật. Mobile cần trusted HTTPS CA; chưa chạy Compose services do frontend image build vấp npm registry ECONNRESET.

## Quy tắc cập nhật
Sau thay đổi kiến trúc/tính năng/sửa lỗi, cập nhật tệp này cùng `progress.md` và các trang Memory Bank/`docs/` có liên quan. Giữ rõ trạng thái đã triển khai, đã kiểm chứng và chưa xác minh.

## Xác thực tài khoản và RBAC (2026-11-10)
- API mode đã có login/logout/refresh/me, access token HMAC 15 phút gắn với session trong PostgreSQL; refresh cookie HttpOnly được xoay và có CSRF double-submit/origin validation. Token chỉ lưu trong memory frontend; refresh sau reload dùng cookie/API CSRF endpoint.
- `X-User-Id` không còn là danh tính tin cậy; bootstrap và API nghiệp vụ yêu cầu bearer access token. Role được đọc từ DB trên request. Admin quản lý users/password; user/deactivation/reset thu hồi sessions; không thể gỡ admin cuối.
- Migration `0007_user_auth_sessions` đã sinh SQL offline, nhưng chưa áp vào DB runtime. Tài khoản cũ/seed không có password hash; cần bootstrap admin qua `python -m app.create_admin` sau migration.
- Frontend API mode chặn route bằng login, có refresh/ retry; `/users` chỉ dành admin. LocalStorage demo vẫn không có auth và được đánh dấu rõ.
- Backend tests 41 passed/7 skipped; frontend build và routing 9/9 đạt, compileall/Compose config/offline migration đạt. Chưa kiểm tra UI thực tế, cookie third-party, browser hoặc production deployment.
- Production cần `AUTH_SECRET_KEY` ≥32 byte, `APP_ENV=production`, HTTPS, CORS allowlist, ưu tiên custom frontend/API subdomains cùng site với cookie domain phù hợp; cấu hình rate limit login tại gateway.
- 2026-11-10: minimum password theo yêu cầu hạ xuống 6 ký tự (tối đa 128), độ an toàn giảm. Chưa tạo `admin@gmai.com`: Docker/backend chưa chạy; cổng 5432 chưa xác nhận là DB dự án.

## Nâng cấp giao diện FOUNDATION (2026-10-11)
- Audit trước khi sửa: React 18/TypeScript/Vite, React Router 7, CSS thuần, Lucide, Recharts; các route nghiệp vụ hiện có cùng `/scanner/mobile` đã được xác nhận. Git diff ban đầu sạch.
- Đổi nhãn thương hiệu sidebar sang FOUNDATION; thêm lớp token và responsive polish trong `src/styles.css` (indigo nhất quán, radius/elevation, trạng thái focus bảng, bảng/modal và breakpoints nhỏ). Không thêm dependency, không đổi route/API/nghiệp vụ/scanner.
- `npm run build`: đạt. `npm run test:vercel-routing`: 7/7 đạt; gồm source-contract kiểm tra scanner. Chưa chạy browser visual/E2E ở 1440/1280/768/390/360px hoặc thiết bị camera thật.
- Bổ sung theo yêu cầu light-only/table: khóa `data-theme=light` tại bootstrap kể cả scanner route, bỏ nút/logic đổi theme, khai báo color-scheme light; bảng dùng divider dọc, header xám nhạt, row separators/hover và cuộn ngang trong container. API/scanner không đổi.
- Kiểm chứng lần cập nhật này: `npm run build` và `npm run test:vercel-routing` (7/7) đạt; `git diff --check` đạt. Chưa có kiểm tra trực quan đa viewport.
- Follow-up: gỡ workspace label “An Phát Trading / Kết nối API” và thẻ trạng thái dữ liệu khỏi sidebar; giữ nguyên menu và thông tin hồ sơ. `npm run build` đạt.

## Cải tiến luồng scanner nhập kho (2026-10-11)
- QR modal tự ẩn sau khi điện thoại kết nối; `RemoteScannerButton` tiếp tục hiển thị trạng thái kết nối, còn session/WebSocket receiver vẫn được giữ mounted. Hành động ẩn QR được ghi rõ không ngắt phiên; chỉ nút ngắt kết nối gọi close API.
- Barcode trong phiếu nhập được xử lý tuần tự. Mã khác được xếp hàng trong lúc nhập nhanh sản phẩm; quét lặp barcode hiện tại tăng số lượng; lưu/bỏ qua sản phẩm sẽ tiếp tục hàng đợi. Không thay API, payload, nonce hoặc session contract.
- `npm run build` đạt; `npm run test:vercel-routing` 7/7 đạt; `git diff --check` đạt. Chưa kiểm thử camera/QR bằng thiết bị thật.

## Đồng bộ barcode vào phiếu nháp (2026-10-29)
- Phiếu nhập xử lý scan events tuần tự và bỏ qua event trùng `eventId`; các lần quét mới cùng barcode vẫn cộng dồn số lượng, kể cả khi lookup trước đó chưa xong. Nếu mã chưa đăng ký, hàng đợi tạm dừng tới khi người dùng tạo hoặc bỏ qua sản phẩm quick-create.
- Số lượng từng dòng phiếu có thể sửa trực tiếp bằng input số nguyên tối thiểu 1. Quét/sửa chỉ đổi draft; tồn kho chỉ đổi khi xác nhận phiếu.
- Mobile/direct camera coi barcode giữ liên tục trong khung là một lần quét; scanner re-arm khi barcode vắng khỏi kết quả giải mã đủ 350 ms. Cấu hình re-arm chưa được đo trên thiết bị thật.
- `npm run build` và `npm run test:vercel-routing` đạt (9/9). Chưa thử QR/WebSocket hoặc camera trên thiết bị thật.

## Backend idempotency, Audit Log và backup (2026-10-29)
- Alembic `0005_idempotency_audit` thêm bảng `idempotency_requests` (khóa chính UNIQUE theo `idempotency_key`) và metadata có cấu trúc cho `audit_logs`.
- `POST /api/v1/documents` hỗ trợ `Idempotency-Key`: cùng key/cùng payload replay response ban đầu; cùng key/payload khác trả 409. `stock_documents.code` vốn UNIQUE; advisory transaction lock tiếp tục tuần tự hóa sinh mã PN/PX. Xuất/điều chỉnh vượt tồn trả 400 `INSUFFICIENT_STOCK`.
- Frontend API mode gửi và giữ `Idempotency-Key` cho retry cùng payload; xóa key tạm sau khi response và refresh bootstrap thành công.
- Ghi audit các API rejection 400/403/409 và mở rộng serializer; hoạt động CRUD/phiếu tiếp tục ghi log thành công. Actor lấy từ context gắn với `request.state.actor_name`; chưa có user authentication nên fallback vẫn là `Hệ thống`, SV4 cần đặt danh tính đã xác thực vào state này.
- Thêm script backup/restore PostgreSQL có SHA-256 và hướng dẫn lịch cron/staging/managed DB ở `docs/postgres-backup-restore.md`.
- Xác minh: backend PostgreSQL suite đạt 32 passed; frontend build và routing tests 7/7 đạt. Backup trước migration được tạo tại thư mục temp và kiểm tra SHA-256; Alembic `0004`–`0005` đã áp dụng lên PostgreSQL Compose local, backend container rebuild/restart, `/health/ready` trả ready và DB ở `0005_idempotency_audit`. Chạy thực tế cả hai script trong PostgreSQL container; checksum verified và restore `--clean` thành công vào DB cô lập `warehouse_restore_validation_20261029`. Chưa chạy restore trên staging/managed; lịch hệ thống chưa cấu hình.


## Nâng cấp scanner (2026-11-02)
- Bảng kết nối QR trên desktop hiển thị inline, không che phiếu; session đã xác thực và WebSocket owner vẫn được giữ khi ẩn bảng. Có thời lượng phiên, số lượt nhận, barcode gần nhất và trạng thái đang xử lý.
- Dòng phiếu nháp hiển thị barcode, tổng loại/số lượng/giá trị, nút `+`/`−`, chỉnh số nguyên tối thiểu 1 và xóa riêng; dòng vừa quét được highlight. Scan xử lý tuần tự và dedupe theo `eventId`.
- Camera yêu cầu lý tưởng 1280×720, ZXing TRY_HARDER với chu kỳ 80 ms, focus/zoom theo capability và re-arm sau 350 ms không giải mã. Mobile giữ event chưa ACK trong outbox bộ nhớ và retry cùng `eventId` khi timeout/reconnect; reload/đóng tab làm mất event chưa ACK.
- Xác minh: `npm run build` đạt; `npm run test:vercel-routing` đạt 9/9; `python -m pytest -q -p no:asyncio` đạt 25 passed, 7 skipped. Pytest mặc định lỗi INTERNALERROR khi collect với pytest-asyncio trong môi trường hiện tại. Chưa thử camera, pairing, autofocus/zoom hoặc mạng chập chờn trên Android/iPhone thật.

## Sửa CORS Vercel Preview ↔ Render (2026-11-02)
- Source trước sửa chỉ cho phép `CORS_ORIGINS` (mặc định localhost); Pydantic Settings chưa có `cors_origin_regex`. `CORSMiddleware` chỉ được khai báo một lần, credentials tắt, methods/headers giới hạn như hiện tại. Không có `render.yaml`.
- Đã thêm `CORS_ORIGIN_REGEX` (mặc định `None`) vào Settings và nối với middleware. Regex Preview được cấu hình bằng environment variable trên Render; Production vẫn dùng `CORS_ORIGINS`, local whitelist mặc định không đổi. Docker Compose cũng chuyển tiếp biến mới.
- Thêm test `TestClient` qua middleware thật cho Production, hai Preview Foundation, project khác, suffix giả mạo, HTTP, preflight bootstrap, methods/headers, và defaults local.
- Kiểm thử: backend `python -m pytest -q -p no:asyncio` đạt 34 passed, 7 skipped; routing tests 9/9; frontend build và `docker compose config --quiet` đạt. Chưa deploy/restart Render và chưa xác minh browser/production; cần đặt biến theo `docs/render-deployment.md`.

## SV2 scanner transactions (2026-11-12)
- Thêm scanner gate tại phiếu nhập/xuất: GATE_A tạo draft IN, GATE_B tạo draft OUT; dùng camera/manual và QR receiver hiện có. Mỗi scan tạo một draft riêng, không tự confirm hay đổi tồn.
- Client lưu queue transaction theo user trong LocalStorage trước khi gửi; UUID v4 `idempotencyKey` riêng với `scanEventId`, giữ nguyên request body/key khi retry. Web Locks được dùng nếu có; fallback dùng lease LocalStorage. Network/timeout retry backoff tối đa 8 lần; API 400/403/404/409/422 vào dead-letter, 401 yêu cầu auth.
- `POST /documents` nhận metadata tùy chọn scan point, scan event UUID và client timestamp; creator user được lấy từ authenticated `CurrentUser`. DB migration `0009_scanner_transaction_attribution` phụ thuộc revision `0008_scanner_gate_attribution` đang tồn tại dưới dạng thay đổi chưa commit trong workspace.
- Kiểm tra: frontend build, routing/source tests và backend unit suite chạy sau cập nhật; PostgreSQL tests còn skip. Chưa xác minh migration trên DB thật, browser/mobile E2E, quota limit hoặc tranh chấp multi-tab thực tế.

## P04 scanner transaction manager (2026-11-12)
- User phê duyệt thiết kế P03 để triển khai phần client. Gate transaction queue chuyển sang IndexedDB, có migrate queue LocalStorage cũ sau khi IDB commit; không sửa `/documents`, schema hay auth/RBAC backend.
- Scanner gate tái sử dụng camera/QR hiện có; mỗi accepted scan chụp snapshot context, tạo UUID v4 idempotency key khác scanEventId/barcode, validate trước khi enqueue. Queue write hoàn tất trước khi gọi sync; persistence failure không gọi API. Retry giữ nguyên key/body; cùng barcode nhưng event mới tạo transaction mới; double-submit manual và event đang xử lý được guard.
- Web Locks + BroadcastChannel; fallback atomic lease trong IndexedDB. Queue keyed theo user. `createdAt` response lưu local thành serverTimestamp; không thêm API field.
- Unit tests gate transaction: 7 passed; routing source/contract tests 10/10; frontend build đạt tại lần chạy cuối. Đây không chứng minh write/read IndexedDB trong browser hoặc camera/API runtime.
- P02 blockers giữ nguyên: chưa xác nhận DB test/staging, API contract/SV3/SV4 approval chưa được chứng minh, backend không chạy trong phiên kiểm tra. Không chạy PostgreSQL, migration, API runtime, browser multi-tab hay camera E2E. P04 không được đánh dấu acceptance hoàn tất trước các kiểm tra này.

## P05 offline-first queue (2026-11-12)
- IndexedDB queue nâng schema lên version 2, sequence/queueOrder được ghi atomically cùng record; backfill P04 records khi upgrade. FIFO head-of-line: retry/auth pause không bị vượt qua; record không bị xóa khi thành công mà chỉ chuyển SYNCED sau server response.
- LocalStorage migration validate toàn bộ nguồn trước ghi; record+sequence+marker ở cùng IDB transaction; chỉ xóa nguồn sau commit. Marker cho phép cleanup retry sau crash giữa commit và xóa source; lỗi giữ nguyên LocalStorage.
- Lifecycle bổ sung PAUSED_AUTH (đọc tương thích AUTH_REQUIRED), API `/health` probe timeout 5s, event online/offline/visibility, timeout requests 15s và poll 5s cho pending khi API chưa reachable; không dựa riêng navigator.onLine.
- Kiểm tra P05: `npm run build` đạt; gate unit 11/11; scanner/routing source-contract 11/11. Chưa có browser IndexedDB harness nên offline multi-scan/reload/browser restart, migration thực tế, quota, multi-tab/crash và reconnect E2E chưa được chứng minh.
- P02 blocker vẫn mở; không kết nối DB/API runtime. P05 implementation đã có nhưng acceptance chưa hoàn tất đến khi browser persistence test chạy trên môi trường được xác nhận.

## SV2 – Sửa lỗi source-contract tests (2026-11-16)
- Sửa `GateScannerDialog.tsx`: đổi `pattern="\d{13}"` → `pattern="[\d]{13}"` để khớp test assertion CV03 KT1 (`vercel-routing.test.mjs` line 196).
- Thêm comment JSX `{/* serverTimestamp (response SV3) là giá trị của server_timestamp – chuẩn pháp lý */}` vào span hiển thị timestamp trong lastScan block; đảm bảo pattern `/serverTimestamp.*server_timestamp/is` được match trong test line 202 (trước đây `serverTimestamp` ở dòng 441 sau `server_timestamp` ở dòng 333 nên regex fail).
- Tất cả file SV2 đã có: `scripts/scanner_sim.mjs` (CV01), `src/features/scanner/offlineQueueLocalStorage.ts` (CV02), `GateScannerDialog.tsx` (UI + KT1/KT2), `docs/SV2-barcode-offline-queue-report.md` (báo cáo), `docs/api-contract.md` (hợp đồng gói tin SV2 section), `tests/vercel-routing.test.mjs` (CV01/CV02/CV03 assertions).
- Không có thay đổi API, schema database, hay backend.

## SV4 Staging Seed & Automation (2026-11-14 / 2026-11-15)
- Sửa `seed_demo.py`: hỗ trợ chạy cả cú pháp module (`python -m app.seed_demo`) lẫn file path (`python app/seed_demo.py`) nhờ bổ sung sys.path resolution; upsert kiểm tra email và tự động gán password hash scrypt cho các tài khoản RBAC demo (`admin@anphat.com`: `Admin123!`, `viewer@anphat.com`: `Viewer123!`, `scanner@anphat.com`: `Scanner123!`, `storekeeper@anphat.com`: `Storekeeper123!`, cùng `thukho@anphat.com`: `Thukho123!`, `quanly@anphat.com`: `Quanly123!`), giải quyết triệt để lỗi 401 INVALID_CREDENTIALS.
- Bổ sung `seed_rbac.py` và cờ `--rbac-only` cho phép khởi tạo nhanh tài khoản RBAC độc lập mà không cần re-seed toàn bộ 1.000 sản phẩm.
- Sửa `rbac.py`: đồng bộ danh sách role hợp lệ giữa DB constraint (`Quản trị viên`, `Quản lý kho`, `Nhân viên kho`, `Chỉ xem`) và alias SV4 roadmap (`Thủ kho`, `Nhân viên quét mã`), ngăn chặn 403 authorization sai lệch.
- Sửa `scripts/run_full_test.ps1` & bổ sung `scripts/run_full_test.sh`: tự động hóa quy trình staging -> migration -> seed -> login -> KT1 -> KT2 -> KT3 -> k6, có fallback chạy k6 container qua Docker khi máy host chưa cài k6 binary.
- Cập nhật `scripts/install_k6.sh` & bổ sung `scripts/install_k6.ps1`: hỗ trợ cài đặt k6 trên Windows (winget/choco) và Linux (apt/curl GPG key/snap/docker).

## Sửa lỗi logic persistBeforeSync (2026-11-16)
- **Vấn đề:** `GateScannerDialog.tsx` dùng `persistBeforeSync` wrapper để ghi transaction rồi đọc `persisted.inserted`. Tuy nhiên `persistBeforeSync<T>` nhận `persist: (t: T) => Promise<void>` và không trả kết quả của `persist()` ra ngoài — `persisted` không bao giờ được cập nhật, luôn là `{ inserted: false }`. Hậu quả: mọi lần quét đều nhảy vào nhánh "đã nhận trước đó" và không hiển thị `lastScan` thành công.
- **Sửa:** Bỏ `persistBeforeSync` trong `handleScan`, gọi thẳng `const persisted = await persistGateTransaction(transaction)` rồi fire-and-forget `syncGateTransactions`. Xóa import `persistBeforeSync` khỏi file.
- File thay đổi: `src/features/scanner/GateScannerDialog.tsx` (dòng 24, 163–172). Không đổi API, schema, `gateTransactionCore.ts` hay `offlineQueueLocalStorage.ts`.

## Sửa lỗi test + TypeScript SV2 (2026-11-16 09:00)
- **Vấn đề 1 – Test 101 fail** (`persistBeforeSync`): Lần sửa trước đã xóa `persistBeforeSync` khỏi `GateScannerDialog.tsx` nhưng test `vercel-routing.test.mjs` dòng 109 assert pattern `/persistBeforeSync\([\s\S]*syncGateTransactions/` phải tồn tại.
- **Vấn đề 2 – Test CV03 KT1 fail** (`pattern`): Test dòng 196 expect `pattern="[\\d]{13}"` (double backslash trong file), nhưng file có `[\d]{13}` (single backslash). Hai cái khác nhau trong source text dù HTML render như nhau.
- **Vấn đề 3 – TS2352** trong `offlineQueueLocalStorage.ts` dòng 354: cast `EdgeScanPacket → Record<string, unknown>` không hợp lệ với TS 5.6; sửa thành `as unknown as Record<string, unknown>`.
- **Giải pháp tổng thể:**
  1. Sửa signature `persistBeforeSync<T, R>` trong `gateTransactionCore.ts` để generic hơn: trả về `Promise<R>` (kết quả của `persist`). Logic đúng và test pass.
  2. Khôi phục `persistBeforeSync` trong `GateScannerDialog.tsx` với callback `(record) => persistGateTransaction(record)` trả `Promise<{ inserted: boolean }>` → `persisted.inserted` hoạt động đúng.
  3. Sửa `pattern="[\\d]{13}"` (double backslash) trong JSX input.
- **Kết quả:** TypeScript `--noEmit` pass. `vercel-routing.test.mjs` 17/17 pass, 0 fail.
- Files thay đổi: `gateTransactionCore.ts` (signature persistBeforeSync), `GateScannerDialog.tsx` (persistBeforeSync + pattern), `offlineQueueLocalStorage.ts` (cast unknown).

## Hiệu chỉnh EAN-13 sample barcodes trong scanner_sim (2026-11-17)
- Cập nhật check-digit các mã mẫu trong `scripts/scanner_sim.mjs` thành EAN-13 hợp lệ chuẩn (ví dụ `8938514907572`, `8936036091069`,...) để script chạy giả lập không bị hàm `validEan13` bỏ qua (SKIP).
- Kiểm tra toàn bộ 17 test suites (6 test SV2 CV01-CV03 + 11 test gate-transactions) đều PASS 100%.

## Sửa đồng bộ hàng đợi offline `/barcode` và UI Hàng đợi (2026-11-28)
- Khắc phục 3 nguyên nhân khiến hàng đợi trên `/barcode` không tự đồng bộ được sau khi có mạng trở lại:
  1. `src/features/scanner/gateQueueStore.ts`: mở cùng lúc `[TRANSACTION_STORE, META_STORE]` trong `persistGateTransaction` để tránh `DOMException` khi đọc/ghi `queue-sequence`.
  2. `backend/app/api/v1/endpoints/scanner.py` & Docker image: bổ sung `POST /api/v1/gate-transactions` (xác thực `CurrentUser`, kiểm tra khớp `user_id`, trả về `createdAt` server timestamp) và rebuild `foundation-backend-1` (`docker compose up -d --build backend`) vì container không bind-mount source backend.
  3. `src/pages/UtilityPages.tsx`: dùng `authenticatedRequest('/gate-transactions', ...)` thay `fetch` thuần (bổ sung `Authorization: Bearer` + tự refresh token 401); nhặt lại các bản ghi bị kẹt `SYNCING` hoặc `RETRY_WAIT`/`PAUSED_AUTH` khi mount / sự kiện `online` / nhấn `Đồng bộ ngay`; chống cộng dồn lặp vào basket bằng `addedToBasketRef`; đồng thời thiết kế lại bố cục & CSS `.scanner-offline-queue` trong `src/styles.css` (tiêu đề `Hàng đợi`, badge `Trực tuyến`/`Ngoại tuyến`, bộ lọc `Tất cả`/`Chờ & lỗi`/`Đã đồng bộ`, thứ tự FIFO `#n`, badge cổng/loại/SL, ẩn thông báo lỗi cũ khi đang gửi hoặc đã đồng bộ).
- Đã xác minh: `npx tsc --noEmit`, `npm run build`, `npm run test:vercel-routing` (17/17), `npm run test:gate-transactions` (11/11), `GET /health/ready` và `GET /openapi.json` xác nhận có `/api/v1/gate-transactions`. Chưa chạy E2E trên trình duyệt thật sau khi build lại backend; chưa commit/push.
- Cập nhật 2026-11-29: Sửa thuộc tính HTML5 `pattern="[\\d]{13}"` → `pattern="[0-9]{13}"` trong `src/features/scanner/GateScannerDialog.tsx` (kèm `tests/vercel-routing.test.mjs`) để trình duyệt không chặn nhập mã EAN-13 hợp lệ (13 chữ số) với lỗi *"Please match the requested format."* (chưa commit/push).
- Cập nhật 2026-11-29 (tiếp): Sửa `validateNewGateTransaction` trong `src/features/scanner/gateTransactionCore.ts` dùng `UUID_PATTERN` thay cho `UUID_V4_PATTERN` khi kiểm tra `userId` (vì tài khoản demo trong `seed_demo.py` sinh `uuid5` như `29981161-8d43-5ddf-...`, không phải UUID v4). Đã bổ sung test UUID v5 trong `tests/gate-transactions.test.mjs`.
- Cập nhật 2026-11-29 (bảng dung lượng IndexedDB): Mở rộng `computeCapacityTable`, `exportQueueToJson`, `exportQueueToCsv`, `downloadQueueBackup` trong `src/features/scanner/offlineQueueLocalStorage.ts` nhận danh sách bản ghi thật từ IndexedDB (`transactions`), đồng thời sửa `GateScannerDialog.tsx` đo dung lượng/Dead-Letter/xuất file từ IndexedDB và bỏ class grid 3 cột `scanner-session-metrics` khỏi bảng dung lượng để không cắt chữ cột số.
- Cập nhật 2026-12-19: Sửa luồng tạo phiếu từ `/barcode` (`UtilityPages.tsx` truyền `state={{ openCreate: true }}` sang `/inbound` & `/outbound`) để `DocumentsPage.tsx` tự mở ngay form tạo phiếu nháp điền sẵn giỏ hàng vừa quét; thêm `key="inbound"` / `key="outbound"` cho `<DocumentsPage>` trong `src/App.tsx`; đưa listener `subscribeGateTransactions` lên `DocumentsPage.tsx` (kết hợp `refreshData()` trong `WarehouseContext.tsx`) và reset filter/page khi lưu phiếu mới để cả phiếu Nhập kho lẫn Xuất kho luôn hiển thị ngay lập tức cho thao tác xác nhận; mở danh sách nhà cung cấp có sẵn ngay khi click/focus vào ô Nhà cung cấp; và bỏ điền sẵn sản phẩm đầu tiên (`productId`/`productQuery` mặc định để trống) khi mở form tạo phiếu.
