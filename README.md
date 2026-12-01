# Release App Management

ប្រព័ន្ធគ្រប់គ្រងការចេញផ្សាយកម្មវិធី (Release App Management) សម្រាប់ Android, Windows, iOS, macOS, Linux, និង Web។

## Cloud Hosting Stack (Free — GitHub Pages / Vercel / Netlify)
- **Supabase Cloud Database** (`PostgreSQL`) — រក្សាទុកព័ត៌មាន Releases និង Release Notes ៥ ភាសា ([SUPABASE_SETUP.md](SUPABASE_SETUP.md))
- **Google Drive File Storage** (`15 GB Free`) — Upload ឯកសារ `.apk`, `.ipa`, `.zip` ធំៗ (67 MB+ / GB+) ផ្ទាល់ពី Website មាន Progress Bar, Sync Folder, Delete និង Direct Download ([GOOGLE_DRIVE_SETUP.md](GOOGLE_DRIVE_SETUP.md))

## Local & Offline Modes
- **Local SQLite (`database/release_app.db`)** — ចុចពីរដងលើ `start.bat` ដើម្បីរត់នៅ `http://localhost:8080`
- **Offline Browser (`IndexedDB` + `localStorage`)** — ចុចពីរដងលើ `index.html` ដើម្បីបើកប្រើផ្ទាល់ដោយមិនបាច់មាន Server
