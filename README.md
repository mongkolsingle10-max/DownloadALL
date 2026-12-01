# Release App Management

ប្រព័ន្ធគ្រប់គ្រងការចេញផ្សាយកម្មវិធី (Release App Management) សម្រាប់ Android, Windows, iOS, macOS, Linux, និង Web។

## ប្រព័ន្ធ Database ទាំង ៣ កម្រិត (3-Tier Storage)
1. **Supabase Cloud (PostgreSQL + Storage Bucket — ណែនាំសម្រាប់ Host Website Online)**
   - អាច **Upload, Edit, Delete, Download** ទិន្នន័យរួមគ្នាលើ **GitHub Pages, Vercel, Netlify** ដោយឥតគិតថ្លៃ!
   - មើលសេចក្តីណែនាំលម្អិតក្នុង [SUPABASE_SETUP.md](SUPABASE_SETUP.md) និងកូដ SQL ក្នុង [database/supabase_schema.sql](database/supabase_schema.sql)។
2. **Local SQLite Database (`database/release_app.db`)**
   - ចុចពីរដងលើ `start.bat` ដើម្បីរត់ Local Server នៅ `http://localhost:8080` ដោយរក្សាទុកទិន្នន័យក្នុង SQLite និងឯកសារក្នុង `uploads/`។
3. **Browser Offline Mode (`IndexedDB` + `localStorage`)**
   - ចុចពីរដងលើ `index.html` ដើម្បីបើកប្រើផ្ទាល់ដោយមិនបាច់មាន Server ឬ Internet។
