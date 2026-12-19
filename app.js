
// ============================================
// RME KLINIK PRATAMA
// Versi: Modul Rekam Medis
// ============================================

// Konfigurasi Supabase
const SUPABASE_URL = 'https://jatyhmssmwtegqcglbrk.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_RuxkiQJwhamKD26smjaEMA_zvuaW3yz';
const CLINIC_ID = 'a85e92b5-5b30-4df8-921a-b58162c94fc3';

const { createClient } = supabase;

const client = supabase.createClient(
  SUPABASE_URL,
  SUPABASE_ANON_KEY,
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storage: window.localStorage
    }
  }
);
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true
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
  app.innerHTML = `
    <section class="panel">
      <h1>Masuk Admin Klinik</h1>
      <p>Gunakan email dan password akun Supabase.</p>

      <form id="loginForm">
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

      const form = Object.fromEntries(
        new FormData(event.target)
      );

      const button = event.target.querySelector('button');
      button.disabled = true;

      const { error } = await client.auth.signInWithPassword(form);

      button.disabled = false;

      if (error) {
        showMessage('loginMessage', error.message);
        return;
      }

      await dashboard();
    };
}

// ============================================
// DASHBOARD UTAMA
// ============================================

async function dashboard() {
  const { data: { user }, error: userError } =
    await client.auth.getUser();

  if (userError || !user) {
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
  
  console.log('USER LOGIN:', user.id);
  console.log('CLINIC ID:', CLINIC_ID);
  console.log('MEMBERSHIP:', membership);
  console.log('MEMBERSHIP ERROR:', error);
  
 
if (error || !membership || !membership.active) {
  app.innerHTML = `
    <section class="panel">
      <h1>Diagnosa Akses Klinik</h1>

      <p><strong>User ID login:</strong></p>
      <p>${esc(user.id)}</p>

      <p><strong>Clinic ID aplikasi:</strong></p>
      <p>${esc(CLINIC_ID)}</p>

      <p><strong>Hasil membership:</strong></p>
      <p>${membership ? 'Data ditemukan' : 'Data tidak ditemukan'}</p>

      <p><strong>Status aktif:</strong></p>
      <p>${membership ? String(membership.active) : '-'}</p>

      <p><strong>Error Supabase:</strong></p>
      <p>${esc(error?.message || 'Tidak ada error Supabase')}</p>
    </section>
  `;
  return;
}

// ============================================
// TAMPILAN MENU
// ============================================

function renderMainLayout() {
  app.innerHTML = `
    <div class="top">
      <div>
        <h1>Dashboard Klinik</h1>
        <p class="muted">
          Masuk sebagai
          ${esc(currentMembership.full_name || currentUser.email)}
          · ${esc(currentMembership.role)}
        </p>
      </div>

      <button class="secondary" id="refresh">
        Muat ulang
      </button>
    </div>

    <nav class="top" aria-label="Menu utama">
  <button type="button" data-page="patients">
    Data Pasien
  </button>

  <button type="button" data-page="medical">
    Rekam Medis
  </button>
    ${['admin', 'owner'].includes(
    String(currentMembership.role).toLowerCase()
  ) ? `
    <button type="button" data-page="users">
      Manajemen Pengguna
    </button>
  ` : ''}

  ${['admin', 'owner'].includes(
    String(currentMembership.role).toLowerCase()
  ) ? `
    <button type="button" data-page="audit">
      Audit Aktivitas
    </button>
  ` : ''}
