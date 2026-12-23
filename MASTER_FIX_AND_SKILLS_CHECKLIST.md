# MASTER FIX & SKILLS CHECKLIST — Vấn Đạo Trường Sinh

> **Nguyên tắc bảo toàn:** Giữ nguyên 100% đồ họa của 3 Đại Thần Thông (**Đại Đạo Trấn Thiên Chưởng V**, **Liệt Không Đạp Đạo G**, **Pháp Tướng Thiên Địa X**), 14 chiêu thức đã đại tu, 10 đại cảnh giới (+ Chân Tiên), cốt truyện, điều khiển PC/Mobile và dữ liệu lưu `localStorage`.

---

## PHẦN 1: PK THẾ GIỚI MỞ, ĐỒNG BỘ 100% VFX 2 MÁY & ĐẤU CHIÊU PVP/PK

### Mục I — Chế Độ PK Tự Do Trong Thế Giới Mở (`OVERWORLD_GLOBAL`)
- [x] Mở sẵn kênh chung `OVERWORLD_GLOBAL` trong WebSocket Relay `/ws-pvp` (`vite.config.ts`), client tự động kết nối ngay khi vào Thế Giới Mở không cần nhập mã phòng.
- [x] Hiển thị chỉ báo mạng gọn cạnh nút PK góc dưới trái (`● N tu sĩ`).
- [x] Đồng bộ 20Hz + nội suy `lerp`/`slerp` 60FPS toàn bộ `remotePlayers` (tọa độ, góc xoay, vận tốc, trạng thái động: đi bộ/chạy Shift/nhảy/Thiền Z/Ngự Kiếm F/Linh Thú N/Dị Tượng T, Đạo Hiệu, Cảnh Giới, Đạo Tâm, số Dị Hỏa, HP/MaxHP, cờ `pkEnabled` tức thời).
- [x] Bảng tên 3D trên đầu `remotePlayers`: Đạo Hiệu + Cảnh Giới + Thanh Máu + Nhãn `[HÒA BÌNH]` (xanh ngọc) / `[PK ĐỒ SÁT]` (đỏ huyết phát sáng).
- [x] Gắn hitbox toàn bộ `remotePlayers` vào mọi luồng gây sát thương (đánh thường 3 nhịp, trọng kích, 14 chiêu thức, 3 đại chiêu V/G/X, Phản Đòn Parry, Uy Áp).
- [x] Luật PK chuẩn cả Client & Server: Cả 2 bật PK → trừ HP/Phá Giáp/Choáng/Đẩy Lùi/Thiêu Đốt thật, KO thông báo toàn map & hồi sinh sau 4s tại Linh Mạch gần nhất; 1 bên tắt PK → miễn nhiễm 100%, hiện khiên lục giác xanh ngọc + `"Hòa Bình Bảo Hộ"` + `0` sát thương.

### Mục II — Đồng Bộ 100% Hiệu Ứng Chiêu Thức Giữa 2 Máy (`SkillCastContext`)
- [x] Tạo interface thống nhất `SkillCastContext` (`castId`, `casterId`, `isRemote`, `skillId`, `origin`, `direction`, `aimTarget`, `realmIndex`, `daoPath`, `flameCount`, `variant?`).
- [x] Phát gói `SKILL_CAST` đầy đủ cho mọi chiêu (đánh thường 1..3, trọng kích, 14 chiêu, V/G/X, R, T, Z, Parry) kèm tọa độ con trỏ chuột & cảnh giới thật.
- [x] Bên nhận dựng đủ 100% hiệu ứng VFX thật từ đúng `origin`/`direction`/`aimTarget`/`realmIndex`/`flameCount`/`variant` của đối thủ (không hardcode `this.player`).

