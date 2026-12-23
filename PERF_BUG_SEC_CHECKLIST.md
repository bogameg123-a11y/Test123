# CHECKLIST TỐI ƯU ĐỘ MƯỢT TUYỆT ĐỐI, DIỆT LỖI VẶT & BẢO MẬT — Vấn Đạo Trường Sinh

> **Nguyên tắc thép:** Đạt 60FPS ổn định, 0 micro-stutter, 0 tụt FPS khi xả đại chiêu / PK 2 người **MÀ KHÔNG HẠ CẤP ĐỒ HỌA** (giữ nguyên 100% UnrealBloomPass, Cel-Shading, Custom GLSL Shaders, bóng đổ, nước, bầu trời, mô hình, quy mô & số lượng chiêu thức).

---

## PHẦN 1: TỐI ƯU ĐỘ MƯỢT TUYỆT ĐỐI (9 KỸ THUẬT CHUYÊN SÂU — ZERO STUTTER)
- [x] **1. Shader & Texture Pre-Warming:** Cache toàn bộ HTML5 Canvas textures 1024px vào `STATIC_CANVAS_TEX_CACHE` (`Map` tĩnh trong `skillRealmScaling.ts`) + `warmupShadersAndMaterials(renderer, scene, camera)` biên dịch trước toàn bộ **24 Custom GLSL Shaders** (11 shader chiêu cũ + 10 shader chiêu phim + 3 đại thần thông V/G/X) bằng `renderer.compile()` lúc khởi tạo.
- [x] **2. Bể Đèn Động Cố Định (`FixedLightPool`):** Thay thế hoàn toàn việc tạo/xóa `PointLight` bằng `FixedLightPool` cố định (8 `PointLight` gắn sẵn vào `scene`, `intensity = 0` khi nhàn rỗi, tự tái sử dụng slot mờ nhất) — triệt tiêu 100% hiện tượng Three.js biên dịch lại shader toàn scene khi nổ chiêu.
- [x] **3. Tách Vòng Lặp 60FPS Khỏi React Re-Render:** Giữ nhịp đồng bộ HUD React ~7.4Hz (`hudSyncAccum >= 0.135s`) và bọc `React.memo` cho toàn bộ `GameHUD` & `MobileTouchControls` để loại bỏ re-render thừa.
- [x] **4. Vòng Lặp `animate()` Không Cấp Phát (Zero-GC Loop):** Dùng biến scratch cấp module (`_v1`, `_v2`, `_v3`, `_vUp`, `_v2d`), kẹp cứng `dt = Math.min(Math.max(rawDt, 0.001), 0.05)` và tạm dừng tích lũy khi `document.hidden` + reset đồng hồ sạch khi quay lại tab.
- [x] **5. Tối Ưu Raycast Con Trỏ Chuột (Zero Mouse-Move Lag):** Đánh dấu `pointerDirty = true` trong `pointermove`, cache kết quả `resolveCursorAimTarget()` theo từng khung hình (`aimCacheFrame`), chỉ duyệt bounding sphere địch/Boss/PK peers + raymarch địa hình phân giải nhị phân (0 `intersectObjects(scene.children, true)`).
- [x] **6. Object Pooling & Giảm Draw Calls:** Xây dựng `ShockwavePool` (24 mesh/material tái sử dụng qua `.visible`) & `SpeedStreakPool` (24 mesh) + `AnimeVfxPool` & `VfxPoolManager` với `.dispose()` triệt để — 0 cấp phát/rò rỉ GPU.
- [x] **7. Tối Ưu Bóng Đổ, Ma Trận Tĩnh & Culling Theo Khoảng Cách:** Texel Snapping cho `DirectionalLight` shadow camera (`snapShadowAnchor`); `freezeStaticSceneMatrices` (`matrixAutoUpdate = false`) cho các khối kiến trúc/đảo tĩnh; phân tầng cập nhật Ma Thú 3 mức (`<80m` 60Hz, `80–200m` 15Hz, `>220m` 4Hz).
- [x] **8. Tối Ưu Âm Thanh & Mạng:** `AudioEngine.ts` giới hạn tối đa **18 voice SFX đồng thời** + tự `disconnect()` mọi node Web Audio khi kết thúc; `PvPNetworkManager.ts` làm tròn số thực 2 chữ số thập phân & bỏ qua gửi trùng khi đứng yên (keepalive ~1Hz).
- [x] **9. Bộ Đo Hiệu Năng Nhỏ Gọn (Cài Đặt):** Thêm công tắc **"Hiện FPS & Bộ Nhớ"** trong Cài Đặt (`GameModals.tsx`, mặc định TẮT) hiển thị 1 dòng siêu mảnh trên HUD: `FPS | ms | DC | Geo · Tex`.