</nav>
    <section id="page-patients">
      <section class="panel">
        <h2>Tambah Pasien</h2>

        <form id="patientForm">
          <div class="grid">
            <label>
              Nomor RM
              <input name="mrn" placeholder="Contoh RM-0001" required>
            </label>

            <label>
              Nama lengkap
              <input name="name" required>
            </label>

            <label>
              NIK
              <input name="nik" maxlength="16">
            </label>

            <label>
              Tanggal lahir
              <input name="dob" type="date">
            </label>

            <label>
              Jenis kelamin
              <select name="sex">
                <option value="">Pilih</option>
                <option value="Laki-laki">Laki-laki</option>
                <option value="Perempuan">Perempuan</option>
              </select>
            </label>

            <label>
              Nomor HP
              <input name="phone">
            </label>
          </div>

          <label>
            Alamat
            <input name="address">
          </label>

          <button type="submit">Simpan Pasien</button>
        </form>

        <p id="patientMessage" class="muted"></p>
      </section>

      <section class="panel">
        <div class="top">
          <h2>Data Pasien</h2>
          <span id="patientCount" class="muted"></span>
        </div>

        <label>
          Cari pasien
          <input id="patientSearch"
            placeholder="Cari nama atau nomor RM">
        </label>

        <div class="tablewrap">
          <table>
            <thead>
              <tr>
                <th>No. RM</th>
                <th>Nama</th>
                <th>Tanggal lahir</th>
                <th>HP</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody id="patients">
              <tr><td colspan="5">Memuat...</td></tr>
            </tbody>
          </table>
        </div>
      </section>
    </section>

  <section id="page-medical" hidden>

  <section class="panel">
    <h2>Rekam Medis Pasien</h2>
    <p class="muted">
      Pilih pasien untuk membuat kunjungan baru
      atau melihat riwayat pemeriksaan.
    </p>

    <label>
      Pilih pasien
      <select id="medicalPatient">
        <option value="">Memuat pasien...</option>
      </select>
    </label>

    <button type="button" id="newEncounter">
      + Buat Rekam Medis Baru
    </button>
  </section>

  <section id="encounterEditor"></section>
  <section id="encounterHistory"></section>

</section>

<section id="page-audit" hidden>
  <section class="panel">
    <div class="top">
      <h2>Riwayat Aktivitas Audit</h2>

      <button type="button" id="refreshAudit">
        Muat Ulang Audit
      </button>
    </div>

    <p class="muted">
      Riwayat pembuatan dan perubahan rekam medis.
      Hanya Admin dan Owner yang dapat melihat halaman ini.
    </p>

    <div id="auditList">
      Memuat riwayat audit...
    </div>
  </section>
</section>
<section id="page-users" hidden>
  <section class="panel">
    <div class="top">
      <h2>Manajemen Pengguna</h2>

      <button type="button" id="refreshUsers">
        Muat Ulang
      </button>
    </div>

    <p class="muted">
      Daftar pengguna yang terdaftar sebagai anggota klinik.
    </p>

    <div class="tablewrap">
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

        <tbody id="userList">
          <tr>
            <td colspan="5">Memuat pengguna...</td>
          </tr>
        </tbody>
      </table>
    </div>

    <p id="userMessage" class="muted"></p>
  </section>
