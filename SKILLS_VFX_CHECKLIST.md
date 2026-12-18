# SKILLS VFX CHECKLIST — Đại Tu 14 Chiêu Thức Đẳng Cấp Phim Hoạt Hình 3D Tiên Hiệp

> **Quy tắc bảo toàn:** Giữ nguyên 100% hình ảnh/mô hình/VFX của 3 Đại Thần Thông (**Đại Đạo Trấn Thiên Chưởng**, **Liệt Không Đạp Đạo**, **Pháp Tướng Thiên Địa**). Toàn bộ shader mới tích hợp **Anti-Whiteout (lõi HDR mỏng + thân bão hòa có vân nhiễu chảy + viền nét tối)** và **Camera Soft-Fade (`smoothstep(2.5, 8.0, cameraDist)`)**, nhắm 100% theo `resolveCursorAimTarget()`, kích hoạt `applyWorldDestruction()`, hỗ trợ Parry/Clash/PK và kiểm duyệt ảnh thực tế ở mốc **Nguyên Anh** & **Đại Đế**.

## Hạ Tầng Chung (`src/engine/skillRealmScaling.ts` & `src/engine/skillShaders.ts`)
- [x] Bảng quy mô 11 cảnh giới (`Luyện Khí` → `Chân Tiên`): `widthScale`, `heightScale`, `rangeScale`, `projectileCount`, `debrisCount`, `shockwaveTiers`, `hitStopMs`, `cameraTrauma`, `destructionRadius`, `destructionForce`, dynamic camera pull-back & Object Pooling (`VfxPoolManager`) chống rò rỉ GPU.
- [x] Thư viện Custom GLSL Shader Anti-Whiteout + Camera Soft-Fade (Crescent Blade, Turbulent Plasma Flame, Sword Gate Slash, Barrier Runes, Black Hole Accretion, Cloth Wind Banner, Sea Wave & Moon Phenomenon, Time Distortion).

## Nhóm A (Chiêu 1 – 4): Kiếm Khí Trảm · Thanh Liên · Phật Nộ Hỏa Liên · Vạn Kiếm
- [x] **1. Kiếm Khí Trảm (Chuột Trái):** Combo 3 nhịp (Hoành Trảm → Nghịch Trảm + wingtip vortices → Thập Tự Phá Không Trảm chữ X + Hit-Stop 55ms) + Trọng Kích giữ Chuột Trái 0.55s xuyên phá rạch vết cháy sáng; lưỡi trăng khuyết 3D vát cạnh + GLSL Energy Crescent Shader; quy mô 2.8m → 95m; âm thanh 3 nhịp + ngân thép.
- [x] **2. Thanh Liên Kiếm Quyết:** Đóa Thanh Liên 3D 2 tầng cánh ngọc bích viền vàng Fresnel (3.5m → 100m) + 3→33 Thanh Liên Kiếm (đốc nụ sen, cổ tự, Ribbon Trail ngọc bích-vàng, bắn xoắn 25ms) + Thanh Chủ Kiếm (x1.8) cắm bung Bông Thanh Liên cắt 5 nhịp + Hit-Stop 65ms.
- [x] **3. Phật Nộ Hỏa Liên:** Đóa Sen Lửa 3D 3 tầng 24 cánh + GLSL Turbulent Plasma Flame Shader tiến hóa 1→4 sắc Dị Hỏa (2.5m → 55m, nổ 18m → 300m); 4 pha (Chưởng Tâm Dung Hỏa → Lưu Tinh Truy Đích → Hit-Stop 90ms + co rút nén lực + Cột Nấm Hỏa Diễm + 3 tầng sóng + 100+ mảnh cháy → Hố Nham Thạch 10s) + âm thanh Sub-bass 22Hz.
- [x] **4. Vạn Kiếm Quy Tông:** 3 tầng Đại Kiếm Trận Bát Quái trên trời (24m → 320m) + `InstancedMesh` 22→180 Thần Kiếm lao 3 đợt cắm Rừng Kiếm Phát Sáng + Thanh Đế Kiếm Chủ Trận dài tới 110m giáng tâm + Hit-Stop 85ms thổi tung hóa đốm sáng vàng (đã tinh chỉnh chống lóa trắng ở Đại Đế).

## Nhóm B (Chiêu 5 – 7): Kiếm Khai Thiên Môn · Tru Tiên Tứ Kiếm Trận · Xích Diễm
- [x] **5. Kiếm Khai Thiên Môn:** Pha tụ khí sao 4 cánh + Đường Định Hướng Kiếm Ý trên đất → Bức Tường Kiếm Quang Trăng Khuyết dựng đứng (22m → 240m cao, quét 55m → 450m) rạch khe nứt sáng kéo dài 10s hất tung đá/nước sang hai bên + Hit-Stop 75ms.
- [x] **6. Tru Tiên Tứ Kiếm Trận:** 4 Thanh Cổ Kiếm điêu khắc riêng biệt (**Tru Tiên Đỏ Huyết Lôi**, **Lục Tiên Vàng Kim**, **Hãm Tiên Xanh Ngọc**, **Tuyệt Tiên Tím Hư Không**, cao 16m → 190m, kết giới 24m → 260m) rơi cách nhau 90ms → 4 tường kết giới GLSL phù văn + Trận Đồ 4 Màu trên đỉnh → Vạn Sắc Trảm Ảnh cắt liên hoàn → Tứ Kiếm Quy Nhất + Hit-Stop 85ms + Cột Sáng Tứ Sắc.
- [x] **7. Xích Diễm Phần Thiên:** Lĩnh vực Biển Lửa (16m → 220m, tường lửa xoáy cao 10m → 110m) + vân nứt nham thạch lan mặt đất + 4→12 Cột Lốc Xoáy Hỏa Diễm 3D hình phễu chạy vòng chu vi, đổi màu theo Dị Hỏa, đốt cháy đạn thường của địch chạm tường.

