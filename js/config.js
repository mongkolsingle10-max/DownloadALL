// Cloud Configuration (Supabase Database + Google Drive File Storage)
// Fill these in before deploying to GitHub Pages / Vercel / Netlify so every visitor connects automatically.
window.APP_CONFIG = {
  // Supabase (PostgreSQL Database for releases & media metadata)
  // Find at: Supabase Dashboard -> Project Settings -> API
  SUPABASE_URL: '',
  SUPABASE_ANON_KEY: '',
  SUPABASE_BUCKET: 'app-releases',

  // Google Drive (Free 15 GB storage for large 67 MB+ APK / IPA / ZIP uploads)
  // Find at: Google Cloud Console -> APIs & Services -> Credentials -> OAuth 2.0 Client ID (Web application)
  GOOGLE_CLIENT_ID: '',
  // Optional: Paste a Google Drive Folder ID or Folder URL (leave blank to auto-create "Release App Management" folder)
  GOOGLE_DRIVE_FOLDER_ID: ''
};