</section>
    <section class="panel message">
      Versi ini masih memerlukan internet untuk login,
      membaca, dan menyimpan data.
      Mode offline dan antrean sinkronisasi belum aktif.
      Gunakan data pasien fiktif selama pengujian.
    </section>
  `;

 document.querySelectorAll('[data-page]').forEach(button => {
  button.onclick = async () => {
    const page = button.dataset.page;

    showPage(page);

   if (page === 'audit') {
  await loadAudit();
}

if (page === 'users') {
  await loadUsers();
} 
  };
});

const refreshAuditButton =
  document.querySelector('#refreshAudit');

if (refreshAuditButton) {
  refreshAuditButton.onclick = loadAudit;
}

  document.querySelector('#refresh').onclick = async () => {
    await loadPatients();
    showMessage('patientMessage', 'Data diperbarui.');
  };

  document.querySelector('#patientForm').onsubmit =
    savePatient;

  document.querySelector('#patientSearch').oninput =
    renderPatients;

  document.querySelector('#medicalPatient').onchange =
    async event => {
      activePatientId = event.target.value || null;
      document.querySelector('#encounterEditor').innerHTML = '';

      if (activePatientId) {
        await loadEncounterHistory(activePatientId);
      } else {
        document.querySelector('#encounterHistory').innerHTML = '';
      }
    };

  document.querySelector('#newEncounter').onclick = () => {
    if (!activePatientId) {
      alert('Silakan pilih pasien terlebih dahulu.');
      return;
    }

    renderEncounterForm();
  };
}

function showPage(page) {
  document.querySelector('#page-patients').hidden =
    page !== 'patients';

  document.querySelector('#page-medical').hidden =
    page !== 'medical';

  const auditPage = document.querySelector('#page-audit');
  const usersPage = document.querySelector('#page-users');

  if (usersPage) {
    usersPage.hidden = page !== 'users';
  }
  if (auditPage) {
    auditPage.hidden = page !== 'audit';
  }
  const refreshUsersButton =
  document.querySelector('#refreshUsers');

if (refreshUsersButton) {
  refreshUsersButton.onclick = loadUsers;
}
}
// ============================================
// DATA PASIEN
// ============================================

async function loadPatients() {
  const body = document.querySelector('#patients');
  if (!body) return;

  body.innerHTML =
    '<tr><td colspan="5">Memuat data...</td></tr>';

  const { data, error } = await client
    .from('patients')
    .select('id,mrn,name,dob,phone')
    .eq('clinic_id', CLINIC_ID)
    .order('created_at', { ascending: false })
    .limit(100);

  if (error) {
    body.innerHTML =
      `<tr><td colspan="5">${esc(error.message)}</td></tr>`;
    return;
  }

  patientCache = data || [];

  document.querySelector('#patientCount').textContent =
    `${patientCache.length} pasien terbaru`;

  renderPatients();
  populateMedicalPatients();
}

function renderPatients() {
  const body = document.querySelector('#patients');
  if (!body) return;

  const search = (
    document.querySelector('#patientSearch')?.value || ''
  ).toLowerCase();

  const filtered = patientCache.filter(patient =>
    String(patient.name || '').toLowerCase().includes(search) ||
    String(patient.mrn || '').toLowerCase().includes(search)
  );

  body.innerHTML = filtered.map(patient => `
    <tr>
      <td>${esc(patient.mrn)}</td>
      <td>${esc(patient.name)}</td>
      <td>${esc(patient.dob)}</td>
      <td>${esc(patient.phone)}</td>
      <td>
        <button type="button"
          data-history="${esc(patient.id)}">
          Riwayat
        </button>
      </td>
    </tr>
  `).join('') ||
    '<tr><td colspan="5">Pasien tidak ditemukan.</td></tr>';

  body.querySelectorAll('[data-history]').forEach(button => {
    button.onclick = () => {
      const patientId = button.dataset.history;
      showPage('medical');

      const select = document.querySelector('#medicalPatient');
      select.value = patientId;
      select.dispatchEvent(new Event('change'));
    };
  });
}

function populateMedicalPatients() {
  const select = document.querySelector('#medicalPatient');
  if (!select) return;

  select.innerHTML =
    '<option value="">-- Pilih pasien --</option>' +
    patientCache.map(patient => `
      <option value="${esc(patient.id)}">
        ${esc(patient.mrn)} - ${esc(patient.name)}
      </option>
    `).join('');

  if (activePatientId &&
      patientCache.some(p => p.id === activePatientId)) {
    select.value = activePatientId;
  }
}

async function savePatient(event) {
  event.preventDefault();

  const form = event.target;
  const button = form.querySelector('button');
  const values = Object.fromEntries(new FormData(form));

  button.disabled = true;

  const { error } = await client
    .from('patients')
    .insert({
      ...values,
      clinic_id: CLINIC_ID,
      created_by: currentUser.id
    });

  button.disabled = false;

  if (error) {
    showMessage('patientMessage', error.message);
    return;
  }

  form.reset();
  showMessage('patientMessage', 'Pasien berhasil disimpan.');

  await loadPatients();
}

// ============================================
// FORM REKAM MEDIS
// ============================================

function renderEncounterForm(record = null) {
  const patient = patientCache.find(
    p => p.id === activePatientId
  );

  if (!patient) {
    alert('Data pasien tidak ditemukan.');
    return;
  }

  editingEncounterId = record?.id || null;

  const editor = document.querySelector('#encounterEditor');

  editor.innerHTML = `
    <section class="panel">
      <div class="top">
        <h2>
          ${record ? 'Perbarui Rekam Medis' : 'Rekam Medis Baru'}
        </h2>
        <button type="button" class="secondary" id="cancelEncounter">
          Tutup
        </button>
      </div>

      <p>
        Pasien:
        <strong>${esc(patient.name)}</strong>
        · No. RM: ${esc(patient.mrn)}
      </p>

      <form id="encounterForm">

        <label>
          Tanggal kunjungan
          <input type="date" name="visit_date"
            value="${esc(record?.visit_date || localDate())}"
            required>
        </label>

        <h3>Anamnesis</h3>

        <label>
          Keluhan utama
          <textarea name="complaint" rows="3">${esc(record?.complaint)}</textarea>
        </label>

        <label>
          Riwayat penyakit sekarang
          <textarea name="history_of_present_illness"
            rows="3">${esc(record?.history_of_present_illness)}</textarea>
        </label>

        <h3>Tanda Vital</h3>

        <div class="grid">
          <label>
            Tekanan darah (mmHg)
            <input name="blood_pressure"
              placeholder="120/80"
              value="${esc(record?.blood_pressure)}">
          </label>

          <label>
            Nadi (x/menit)
            <input type="number" min="0" name="pulse"
              value="${esc(record?.pulse)}">
          </label>

          <label>
            Suhu (°C)
            <input type="number" step="0.1" name="temperature"
              value="${esc(record?.temperature)}">
          </label>

          <label>
            Pernapasan (x/menit)
            <input type="number" min="0" name="respiratory_rate"
              value="${esc(record?.respiratory_rate)}">
          </label>

          <label>
            Berat badan (kg)
            <input type="number" step="0.1" min="0" name="weight"
              value="${esc(record?.weight)}">
          </label>

          <label>
            Tinggi badan (cm)
            <input type="number" step="0.1" min="0" name="height"
              value="${esc(record?.height)}">
          </label>
        </div>

        <h3>Pemeriksaan dan Asesmen</h3>

        <label>
          Pemeriksaan fisik
          <textarea name="physical_exam"
            rows="3">${esc(record?.physical_exam)}</textarea>
        </label>

        <label>
          Diagnosis / asesmen
          <textarea name="assessment"
            rows="3">${esc(record?.assessment)}</textarea>
        </label>

        <h3>Rencana dan Perkembangan</h3>

        <label>
          Rencana tindakan keperawatan
          <textarea name="plan"
            rows="3">${esc(record?.plan)}</textarea>
        </label>

        <label>
          Catatan perkembangan pasien
          <textarea name="progress_note"
            rows="3">${esc(record?.progress_note)}</textarea>
        </label>

        <button type="submit">
          ${record ? 'Simpan Perubahan' : 'Simpan Rekam Medis'}
        </button>

        <p id="encounterMessage" class="muted"></p>
      </form>
    </section>
  `;

  document.querySelector('#cancelEncounter').onclick = () => {
    editor.innerHTML = '';
    editingEncounterId = null;
  };

  document.querySelector('#encounterForm').onsubmit =
    saveEncounter;

  editor.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// ============================================
// SIMPAN / PERBARUI REKAM MEDIS
// ============================================

async function saveEncounter(event) {
  event.preventDefault();

  const form = event.target;
  const button = form.querySelector('button[type="submit"]');
  const values = Object.fromEntries(new FormData(form));

  const payload = {
    visit_date: values.visit_date,
    complaint: values.complaint || null,
    history_of_present_illness:
      values.history_of_present_illness || null,
    blood_pressure: values.blood_pressure || null,
    pulse: numberOrNull(values.pulse),
    temperature: numberOrNull(values.temperature),
    respiratory_rate: numberOrNull(values.respiratory_rate),
    weight: numberOrNull(values.weight),
    height: numberOrNull(values.height),
    physical_exam: values.physical_exam || null,
    assessment: values.assessment || null,
    plan: values.plan || null,
    progress_note: values.progress_note || null
  };

  button.disabled = true;
  showMessage('encounterMessage', 'Menyimpan...');

  let result;

  if (editingEncounterId) {
    result = await client
      .from('encounters')
      .update(payload)
      .eq('id', editingEncounterId)
      .eq('clinic_id', CLINIC_ID);
  } else {
    result = await client
      .from('encounters')
      .insert({
        ...payload,
        clinic_id: CLINIC_ID,
        patient_id: activePatientId,
        created_by: currentUser.id
      });
  }

  button.disabled = false;

  if (result.error) {
    showMessage('encounterMessage', result.error.message);
    return;
  }

  showMessage(
    'encounterMessage',
    editingEncounterId
      ? 'Rekam medis berhasil diperbarui.'
      : 'Rekam medis berhasil disimpan.'
  );

  editingEncounterId = null;

  await loadEncounterHistory(activePatientId);

  setTimeout(() => {
    const editor = document.querySelector('#encounterEditor');
    if (editor) editor.innerHTML = '';
  }, 1000);
}

// ============================================
// RIWAYAT REKAM MEDIS
// ============================================

async function loadEncounterHistory(patientId) {
  const history = document.querySelector('#encounterHistory');
  if (!history) return;

  history.innerHTML =
    '<section class="panel">Memuat riwayat kunjungan...</section>';

  const { data, error } = await client
    .from('encounters')
    .select('*')
    .eq('clinic_id', CLINIC_ID)
    .eq('patient_id', patientId)
    .order('visit_date', { ascending: false })
    .order('created_at', { ascending: false });

  if (error) {
    history.innerHTML = `
      <section class="panel">
        Gagal memuat riwayat: ${esc(error.message)}
      </section>
    `;
    return;
  }

  const patient = patientCache.find(p => p.id === patientId);

  history.innerHTML = `
    <section class="panel">
      <h2>Riwayat Rekam Medis</h2>
      <p>
        Pasien:
        <strong>${esc(patient?.name || '')}</strong>
      </p>

      <p class="muted">${data.length} kunjungan tercatat</p>

      <div id="historyList">
        ${data.map(record => `
          <article class="panel">
            <div class="top">
              <h3>Kunjungan ${esc(record.visit_date)}</h3>
              <button type="button"
                data-edit="${esc(record.id)}">
                Perbarui
              </button>
            </div>

            <p>
              <strong>Keluhan:</strong>
              ${esc(record.complaint || '-')}
            </p>

            <p>
              <strong>Riwayat penyakit:</strong>
              ${esc(record.history_of_present_illness || '-')}
            </p>

            <p>
              <strong>Tekanan darah:</strong>
              ${esc(record.blood_pressure || '-')}
            </p>

            <p>
              <strong>Nadi:</strong>
              ${esc(record.pulse ?? '-')}
              x/menit
            </p>

            <p>
              <strong>Suhu:</strong>
              ${esc(record.temperature ?? '-')}
              °C
            </p>

            <p>
              <strong>Pernapasan:</strong>
              ${esc(record.respiratory_rate ?? '-')}
              x/menit
            </p>

            <p>
              <strong>Berat badan:</strong>
              ${esc(record.weight ?? '-')} kg
            </p>

            <p>
              <strong>Tinggi badan:</strong>
              ${esc(record.height ?? '-')} cm
            </p>

            <p>
              <strong>Pemeriksaan fisik:</strong>
              ${esc(record.physical_exam || '-')}
            </p>

            <p>
              <strong>Diagnosis / asesmen:</strong>
              ${esc(record.assessment || '-')}
            </p>

            <p>
              <strong>Rencana tindakan:</strong>
              ${esc(record.plan || '-')}
            </p>

            <p>
              <strong>Catatan perkembangan:</strong>
              ${esc(record.progress_note || '-')}
            </p>
          </article>
        `).join('') ||
        '<p>Belum ada riwayat kunjungan.</p>'}
      </div>
    </section>
  `;

  history.querySelectorAll('[data-edit]').forEach(button => {
    button.onclick = async () => {
      const recordId = button.dataset.edit;

      const { data: record, error: fetchError } = await client
        .from('encounters')
        .select('*')
        .eq('id', recordId)
        .eq('clinic_id', CLINIC_ID)
        .eq('patient_id', patientId)
        .maybeSingle();

      if (fetchError || !record) {
        alert(fetchError?.message || 'Rekam medis tidak ditemukan.');
        return;
      }

      renderEncounterForm(record);
    };
  });
}

// ============================================
// MANAJEMEN PENGGUNA
// KHUSUS ADMIN DAN OWNER
// ============================================

async function loadUsers() {
 
async function loadUsers() {
  const list = document.querySelector('#userList');
  if (!list) return;

  const actorRole = String(currentMembership?.role || '').toLowerCase();

  if (!['admin', 'owner'].includes(actorRole)) {
    list.innerHTML = `
      <tr><td colspan="5">Anda tidak memiliki akses.</td></tr>
    `;
    return;
  }

  list.innerHTML = `
    <tr><td colspan="5">Memuat daftar pengguna...</td></tr>
  `;

  const { data, error } = await client
    .from('clinic_members')
    .select('user_id,full_name,role,active')
    .eq('clinic_id', CLINIC_ID)
    .order('full_name', { ascending: true });

  if (error) {
    list.innerHTML = `
      <tr><td colspan="5">${esc(error.message)}</td></tr>
    `;
    return;
  }

  if (!data || data.length === 0) {
    list.innerHTML = `
      <tr><td colspan="5">Belum ada anggota klinik.</td></tr>
    `;
    return;
  }

  list.innerHTML = data.map(member => {
    const isSelf = member.user_id === currentMembership?.user_id;
    const isProtected =
      ['owner', 'admin'].includes(member.role);

    const canManage =
      !isSelf &&
      (actorRole === 'owner' || !isProtected);

    let actions = '<span>-</span>';

    if (canManage) {
      actions = `
        ${actorRole === 'owner' ? `
          <button type="button"
            data-action="edit"
            data-user="${esc(member.user_id)}">
            Edit
          </button>
        ` : ''}

        <button type="button"
          data-action="toggle"
          data-user="${esc(member.user_id)}"
          data-role="${esc(member.role)}"
          data-active="${member.active}">
          ${member.active ? 'Nonaktifkan' : 'Aktifkan'}
        </button>
      `;
    }

    return `
      <tr>
        <td>${esc(member.full_name || 'Belum ada nama')}</td>
        <td>${esc(member.user_id)}</td>
        <td>${esc(member.role)}</td>
        <td>
          ${member.active ? 'Aktif' : 'Nonaktif'}
        </td>
        <td>${actions}</td>
      </tr>
    `;
  }).join('');

  // Pasang event listener satu kali
  if (!list.dataset.actionsBound) {
    list.dataset.actionsBound = 'true';

    list.addEventListener('click', async event => {
      const button = event.target.closest('button[data-action]');
      if (!button || !list.contains(button)) return;

      const action = button.dataset.action;
      const userId = button.dataset.user;

      const member = data.find(item => item.user_id === userId);
      if (!member) return;

      const roleNow = String(
        currentMembership?.role || ''
      ).toLowerCase();

      if (userId === currentMembership?.user_id) {
        showMessage('userMessage', 'Tidak boleh mengubah akun sendiri.');
        return;
      }

      if (roleNow !== 'owner' && roleNow !== 'admin') {
        showMessage('userMessage', 'Akses ditolak.');
        return;
      }

      if (
        roleNow === 'admin' &&
        ['owner', 'admin'].includes(member.role)
      ) {
        showMessage('userMessage', 'Tidak boleh mengubah Owner atau Admin.');
        return;
      }

      let newRole = member.role;
      let newActive = member.active;

      if (action === 'edit') {
        if (roleNow !== 'owner') return;

        const answer = prompt(
          'Masukkan peran baru:\nowner, admin, doctor, nurse, cashier, viewer',
          member.role
        );

        if (answer === null) return;

        newRole = answer.trim().toLowerCase();

        if (![
          'owner', 'admin', 'doctor',
          'nurse', 'cashier', 'viewer'
        ].includes(newRole)) {
          showMessage('userMessage', 'Peran tidak valid.');
          return;
        }
      }

      if (action === 'toggle') {
        newActive = !member.active;

        if (!confirm(
          `${newActive ? 'Aktifkan' : 'Nonaktifkan'} anggota ${member.full_name || ''}?`
        )) return;
      }

      if (action !== 'edit' && action !== 'toggle') return;

      if (action === 'edit' && newRole === member.role) return;

      button.disabled = true;

      try {
        const { data: result, error: rpcError } = await client.rpc(
          'manage_clinic_member',
          {
            p_clinic: CLINIC_ID,
            p_user: userId,
            p_role: newRole,
            p_active: newActive
          }
        );

        if (rpcError) throw rpcError;

        if (result !== true) {
          throw new Error('Perubahan tidak berhasil.');
        }

        showMessage('userMessage', 'Perubahan berhasil disimpan.');

        await loadUsers();

      } catch (err) {
        showMessage(
          'userMessage',
          err.message || 'Terjadi kesalahan.'
        );
        button.disabled = false;
      }
    });
  }

  showMessage(
    'userMessage',
    `${data.length} anggota klinik ditemukan.`
  );
}

// ============================================
// RIWAYAT AKTIVITAS AUDIT
// KHUSUS ADMIN DAN OWNER
// ============================================

async function loadAudit() {
  const list = document.querySelector('#auditList');

  if (!list) return;

  const role = String(currentMembership?.role || '')
    .toLowerCase();

  if (!['admin', 'owner'].includes(role)) {
    list.textContent = 'Anda tidak memiliki akses audit.';
    return;
  }

  list.textContent = 'Memuat riwayat aktivitas...';

  const { data: logs, error } = await client
    .from('encounter_audit_logs')
    .select(`
      id,
      clinic_id,
      encounter_id,
      action,
      changed_by,
      changed_at,
      old_data,
      new_data
    `)
    .eq('clinic_id', CLINIC_ID)
    .order('changed_at', { ascending: false })
    .limit(100);

  if (error) {
    list.textContent =
      'Gagal memuat audit: ' + error.message;
    return;
  }

  auditCache = logs || [];

  if (!auditCache.length) {
    list.textContent = 'Belum ada aktivitas audit.';
    return;
  }

  const patientIds = [...new Set(
    auditCache
      .map(log =>
        log.new_data?.patient_id ||
        log.old_data?.patient_id
      )
      .filter(Boolean)
  )];

  const userIds = [...new Set(
    auditCache
      .map(log => log.changed_by)
      .filter(Boolean)
  )];

  let patients = [];
  let members = [];

  if (patientIds.length) {
    const result = await client
      .from('patients')
      .select('id,mrn,name')
      .eq('clinic_id', CLINIC_ID)
      .in('id', patientIds);

    if (!result.error) {
      patients = result.data || [];
    }
  }

  if (userIds.length) {
    const result = await client
      .from('clinic_members')
      .select('user_id,full_name,role')
      .eq('clinic_id', CLINIC_ID)
      .in('user_id', userIds);

    if (!result.error) {
      members = result.data || [];
    }
    list.innerHTML = auditCache.map(log => `
  <div class="audit-item">
    <strong>${log.action || '-'}</strong>
    <p>Pengguna: ${log.user_name || '-'}</p>
    <p>Aktivitas: ${log.description || '-'}</p>
    <small>${log.created_at
      ? new Date(log.created_at).toLocaleString('id-ID')
      : '-'}</small>
  </div>
