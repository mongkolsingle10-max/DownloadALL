# របៀបភ្ជាប់ Google Drive (Upload ឯកសារ APK / ZIP ធំៗ 67 MB+ ដោយឥតគិតថ្លៃ 15 GB)

ប្រព័ន្ធនេះគាំទ្រ Google Drive តាម **២ របៀប**៖

---

## របៀបទី ១៖ ប្រើប្រាស់ភ្លាមៗដោយមិនបាច់ Setup (Paste Google Drive Link)
1. Upload ឯកសារ `.apk` ឬ `.zip` ទៅ Google Drive របស់បង → ចុច **Share** → ជ្រើស **Anyone with the link (Viewer)** → Copy Link
2. ចូលទម្រង់ **+ Add Release** ហើយ Paste Link នោះក្នុងប្រអប់ **DOWNLOAD URL**
3. ប្រព័ន្ធនឹងស្គាល់ដោយស្វ័យប្រវត្តិ (`✓ Google Drive link detected`) ហើយបំប្លែងទៅជា Link ទាញយកផ្ទាល់ពេលអ្នកប្រើចុច Download!

---

## របៀបទី ២៖ ភ្ជាប់ Google Drive API ផ្ទាល់ (Upload, Sync Folder, និង Delete ពីក្នុង Website តែម្ដង)

ដើម្បីចុចប៊ូតុង **Upload** ក្នុង Website ហើយផ្ញើឯកសារ `.apk` / `.ipa` / `.zip` ធំៗ (67 MB, 200 MB, 5 GB+) ចូល Google Drive ដោយស្វ័យប្រវត្តិ (មាន Progress Bar + បើក Public Download ដោយស្វ័យប្រវត្តិ)៖

### ជំហានទី ១៖ បើក Google Drive API ក្នុង Google Cloud Console (ឥតគិតថ្លៃ)
1. ចូលទៅកាន់ https://console.cloud.google.com
2. បង្កើត Project ថ្មី (ឧ. `Release App Management`)
3. ចូល **APIs & Services → Library** → ស្វែងរក **Google Drive API** → ចុច **Enable**

### ជំហានទី ២៖ រៀបចំ OAuth Consent Screen
1. ចូល **APIs & Services → OAuth consent screen** (ឬ **Google Auth Platform → Audience**)
2. ជ្រើស **External** → ដាក់ App Name `Release App Management` → បំពេញ Email របស់បង → **Save**
3. ក្នុង **Test users** បន្ថែម Gmail របស់បងដែលត្រូវប្រើសម្រាប់ Upload ឯកសារ

### ជំហានទី ៣៖ បង្កើត OAuth 2.0 Client ID
1. ចូល **APIs & Services → Credentials → Create Credentials → OAuth client ID**
2. Application type: ជ្រើស **Web application**
3. នៅក្រោម **Authorized JavaScript origins** បន្ថែម URL របស់ Website បង៖
   - `http://localhost:8080` *(សម្រាប់តេស្តលើកុំព្យូទ័រ)*
   - `https://mongkolsingle10-max.github.io` *(សម្រាប់ GitHub Pages — ឬ domain Vercel / Netlify របស់បង)*
4. ចុច **Create** → Copy **Client ID** (ឧ. `1234567890-xxxx.apps.googleusercontent.com`)

### ជំហានទី ៤៖ ភ្ជាប់ចូល Website
1. បើក Website → ចុចប៊ូតុងស្ថានភាព Database នៅផ្នែកខាងលើស្ដាំ (ក្បែរ `+ Add Release`) → ជ្រើស Tab **Google Drive Storage**
2. Paste **Google OAuth Client ID** និង (ស្រេចចិត្ត) Link ឬ ID នៃ Google Drive Folder របស់បង (បើទុកទទេ វានឹងបង្កើត Folder ឈ្មោះ `Release App Management` ដោយស្វ័យប្រវត្តិ)
3. ចុច **Connect Google Drive** → Sign in Gmail របស់បង → Allow
4. ដើម្បីឱ្យរាល់លើកបើក Website មិនបាច់បញ្ចូល Client ID ម្ដងទៀត សូមដាក់វាចូល [js/config.js](js/config.js) ហើយ Push ទៅ GitHub៖
```js
window.APP_CONFIG = {
  SUPABASE_URL: 'https://YOUR_PROJECT.supabase.co',
  SUPABASE_ANON_KEY: 'YOUR_ANON_KEY',
  SUPABASE_BUCKET: 'app-releases',
  GOOGLE_CLIENT_ID: '1234567890-xxxx.apps.googleusercontent.com',
  GOOGLE_DRIVE_FOLDER_ID: ''
};
```

### របៀបដំណើរការជាមួយ Supabase (ណែនាំ!)
- **Supabase** រក្សាទុកតារាង Releases & Metadata (អ្នកទស្សនាទូទៅចូលមកឃើញភ្លាមៗ និងចុច Download បានដោយមិនបាច់ Login Google!)
- **Google Drive** រក្សាទុកឯកសារ `.apk` / `.zip` / `.ipa` ធំៗ (15 GB Free — គ្មានកំណត់ 50 MB ទេ!)
- Admin អាចចុច **Upload** (មាន Progress %), **Sync Drive** ក្នុង Media Library, និង **Delete** ឯកសារចេញពី Google Drive បានផ្ទាល់!
