# របៀប Upload ឯកសារ APK / ZIP ផ្ទាល់ចូល GitHub Releases (Free 2 GB / ឯកសារ, គ្មានកំណត់!)

ប្រព័ន្ធនេះអាចឱ្យបងចុចប៊ូតុង **Upload** ក្នុងកម្មវិធី ដើម្បីផ្ញើឯកសារ `.apk` (67 MB, 500 MB, រហូតដល់ **2 GB**!) ចូល **GitHub Releases** នៃ Repo `mongkolsingle10-max/DownloadALL` ដោយស្វ័យប្រវត្តិ និងរក្សាទុក Link ទាញយកចូល **Supabase Cloud** ដើម្បីឱ្យគ្រប់អ្នកចូល Website ទាញយកបានភ្លាមៗដោយឥតគិតថ្លៃ!

---

## ជំហានទី ១៖ បង្កើត GitHub Personal Access Token (៣០ វិនាទី)
1. ចូលទៅកាន់ https://github.com/settings/personal-access-tokens/new
2. **Token name:** ដាក់ឈ្មោះ `DownloadALL Uploader`
3. **Repository access:** ជ្រើស **Only select repositories** → ជ្រើស `mongkolsingle10-max/DownloadALL`
4. **Permissions → Repository permissions → Contents:** ជ្រើស **Read and write**
5. ចុច **Generate token** → Copy Token (`github_pat_...`)

> **សុវត្ថិភាព៖** Token នេះត្រូវបញ្ចូលក្នុងផ្ទាំង Settings លើ Browser របស់ Admin ប៉ុណ្ណោះ (**ហាម**ដាក់ Token ចូល `js/config.js` ដែល Push ទៅ GitHub Public Repo ព្រោះ GitHub នឹងបិទ Token ភ្លាមៗ!)។

---

## ជំហានទី ២៖ ភ្ជាប់ Token ចូលកម្មវិធី
1. បើកកម្មវិធី (ណែនាំបើកតាម `start.bat` → `http://localhost:8080` ដែលភ្ជាប់ **Supabase Cloud** ស្រាប់!)
2. ចុចប៊ូតុង **`🟢 Supabase`** នៅខាងលើស្ដាំ → Tab **GitHub Releases (2 GB)**
3. `GITHUB REPOSITORY` មានស្រាប់ `mongkolsingle10-max/DownloadALL`, `RELEASE TAG` មានស្រាប់ `app-files`
4. Paste **GitHub Personal Access Token** → ចុច **Save & Test GitHub**
5. ឥឡូវបងអាចចុច **+ Add Release → Upload** ដើម្បី Upload ឯកសារ APK ធំៗ (67 MB – 2 GB) ចូល **GitHub Releases** ផ្ទាល់ ហើយទិន្នន័យនឹង Sync ទៅ **Supabase** និង Website ដែល Host ដោយស្វ័យប្រវត្តិភ្លាម!

---

## ជំហានទី ៣៖ ប្រើលើ Website ដែល Host (បាន Deploy Cloudflare Worker រួចស្រាប់!)
- **Cloudflare Worker Proxy** ត្រូវបាន Deploy រួចជាស្រេចនៅ `https://github-upload-proxy.mongkolsingle10.workers.dev` និងដាក់ភ្ជាប់រួចក្នុង `js/config.js`!
- បងអាចចុច **Upload** ផ្ទាល់ពីលើ Website ដែល Host (GitHub Pages / Vercel / Netlify) បានភ្លាមៗ (Cloudflare Free Plan គាំទ្ររហូតដល់ **100 MB / ឯកសារ** — ល្មមសម្រាប់ APK 67 MB!)។
- សម្រាប់ឯកសារធំជាង 100 MB (រហូតដល់ **2 GB**): បងអាច Upload តាម `http://localhost:8080` (`start.bat`) ឬ Drag & Drop លើ https://github.com/mongkolsingle10-max/DownloadALL/releases ហើយចុច **Browse library → Sync GitHub**!
