(function () {
  // Application State
  const state = {
    releases: [],
    media: [],
    view: 'list', // 'list' | 'form'
    search: '',
    platform: 'ALL',
    perPage: 10,
    page: 1,
    attachedFile: null, // { id, name, sizeLabel }
    pendingDeleteId: null,
    activeDetailId: null
  };

  // DOM Elements
  const els = {
    publishedCount: document.getElementById('publishedCount'),
    brandHomeBtn: document.getElementById('brandHomeBtn'),
    headerActions: document.getElementById('headerActions'),
    addReleaseBtn: document.getElementById('addReleaseBtn'),

    listView: document.getElementById('listView'),
    searchInput: document.getElementById('searchInput'),
    platformFilter: document.getElementById('platformFilter'),
    perPageSelect: document.getElementById('perPageSelect'),
    releaseTableBody: document.getElementById('releaseTableBody'),
    emptyState: document.getElementById('emptyState'),
    paginationBar: document.getElementById('paginationBar'),
    paginationInfo: document.getElementById('paginationInfo'),
    paginationControls: document.getElementById('paginationControls'),

    formView: document.getElementById('formView'),
    formTitle: document.getElementById('formTitle'),
    releaseForm: document.getElementById('releaseForm'),
    editingId: document.getElementById('editingId'),
    appName: document.getElementById('appName'),
    platform: document.getElementById('platform'),
    releaseDate: document.getElementById('releaseDate'),
    versionName: document.getElementById('versionName'),
    versionCode: document.getElementById('versionCode'),
    minOsVersion: document.getElementById('minOsVersion'),
    downloadUrl: document.getElementById('downloadUrl'),
    fileSize: document.getElementById('fileSize'),
    attachedFileStatus: document.getElementById('attachedFileStatus'),
    hiddenFileInput: document.getElementById('hiddenFileInput'),
    uploadFileBtn: document.getElementById('uploadFileBtn'),
    browseLibraryBtn: document.getElementById('browseLibraryBtn'),
    notesEn: document.getElementById('notesEn'),
    notesKm: document.getElementById('notesKm'),
    notesVi: document.getElementById('notesVi'),
    notesZh: document.getElementById('notesZh'),
    notesLo: document.getElementById('notesLo'),
    forceUpdate: document.getElementById('forceUpdate'),
    cancelFormBtn: document.getElementById('cancelFormBtn'),
    submitBtnText: document.getElementById('submitBtnText'),

    mediaModal: document.getElementById('mediaModal'),
    closeMediaModalBtn: document.getElementById('closeMediaModalBtn'),
    mediaSearchInput: document.getElementById('mediaSearchInput'),
    syncGithubBtn: document.getElementById('syncGithubBtn'),
    syncDriveBtn: document.getElementById('syncDriveBtn'),
    modalUploadBtn: document.getElementById('modalUploadBtn'),
    mediaListContainer: document.getElementById('mediaListContainer'),

    driveLinkHint: document.getElementById('driveLinkHint'),
    uploadProgressWrap: document.getElementById('uploadProgressWrap'),
    uploadProgressLabel: document.getElementById('uploadProgressLabel'),
    uploadProgressPct: document.getElementById('uploadProgressPct'),
    uploadProgressFill: document.getElementById('uploadProgressFill'),

    detailModal: document.getElementById('detailModal'),
    detailModalTitle: document.getElementById('detailModalTitle'),
    detailBadges: document.getElementById('detailBadges'),
    detailBody: document.getElementById('detailBody'),
    closeDetailModalBtn: document.getElementById('closeDetailModalBtn'),
    detailCloseBtn: document.getElementById('detailCloseBtn'),
    detailEditBtn: document.getElementById('detailEditBtn'),
    detailDownloadBtn: document.getElementById('detailDownloadBtn'),

    deleteModal: document.getElementById('deleteModal'),
    deleteMessage: document.getElementById('deleteMessage'),
    closeDeleteModalBtn: document.getElementById('closeDeleteModalBtn'),
    cancelDeleteBtn: document.getElementById('cancelDeleteBtn'),
    confirmDeleteBtn: document.getElementById('confirmDeleteBtn'),

    dbSettingsBtn: document.getElementById('dbSettingsBtn'),
    dbStatusDot: document.getElementById('dbStatusDot'),
    dbStatusText: document.getElementById('dbStatusText'),
    dbModal: document.getElementById('dbModal'),
    closeDbModalBtn: document.getElementById('closeDbModalBtn'),
    cancelDbModalBtn: document.getElementById('cancelDbModalBtn'),
    cloudTabs: document.getElementById('cloudTabs'),
    githubSettingsForm: document.getElementById('githubSettingsForm'),
    ghModeBanner: document.getElementById('ghModeBanner'),
    ghRepoInput: document.getElementById('ghRepoInput'),
    ghTagInput: document.getElementById('ghTagInput'),
    ghTokenInput: document.getElementById('ghTokenInput'),
    ghProxyInput: document.getElementById('ghProxyInput'),
    ghSyncNowBtn: document.getElementById('ghSyncNowBtn'),
    disconnectGhBtn: document.getElementById('disconnectGhBtn'),
    cancelGhModalBtn: document.getElementById('cancelGhModalBtn'),
    saveGhSettingsBtn: document.getElementById('saveGhSettingsBtn'),
    gdriveSettingsForm: document.getElementById('gdriveSettingsForm'),
    gdModeBanner: document.getElementById('gdModeBanner'),
    gdClientIdInput: document.getElementById('gdClientIdInput'),
    gdFolderInput: document.getElementById('gdFolderInput'),
    copyConfigBtnGd: document.getElementById('copyConfigBtnGd'),
    gdSyncNowBtn: document.getElementById('gdSyncNowBtn'),
    disconnectGdBtn: document.getElementById('disconnectGdBtn'),
    cancelGdModalBtn: document.getElementById('cancelGdModalBtn'),
    saveGdSettingsBtn: document.getElementById('saveGdSettingsBtn'),
    dbSettingsForm: document.getElementById('dbSettingsForm'),
    dbModeBanner: document.getElementById('dbModeBanner'),
    sbUrlInput: document.getElementById('sbUrlInput'),
    sbKeyInput: document.getElementById('sbKeyInput'),
    sbBucketInput: document.getElementById('sbBucketInput'),
    copyConfigBtn: document.getElementById('copyConfigBtn'),
    disconnectDbBtn: document.getElementById('disconnectDbBtn'),
    saveDbSettingsBtn: document.getElementById('saveDbSettingsBtn'),

    toastContainer: document.getElementById('toastContainer')
  };

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(message, type = 'default') {
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    els.toastContainer.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transition = 'opacity 0.2s ease';
      setTimeout(() => toast.remove(), 220);
    }, 3200);
  }

  function formatDisplayDate(isoDate) {
    if (!isoDate) return '';
    const parts = isoDate.split('-');
    if (parts.length !== 3) return isoDate;
    return `${parts[1]}/${parts[2]}/${parts[0]}`;
  }

  function updatePublishedCount() {
    const n = state.releases.length;
    els.publishedCount.textContent = `${n} ${n === 1 ? 'release' : 'releases'} published`;
  }

  function switchView(view) {
    state.view = view;
    if (view === 'form') {
      els.listView.classList.add('hidden');
      els.formView.classList.remove('hidden');
      els.headerActions.classList.add('hidden');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      els.formView.classList.add('hidden');
      els.listView.classList.remove('hidden');
      els.headerActions.classList.remove('hidden');
      renderTable();
    }
  }

  function getFilteredReleases() {
    const q = state.search.trim().toLowerCase();
    return state.releases.filter((r) => {
      if (state.platform !== 'ALL' && r.platform !== state.platform) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        r.appName,
        r.platform,
        r.versionName,
        'v' + r.versionName,
        r.versionCode,
        r.fileName,
        r.downloadUrl
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }

  function renderTable() {
    updatePublishedCount();
    const filtered = getFilteredReleases();
    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / state.perPage));
    if (state.page > totalPages) state.page = totalPages;

    const startIdx = (state.page - 1) * state.perPage;
    const pageItems = filtered.slice(startIdx, startIdx + state.perPage);

    if (total === 0) {
      els.releaseTableBody.innerHTML = '';
      els.emptyState.classList.remove('hidden');
      els.paginationInfo.textContent = 'Showing 0 of 0 releases';
      els.paginationControls.innerHTML = '';
      return;
    }

    els.emptyState.classList.add('hidden');

    els.releaseTableBody.innerHTML = pageItems
      .map((r) => {
        const displayVersion = r.versionName.startsWith('v') ? r.versionName : `v${r.versionName}`;
        const releaseLabel = `${escapeHtml(r.appName)} ${escapeHtml(displayVersion)}`;
        const forceBadge = r.forceUpdate ? `<span class="force-pill">FORCE</span>` : '';
        const buildCell = r.versionCode ? escapeHtml(r.versionCode) : '<span class="muted-dash">—</span>';
        const dateCell = r.releaseDate ? escapeHtml(formatDisplayDate(r.releaseDate)) : '<span class="muted-dash">—</span>';
        const sizeCell = r.fileSize ? escapeHtml(r.fileSize) : '<span class="muted-dash">—</span>';

        let fileLinkHtml = '<span class="muted-dash">—</span>';
        if (r.fileName) {
          fileLinkHtml = `
            <div class="file-cell" title="${escapeHtml(r.fileName)}">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                <polyline points="14 2 14 8 20 8"/>
              </svg>
              <span>${escapeHtml(r.fileName)}</span>
            </div>
          `;
        } else if (r.downloadUrl) {
          fileLinkHtml = `
            <div class="file-cell" title="${escapeHtml(r.downloadUrl)}">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
                <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/>
                <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>
              </svg>
              <span>${escapeHtml(r.downloadUrl)}</span>
            </div>
          `;
        }

        return `
          <tr>
            <td>
              <button type="button" class="release-name-btn" data-action="detail" data-id="${escapeHtml(r.id)}">
                <span>${releaseLabel}</span>
                ${forceBadge}
              </button>
            </td>
            <td>
              <span class="platform-badge platform-${escapeHtml(r.platform)}">${escapeHtml(r.platform)}</span>
            </td>
            <td>${buildCell}</td>
            <td>${dateCell}</td>
            <td>${sizeCell}</td>
            <td>${fileLinkHtml}</td>
            <td class="col-actions">
              <div class="row-actions">
                <button type="button" class="action-icon-btn download" data-action="download" data-id="${escapeHtml(r.id)}" title="Download">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                    <polyline points="7 10 12 15 17 10"/>
                    <line x1="12" y1="15" x2="12" y2="3"/>
                  </svg>
                </button>
                <button type="button" class="action-icon-btn edit" data-action="edit" data-id="${escapeHtml(r.id)}" title="Edit">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
                    <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
                  </svg>
                </button>
                <button type="button" class="action-icon-btn delete" data-action="delete" data-id="${escapeHtml(r.id)}" title="Delete">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <polyline points="3 6 5 6 21 6"/>
                    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
                    <line x1="10" y1="11" x2="10" y2="17"/>
                    <line x1="14" y1="11" x2="14" y2="17"/>
                  </svg>
                </button>
              </div>
            </td>
          </tr>
        `;
      })
      .join('');

    const showFrom = startIdx + 1;
    const showTo = Math.min(startIdx + state.perPage, total);
    els.paginationInfo.textContent = `Showing ${showFrom}–${showTo} of ${total} releases`;

    renderPaginationControls(totalPages);
  }

  function renderPaginationControls(totalPages) {
    const buttons = [];
    buttons.push(`
      <button type="button" class="page-btn" data-page="${state.page - 1}" ${state.page <= 1 ? 'disabled' : ''}>
        Prev
      </button>
    `);

    for (let p = 1; p <= totalPages; p++) {
      buttons.push(`
        <button type="button" class="page-btn ${p === state.page ? 'active' : ''}" data-page="${p}">
          ${p}
        </button>
      `);
    }

    buttons.push(`
      <button type="button" class="page-btn" data-page="${state.page + 1}" ${state.page >= totalPages ? 'disabled' : ''}>
        Next
      </button>
    `);

    els.paginationControls.innerHTML = buttons.join('');
  }

  /* ===========================
     FORM MANAGEMENT
     =========================== */
  function renderAttachedFileStatus() {
    if (!state.attachedFile) {
      els.attachedFileStatus.innerHTML = '<span class="no-file-text">No file attached</span>';
      return;
    }

    const sizeHtml = state.attachedFile.sizeLabel
      ? `<span class="chip-size">(${escapeHtml(state.attachedFile.sizeLabel)})</span>`
      : '';

    els.attachedFileStatus.innerHTML = `
      <span class="attached-chip">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
          <polyline points="14 2 14 8 20 8"/>
        </svg>
        <span>${escapeHtml(state.attachedFile.name)}</span>
        ${sizeHtml}
        <button type="button" class="chip-remove-btn" id="removeAttachedBtn" title="Remove file">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <line x1="18" y1="6" x2="6" y2="18"/>
            <line x1="6" y1="6" x2="18" y2="18"/>
          </svg>
        </button>
      </span>
    `;

    const rm = document.getElementById('removeAttachedBtn');
    if (rm) {
      rm.addEventListener('click', () => {
        state.attachedFile = null;
        renderAttachedFileStatus();
      });
    }
  }

  function updateDriveLinkHint() {
    const val = els.downloadUrl.value.trim();
    const isDrive = Boolean(window.GoogleDriveClient && window.GoogleDriveClient.extractFileIdFromUrl(val));
    els.driveLinkHint.classList.toggle('hidden', !isDrive);
  }

  function openNewReleaseForm() {
    els.releaseForm.reset();
    clearInputErrors();
    els.editingId.value = '';
    els.formTitle.textContent = 'NEW RELEASE';
    els.submitBtnText.textContent = 'Create';
    els.appName.value = 'SOPPOS POS';
    els.platform.value = 'ANDROID';
    state.attachedFile = null;
    renderAttachedFileStatus();
    updateDriveLinkHint();
    els.uploadProgressWrap.classList.add('hidden');
    switchView('form');
    els.versionName.focus();
  }

  function openEditReleaseForm(id) {
    const release = state.releases.find((r) => r.id === id);
    if (!release) return;

    clearInputErrors();
    els.editingId.value = release.id;
    els.formTitle.textContent = 'EDIT RELEASE';
    els.submitBtnText.textContent = 'Save Changes';

    els.appName.value = release.appName || '';
    els.platform.value = release.platform || 'ANDROID';
    els.releaseDate.value = release.releaseDate || '';
    els.versionName.value = release.versionName || '';
    els.versionCode.value = release.versionCode || '';
    els.minOsVersion.value = release.minOsVersion || '';
    els.downloadUrl.value = release.downloadUrl || '';
    els.fileSize.value = release.fileSize || '';
    els.notesEn.value = release.notesEn || '';
    els.notesKm.value = release.notesKm || '';
    els.notesVi.value = release.notesVi || '';
    els.notesZh.value = release.notesZh || '';
    els.notesLo.value = release.notesLo || '';
    els.forceUpdate.checked = Boolean(release.forceUpdate);

    if (release.fileName) {
      state.attachedFile = {
        id: release.fileId || '',
        name: release.fileName,
        sizeLabel: release.fileSize || ''
      };
    } else {
      state.attachedFile = null;
    }

    renderAttachedFileStatus();
    updateDriveLinkHint();
    els.uploadProgressWrap.classList.add('hidden');
    switchView('form');
  }

  function clearInputErrors() {
    els.appName.classList.remove('input-error');
    els.versionName.classList.remove('input-error');
  }

  async function handleFormSubmit(e) {
    e.preventDefault();
    clearInputErrors();

    const appName = els.appName.value.trim();
    const versionName = els.versionName.value.trim().replace(/^v/i, '');

    let hasError = false;
    if (!appName) {
      els.appName.classList.add('input-error');
      hasError = true;
    }
    if (!versionName) {
      els.versionName.classList.add('input-error');
      hasError = true;
    }
    if (hasError) {
      showToast('Please fill in required fields (App Name and Version Name).', 'error');
      return;
    }

    const editingId = els.editingId.value;
    const payload = {
      appName,
      platform: els.platform.value,
      releaseDate: els.releaseDate.value,
      versionName,
      versionCode: els.versionCode.value.trim(),
      minOsVersion: els.minOsVersion.value.trim(),
      downloadUrl: els.downloadUrl.value.trim(),
      fileSize: els.fileSize.value.trim(),
      fileId: state.attachedFile ? state.attachedFile.id : '',
      fileName: state.attachedFile ? state.attachedFile.name : '',
      notesEn: els.notesEn.value.trim(),
      notesKm: els.notesKm.value.trim(),
      notesVi: els.notesVi.value.trim(),
      notesZh: els.notesZh.value.trim(),
      notesLo: els.notesLo.value.trim(),
      forceUpdate: els.forceUpdate.checked
    };

    try {
      if (editingId) {
        await window.ReleaseStorage.updateRelease(editingId, payload);
        state.releases = await window.ReleaseStorage.getReleases();
        showToast(`Updated ${payload.appName} v${payload.versionName}`, 'success');
      } else {
        await window.ReleaseStorage.createRelease(payload);
        state.releases = await window.ReleaseStorage.getReleases();
        state.page = 1;
        showToast(`Created ${payload.appName} v${payload.versionName}`, 'success');
      }
      switchView('list');
    } catch (err) {
      console.error(err);
      showToast('Failed to save release to database.', 'error');
    }
  }

  /* ===========================
     FILE UPLOAD & MEDIA LIBRARY
     =========================== */
  async function handleFileSelected(file) {
    if (!file) return;
    const isGitHub = Boolean(window.GitHubReleasesClient && window.GitHubReleasesClient.isUploadReady());
    const isDrive = !isGitHub && Boolean(window.GoogleDriveClient && window.GoogleDriveClient.isConfigured());
    const targetName = isGitHub ? 'GitHub Releases' : isDrive ? 'Google Drive' : '';
    try {
      els.uploadProgressWrap.classList.remove('hidden');
      els.uploadProgressLabel.textContent = targetName
        ? `Uploading "${file.name}" to ${targetName}...`
        : `Uploading "${file.name}"...`;
      els.uploadProgressPct.textContent = '0%';
      els.uploadProgressFill.style.width = '5%';

      const mediaItem = await window.ReleaseStorage.uploadFile(file, (pct) => {
        els.uploadProgressPct.textContent = pct + '%';
        els.uploadProgressFill.style.width = Math.max(5, pct) + '%';
      });

      els.uploadProgressPct.textContent = '100%';
      els.uploadProgressFill.style.width = '100%';
      setTimeout(() => els.uploadProgressWrap.classList.add('hidden'), 900);

      state.media = await window.ReleaseStorage.getMedia();
      attachMediaItem(mediaItem);
      showToast(
        targetName
          ? `Uploaded "${mediaItem.name}" (${mediaItem.sizeLabel}) to ${targetName}!`
          : `Uploaded "${mediaItem.name}" (${mediaItem.sizeLabel})`,
        'success'
      );
      if (!els.mediaModal.classList.contains('hidden')) {
        renderMediaLibrary();
      }
    } catch (err) {
      console.error(err);
      els.uploadProgressWrap.classList.add('hidden');
      showToast(err && err.message ? err.message : 'Failed to upload file.', 'error');
    }
  }

  function attachMediaItem(mediaItem) {
    state.attachedFile = {
      id: mediaItem.id,
      name: mediaItem.name,
      sizeLabel: mediaItem.sizeLabel || window.ReleaseStorage.formatBytes(mediaItem.sizeBytes)
    };
    if (state.attachedFile.sizeLabel) {
      els.fileSize.value = state.attachedFile.sizeLabel;
    }
    renderAttachedFileStatus();
  }

  function openMediaModal() {
    els.mediaSearchInput.value = '';
    const hasGh = Boolean(window.GitHubReleasesClient && window.GitHubReleasesClient.hasRepo());
    const isDrive = Boolean(window.GoogleDriveClient && window.GoogleDriveClient.isConfigured());
    els.syncGithubBtn.classList.toggle('hidden', !hasGh);
    els.syncDriveBtn.classList.toggle('hidden', !isDrive);
    renderMediaLibrary();
    els.mediaModal.classList.remove('hidden');
  }

  function closeMediaModal() {
    els.mediaModal.classList.add('hidden');
  }

  async function handleSyncGitHubReleases() {
    try {
      showToast('Syncing assets from GitHub Releases...', 'info');
      const res = await window.ReleaseStorage.syncGitHubReleasesMedia();
      state.media = res.media;
      renderMediaLibrary();
      updateDbStatusIndicator();
      showToast(`Synced ${res.syncedCount} asset(s) from GitHub Releases!`, 'success');
    } catch (err) {
      console.error(err);
      showToast(err && err.message ? err.message : 'Failed to sync GitHub Releases.', 'error');
    }
  }

  async function handleSyncGoogleDrive() {
    try {
      showToast('Syncing files from Google Drive folder...', 'info');
      const res = await window.ReleaseStorage.syncGoogleDriveMedia();
      state.media = res.media;
      renderMediaLibrary();
      updateDbStatusIndicator();
      showToast(`Synced ${res.syncedCount} file(s) from Google Drive!`, 'success');
    } catch (err) {
      console.error(err);
      showToast(err && err.message ? err.message : 'Failed to sync Google Drive.', 'error');
    }
  }

  function renderMediaLibrary() {
    const q = els.mediaSearchInput.value.trim().toLowerCase();
    const items = state.media.filter((m) => !q || m.name.toLowerCase().includes(q));

    if (items.length === 0) {
      els.mediaListContainer.innerHTML = `
        <div class="empty-state" style="padding: 36px 16px;">
          <p class="empty-title">No files in Media Library</p>
          <p class="empty-sub">Upload an APK, IPA, ZIP, or installer file to get started.</p>
        </div>
      `;
      return;
    }

    els.mediaListContainer.innerHTML = items
      .map((m) => {
        const ext = (m.name.split('.').pop() || 'FILE').slice(0, 4).toLowerCase();
        const isSelected = state.attachedFile && state.attachedFile.id === m.id;
        const isGhRel = Boolean(m.storedName && m.storedName.startsWith('ghrel:'));
        const isGDrive = Boolean(m.storedName && m.storedName.startsWith('gdrive:'));
        const sizeText = m.sizeLabel || window.ReleaseStorage.formatBytes(m.sizeBytes) || 'Unknown size';
        const dateText = m.uploadedAt ? new Date(m.uploadedAt).toLocaleDateString() : '';
        return `
          <div class="media-item">
            <div class="media-item-left">
              <div class="media-ext-badge ${escapeHtml(ext)}">${escapeHtml(ext)}</div>
              <div class="media-meta">
                <div class="media-name" title="${escapeHtml(m.name)}">
                  ${escapeHtml(m.name)}
                  ${isGhRel ? '<span class="ghrel-pill">GitHub Release</span>' : ''}
                  ${isGDrive ? '<span class="gdrive-pill">Google Drive</span>' : ''}
                </div>
                <div class="media-sub">${escapeHtml(sizeText)}${dateText ? ' • ' + escapeHtml(dateText) : ''}${m.isSeed ? ' • Sample' : ''}</div>
              </div>
            </div>
            <div class="media-item-actions">
              <button type="button" class="btn-outline-sm" data-media-select="${escapeHtml(m.id)}">
                ${isSelected ? 'Selected' : 'Select'}
              </button>
              <button type="button" class="action-icon-btn delete" data-media-delete="${escapeHtml(m.id)}" title="Delete file">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <polyline points="3 6 5 6 21 6"/>
                  <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
                </svg>
              </button>
            </div>
          </div>
        `;
      })
      .join('');
  }

  /* ===========================
     AUTO-TRANSLATE RELEASE NOTES
     =========================== */
  async function handleTranslateClick(btn) {
    const sourceText = els.notesEn.value.trim();
    const targetId = btn.dataset.target;
    const targetLang = btn.dataset.lang;
    const targetEl = document.getElementById(targetId);

    if (!sourceText) {
      showToast('Please enter English Release Notes first to translate.', 'info');
      els.notesEn.focus();
      return;
    }

    btn.classList.add('loading');
    try {
      const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(sourceText)}&langpair=en|${encodeURIComponent(targetLang)}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error('Translation API unavailable');
      const data = await res.json();
      if (data && data.responseData && data.responseData.translatedText) {
        targetEl.value = data.responseData.translatedText;
        showToast('Translated release notes successfully!', 'success');
      } else {
        throw new Error('Unexpected translation response');
      }
    } catch (err) {
      console.error(err);
      showToast('Auto-translate requires internet access. Please type notes manually.', 'error');
    } finally {
      btn.classList.remove('loading');
    }
  }

  /* ===========================
     RELEASE DETAILS MODAL
     =========================== */
  function openDetailModal(id) {
    const r = state.releases.find((item) => item.id === id);
    if (!r) return;
    state.activeDetailId = id;

    const displayVersion = r.versionName.startsWith('v') ? r.versionName : `v${r.versionName}`;
    els.detailModalTitle.textContent = `${r.appName} ${displayVersion}`;
    els.detailBadges.innerHTML = `
      <span class="platform-badge platform-${escapeHtml(r.platform)}">${escapeHtml(r.platform)}</span>
      ${r.forceUpdate ? '<span class="force-pill">FORCE UPDATE</span>' : ''}
    `;

    const notesTabs = [
      { key: 'notesEn', label: 'English' },
      { key: 'notesKm', label: 'ខ្មែរ (Khmer)' },
      { key: 'notesVi', label: 'Tiếng Việt' },
      { key: 'notesZh', label: '中文' },
      { key: 'notesLo', label: 'ພາສາລາວ' }
    ];

    els.detailBody.innerHTML = `
      <div class="detail-meta-grid">
        <div class="detail-meta-item">
          <div class="meta-k">Build / Version Code</div>
          <div class="meta-v">${r.versionCode ? escapeHtml(r.versionCode) : '—'}</div>
        </div>
        <div class="detail-meta-item">
          <div class="meta-k">Release Date</div>
          <div class="meta-v">${r.releaseDate ? escapeHtml(formatDisplayDate(r.releaseDate)) : '—'}</div>
        </div>
        <div class="detail-meta-item">
          <div class="meta-k">Min OS Version</div>
          <div class="meta-v">${r.minOsVersion ? escapeHtml(r.minOsVersion) : '—'}</div>
        </div>
        <div class="detail-meta-item">
          <div class="meta-k">File Size</div>
          <div class="meta-v">${r.fileSize ? escapeHtml(r.fileSize) : '—'}</div>
        </div>
        <div class="detail-meta-item" style="grid-column: span 2;">
          <div class="meta-k">File / Download Link</div>
          <div class="meta-v">${escapeHtml(r.fileName || r.downloadUrl || '—')}</div>
        </div>
      </div>

      <div class="notes-tabs" id="detailNotesTabs">
        ${notesTabs
          .map(
            (t, i) =>
              `<button type="button" class="notes-tab-btn ${i === 0 ? 'active' : ''}" data-note-key="${t.key}">${t.label}</button>`
          )
          .join('')}
      </div>
      <div class="notes-preview-box" id="detailNotesPreview">${escapeHtml(r.notesEn || 'No release notes provided.')}</div>
    `;

    const tabsEl = document.getElementById('detailNotesTabs');
    const previewEl = document.getElementById('detailNotesPreview');
    tabsEl.addEventListener('click', (ev) => {
      const btn = ev.target.closest('.notes-tab-btn');
      if (!btn) return;
      tabsEl.querySelectorAll('.notes-tab-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      const val = r[btn.dataset.noteKey];
      previewEl.textContent = val || 'No release notes provided for this language.';
    });

    els.detailModal.classList.remove('hidden');
  }

  function closeDetailModal() {
    els.detailModal.classList.add('hidden');
    state.activeDetailId = null;
  }

  /* ===========================
     DELETE CONFIRMATION MODAL
     =========================== */
  function openDeleteModal(id) {
    const r = state.releases.find((item) => item.id === id);
    if (!r) return;
    state.pendingDeleteId = id;
    els.deleteMessage.textContent = `Are you sure you want to delete "${r.appName} v${r.versionName}" (${r.platform})? This action cannot be undone.`;
    els.deleteModal.classList.remove('hidden');
  }

  function closeDeleteModal() {
    els.deleteModal.classList.add('hidden');
    state.pendingDeleteId = null;
  }

  async function confirmDelete() {
    if (!state.pendingDeleteId) return;
    const idToDelete = state.pendingDeleteId;
    const target = state.releases.find((r) => String(r.id) === String(idToDelete));
    els.confirmDeleteBtn.disabled = true;
    try {
      await window.ReleaseStorage.deleteRelease(idToDelete);
      state.releases = await window.ReleaseStorage.getReleases();
      closeDeleteModal();
      renderTable();
      if (target) {
        showToast(`Deleted ${target.appName} v${target.versionName}`, 'success');
      }
    } catch (err) {
      console.error(err);
      closeDeleteModal();
      showToast(err && err.message ? err.message : 'Failed to delete release from database.', 'error');
    } finally {
      els.confirmDeleteBtn.disabled = false;
    }
  }

  /* ===========================
     EVENT BINDING & BOOTSTRAP
     =========================== */
  function bindEvents() {
    els.brandHomeBtn.addEventListener('click', () => switchView('list'));
    els.brandHomeBtn.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        switchView('list');
      }
    });

    els.addReleaseBtn.addEventListener('click', openNewReleaseForm);
    els.cancelFormBtn.addEventListener('click', () => switchView('list'));
    els.releaseForm.addEventListener('submit', handleFormSubmit);

    // Search, Filter, Per Page
    els.searchInput.addEventListener('input', (e) => {
      state.search = e.target.value;
      state.page = 1;
      renderTable();
    });

    els.platformFilter.addEventListener('change', (e) => {
      state.platform = e.target.value;
      state.page = 1;
      renderTable();
    });

    els.perPageSelect.addEventListener('change', (e) => {
      state.perPage = parseInt(e.target.value, 10) || 10;
      state.page = 1;
      renderTable();
    });

    // Pagination clicks
    els.paginationControls.addEventListener('click', (e) => {
      const btn = e.target.closest('.page-btn');
      if (!btn || btn.disabled) return;
      state.page = parseInt(btn.dataset.page, 10) || 1;
      renderTable();
    });

    // Table Row Actions
    els.releaseTableBody.addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const action = btn.dataset.action;
      const id = btn.dataset.id;

      if (action === 'detail') {
        openDetailModal(id);
      } else if (action === 'edit') {
        openEditReleaseForm(id);
      } else if (action === 'delete') {
        openDeleteModal(id);
      } else if (action === 'download') {
        const release = state.releases.find((r) => r.id === id);
        if (!release) return;
        const result = await window.ReleaseStorage.downloadRelease(release, state.media);
        showToast(result.message, result.ok ? 'success' : 'info');
      }
    });

    // Upload & Media Library
    els.uploadFileBtn.addEventListener('click', () => {
      els.hiddenFileInput.value = '';
      els.hiddenFileInput.click();
    });

    els.modalUploadBtn.addEventListener('click', () => {
      els.hiddenFileInput.value = '';
      els.hiddenFileInput.click();
    });

    els.hiddenFileInput.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (file) handleFileSelected(file);
    });

    els.browseLibraryBtn.addEventListener('click', openMediaModal);
    els.closeMediaModalBtn.addEventListener('click', closeMediaModal);
    els.mediaModal.addEventListener('click', (e) => {
      if (e.target === els.mediaModal) closeMediaModal();
    });

    els.mediaSearchInput.addEventListener('input', renderMediaLibrary);

    els.mediaListContainer.addEventListener('click', async (e) => {
      const selectBtn = e.target.closest('[data-media-select]');
      if (selectBtn) {
        const mediaId = selectBtn.dataset.mediaSelect;
        const mediaItem = state.media.find((m) => m.id === mediaId);
        if (mediaItem) {
          attachMediaItem(mediaItem);
          closeMediaModal();
          showToast(`Attached "${mediaItem.name}"`, 'success');
        }
        return;
      }

      const deleteBtn = e.target.closest('[data-media-delete]');
      if (deleteBtn) {
        const mediaId = deleteBtn.dataset.mediaDelete;
        const mediaItem = state.media.find((m) => m.id === mediaId);
        if (!mediaItem) return;
        state.media = await window.ReleaseStorage.deleteMedia(mediaItem);
        if (state.attachedFile && state.attachedFile.id === mediaId) {
          state.attachedFile = null;
          renderAttachedFileStatus();
        }
        renderMediaLibrary();
        showToast(`Removed "${mediaItem.name}" from Media Library`, 'info');
      }
    });

    // Translate buttons
    document.querySelectorAll('.btn-translate').forEach((btn) => {
      btn.addEventListener('click', () => handleTranslateClick(btn));
    });

    // Detail Modal controls
    els.closeDetailModalBtn.addEventListener('click', closeDetailModal);
    els.detailCloseBtn.addEventListener('click', closeDetailModal);
    els.detailModal.addEventListener('click', (e) => {
      if (e.target === els.detailModal) closeDetailModal();
    });
    els.detailEditBtn.addEventListener('click', () => {
      const id = state.activeDetailId;
      closeDetailModal();
      if (id) openEditReleaseForm(id);
    });
    els.detailDownloadBtn.addEventListener('click', async () => {
      const r = state.releases.find((item) => item.id === state.activeDetailId);
      if (!r) return;
      const result = await window.ReleaseStorage.downloadRelease(r, state.media);
      showToast(result.message, result.ok ? 'success' : 'info');
    });

    // Delete Modal controls
    els.closeDeleteModalBtn.addEventListener('click', closeDeleteModal);
    els.cancelDeleteBtn.addEventListener('click', closeDeleteModal);
    els.confirmDeleteBtn.addEventListener('click', confirmDelete);
    els.deleteModal.addEventListener('click', (e) => {
      if (e.target === els.deleteModal) closeDeleteModal();
    });

    // ESC closes open modals
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeMediaModal();
        closeDetailModal();
        closeDeleteModal();
        closeDbModal();
      }
    });

    // Cloud DB, GitHub Releases & Google Drive Settings Modal controls
    els.downloadUrl.addEventListener('input', updateDriveLinkHint);
    els.syncGithubBtn.addEventListener('click', handleSyncGitHubReleases);
    els.syncDriveBtn.addEventListener('click', handleSyncGoogleDrive);

    els.dbSettingsBtn.addEventListener('click', openDbModal);
    els.closeDbModalBtn.addEventListener('click', closeDbModal);
    els.cancelDbModalBtn.addEventListener('click', closeDbModal);
    els.cancelGdModalBtn.addEventListener('click', closeDbModal);
    els.cancelGhModalBtn.addEventListener('click', closeDbModal);
    els.dbModal.addEventListener('click', (e) => {
      if (e.target === els.dbModal) closeDbModal();
    });
    els.cloudTabs.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-cloud-tab]');
      if (!btn) return;
      switchCloudTab(btn.dataset.cloudTab);
    });
    els.githubSettingsForm.addEventListener('submit', handleSaveGitHubSettings);
    els.ghSyncNowBtn.addEventListener('click', handleSyncGitHubReleases);
    els.disconnectGhBtn.addEventListener('click', handleDisconnectGitHub);

    els.gdriveSettingsForm.addEventListener('submit', handleSaveGDriveSettings);
    els.gdSyncNowBtn.addEventListener('click', handleSyncGoogleDrive);
    els.disconnectGdBtn.addEventListener('click', handleDisconnectGDrive);
    els.copyConfigBtnGd.addEventListener('click', handleCopyConfigSnippet);

    els.dbSettingsForm.addEventListener('submit', handleSaveDbSettings);
    els.copyConfigBtn.addEventListener('click', handleCopyConfigSnippet);
    els.disconnectDbBtn.addEventListener('click', handleDisconnectDb);
  }

  function switchCloudTab(tab) {
    els.cloudTabs.querySelectorAll('.cloud-tab-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.cloudTab === tab);
    });
    els.githubSettingsForm.classList.toggle('hidden', tab !== 'github');
    els.gdriveSettingsForm.classList.toggle('hidden', tab !== 'gdrive');
    els.dbSettingsForm.classList.toggle('hidden', tab !== 'supabase');
  }

  function updateDbStatusIndicator() {
    const mode = window.ReleaseStorage.getMode();
    const hasGh = Boolean(window.GitHubReleasesClient && window.GitHubReleasesClient.isUploadReady());
    const hasDrive = !hasGh && Boolean(window.GoogleDriveClient && window.GoogleDriveClient.isConfigured());
    els.dbStatusDot.className = 'db-dot ' + ((hasGh || hasDrive) && mode === 'browser' ? 'supabase' : mode);
    let label = mode === 'supabase' ? 'Supabase' : mode === 'sqlite' ? 'Local SQLite' : 'Browser';
    if (hasGh) label += ' + GitHub';
    else if (hasDrive) label += ' + Drive';
    els.dbStatusText.textContent = label;
  }

  function openDbModal() {
    const mode = window.ReleaseStorage.getMode();
    const sbCfg = window.ReleaseStorage.getSupabaseConfig();
    const ghCfg = window.GitHubReleasesClient ? window.GitHubReleasesClient.getConfig() : null;
    const gdCfg = window.GoogleDriveClient ? window.GoogleDriveClient.getConfig() : null;

    // Populate GitHub Releases tab
    els.ghRepoInput.value = ghCfg ? ghCfg.repo : 'mongkolsingle10-max/DownloadALL';
    els.ghTagInput.value = ghCfg ? ghCfg.tag : 'app-files';
    els.ghTokenInput.value = ghCfg ? ghCfg.token : '';
    els.ghProxyInput.value = ghCfg ? ghCfg.proxyUrl : '';

    if (ghCfg && ghCfg.enabled && (ghCfg.proxyUrl || ghCfg.token)) {
      els.ghModeBanner.className = 'db-mode-banner supabase';
      els.ghModeBanner.textContent = ghCfg.proxyUrl && !ghCfg.token
        ? `Connected via Cloudflare Worker (${ghCfg.repo} • encrypted server token active). Click Upload to publish directly to GitHub Releases!`
        : `GitHub Releases ready (${ghCfg.repo} • tag "${ghCfg.tag}"). Uploads go straight to GitHub Releases CDN!`;
      els.disconnectGhBtn.classList.toggle('hidden', !ghCfg.token);
    } else {
      els.ghModeBanner.className = 'db-mode-banner';
      els.ghModeBanner.textContent = `Repo "${ghCfg ? ghCfg.repo : 'mongkolsingle10-max/DownloadALL'}" is linked for Sync. Add your Worker URL or GitHub Token below to enable uploads.`;
      els.disconnectGhBtn.classList.add('hidden');
    }

    // Populate Supabase tab
    els.sbUrlInput.value = sbCfg ? sbCfg.url : '';
    els.sbKeyInput.value = sbCfg ? sbCfg.anonKey : '';
    els.sbBucketInput.value = sbCfg ? sbCfg.bucket : 'app-releases';

    const lastErr = window.ReleaseStorage.getLastSupabaseError ? window.ReleaseStorage.getLastSupabaseError() : '';
    els.dbModeBanner.className = 'db-mode-banner ' + mode;
    if (mode === 'supabase') {
      els.dbModeBanner.textContent = 'Connected to Supabase Cloud Database. Releases & metadata sync globally for all visitors.';
      els.disconnectDbBtn.classList.toggle('hidden', Boolean(sbCfg && sbCfg.fromFile));
    } else if (lastErr) {
      els.dbModeBanner.textContent = `Supabase not ready yet (${lastErr}). Please run database/supabase_schema.sql in Supabase SQL Editor, then refresh!`;
      els.disconnectDbBtn.classList.add('hidden');
    } else if (mode === 'sqlite') {
      els.dbModeBanner.textContent = 'Using Local SQLite (database/release_app.db). Connect Supabase to share data when hosted online.';
      els.disconnectDbBtn.classList.add('hidden');
    } else {
      els.dbModeBanner.textContent = 'Using Browser Storage (this device only). Connect Supabase so your hosted site shares data globally.';
      els.disconnectDbBtn.classList.add('hidden');
    }

    // Populate Google Drive tab
    els.gdClientIdInput.value = gdCfg ? gdCfg.clientId : '';
    els.gdFolderInput.value = gdCfg ? gdCfg.folderId : '';

    if (gdCfg) {
      const signed = window.GoogleDriveClient.isSignedIn();
      els.gdModeBanner.className = 'db-mode-banner supabase';
      els.gdModeBanner.textContent = signed
        ? 'Connected & signed in to Google Drive. Uploads go directly to your Drive folder with public download links.'
        : 'Google Drive configured! Click "Connect Google Drive" or upload a file to sign in with Google.';
      els.gdSyncNowBtn.classList.remove('hidden');
      els.disconnectGdBtn.classList.toggle('hidden', Boolean(gdCfg.fromFile));
    } else {
      els.gdModeBanner.className = 'db-mode-banner';
      els.gdModeBanner.textContent = 'Google Drive not connected yet. Connect it to upload large 67 MB+ APK / IPA / ZIP files (15 GB free).';
      els.gdSyncNowBtn.classList.add('hidden');
      els.disconnectGdBtn.classList.add('hidden');
    }

    els.dbModal.classList.remove('hidden');
  }

  function closeDbModal() {
    els.dbModal.classList.add('hidden');
  }

  async function handleSaveGitHubSettings(e) {
    e.preventDefault();
    const repo = els.ghRepoInput.value.trim();
    const tag = els.ghTagInput.value.trim() || 'app-files';
    const token = els.ghTokenInput.value.trim();
    const proxyUrl = els.ghProxyInput.value.trim();

    if (!repo) {
      showToast('Please enter your GitHub repository (owner/repo).', 'error');
      return;
    }

    els.saveGhSettingsBtn.disabled = true;
    els.saveGhSettingsBtn.textContent = 'Testing...';
    try {
      const info = await window.GitHubReleasesClient.testConnection({ repo, tag, token, proxyUrl });
      window.GitHubReleasesClient.saveConfig({ repo: info.fullName, tag, token, proxyUrl, enabled: Boolean(token || proxyUrl) });
      updateDbStatusIndicator();
      if (!info.canPush) {
        showToast(`Connected to ${info.fullName}, but write token is missing or lacks permission.`, 'error');
      } else {
        showToast(`Connected to GitHub Releases (${info.fullName})! Ready to upload directly.`, 'success');
      }
      openDbModal();
    } catch (err) {
      console.error(err);
      showToast(err && err.message ? err.message : 'GitHub connection test failed.', 'error');
    } finally {
      els.saveGhSettingsBtn.disabled = false;
      els.saveGhSettingsBtn.textContent = 'Save & Test GitHub';
    }
  }

  function handleDisconnectGitHub() {
    if (window.GitHubReleasesClient) {
      window.GitHubReleasesClient.clearTokenAndDisable();
    }
    updateDbStatusIndicator();
    openDbModal();
    showToast('Cleared GitHub token from this browser.', 'info');
  }

  async function handleSaveGDriveSettings(e) {
    e.preventDefault();
    const clientId = els.gdClientIdInput.value.trim();
    const folderId = els.gdFolderInput.value.trim();

    if (!clientId) {
      showToast('Please enter your Google OAuth Client ID.', 'error');
      return;
    }

    els.saveGdSettingsBtn.disabled = true;
    els.saveGdSettingsBtn.textContent = 'Connecting...';
    try {
      window.GoogleDriveClient.saveConfig({ clientId, folderId });
      await window.GoogleDriveClient.signInForceConsent();
      const resolvedId = await window.GoogleDriveClient.ensureFolderId();
      if (!folderId && resolvedId) {
        els.gdFolderInput.value = resolvedId;
        window.GoogleDriveClient.saveConfig({ clientId, folderId: resolvedId });
      }
      const syncRes = await window.ReleaseStorage.syncGoogleDriveMedia();
      state.media = syncRes.media;
      updateDbStatusIndicator();
      showToast(`Google Drive connected! Synced ${syncRes.syncedCount} file(s).`, 'success');
      openDbModal();
    } catch (err) {
      console.error(err);
      showToast(err && err.message ? err.message : 'Google Drive connection failed.', 'error');
    } finally {
      els.saveGdSettingsBtn.disabled = false;
      els.saveGdSettingsBtn.textContent = 'Connect Google Drive';
    }
  }

  function handleDisconnectGDrive() {
    if (window.GoogleDriveClient) {
      window.GoogleDriveClient.clearConfig();
    }
    updateDbStatusIndicator();
    openDbModal();
    showToast('Disconnected Google Drive.', 'info');
  }

  async function handleSaveDbSettings(e) {
    e.preventDefault();
    const url = els.sbUrlInput.value.trim();
    const anonKey = els.sbKeyInput.value.trim();
    const bucket = els.sbBucketInput.value.trim() || 'app-releases';

    if (!url || !anonKey) {
      showToast('Please enter both Supabase Project URL and Anon Public Key.', 'error');
      return;
    }

    els.saveDbSettingsBtn.disabled = true;
    els.saveDbSettingsBtn.textContent = 'Connecting...';
    try {
      await window.ReleaseStorage.saveSupabaseConfig({ url, anonKey, bucket });
      state.releases = await window.ReleaseStorage.getReleases();
      state.media = await window.ReleaseStorage.getMedia();
      state.page = 1;
      updateDbStatusIndicator();
      renderTable();
      closeDbModal();
      showToast('Connected to Supabase Cloud Database!', 'success');
    } catch (err) {
      console.error(err);
      showToast(err && err.message ? err.message : 'Could not connect to Supabase.', 'error');
    } finally {
      els.saveDbSettingsBtn.disabled = false;
      els.saveDbSettingsBtn.textContent = 'Test & Connect';
    }
  }

  async function handleCopyConfigSnippet() {
    const url = els.sbUrlInput.value.trim();
    const anonKey = els.sbKeyInput.value.trim();
    const bucket = els.sbBucketInput.value.trim() || 'app-releases';
    const ghRepo = els.ghRepoInput.value.trim() || 'mongkolsingle10-max/DownloadALL';
    const ghTag = els.ghTagInput.value.trim() || 'app-files';
    const ghProxy = els.ghProxyInput.value.trim();
    const gdClientId = els.gdClientIdInput.value.trim();
    const gdFolderId = window.GoogleDriveClient
      ? window.GoogleDriveClient.extractFolderId(els.gdFolderInput.value.trim())
      : els.gdFolderInput.value.trim();
    const snippet =
      `window.APP_CONFIG = {\n` +
      `  SUPABASE_URL: '${url}',\n` +
      `  SUPABASE_ANON_KEY: '${anonKey}',\n` +
      `  SUPABASE_BUCKET: '${bucket}',\n` +
      `  GITHUB_REPO: '${ghRepo}',\n` +
      `  GITHUB_RELEASE_TAG: '${ghTag}',\n` +
      `  GITHUB_UPLOAD_PROXY_URL: '${ghProxy}',\n` +
      `  GOOGLE_CLIENT_ID: '${gdClientId}',\n` +
      `  GOOGLE_DRIVE_FOLDER_ID: '${gdFolderId}'\n` +
      `};\n`;
    try {
      await navigator.clipboard.writeText(snippet);
      showToast('Copied js/config.js snippet to clipboard!', 'success');
    } catch (_) {
      showToast('Copy failed — please paste keys directly into js/config.js.', 'info');
    }
  }

  async function handleDisconnectDb() {
    await window.ReleaseStorage.clearSupabaseConfig();
    state.releases = await window.ReleaseStorage.getReleases();
    state.media = await window.ReleaseStorage.getMedia();
    state.page = 1;
    updateDbStatusIndicator();
    renderTable();
    closeDbModal();
    showToast('Disconnected Supabase. Switched to local storage.', 'info');
  }

  async function bootstrap() {
    await window.ReleaseStorage.init();
    updateDbStatusIndicator();
    state.releases = await window.ReleaseStorage.getReleases();
    state.media = await window.ReleaseStorage.getMedia();
    bindEvents();
    renderTable();
  }

  bootstrap();
})();
