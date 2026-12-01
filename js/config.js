// Cloud Configuration (Supabase Database + Google Drive File Storage)
// Connected to your Supabase project so every visitor on GitHub Pages / Vercel / Netlify shares the same live database.
window.APP_CONFIG = {
  // Supabase (PostgreSQL Database for releases & media metadata)
  SUPABASE_URL: 'https://vdmcilbnkkvyzbvxyern.supabase.co',
  SUPABASE_ANON_KEY: 'sb_publishable_2MRqV5II1JG-m-J1RK83Bw_KtlBmI-A',
  SUPABASE_BUCKET: 'app-releases',

  // Google Drive (Optional — Free 15 GB storage for large 67 MB+ APK / IPA / ZIP uploads)
  // Find at: Google Cloud Console -> APIs & Services -> Credentials -> OAuth 2.0 Client ID (Web application)
  GOOGLE_CLIENT_ID: '',
  // Optional: Paste a Google Drive Folder ID or Folder URL (leave blank to auto-create "Release App Management" folder)
  GOOGLE_DRIVE_FOLDER_ID: ''
};