## Nhóm C (Chiêu 8 – 10): Lục Đạo Luân Hồi Quyền · Côn Bằng · Vạn Hồn Phiên
- [x] **8. Lục Đạo Luân Hồi Quyền:** 6 Vòng Cổ Tự Vàng-Đen Canvas 1024px (Thiên–Nhân–A Tu La–Súc Sinh–Ngạ Quỷ–Địa Ngục, 7m → 100m) bung nối tiếp như nòng pháo → Quả Cầu Hố Đen GLSL (lõi đen + đĩa bồi tụ vàng cháy + Fresnel) hút gom kẻ địch & đá vỡ (22m → 260m) → co ép 0.1s + Hit-Stop 85ms + Nổ Nghịch Chuyển Vàng-Đen.
- [x] **9. Côn Bằng Bảo Thuật:** Hư ảnh Côn Bằng 3D Âm Dương (cánh lông vũ vàng-đen nhiều tầng, đầu chim mắt kim quang, đuôi cá Côn thủy-hắc, sải cánh 14m → 200m, lướt 40m → 420m) → vỗ cánh thổi rạp cây → lao siêu thanh theo con trỏ kèm Nón Phá Tường Âm Thanh + sét vàng-đen + bão lông vũ nổ dây chuyền sau 0.4s + Choáng 1.8s.
- [x] **10. Vạn Hồn Phiên:** Đại cờ 3D cán huyền thiết đầu lâu + lá cờ rách GLSL Cloth Wind Vertex Shader ma văn tím (cao 10m → 145m, quỷ vụ 24m → 270m) + 12→60 Oan Hồn 3D (`InstancedMesh`) + 1→4 Hồn Tướng/Hồn Vương truy đuổi kéo dải Tia Huyết Quang Đỏ-Tím hồi máu.

## Nhóm D (Chiêu 11 – 14): Bộ Pháp · Xuân Thu Thiền · Dị Tượng · Tha Hóa Tự Tại
- [x] **11. Lưu Quang Độn Pháp & Hành Tự Bí:** Cự ly 20m → 320m chuẩn con trỏ; Lưu Quang hóa cầu vồng + 6 Tàn Ảnh 3D giữ dáng nhân vật + vòng khí nén khi dừng; Hành Tự Bí nổ Đại Trận Cổ Tự "HÀNH" (行) + 3 tia chớp vàng zic-zac + vòng đẩy đạn tại điểm đến.
- [x] **12. Xuân Thu Thiền:** Hư ảnh Ve Sầu 3D ngọc bích–vàng kim trên đỉnh đầu + Mặt Đồng Hồ & 4 Bánh Răng Cổ Ngữ 12 Địa Chi / 10 Thiên Can Canvas 1024px xoay ngược (25m → 320m) + sắc sai đảo ngược tua về HP/MP/vị trí 5s trước + làm chậm thời gian 70% trong 3s + âm thanh chuông ngược & tích tắc chạy lùi.
- [x] **13. Dị Tượng Thánh Thể:** Phông nền 3D đại đạo (14m → 220m) riêng biệt cho cả 4 Dị Tượng (*Hải Thượng Sinh Minh Nguyệt* có Mặt Biển GLSL Wave Shader thật + Trăng 3D; *Hỗn Độn Chủng Thanh Liên*; *Tiên Vương Lâm Cửu Thiên*; *Phần Thiên Nhật Nguyệt Luân*) + Trận Pháp Lĩnh Vực di chuyển dưới chân + chấn động đẩy đạn lúc khai mở.
- [x] **14. Tha Hóa Tự Tại Pháp:** 2→5 Đế Tôn Phân Thân giáng xuống qua Cột Kim Quang từ tầng mây, giữ đúng ngoại hình/đạo bào/phi kiếm người chơi với viền Fresnel Kim Quang/Hỗn Độn; AI Hư Không Ngự Hành tung đồng bộ Kiếm Khí Trảm (70%), Thanh Liên & Hỏa Liên cỡ trung; hết giờ hóa kim quang nhập thân hồi 10% MP.

## Tổng Kiểm Duyệt Cuối Cùng
- [x] Object Pooling (`VfxPoolManager`) + `.dispose()` toàn bộ mesh/material/texture tạm thời chống rò rỉ GPU; giữ nguyên 60FPS.
- [x] Xác nhận 3 Đại Thần Thông được bảo vệ (`DivineArtsVFX.ts` & `divineShaders.ts` — V / G / X) nguyên vẹn 100%.
- [x] `tsc --noEmit` (0 lỗi), toàn bộ unit test xanh và `npm run build` hoàn tất.
