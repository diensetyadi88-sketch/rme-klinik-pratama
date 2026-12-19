// ============================================
// RME KLINIK PRATAMA
// Versi: Modul Rekam Medis
// ============================================

// KONFIGURASI SUPABASE
const SUPABASE_URL = 'https://jatyhmssmwtegqcglbrk.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_RuxkiQJwhamKD26smjaEMA_zvuaW3yz';
const CLINIC_ID = 'a85e92b5-5b30-4df8-921a-b58162c94fc3';

const client = supabase.createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY,
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storage: window.localStorage
    }
  }
);

const app = document.querySelector('#app');
const statusEl = document.querySelector('#status');
const logoutBtn = document.querySelector('#logout');

let currentUser = null;
let currentMembership = null;
let patientCache = [];
let activePatientId = null;
let editingEncounterId = null;
let auditCache = [];

// ============================================
// FUNGSI DASAR
// ============================================

const esc = value =>
  String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[char]));

function showMessage(elementId, message) {
  const el = document.getElementById(elementId);
  if (el) el.textContent = message;
}

function localDate() {
  const now = new Date();
  const offset = now.getTimezoneOffset();
  return new Date(now.getTime() - offset * 60000)
    .toISOString()
    .slice(0, 10);
}

function numberOrNull(value) {
  if (value === '' || value == null) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function setStatus(message) {
  if (statusEl) statusEl.textContent = message;
}

// ============================================
// LOGIN
// ============================================

function loginView() {
  if (!app) return;

  app.innerHTML = `
    <section class="panel">
      <h1>Masuk Admin Klinik</h1>
      <p>Gunakan email dan password akun Supabase.</p>

      <form id="loginForm" method="post">
        <label>
          Email
          <input name="email" type="email"
            autocomplete="username" required>
        </label>

        <label>
          Password
          <input name="password" type="password"
            autocomplete="current-password" required>
        </label>

        <button type="submit">Masuk</button>
      </form>

      <p id="loginMessage" role="status"></p>
    </section>
  `;

  document.querySelector('#loginForm').onsubmit =
    async event => {
      event.preventDefault();

      const formElement = event.currentTarget;
      const credentials = Object.fromEntries(
        new FormData(formElement)
      );

      const button = formElement.querySelector('button');
      button.disabled = true;
      showMessage('loginMessage', 'Memeriksa akun...');

      try {
        const { error } = await client.auth.signInWithPassword({
          email: credentials.email,
          password: credentials.password
        });

        if (error) throw error;

        await dashboard();
      } catch (error) {
        showMessage('loginMessage', error.message || 'Login gagal.');
      } finally {
        button.disabled = false;
        formElement.reset();
      }
    };
}

// ============================================
// DASHBOARD UTAMA
// ============================================

async function dashboard() {
  try {
    const {
      data: { user },
      error: userError
    } = await client.auth.getUser();

    if (userError || !user) {
      currentUser = null;
      currentMembership = null;
      loginView();
      return;
    }

    currentUser = user;

    if (logoutBtn) logoutBtn.hidden = false;
    setStatus('Login aktif · memeriksa akses klinik');

    const { data: membership, error } = await client
      .from('clinic_members')
      .select('user_id,clinic_id,role,full_name,active')
      .eq('clinic_id', CLINIC_ID)
      .eq('user_id', user.id)
      .maybeSingle();

    if (error || !membership || !membership.active) {
      currentMembership = null;

      app.innerHTML = `
        <section class="panel">
          <h1>Akses Klinik Belum Tersedia</h1>
          <p>Akun berhasil login, tetapi keanggotaan klinik belum ditemukan atau tidak aktif.</p>
          <p><strong>User ID:</strong> ${esc(user.id)}</p>
          <p><strong>Clinic ID:</strong> ${esc(CLINIC_ID)}</p>
          <p><strong>Hasil:</strong> ${membership ? 'Keanggotaan ditemukan tetapi tidak aktif.' : 'Keanggotaan tidak ditemukan.'}</p>
          <p><strong>Pesan Supabase:</strong> ${esc(error?.message || 'Tidak ada error Supabase.')}</p>
        </section>
      `;
      setStatus('Akses klinik belum tersedia');
      return;
    }
       // Simpan data keanggotaan pengguna
    currentMembership = membership;

    setStatus(
      `Login: ${membership.full_name || user.email} | Peran: ${membership.role}`
    );

    renderMainLayout();
    await loadPatients();

  } catch (error) {
    console.error('Dashboard error:', error);

    app.innerHTML = `
      <section class="panel">
        <h2>Terjadi Kesalahan</h2>
        <p>${esc(error.message)}</p>
        <button onclick="dashboard()">Coba Lagi</button>
      </section>
    `;
  }
}

// ============================================
// LAYOUT UTAMA
// ============================================

function renderMainLayout() {
  if (!app) return;

  const role = currentMembership?.role || 'user';

  app.innerHTML = `
    <div class="app-layout">

      <header class="app-header">
        <div>
          <h1>RME Klinik Pratama</h1>
          <p>
            ${esc(currentMembership?.full_name || currentUser?.email || '')}
            · ${esc(role)}
          </p>
        </div>

        <button id="logoutButton" type="button">
          Keluar
        </button>
      </header>

      <nav class="main-nav">
        <button data-page="patients" type="button">
          Data Pasien
        </button>

        <button data-page="encounters" type="button">
          Rekam Medis
        </button>

        ${
          ['admin', 'owner'].includes(role)
            ? `
              <button data-page="users" type="button">
                Manajemen Pengguna
              </button>

              <button data-page="audit" type="button">
                Audit Aktivitas
              </button>
            `
            : ''
        }
      </nav>

      <main id="pageContent">
        <section class="panel">
          <h2>Selamat Datang</h2>
          <p>Silakan pilih menu untuk memulai.</p>
        </section>
      </main>

    </div>
  `;

  document.querySelector('#logoutButton').onclick = logout;

  document.querySelectorAll('[data-page]').forEach(button => {
    button.addEventListener('click', () => {
      openPage(button.dataset.page);
    });
  });
}

// ============================================
// NAVIGASI HALAMAN
// ============================================

async function openPage(page) {
  const role = currentMembership?.role || 'user';

  if (page === 'patients') {
    await loadPatients();
    return;
  }

  if (page === 'encounters') {
    renderEncountersPage();
    return;
  }

  if (page === 'users') {
    if (!['admin', 'owner'].includes(role)) {
      alert('Anda tidak memiliki akses.');
      return;
    }

    await loadUsers();
    return;
  }

  if (page === 'audit') {
    if (!['admin', 'owner'].includes(role)) {
      alert('Anda tidak memiliki akses.');
      return;
    }

    await loadAudit();
    return;
  }
}

// ============================================
// LOGOUT
// ============================================

async function logout() {
  const { error } = await client.auth.signOut();

  if (error) {
    alert('Gagal keluar: ' + error.message);
    return;
  }

  currentUser = null;
  currentMembership = null;
  patientCache = [];
  activePatientId = null;

  if (logoutBtn) logoutBtn.hidden = true;

  setStatus('Belum login');
  loginView();
}
// ============================================
// MANAJEMEN DATA PASIEN
// ============================================

async function loadPatients() {
  const page = document.querySelector('#pageContent');
  if (!page) return;

  page.innerHTML = `
    <section class="panel">
      <h2>Data Pasien</h2>
      <p>Memuat data pasien...</p>
    </section>
  `;

  try {
    const { data, error } = await client
      .from('patients')
      .select('*')
      .eq('clinic_id', CLINIC_ID)
      .order('created_at', { ascending: false });

    if (error) throw error;

    patientCache = data || [];
    renderPatients();

  } catch (error) {
    console.error('Load patients error:', error);

    page.innerHTML = `
      <section class="panel">
        <h2>Data Pasien</h2>
        <p>Gagal memuat data pasien.</p>
        <p>${esc(error.message)}</p>
        <button onclick="loadPatients()">Coba Lagi</button>
      </section>
    `;
  }
}      
</section>

// ============================================
// TAMPILKAN DAFTAR PASIEN
// ============================================

function renderPatients() {
  const page = document.querySelector('#pageContent');
  if (!page) return;

  page.innerHTML = `
    <section class="panel">
      <div class="section-header">
        <h2>Data Pasien</h2>
        <button id="addPatientButton" type="button">
          + Tambah Pasien
        </button>
      </div>

      <input
        id="patientSearch"
        type="search"
        placeholder="Cari nama atau NIK pasien..."
      >

      <div class="table-wrapper">
        <table>
          <thead>
            <tr>
              <th>No.</th>
              <th>Nama Pasien</th>
              <th>NIK</th>
              <th>Jenis Kelamin</th>
              <th>Tanggal Lahir</th>
              <th>Aksi</th>
            </tr>
          </thead>

          <tbody id="patientList"></tbody>
        </table>
      </div>
    </section>
  `;

  document.querySelector('#addPatientButton').onclick =
    () => renderPatientForm();

  document.querySelector('#patientSearch').oninput =
    event => renderPatientRows(event.target.value);

  renderPatientRows();
}

// ============================================
// TAMPILKAN BARIS PASIEN
// ============================================

function renderPatientRows(keyword = '') {
  const list = document.querySelector('#patientList');
  if (!list) return;

  const search = keyword.trim().toLowerCase();

  const filtered = patientCache.filter(patient => {
    return (
      String(patient.name || '').toLowerCase().includes(search) ||
      String(patient.nik || '').toLowerCase().includes(search)
    );
  });

  if (!filtered.length) {
    list.innerHTML = `
      <tr>
        <td colspan="6">Data pasien tidak ditemukan.</td>
      </tr>
    `;
    return;
  }

  list.innerHTML = filtered.map((patient, index) => `
    <tr>
      <td>${index + 1}</td>
      <td>${esc(patient.name)}</td>
      <td>${esc(patient.nik || '-')}</td>
      <td>${esc(patient.gender || '-')}</td>
      <td>${esc(patient.birth_date || '-')}</td>
      <td>
        <button
          type="button"
          data-edit-patient="${esc(patient.id)}">
          Edit
        </button>

        <button
          type="button"
          data-open-patient="${esc(patient.id)}">
          Detail
        </button>
      </td>
    </tr>
  `).join('');

  list.querySelectorAll('[data-edit-patient]').forEach(button => {
    button.onclick = () => {
      renderPatientForm(button.dataset.editPatient);
    };
  });

  list.querySelectorAll('[data-open-patient]').forEach(button => {
    button.onclick = () => {
      showPatientDetail(button.dataset.openPatient);
    };
  });
}

// ============================================
// FORM TAMBAH / EDIT PASIEN
// ============================================

function renderPatientForm(patientId = null) {
  const page = document.querySelector('#pageContent');
  if (!page) return;

  const patient = patientId
    ? patientCache.find(item => item.id === patientId)
    : null;

  if (patientId && !patient) {
    alert('Data pasien tidak ditemukan.');
    return;
  }

  page.innerHTML = `
    <section class="panel">
      <h2>${patient ? 'Edit Pasien' : 'Tambah Pasien'}</h2>

      <form id="patientForm">
        <label>
          Nama Lengkap
          <input
            name="name"
            type="text"
            value="${esc(patient?.name || '')}"
            required
          >
        </label>

        <label>
          NIK
          <input
            name="nik"
            type="text"
            maxlength="16"
            value="${esc(patient?.nik || '')}"
          >
        </label>

        <label>
          Jenis Kelamin
          <select name="gender">
            <option value="">Pilih</option>
            <option value="L" ${patient?.gender === 'L' ? 'selected' : ''}>
              Laki-laki
            </option>
            <option value="P" ${patient?.gender === 'P' ? 'selected' : ''}>
              Perempuan
            </option>
          </select>
        </label>

        <label>
          Tanggal Lahir
          <input
            name="birth_date"
            type="date"
            value="${esc(patient?.birth_date || '')}"
          >
        </label>

        <label>
          Nomor Telepon
          <input
            name="phone"
            type="tel"
            value="${esc(patient?.phone || '')}"
          >
        </label>

        <label>
          Alamat
          <textarea name="address">${esc(patient?.address || '')}</textarea>
        </label>

        <button type="submit">
          Simpan
        </button>

        <button id="cancelPatientForm" type="button">
          Batal
        </button>

        <p id="patientFormMessage" role="status"></p>
      </form>
    </section>
  `;

  document.querySelector('#cancelPatientForm').onclick =
    () => renderPatients();

  document.querySelector('#patientForm').onsubmit =
    async event => {
      event.preventDefault();

      const form = event.currentTarget;
      const button = form.querySelector('button[type="submit"]');
      const values = Object.fromEntries(new FormData(form));

      button.disabled = true;
      showMessage('patientFormMessage', 'Menyimpan data...');

      const payload = {
        clinic_id: CLINIC_ID,
        name: values.name.trim(),
        nik: values.nik.trim() || null,
        gender: values.gender || null,
        birth_date: values.birth_date || null,
        phone: values.phone.trim() || null,
        address: values.address.trim() || null
      };

      try {
        let result;

        if (patient) {
          result = await client
            .from('patients')
            .update(payload)
            .eq('id', patient.id)
            .eq('clinic_id', CLINIC_ID);
        } else {
          result = await client
            .from('patients')
            .insert(payload);
        }

        if (result.error) throw result.error;

        alert('Data pasien berhasil disimpan.');
        await loadPatients();

      } catch (error) {
        console.error('Save patient error:', error);
        showMessage(
          'patientFormMessage',
          'Gagal menyimpan: ' + error.message
        );
      } finally {
        button.disabled = false;
      }
    };
}

// ============================================
// DETAIL PASIEN
// ============================================

function showPatientDetail(patientId) {
  const patient = patientCache.find(item => item.id === patientId);

  if (!patient) {
    alert('Data pasien tidak ditemukan.');
    return;
  }

  activePatientId = patient.id;

  const page = document.querySelector('#pageContent');
  if (!page) return;

  page.innerHTML = `
    <section class="panel">
      <h2>Detail Pasien</h2>

      <p><strong>Nama:</strong> ${esc(patient.name)}</p>
      <p><strong>NIK:</strong> ${esc(patient.nik || '-')}</p>
      <p><strong>Jenis Kelamin:</strong> ${esc(patient.gender || '-')}</p>
      <p><strong>Tanggal Lahir:</strong> ${esc(patient.birth_date || '-')}</p>
      <p><strong>Telepon:</strong> ${esc(patient.phone || '-')}</p>
      <p><strong>Alamat:</strong> ${esc(patient.address || '-')}</p>

      <button id="editPatientDetail" type="button">
        Edit Pasien
      </button>

      <button id="patientEncounters" type="button">
        Lihat Rekam Medis
      </button>

      <button id="backPatientList" type="button">
        Kembali
      </button>
    </section>
  `;

  document.querySelector('#editPatientDetail').onclick =
    () => renderPatientForm(patient.id);

  document.querySelector('#patientEncounters').onclick =
    () => renderEncountersPage(patient.id);

  document.querySelector('#backPatientList').onclick =
    () => renderPatients();
}

// ============================================
// MODUL REKAM MEDIS
// ============================================

async function renderEncountersPage(patientId = null) {
  const page = document.querySelector('#pageContent');
  if (!page) return;

  if (patientId) activePatientId = patientId;

  page.innerHTML = `
    <section class="panel">
      <div class="section-header">
        <h2>Rekam Medis Pasien</h2>
        <button id="addEncounterButton" type="button">
          + Rekam Medis Baru
        </button>
      </div>

      <div id="encounterList">Memuat rekam medis...</div>
    </section>
  `;

  document.querySelector('#addEncounterButton').onclick =
    () => renderEncounterForm();

  await loadEncounters();
}

// ============================================
// MEMUAT REKAM MEDIS
// ============================================

async function loadEncounters() {
  const list = document.querySelector('#encounterList');
  if (!list) return;

  try {
    let query = client
      .from('encounters')
      .select('*')
      .eq('clinic_id', CLINIC_ID)
      .order('created_at', { ascending: false });

    if (activePatientId) {
      query = query.eq('patient_id', activePatientId);
    }

    const { data, error } = await query;

    if (error) throw error;

    if (!data || !data.length) {
      list.innerHTML = '<p>Belum ada rekam medis.</p>';
      return;
    }

    list.innerHTML = `
      <div class="table-wrapper">
        <table>
          <thead>
            <tr>
              <th>Tanggal</th>
              <th>Keluhan</th>
              <th>Diagnosis</th>
              <th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            ${data.map(item => `
              <tr>
                <td>${esc(item.visit_date || '-')}</td>
                <td>${esc(item.chief_complaint || '-')}</td>
                <td>${esc(item.diagnosis || '-')}</td>
                <td>
                  <button
                    type="button"
                    data-detail-encounter="${esc(item.id)}">
                    Detail
                  </button>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;

    list.querySelectorAll('[data-detail-encounter]').forEach(button => {
      button.onclick = () => {
        showEncounterDetail(button.dataset.detailEncounter, data);
      };
    });

  } catch (error) {
    console.error('Load encounters error:', error);
    list.innerHTML = `<p>Gagal memuat rekam medis: ${esc(error.message)}</p>`;
  }
}

// ============================================
// FORM REKAM MEDIS
// ============================================

function renderEncounterForm() {
  const page = document.querySelector('#pageContent');
  if (!page) return;

  if (!activePatientId) {
    alert('Pilih pasien terlebih dahulu.');
    return;
  }

  page.innerHTML = `
    <section class="panel">
      <h2>Rekam Medis Baru</h2>

      <form id="encounterForm">
        <label>
          Tanggal Kunjungan
          <input
            type="date"
            name="visit_date"
            value="${localDate()}"
            required
          >
        </label>

        <label>
          Keluhan Utama
          <textarea name="chief_complaint" required></textarea>
        </label>

        <label>
          Riwayat Penyakit
          <textarea name="history"></textarea>
        </label>

        <label>
          Pemeriksaan Fisik
          <textarea name="physical_exam"></textarea>
        </label>

        <label>
          Tekanan Darah
          <input name="blood_pressure" type="text">
        </label>

        <label>
          Suhu Tubuh (°C)
          <input name="temperature" type="number" step="0.1">
        </label>

        <label>
          Diagnosis
          <textarea name="diagnosis" required></textarea>
        </label>

        <label>
          Tindakan
          <textarea name="treatment"></textarea>
        </label>

        <label>
          Resep / Obat
          <textarea name="prescription"></textarea>
        </label>

        <label>
          Catatan
          <textarea name="notes"></textarea>
        </label>

        <button type="submit">Simpan Rekam Medis</button>
        <button id="cancelEncounter" type="button">Batal</button>

        <p id="encounterMessage"></p>
      </form>
    </section>
  `;

  document.querySelector('#cancelEncounter').onclick =
    () => renderEncountersPage();

  document.querySelector('#encounterForm').onsubmit =
    async event => {
      event.preventDefault();

      const form = event.currentTarget;
      const button = form.querySelector('button[type="submit"]');
      const values = Object.fromEntries(new FormData(form));

      button.disabled = true;
      showMessage('encounterMessage', 'Menyimpan rekam medis...');

      const payload = {
        clinic_id: CLINIC_ID,
        patient_id: activePatientId,
        visit_date: values.visit_date,
        chief_complaint: values.chief_complaint.trim(),
        history: values.history.trim() || null,
        physical_exam: values.physical_exam.trim() || null,
        blood_pressure: values.blood_pressure.trim() || null,
        temperature: numberOrNull(values.temperature),
        diagnosis: values.diagnosis.trim(),
        treatment: values.treatment.trim() || null,
        prescription: values.prescription.trim() || null,
        notes: values.notes.trim() || null,
        created_by: currentUser.id
      };

      try {
        const { error } = await client
          .from('encounters')
          .insert(payload);

        if (error) throw error;

        alert('Rekam medis berhasil disimpan.');
        await renderEncountersPage(activePatientId);

      } catch (error) {
        console.error('Save encounter error:', error);
        showMessage(
          'encounterMessage',
          'Gagal menyimpan: ' + error.message
        );
      } finally {
        button.disabled = false;
      }
    };
}

// ============================================
// DETAIL REKAM MEDIS
// ============================================

function showEncounterDetail(encounterId, records) {
  const record = records.find(item => item.id === encounterId);
  if (!record) return;

  const page = document.querySelector('#pageContent');
  if (!page) return;

  page.innerHTML = `
    <section class="panel">
      <h2>Detail Rekam Medis</h2>

      <p><strong>Tanggal:</strong> ${esc(record.visit_date || '-')}</p>
      <p><strong>Keluhan:</strong> ${esc(record.chief_complaint || '-')}</p>
      <p><strong>Riwayat:</strong> ${esc(record.history || '-')}</p>
      <p><strong>Pemeriksaan:</strong> ${esc(record.physical_exam || '-')}</p>
      <p><strong>Tekanan Darah:</strong> ${esc(record.blood_pressure || '-')}</p>
      <p><strong>Suhu:</strong> ${esc(record.temperature ?? '-')}</p>
      <p><strong>Diagnosis:</strong> ${esc(record.diagnosis || '-')}</p>
      <p><strong>Tindakan:</strong> ${esc(record.treatment || '-')}</p>
      <p><strong>Resep:</strong> ${esc(record.prescription || '-')}</p>
      <p><strong>Catatan:</strong> ${esc(record.notes || '-')}</p>

      <button id="backEncounterList" type="button">
        Kembali
      </button>
    </section>
  `;

  document.querySelector('#backEncounterList').onclick =
    () => renderEncountersPage(activePatientId);
}

// ============================================
// AUDIT AKTIVITAS
// ============================================

async function loadAudit() {
  const page = document.querySelector('#pageContent');
  if (!page) return;

  page.innerHTML = `
    <section class="panel">
      <div class="section-header">
        <h2>Audit Aktivitas</h2>
        <button id="refreshAudit" type="button">
          Muat Ulang
        </button>
      </div>

      <div id="auditList">Memuat data audit...</div>
    </section>
  `;

  document.querySelector('#refreshAudit').onclick = loadAudit;

  const list = document.querySelector('#auditList');

  try {
    const { data, error } = await client
      .from('encounter_audit_logs')
      .select('*')
      .eq('clinic_id', CLINIC_ID)
      .order('changed_at', { ascending: false })
      .limit(100);

    if (error) throw error;

    auditCache = data || [];

    if (!auditCache.length) {
      list.innerHTML = '<p>Belum ada aktivitas audit.</p>';
      return;
    }

    const userIds = [
      ...new Set(
        auditCache
          .map(log => log.changed_by)
          .filter(Boolean)
      )
    ];

    let userMap = {};

    if (userIds.length) {
      const { data: users, error: usersError } = await client
        .from('clinic_members')
        .select('user_id,full_name')
        .eq('clinic_id', CLINIC_ID)
        .in('user_id', userIds);

      if (!usersError && users) {
        users.forEach(user => {
          userMap[user.user_id] = user.full_name || user.user_id;
        });
      }
    }

    list.innerHTML = `
      <div class="table-wrapper">
        <table>
          <thead>
            <tr>
              <th>Waktu</th>
              <th>Pengguna</th>
              <th>Aksi</th>
              <th>Detail</th>
            </tr>
          </thead>
          <tbody>
            ${auditCache.map((log, index) => `
              <tr>
                <td>${esc(log.changed_at || '-')}</td>
                <td>${esc(userMap[log.changed_by] || log.changed_by || '-')}</td>
                <td>${esc(log.action || log.operation || '-')}</td>
                <td>
                  <button
                    type="button"
                    data-audit-detail="${index}">
                    Lihat
                  </button>
                </td>
              </tr>
              <tr id="auditDetail${index}" hidden>
                <td colspan="4">
                  <strong>Data sebelum:</strong>
                  <pre>${esc(JSON.stringify(log.old_data || {}, null, 2))}</pre>
                  <strong>Data sesudah:</strong>
                  <pre>${esc(JSON.stringify(log.new_data || {}, null, 2))}</pre>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;

    list.querySelectorAll('[data-audit-detail]').forEach(button => {
      button.onclick = () => {
        const detail = document.getElementById(
          `auditDetail${button.dataset.auditDetail}`
        );

        if (detail) detail.hidden = !detail.hidden;
      };
    });

  } catch (error) {
    console.error('Load audit error:', error);
    list.innerHTML = `
      <p>Gagal memuat audit: ${esc(error.message)}</p>
    `;
  }
}

// ============================================
// MANAJEMEN PENGGUNA
// ============================================

async function loadUsers() {
  const page = document.querySelector('#pageContent');
  if (!page) return;

  page.innerHTML = `
    <section class="panel">
      <div class="section-header">
        <h2>Manajemen Pengguna</h2>
        <button id="refreshUsers" type="button">
          Muat Ulang
        </button>
      </div>

      <p>Daftar pengguna yang terdaftar sebagai anggota klinik.</p>
      <div id="userList">Memuat pengguna...</div>
    </section>
  `;

  document.querySelector('#refreshUsers').onclick = loadUsers;

  const list = document.querySelector('#userList');

  try {
    const { data, error } = await client
      .from('clinic_members')
      .select('user_id,full_name,role,active')
      .eq('clinic_id', CLINIC_ID)
      .order('full_name', { ascending: true });

    if (error) throw error;

    if (!data || !data.length) {
      list.innerHTML = '<p>Belum ada pengguna.</p>';
      return;
    }

    list.innerHTML = `
      <div class="table-wrapper">
        <table>
          <thead>
            <tr>
              <th>Nama Pengguna</th>
              <th>User ID</th>
              <th>Peran</th>
              <th>Status</th>
              <th>Aksi</th>
            </tr>
          </thead>

          <tbody>
            ${data.map(user => `
              <tr>
                <td>${esc(user.full_name || '-')}</td>
                <td>${esc(user.user_id)}</td>
                <td>${esc(user.role)}</td>
                <td>${user.active ? 'Aktif' : 'Tidak Aktif'}</td>
                <td>
                  <button
                    type="button"
                    data-edit-user="${esc(user.user_id)}">
                    Ubah
                  </button>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;

    list.querySelectorAll('[data-edit-user]').forEach(button => {
      button.onclick = () => {
        const user = data.find(
          item => item.user_id === button.dataset.editUser
        );

        if (user) renderUserForm(user);
      };
    });

  } catch (error) {
    console.error('Load users error:', error);
    list.innerHTML = `
      <p>Gagal memuat pengguna: ${esc(error.message)}</p>
    `;
  }
}

// ============================================
// FORM UBAH PENGGUNA
// ============================================

function renderUserForm(user) {
  const page = document.querySelector('#pageContent');
  if (!page) return;

  page.innerHTML = `
    <section class="panel">
      <h2>Ubah Pengguna Klinik</h2>

      <p><strong>Nama:</strong> ${esc(user.full_name || '-')}</p>
      <p><strong>User ID:</strong> ${esc(user.user_id)}</p>

      <form id="userForm">
        <label>
          Peran Pengguna
          <select name="role" required>
            <option value="admin" ${user.role === 'admin' ? 'selected' : ''}>
              Admin
            </option>
            <option value="doctor" ${user.role === 'doctor' ? 'selected' : ''}>
              Dokter
            </option>
            <option value="nurse" ${user.role === 'nurse' ? 'selected' : ''}>
              Perawat
            </option>
            <option value="staff" ${user.role === 'staff' ? 'selected' : ''}>
              Staf
            </option>
            <option value="owner" ${user.role === 'owner' ? 'selected' : ''}>
              Owner
            </option>
          </select>
        </label>

        <label>
          Status Pengguna
          <select name="active">
            <option value="true" ${user.active ? 'selected' : ''}>
              Aktif
            </option>
            <option value="false" ${!user.active ? 'selected' : ''}>
              Tidak Aktif
            </option>
          </select>
        </label>

        <button type="submit">Simpan Perubahan</button>
        <button id="cancelUserForm" type="button">Batal</button>

        <p id="userFormMessage"></p>
      </form>
    </section>
  `;

  document.querySelector('#cancelUserForm').onclick = loadUsers;

  document.querySelector('#userForm').onsubmit =
    async event => {
      event.preventDefault();

      const form = event.currentTarget;
      const button = form.querySelector('button[type="submit"]');
      const values = Object.fromEntries(new FormData(form));

      button.disabled = true;
      showMessage('userFormMessage', 'Menyimpan perubahan...');

      try {
        const { data, error } = await client.rpc(
          'manage_clinic_member',
          {
            p_clinic: CLINIC_ID,
            p_user: user.user_id,
            p_role: values.role,
            p_active: values.active === 'true'
          }
        );

        if (error) throw error;

        alert('Data pengguna berhasil diperbarui.');
        await loadUsers();

      } catch (error) {
        console.error('Update user error:', error);

        showMessage(
          'userFormMessage',
          'Gagal memperbarui pengguna: ' + error.message
        );
      } finally {
        button.disabled = false;
      }
    };
}

// ============================================
// INISIALISASI APLIKASI
// ============================================

async function initApp() {
  setStatus('Memeriksa sesi login...');

  try {
    const {
      data: { session },
      error
    } = await client.auth.getSession();

    if (error) throw error;

    if (session) {
      await dashboard();
    } else {
      if (logoutBtn) logoutBtn.hidden = true;

      setStatus('Belum login');
      loginView();
    }

  } catch (error) {
    console.error('Init app error:', error);

    setStatus('Gagal memeriksa sesi');

    if (app) {
      app.innerHTML = `
        <section class="panel">
          <h2>Gagal Memulai Aplikasi</h2>
          <p>${esc(error.message)}</p>
          <button onclick="initApp()">Coba Lagi</button>
        </section>
      `;
    }
  }
}

// ============================================
// PEMANTAUAN PERUBAHAN SESI
// ============================================

client.auth.onAuthStateChange((event, session) => {
  if (event === 'SIGNED_OUT') {
    currentUser = null;
    currentMembership = null;

    if (logoutBtn) logoutBtn.hidden = true;

    setStatus('Belum login');
    loginView();
  }
});

// ============================================
// HELPER: PEMBUAT NOMOR REKAM MEDIS (MRN)
// ============================================

function generateMRN() {
  const date = new Date();
  const year = date.getFullYear().toString().slice(-2);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  const random = Math.floor(1000 + Math.random() * 9000);

  return `RM${year}${month}${day}${random}`;
}

// ============================================
// JALANKAN APLIKASI
// ============================================

initApp();
