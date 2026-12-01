# Release App Management (SQLite Edition)

ប្រព័ន្ធគ្រប់គ្រងការចេញផ្សាយកម្មវិធី (Release App Management) សម្រាប់ Android, Windows, iOS, macOS, Linux, និង Web ភ្ជាប់ជាមួយ **SQLite Database** (`database/release_app.db`)។

## របៀបបើកប្រើប្រាស់ (How to Run)

### វិធីទី ១៖ បើកជាមួយ SQLite Local Server (ណែនាំ)
- ចុចពីរដងលើឯកសារ `start.bat`
- កម្មវិធីនឹងចាប់ផ្ដើមភ្ជាប់ជាមួយ SQLite Database (`database/release_app.db`) ហើយបើកនៅ `http://localhost:8080`
- ឯកសារ APK/IPA/ZIP ដែល Upload នឹងរក្សាទុកក្នុង folder `uploads/` ហើយ metadata រក្សាទុកក្នុងតារាង `media_files`។

### វិធីទី ២៖ បើកផ្ទាល់ដោយគ្មាន Server
- ចុចពីរដងលើឯកសារ `index.html` ដើម្បីបើកក្នុង Browser ផ្ទាល់ (ប្រើ Browser `IndexedDB` + `localStorage` ដោយស្វ័យប្រវត្តិ)។

## រចនាសម្ព័ន្ធ SQLite Database (`database/release_app.db`)
- **`releases`** — រក្សាទុកព័ត៌មាន release ទាំងអស់ (`app_name`, `platform`, `version_name`, `version_code`, `release_date`, `min_os_version`, `download_url`, `file_size`, `media_file_id`, `file_name`, `notes_en`, `notes_km`, `notes_vi`, `notes_zh`, `notes_lo`, `force_update`, `created_at`, `updated_at`)
- **`media_files`** — រក្សាទុកឯកសារក្នុង Media Library (`id`, `name`, `stored_name`, `url`, `mime_type`, `size_bytes`, `size_label`, `is_seed`, `uploaded_at`) ភ្ជាប់ Foreign Key ជាមួយ `releases.media_file_id`

### Reset Database ទៅទិន្នន័យដើមវិញ
```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\database\init_db.ps1 -Reset
```