`).join('');
  }

  list.innerHTML = auditCache.map(log => {
    const patientId =
      log.new_data?.patient_id ||
      log.old_data?.patient_id;

    const patient = patients.find(
      p => p.id === patientId
    );

    const member = members.find(
      m => m.user_id === log.changed_by
    );

    const actionLabel =
      log.action === 'INSERT'
        ? 'Rekam medis dibuat'
        : 'Rekam medis diperbarui';

    const dateLabel = new Date(
      log.changed_at
    ).toLocaleString('id-ID');

    return `
      <article class="panel">
        <h3>${esc(actionLabel)}</h3>

        <p>
          <strong>Pasien:</strong>
          ${esc(patient?.name || 'Data tidak tersedia')}
        </p>

        <p>
          <strong>No. RM:</strong>
          ${esc(patient?.mrn || '-')}
        </p>

        <p>
          <strong>Petugas:</strong>
          ${esc(member?.full_name || log.changed_by || '-')}
        </p>

        <p>
          <strong>Peran:</strong>
          ${esc(member?.role || '-')}
        </p>

        <p>
          <strong>Waktu:</strong>
          ${esc(dateLabel)}
        </p>

        <button type="button"
          data-audit-detail="${esc(log.id)}">
          Lihat Detail Perubahan
        </button>

        <div id="audit-detail-${esc(log.id)}" hidden></div>
      </article>
    `;
  }).join('');

  list.querySelectorAll('[data-audit-detail]')
    .forEach(button => {
      button.onclick = () => {
        const log = auditCache.find(
          item => item.id === button.dataset.auditDetail
        );

        if (!log) return;

        const detail = document.querySelector(
          '#audit-detail-' + log.id
        );

        if (detail.hidden) {
          detail.innerHTML = auditSnapshotHtml(log);
          detail.hidden = false;
          button.textContent = 'Tutup Detail';
        } else {
          detail.hidden = true;
          button.textContent = 'Lihat Detail Perubahan';
        }
      };
    });
}


// ============================================
// PERBANDINGAN DATA SEBELUM DAN SESUDAH
// ============================================

function auditSnapshotHtml(log) {
  const fields = {
    visit_date: 'Tanggal kunjungan',
    complaint: 'Keluhan',
    history_of_present_illness: 'Riwayat penyakit',
    blood_pressure: 'Tekanan darah',
    pulse: 'Nadi',
    temperature: 'Suhu',
    respiratory_rate: 'Pernapasan',
    weight: 'Berat badan',
    height: 'Tinggi badan',
    physical_exam: 'Pemeriksaan fisik',
    assessment: 'Diagnosis / asesmen',
    plan: 'Rencana tindakan',
    progress_note: 'Catatan perkembangan'
  };

  function renderSnapshot(data) {
    if (!data) {
      return '<p>Belum ada data sebelumnya.</p>';
    }

    return Object.entries(fields).map(([key, label]) => `
      <p>
        <strong>${esc(label)}:</strong>
        ${esc(data[key] ?? '-')}
      </p>
    `).join('');
  }

  return `
    <section class="panel">
      <h3>Data Sebelum Perubahan</h3>
      ${renderSnapshot(log.old_data)}

      <hr>

      <h3>Data Sesudah Perubahan</h3>
      ${renderSnapshot(log.new_data)}
    </section>
  `;
}

// ============================================
// LOGOUT
// ============================================

if (logoutBtn) {
  logoutBtn.onclick = async () => {
    const { error } = await client.auth.signOut();

    if (error) {
      alert(error.message);
      return;
    }

    currentUser = null;
    currentMembership = null;
    patientCache = [];
    activePatientId = null;

    logoutBtn.hidden = true;
    setStatus('Keluar');

    loginView();
  };
}

// ============================================
// PEMERIKSAAN SESI SAAT APLIKASI DIBUKA
// ============================================

(async function startApp() {
  try {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('./sw.js')
        .catch(error => console.warn('Service Worker:', error));
    }

    const { data: { session }, error } =
      await client.auth.getSession();

    if (error) throw error;

    if (session) {
      await dashboard();
    } else {
      loginView();
      setStatus('Belum login');
    }
  } catch (error) {
    app.innerHTML = `
      <section class="panel">
        <h2>Terjadi kesalahan</h2>
        <p>${esc(error.message)}</p>
      </section>
    `;
  }
})();

// Menangani sesi yang berakhir dari luar aplikasi.
client.auth.onAuthStateChange((event, session) => {
  if (event === 'SIGNED_OUT' && !session) {
    currentUser = null;
    currentMembership = null;
    if (logoutBtn) logoutBtn.hidden = true;
    loginView();
    setStatus('Keluar');
  }
});
