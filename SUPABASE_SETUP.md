# របៀបភ្ជាប់ Supabase Cloud Database ពេល Host Website (Free)

ដើម្បីឱ្យ Website ដែលបង Host លើ **GitHub Pages / Vercel / Netlify** អាច **Upload, Edit, Delete, និង Download** ទិន្នន័យរួមគ្នាបានពីគ្រប់ឧបករណ៍ សូមធ្វើតាម ៤ ជំហានខ្លីៗខាងក្រោម៖

## ជំហានទី ១៖ បង្កើតគម្រោង Supabase (ឥតគិតថ្លៃ)
1. ចូលទៅកាន់ https://supabase.com → ចុច **Start your project** (Sign in ជាមួយ GitHub)
2. ចុច **New project** → ដាក់ឈ្មោះ (ឧ. `release-app-management`) → បង្កើត Database Password → ជ្រើស Region ជិតកម្ពុជា (ឧ. **Singapore**) → ចុច **Create new project**

## ជំហានទី ២៖ បង្កើត Tables & Storage Bucket ដោយ ១ ចុច
1. នៅខាងឆ្វេង Supabase Dashboard ចុច **SQL Editor** → **New query**
2. បើកឯកសារ `database/supabase_schema.sql` ក្នុងគម្រោងនេះ → Copy កូដ SQL ទាំងអស់ → Paste ចូល SQL Editor → ចុច **Run**
3. វានឹងបង្កើតដោយស្វ័យប្រវត្តិ៖
   - តារាង `releases` និង `media_files` (រួមជាមួយទិន្នន័យគំរូ `SOPPOS POS`)
   - Storage Bucket ឈ្មោះ `app-releases` (Public) សម្រាប់ Upload / Download ឯកសារ `.apk`, `.ipa`, `.zip`
   - Row Level Security (RLS) policies សម្រាប់អនុញ្ញាត Upload / Edit / Delete / Download

## ជំហានទី ៣៖ យក Project URL និង Anon Public Key មកដាក់ក្នុង `js/config.js`
1. ក្នុង Supabase Dashboard ចុច **Project Settings** (រូបកង់ចក្រខាងក្រោមឆ្វេង) → **API** (ឬ **API Keys**)
2. Copy តម្លៃ ២ នេះ៖
   - **Project URL** (ឧ. `https://abcdefghijkl.supabase.co`)
   - **anon public key** (ឬ **Publishable key**)
3. បើកឯកសារ `js/config.js` ហើយបំពេញ៖
```js
window.APP_CONFIG = {
  SUPABASE_URL: 'https://YOUR_PROJECT.supabase.co',
  SUPABASE_ANON_KEY: 'YOUR_ANON_PUBLIC_KEY',
  SUPABASE_BUCKET: 'app-releases'
};
```
*(បងក៏អាចសាកភ្ជាប់ផ្ទាល់លើ Website ដោយចុចប៊ូតុងស្ថានភាព Database នៅផ្នែកខាងលើស្ដាំក្បែរ `+ Add Release` ផងដែរ!)*

## ជំហានទី ៤៖ Push ទៅ GitHub និងបើក Host (GitHub Pages / Vercel / Netlify)
1. Push កូដទៅ GitHub (`git add . && git commit -m "Connect Supabase" && git push`)
2. បើក **GitHub Pages**៖ ចូល Repo លើ GitHub → **Settings** → **Pages** → **Branch: `main` / `(root)`** → ចុច **Save**
   - ឬចូល https://vercel.com / https://netlify.com → Import Repo `DownloadALL` → **Deploy**

> **កំណត់សម្គាល់ទំហំឯកសារ (Free Tier):**
> Supabase Free Plan អនុញ្ញាតឱ្យ Upload ឯកសារផ្ទាល់បានរហូតដល់ **50 MB / ឯកសារ** (ទំហំសរុប 1 GB)។ សម្រាប់ឯកសារធំជាង 50 MB (ឧ. APK 67 MB) បងអាច Upload ទៅ GitHub Releases / Cloudflare R2 / Google Drive ហើយបិទភ្ជាប់ Link ក្នុងប្រអប់ **DOWNLOAD URL** បាន!