### Mục III — Hệ Thống Đấu Chiêu Đồng Bộ 2 Máy (`SkillClashManager`)
- [x] Xây dựng `src/engine/SkillClashManager.ts` đăng ký hitbox đấu chiêu (`activeClashProjectiles`) cho cả chiêu cục bộ lẫn `isRemote: true` (bán kính bắt va chạm theo cảnh giới `3.8m` → `26m`).
- [x] Luồng WebSocket 5 bước chống lệch pha & chống auto-click trong `vite.config.ts` + `PvPNetworkManager.ts`: `CLASH_INIT` → `CLASH_START` → `CLASH_TAP` (max 15 tap/s) → `CLASH_SYNC` (20Hz, `-1.0..+1.0`) → `CLASH_RESOLVE` + cơ chế hủy an toàn khi rớt mạng hoặc quá 5s.
- [x] Quả Cầu Năng Lượng Xung Đột GLSL 2 màu (`Dual-Color Instability Shader`) dịch chuyển thật dọc trục 2 người chơi + 2 luồng năng lượng ghì chặt + 16 tia hồ quang đánh đất + `applyWorldDestruction()` + camera lia ngang điện ảnh + HUD giằng co PC/Mobile + âm thanh va chạm/gầm điện/nổ 22Hz + phân thắng bại x1.8 sát thương, hất văng, Choáng 2.5s & hồi 20% MP cho người thắng.
- [x] Kiểm thử 2-client WebSocket end-to-end 8/8 kịch bản PASS (OVERWORLD_GLOBAL, Hòa Bình Bảo Hộ, PK thật, `SkillCastContext`, 5 bước Clash & hủy an toàn khi đóng kết nối).

---

## PHẦN 2: CHIÊU PHIM 1 – 4 (SIÊU CHI TIẾT + GLSL ANTI-WHITEOUT + `SkillCastContext` + CLASH)
- [x] **1. Hạo Thiên Chùy (`hao_thien_chuy`) — Loạn Phi Phong / Đại Tu Di Chùy:** Đầu búa 8 cạnh hắc diện thạch viền đỏ + GLSL Molten Crimson Shader + Hồn Hoàn Vàng/Tím/Đen/Đỏ 10 Vạn Năm + Tạc Hoàn nổ vòng hút lực + bổ xuống điểm con trỏ + phá 60% Phá Giáp Boss & Choáng 2.5s + Hố Nứt Hình Đầu Búa 12s + Sub-bass 20Hz.
- [x] **2. Lam Ngân Hoàng (`lam_ngan_hoang`) — Lam Ngân Tù Lung & Bá Vương Thương:** 10→60 dây leo `CatmullRomCurve3` + GLSL Royal Crystal Vine Shader trói cứng 2.5s + Đúc Đại Lam Ngân Bá Vương Thương 7m→175m xuyên thủng nổ bão mảnh pha lê & cánh hoa lam-vàng + xuyên 55% phòng thủ.
- [x] **3. Diễm Phân Phệ Lãng Xích (`diem_phan_phe_lang`) — Huyền Trọng Xích:** Bản thước đen huyền thiết khắc cổ tự đổi màu theo 1→4 Dị Hỏa + đập đất Hit-Stop 55ms phóng Sóng Thần Dị Hỏa GLSL Molten Wave Shader cày đường nham thạch 10s + Phần Thiên Kết Lãng cột lửa xoáy thiêu đốt 6s (+20% ST mỗi Dị Hỏa).
- [x] **4. Đại Canh Kiếm Trận (`dai_canh_kiem_tran`) — 72 Thanh Trúc Phong Vân Kiếm & Tích Tà Thần Lôi:** `InstancedMesh` 12→72 Thanh Trúc Kiếm Kim Lôi + GLSL Jade-Gold Thunder Shader + mạng lưới Tích Tà Thần Lôi Vàng Kim giật 8 nhịp + Kiếm Ty Siết Trận hội tụ nổ Cột Sét Vàng-Ngọc + mưa lá trúc vàng 5s (+40% ST chuẩn lên Ma Đạo/Ma Thú & Tê Liệt 60%).

---

