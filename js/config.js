// Cloud Configuration (Supabase Database + GitHub Releases + Google Drive)
// NOTE: Never put secret GitHub Personal Access Tokens in this public file —
// enter your GitHub Token inside the app's Cloud Settings modal (stored in your browser only).
window.APP_CONFIG = {
  // Supabase (PostgreSQL Database for releases & media metadata)
  SUPABASE_URL: 'https://vdmcilbnkkvyzbvxyern.supabase.co',
  SUPABASE_ANON_KEY: 'sb_publishable_2MRqV5II1JG-m-J1RK83Bw_KtlBmI-A',
  SUPABASE_BUCKET: 'app-releases',

  // GitHub Releases (Free unlimited storage, up to 2 GB per APK / IPA / ZIP file!)
  GITHUB_REPO: 'mongkolsingle10-max/DownloadALL',
  GITHUB_RELEASE_TAG: 'app-files',
  // Optional for hosted website (GitHub Pages / Vercel / Netlify): paste your free Cloudflare Worker URL
  // (Not needed when running locally via start.bat / http://localhost:8080)
  GITHUB_UPLOAD_PROXY_URL: '',

  // Google Drive (Optional — Free 15 GB storage)
  GOOGLE_CLIENT_ID: '',
  GOOGLE_DRIVE_FOLDER_ID: ''
};