---

## PHẦN 2: SĂN & DIỆT SẠCH LỖI VẶT, LỖI NGẦM & SẠN UX
- [x] **1. Chống Kẹt Phím & Khóa Điều Khiển:** Reset sạch toàn bộ phím, `lmbHolding`, `riftKeyDown`, joystick khi `window.blur`, `visibilitychange`, hoặc mở bất kỳ Modal nào (`setModalOpen(true)`); bổ sung watchdog giải phóng khóa điều khiển tạm thời (`controlLockSafetyTimer`).
- [x] **2. Chống Xung Đột Chuột & Phím:** Gắn `onPointerDown={(e) => e.stopPropagation()}` trên nút PK, popup chọn chiêu 1–9 và toàn bộ nút thanh chiêu đáy màn hình để bấm UI không bao giờ chém nhầm chuột trái.
- [x] **3. Camera & Va Chạm Địa Hình An Toàn:** Bảo vệ camera không xuyên dưới đất/nước, kẹp tọa độ `sanitizeTransforms()` chống `NaN`/`Infinity` và đồng bộ mượt giữa đi bộ → Shift → Bay → Linh Thú → `F9`.
- [x] **4. Đồng Bộ UI, Lưu Trữ & Đa Người Chơi:** Xác nhận 0 `NaN`/`undefined`, Error Boundary + migrate save an toàn, kiểm thử 2-client WebSocket đóng kết nối đột ngột tự hủy Đấu Chiêu (`CLASH_ABORT`) sạch sẽ.

---

## PHẦN 3: NÂNG CAO BẢO MẬT TOÀN DIỆN (CLIENT + PVP/PK SERVER)
- [x] **1. Gia Cố WebSocket `/ws-pvp` & `/api/lan-info`:** `maxPayload: 16KB`, Rate Limiter theo socket (110/s) & theo IP (240/s), kiểm tra Schema + `Number.isFinite` + `stripDangerousKeys` chống Prototype Pollution, Server-side PK Peace Protection + Damage Ceiling + `CLASH_TAP` 15/s + **Server-side Open-World `WORLD_SKILL_CAST` cooldown anti-flood**, giới hạn 120 kết nối / 50 phòng + Ping/Pong Heartbeat, `/api/lan-info` khóa `GET` + `X-Content-Type-Options: nosniff` chỉ trả IPv4 LAN + port.
- [x] **2. Bảo Mật Client, Chống XSS & Kiểm Tra Magic Bytes Tệp Tải Lên:** Quét toàn bộ `src/` đạt **0 chỗ dùng `dangerouslySetInnerHTML`/`innerHTML`/`eval`/`new Function`**, lọc ký tự điều khiển & `<>` + giới hạn Đạo Hiệu `<= 24` ký tự trong `TitleOverlay.tsx`, xác thực chặt Magic Bytes cho `.mp3`/`.wav` lẫn `.glb` (`validateGlbMagicBytes`: `"glTF"` `0x676C5446` + version 2 + kiểm tra độ dài + giới hạn 40MB + thu hồi `ObjectURL`).

---

## PHẦN 4: ĐO ĐẠC THỰC TẾ, UNIT TESTS & PRODUCTION BUILD
- [x] Bổ sung bộ test [PerformanceEngine.test.ts](file:///c:/Users/HP/Downloads/Game/v-n-o-tr-ng-sinh-dec-16-2026-2-15-52-am/src/engine/PerformanceEngine.test.ts) (4 test chuyên sâu cho LightPool, ShockwavePool/SpeedStreakPool, Shadow Snapping/Static Freeze & GLB Magic Bytes).
- [x] `npx tsc --noEmit` (**0 lỗi**), **45/45 unit tests PASS**, **8/8 test live 2-client WebSocket PASS**, `npm run build` xuất bản `dist/` mới nhất sạch sẽ.
