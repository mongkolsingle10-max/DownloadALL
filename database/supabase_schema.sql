-- =============================================================================
-- Release App Management — Supabase PostgreSQL + Storage Schema
-- Run this ENTIRE script once in: Supabase Dashboard -> SQL Editor -> New Query
-- =============================================================================

-- 1. Media Files Table (stores metadata for uploaded APK / IPA / ZIP files)
CREATE TABLE IF NOT EXISTS public.media_files (
    id          TEXT PRIMARY KEY,
    name        TEXT NOT NULL,
    stored_name TEXT NOT NULL DEFAULT '',
    url         TEXT NOT NULL DEFAULT '',
    mime_type   TEXT NOT NULL DEFAULT 'application/octet-stream',
    size_bytes  BIGINT NOT NULL DEFAULT 0,
    size_label  TEXT NOT NULL DEFAULT '',
    is_seed     BOOLEAN NOT NULL DEFAULT FALSE,
    uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Releases Table (stores app versions & 5-language release notes)
CREATE TABLE IF NOT EXISTS public.releases (
    id             TEXT PRIMARY KEY,
    app_name       TEXT NOT NULL,
    platform       TEXT NOT NULL CHECK (platform IN ('ANDROID', 'WINDOWS', 'IOS', 'MACOS', 'LINUX', 'WEB')),
    version_name   TEXT NOT NULL,
    version_code   TEXT NOT NULL DEFAULT '',
    release_date   TEXT NOT NULL DEFAULT '',
    min_os_version TEXT NOT NULL DEFAULT '',
    download_url   TEXT NOT NULL DEFAULT '',
    file_size      TEXT NOT NULL DEFAULT '',
    media_file_id  TEXT NULL REFERENCES public.media_files(id) ON DELETE SET NULL,
    file_name      TEXT NOT NULL DEFAULT '',
    notes_en       TEXT NOT NULL DEFAULT '',
    notes_km       TEXT NOT NULL DEFAULT '',
    notes_vi       TEXT NOT NULL DEFAULT '',
    notes_zh       TEXT NOT NULL DEFAULT '',
    notes_lo       TEXT NOT NULL DEFAULT '',
    force_update   BOOLEAN NOT NULL DEFAULT FALSE,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Helpful Indexes
CREATE INDEX IF NOT EXISTS idx_releases_platform ON public.releases(platform);
CREATE INDEX IF NOT EXISTS idx_releases_created_at ON public.releases(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_releases_app_version ON public.releases(app_name, version_name);
CREATE INDEX IF NOT EXISTS idx_media_uploaded_at ON public.media_files(uploaded_at DESC);

-- 4. Auto-update updated_at timestamp on edit
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_releases_updated_at ON public.releases;
CREATE TRIGGER trg_releases_updated_at
    BEFORE UPDATE ON public.releases
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();

-- 5. Grant Table Privileges & Enable Row Level Security (RLS)
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.media_files TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.releases TO anon, authenticated;

ALTER TABLE public.media_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.releases ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow all on media_files" ON public.media_files;
CREATE POLICY "Allow all on media_files"
    ON public.media_files
    FOR ALL
    TO anon, authenticated
    USING (true)
    WITH CHECK (true);

DROP POLICY IF EXISTS "Allow all on releases" ON public.releases;
CREATE POLICY "Allow all on releases"
    ON public.releases
    FOR ALL
    TO anon, authenticated
    USING (true)
    WITH CHECK (true);

-- 6. Create Public Storage Bucket "app-releases" for APK / IPA / ZIP uploads
INSERT INTO storage.buckets (id, name, public)
VALUES ('app-releases', 'app-releases', true)
ON CONFLICT (id) DO UPDATE SET public = true;

-- Storage Policies (allow read, upload, update, delete inside "app-releases" bucket)
DROP POLICY IF EXISTS "Public read app-releases" ON storage.objects;
CREATE POLICY "Public read app-releases"
    ON storage.objects FOR SELECT
    TO anon, authenticated
    USING (bucket_id = 'app-releases');

DROP POLICY IF EXISTS "Public upload app-releases" ON storage.objects;
CREATE POLICY "Public upload app-releases"
    ON storage.objects FOR INSERT
    TO anon, authenticated
    WITH CHECK (bucket_id = 'app-releases');

DROP POLICY IF EXISTS "Public update app-releases" ON storage.objects;
CREATE POLICY "Public update app-releases"
    ON storage.objects FOR UPDATE
    TO anon, authenticated
    USING (bucket_id = 'app-releases')
    WITH CHECK (bucket_id = 'app-releases');

DROP POLICY IF EXISTS "Public delete app-releases" ON storage.objects;
CREATE POLICY "Public delete app-releases"
    ON storage.objects FOR DELETE
    TO anon, authenticated
    USING (bucket_id = 'app-releases');

-- 7. Seed Initial Sample Data (SOPPOS POS)
INSERT INTO public.media_files (id, name, size_bytes, size_label, is_seed, uploaded_at) VALUES
    ('media-001', 'soppos v2.20.1.apk',         70254592, '67 MB', true, '2026-11-28T08:50:00Z'),
    ('media-002', 'SOPPOS-Android-v2.22.4.apk', 70254592, '67 MB', true, '2026-11-27T08:50:00Z'),
    ('media-003', 'SOPPOS-Android-v2.22.3.apk', 70254592, '67 MB', true, '2026-11-26T08:50:00Z'),
    ('media-004', 'SOPPOS-Windows-v2.22.2.zip', 15728640, '15 MB', true, '2026-11-25T08:50:00Z'),
    ('media-005', 'SOPPOS-Android-v2.22.2.apk', 70254592, '67 MB', true, '2026-11-24T08:50:00Z'),
    ('media-006', 'SOPPOS-Android-v2.22.1.apk', 70254592, '67 MB', true, '2026-11-23T08:50:00Z'),
    ('media-007', 'SOPPOS-Android-v2.22.0.apk', 70254592, '67 MB', true, '2026-11-22T08:50:00Z'),
    ('media-008', 'soppos v2.17.0.zip',         15728640, '15 MB', true, '2026-11-21T08:50:00Z'),
    ('media-009', 'soppos v2.17.0.apk',         70254592, '67 MB', true, '2026-11-20T08:50:00Z'),
    ('media-010', 'SOPPOS-v2.20.2.apk',         70254592, '67 MB', true, '2026-11-19T08:50:00Z'),
    ('media-011', 'SOPPOS-iOS-v2.22.4.ipa',     56623104, '54 MB', true, '2026-11-18T08:50:00Z')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.releases (
    id, app_name, platform, version_name, version_code, release_date,
    min_os_version, download_url, file_size, media_file_id, file_name,
    notes_en, notes_km, notes_vi, notes_zh, notes_lo,
    force_update, created_at, updated_at
) VALUES
    ('rel-001', 'SOPPOS POS', 'ANDROID', '2.20.1', '', '', 'Android 8.0', '', '67 MB', 'media-001', 'soppos v2.20.1.apk',
     'Improved thermal printer stability and faster order sync.',
     'កែលម្អស្ថេរភាពម៉ាស៊ីនព្រីនវិក្កយបត្រ និងធ្វើឱ្យការផ្ទុកការបញ្ជាទិញកាន់តែលឿន។',
     'Cải thiện độ ổn định máy in nhiệt và đồng bộ đơn hàng nhanh hơn.',
     '提升了热敏打印机稳定性并加快了订单同步速度。',
     'ປັບປຸງຄວາມໝັ້ນຄົງຂອງເຄື່ອງພິມໃບບິນ ແລະ ຊິ້ງຄໍາສັ່ງຊື້ໃຫ້ໄວຂຶ້ນ.',
     false, '2026-11-28T09:00:00Z', '2026-11-28T09:00:00Z'),
    ('rel-002', 'SOPPOS POS', 'ANDROID', '2.22.4', '', '', 'Android 8.0', '', '67 MB', 'media-002', 'SOPPOS-Android-v2.22.4.apk',
     'Added KHQR dynamic payment confirmation and bug fixes.',
     'បន្ថែមការបញ្ជាក់ការទូទាត់ KHQR ដោយស្វ័យប្រវត្តិ និងជួសជុលកំហុសផ្សេងៗ។',
     'Thêm xác nhận thanh toán KHQR động và sửa lỗi.',
     '新增KHQR动态支付确认并修复已知问题。',
     'ເພີ່ມການຢືນຢັນການຊໍາລະ KHQR ແບບອັດຕະໂນມັດ ແລະ ແກ້ໄຂຂໍ້ຜິດພາດ.',
     true, '2026-11-27T09:00:00Z', '2026-11-27T09:00:00Z'),
    ('rel-003', 'SOPPOS POS', 'ANDROID', '2.22.3', '', '', 'Android 8.0', '', '67 MB', 'media-003', 'SOPPOS-Android-v2.22.3.apk',
     'Enhanced offline mode queue and receipt layout formatting.',
     'ពង្រឹងមុខងារប្រើប្រាស់ពេលគ្មានអ៊ីនធឺណិត និងកែសម្រួលទម្រង់វិក្កយបត្រ។',
     'Nâng cao chế độ ngoại tuyến và định dạng hóa đơn.',
     '增强离线模式队列及小票排版格式。',
     'ປັບປຸງໂໝດອອບໄລນ໌ ແລະ ຮູບແບບໃບບິນໃຫ້ດີຂຶ້ນ.',
     false, '2026-11-26T09:00:00Z', '2026-11-26T09:00:00Z'),
    ('rel-004', 'SOPPOS POS', 'WINDOWS', '2.22.2', '', '', 'Windows 10', '', '15 MB', 'media-004', 'SOPPOS-Windows-v2.22.2.zip',
     'Desktop shortcut improvements and USB cash drawer auto-detect.',
     'កែលម្អផ្លូវកាត់លើកុំព្យូទ័រ និងស្គាល់ប្រអប់លុយ USB ដោយស្វ័យប្រវត្តិ។',
     'Cải thiện phím tắt máy tính và tự động nhận ngăn kéo tiền USB.',
     '优化桌面快捷键并支持USB钱箱自动检测。',
     'ປັບປຸງຄີລັດຄອມພິວເຕີ ແລະ ກວດຈັບລິ້ນຊັກເງິນ USB ອັດຕະໂນມັດ.',
     false, '2026-11-25T09:00:00Z', '2026-11-25T09:00:00Z'),
    ('rel-005', 'SOPPOS POS', 'ANDROID', '2.22.2', '', '', 'Android 8.0', '', '67 MB', 'media-005', 'SOPPOS-Android-v2.22.2.apk',
     'Multi-currency exchange rate display on checkout screen.',
     'បង្ហាញអត្រាប្តូរប្រាក់ច្រើនរូបិយប័ណ្ណនៅលើអេក្រង់គិតលុយ។',
     'Hiển thị tỷ giá đa tiền tệ trên màn hình thanh toán.',
     '结账页面支持多币种汇率显示。',
     'ສະແດງອັດຕາແລກປ່ຽນຫຼາຍສະກຸນເງິນໃນໜ້າຊໍາລະເງິນ.',
     false, '2026-11-24T09:00:00Z', '2026-11-24T09:00:00Z'),
    ('rel-006', 'SOPPOS POS', 'ANDROID', '2.22.1', '', '', 'Android 8.0', '', '67 MB', 'media-006', 'SOPPOS-Android-v2.22.1.apk',
     'Performance optimizations for large product catalogs.',
     'បង្កើនល្បឿនដំណើរការសម្រាប់បញ្ជីទំនិញដែលមានចំនួនច្រើន។',
     'Tối ưu hiệu năng cho danh mục sản phẩm lớn.',
     '针对大型商品目录进行了性能优化。',
     'ເພີ່ມປະສິດທິພາບສໍາລັບລາຍການສິນຄ້າຈໍານວນຫຼາຍ.',
     false, '2026-11-23T09:00:00Z', '2026-11-23T09:00:00Z'),
    ('rel-007', 'SOPPOS POS', 'ANDROID', '2.22.0', '', '', 'Android 8.0', '', '67 MB', 'media-007', 'SOPPOS-Android-v2.22.0.apk',
     'New kitchen display integration and table transfer workflow.',
     'បន្ថែមការភ្ជាប់អេក្រង់ផ្ទះបាយថ្មី និងមុខងារប្ដូរតុ។',
     'Tích hợp màn hình bếp mới và quy trình chuyển bàn.',
     '全新厨房显示集成及转台流程。',
     'ເຊື່ອມຕໍ່ໜ້າຈໍເຮືອນຄົວໃໝ່ ແລະ ລະບົບຍ້າຍໂຕະ.',
     false, '2026-11-22T09:00:00Z', '2026-11-22T09:00:00Z'),
    ('rel-008', 'SOPPOS POS', 'WINDOWS', '2.17.0', '', '', 'Windows 10', '', '15 MB', 'media-008', 'soppos v2.17.0.zip',
     'Initial Windows package release with barcode scanner support.',
     'ការចេញផ្សាយកញ្ចប់ Windows ដំបូងជាមួយការគាំទ្រម៉ាស៊ីនស្កេនបាកូដ។',
     'Bản phát hành Windows đầu tiên hỗ trợ máy quét mã vạch.',
     '首个Windows安装包版本，支持条码扫描器。',
     'ເວີຊັນ Windows ທໍາອິດທີ່ຮອງຮັບເຄື່ອງສະແກນບາໂຄ້ດ.',
     false, '2026-11-21T09:00:00Z', '2026-11-21T09:00:00Z'),
    ('rel-009', 'SOPPOS POS', 'ANDROID', '2.17.0', '', '', 'Android 7.0', '', '67 MB', 'media-009', 'soppos v2.17.0.apk',
     'Barcode scanner speed boost and end-of-day shift summary.',
     'បង្កើនល្បឿនស្កេនបាកូដ និងរបាយការណ៍បិទវេនប្រចាំថ្ងៃ។',
     'Tăng tốc quét mã vạch và báo cáo tổng kết ca cuối ngày.',
     '加快条码扫描速度并新增日结班次汇总。',
     'ເພີ່ມຄວາມໄວສະແກນບາໂຄ້ດ ແລະ ສະຫຼຸບກະປະຈໍາວັນ.',
     false, '2026-11-20T09:00:00Z', '2026-11-20T09:00:00Z'),
    ('rel-010', 'SOPPOS POS', 'ANDROID', '2.20.2', '', '', 'Android 8.0', '', '67 MB', 'media-010', 'SOPPOS-v2.20.2.apk',
     'Fixed Bluetooth printer reconnect issue after tablet sleep.',
     'ជួសជុលបញ្ហាការភ្ជាប់ម៉ាស៊ីនព្រីន Bluetooth ឡើងវិញបន្ទាប់ពីថេប្លេតបិទអេក្រង់។',
     'Sửa lỗi kết nối lại máy in Bluetooth sau khi máy tính bảng ngủ.',
     '修复平板休眠后蓝牙打印机重连问题。',
     'ແກ້ໄຂບັນຫາເຊື່ອມຕໍ່ເຄື່ອງພິມ Bluetooth ຄືນໃໝ່.',
     false, '2026-11-19T09:00:00Z', '2026-11-19T09:00:00Z'),
    ('rel-011', 'SOPPOS POS', 'IOS', '2.22.4', '2224', '2026-11-18', 'iOS 15.0', '', '54 MB', 'media-011', 'SOPPOS-iOS-v2.22.4.ipa',
     'iPadOS split-screen support and AirPrint receipt improvements.',
     'គាំទ្រការបែងចែកអេក្រង់ iPadOS និងកែលម្អការព្រីនវិក្កយបត្រ AirPrint។',
     'Hỗ trợ chia đôi màn hình iPadOS và cải thiện in AirPrint.',
     '支持iPadOS分屏及AirPrint小票打印优化。',
     'ຮອງຮັບແບ່ງໜ້າຈໍ iPadOS ແລະ ປັບປຸງການພິມ AirPrint.',
     false, '2026-11-18T09:00:00Z', '2026-11-18T09:00:00Z'),
    ('rel-012', 'SOPPOS POS', 'MACOS', '2.22.4', '2224', '2026-11-17', 'macOS 13.0', 'https://downloads.soppos.example/mac/SOPPOS-v2.22.4.dmg', '42 MB', NULL, '',
     'Apple Silicon native build with faster local inventory caching.',
     'កំណែសម្រាប់ Apple Silicon ដែលដំណើរការស្តុកទំនិញកាន់តែលឿន។',
     'Bản dựng gốc Apple Silicon với bộ nhớ đệm kho hàng nhanh hơn.',
     '原生支持Apple Silicon，本地库存缓存更快。',
     'ຮອງຮັບ Apple Silicon ພ້ອມລະບົບແຄັດສາງສິນຄ້າທີ່ໄວຂຶ້ນ.',
     false, '2026-11-17T09:00:00Z', '2026-11-17T09:00:00Z')
ON CONFLICT (id) DO NOTHING;