## PHẦN 3: CHIÊU PHIM 5 – 10, CHIÊU PHIM SÓT & TỔNG KIỂM THỬ
- [x] **5. Lôi Đế Bảo Thuật (`loi_de_bao_thuat`) — Thái Cổ Lôi Trì & Lôi Đế Thần Kiếm:** Hồ sét lỏng GLSL Liquid Plasma treo tầng mây + 4→45 Cột Thiên Lôi phân nhánh + Thanh Lôi Đế Thần Kiếm giáng tâm + Sét Chuỗi lan toàn bộ kẻ địch + Hố Cháy Điện 10s + Tê Liệt 2.5s.
- [x] **6. Thảo Tự Kiếm Quyết (`thao_tu_kiem_quyet`) — Cửu Diệp Kiếm Thảo Trảm Nhật Nguyệt:** 1→9 lá kiếm thảo 3D ngọc-bạch kim + chém siêu tốc để lại 1→9 Đường Vết Cắt Không-Thời Gian GLSL treo lơ lửng 0.55s → Delayed Anime Shatter nổ dây chuyền + xuyên 65% thủ & +35% Chí Mạng.
- [x] **7. Liễu Thần Pháp (`lieu_than_phap`) — Liễu Thần Chi Nhánh & Tế Linh Chi Quang:** Hư ảnh Thái Cổ Thần Liễu cháy sét lõi vàng kim cao 12m→270m + hồi ngay 15% HP & 10% MP + 6→40 cành liễu `CatmullRomCurve3` đâm xuyên khóa chân 1.8s + hút 18% sát thương thành HP + Vòng Hoa Sinh Mệnh.
- [x] **8. Cổ Thần Nhất Chỉ (`co_than_nhat_chi`) — Bát Tinh Cổ Thần Tinh Quang Diệt Thế:** 1→8 Sao Cổ Thần xoay rực + Ngón Tay Trỏ Cổ Thần 3 đốt khắc tinh văn đỏ-vàng + GLSL Ancient Starlight Beam đa lớp kèm 6–10 vòng sóng trọng lực + Vụ Nổ Tinh Hà & Hố Tinh Văn 10s.
- [x] **9. Hô Phong Hoán Vũ (`ho_phong_hoan_vu`) — Đạo Vực Cuồng Phong & Thiên Địa Đạo Vũ:** 3 tầng ống phễu GLSL Swirling Tempest hút xoáy kẻ địch & đá vỡ + Mưa Kiếm Thủy Đạo Vũ `InstancedMesh` giảm 50% tốc độ & 30% thủ + Nổ sóng gió-nước 360°.
- [x] **10. Phạm Thánh Chân Ma Công (`pham_thanh_chan_ma`) — Tam Đầu Lục Tí:** Hư ảnh Ma Thần 3 Đầu 6 Tay Vàng-Đen cầm 6 binh khí + buff +60% Công/Thủ 12s + Liên Hoàn Lục Tí Oanh Kích 6 nhịp sóng chấn động + trống chiến cổ đại.
- [x] **Chiêu Phim Sót 11 — Chân Long Bảo Thuật (`chan_long_bao_thuat`):** Nâng cấp 5 mốc tu vi (Hoàng Kim Chân Long đa đốt uốn sóng 3D + vảy kim quang GLSL + gầm rung trời + `SkillCastContext` + Đấu Chiêu).
- [x] **Chiêu Phim Sót 12 — Tuế Nguyệt Ý Cảnh (`tue_nguyet_y_canh`):** Nâng cấp 5 mốc tu vi (Lãnh Vực Thời Gian 1024px 12 Địa Chi + 4 bánh răng xoay chậm + làm chậm 80% 6s + `SkillCastContext`).
- [x] Tổng kiểm thử cuối cùng: `tsc --noEmit` (0 lỗi), 35/35 unit test PASS, 8/8 test 2-client WebSocket PK + VFX + Đấu Chiêu PASS, `npm run build` mới nhất, kiểm duyệt ảnh thực tế Đại Đế + tinh chỉnh Anti-Whiteout cho Thảo Tự Kiếm Quyết / Cổ Thần Nhất Chỉ / Phạm Thánh Chân Ma / Lôi Đế / Hố Nứt, xác nhận 3 đại chiêu bảo toàn (`DivineArtsVFX.ts`, `divineShaders.ts` — V/G/X) nguyên vẹn 100%.
