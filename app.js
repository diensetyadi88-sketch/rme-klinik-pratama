// Konfigurasi browser: URL project tanpa akhiran /rest/v1/
const SUPABASE_URL='https://jatyhmssmwtegqcglbrk.supabase.co';
const SUPABASE_PUBLISHABLE_KEY='sb_publishable_RuxkiQJwhamKD26smjaEMA_zvuaW3yz';
const CLINIC_ID='a85e92b5-5b30-4df8-921a-b58162c94fc3';
const {createClient}=supabase;
const client=createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
const app=document.querySelector('#app'), statusEl=document.querySelector('#status'), msg=document.querySelector('#message');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function say(t){msg.textContent=t}
function loginView(){app.innerHTML=`<section class="panel"><h1>Masuk Admin Klinik</h1><p>Gunakan email dan password akun Supabase.</p><form id="login"><label>Email<input name="email" type="email" autocomplete="username" required></label><label>Password<input name="password" type="password" autocomplete="current-password" required></label><button>Masuk</button></form><p id="message" role="status"></p></section>`;document.querySelector('#login').onsubmit=async e=>{e.preventDefault();const f=Object.fromEntries(new FormData(e.target));const {error}=await client.auth.signInWithPassword(f);if(error){say(error.message);return}await dashboard()}}
async function dashboard(){
 const {data:{user}}=await client.auth.getUser(); if(!user){loginView();return}
 document.querySelector('#logout').hidden=false;statusEl.textContent='Login aktif · memeriksa akses klinik';
 const {data:membership,error:me}=await client.from('clinic_members').select('role,full_name,active').eq('clinic_id',CLINIC_ID).eq('user_id',user.id).maybeSingle();
 if(me||!membership||!membership.active){
  app.innerHTML = `
    <section class="panel">
      <h1>Pemeriksaan Akses Klinik</h1>
      <p>User ID aplikasi:</p>
      <pre>${esc(user.id)}</pre>
      <p>Clinic ID aplikasi:</p>
      <pre>${esc(CLINIC_ID)}</pre>
      <p>Pesan error:</p>
      <pre>${esc(me?.message || 'Tidak ada error')}</pre>
      <p>Data membership:</p>
      <pre>${esc(JSON.stringify(membership))}</pre>
      <p>Status:</p>
      <pre>${esc(String(membership?.active))}</pre>
    </section>`;
  return;
}
 statusEl.textContent=`Terhubung · ${membership.role}`;
 app.innerHTML=`<div class="top"><div><h1>Dashboard Klinik</h1><p class="muted">Masuk sebagai ${esc(membership.full_name||user.email)} · ${esc(membership.role)}</p></div><button class="secondary" id="refresh">Muat ulang</button></div>
 <section class="panel"><h2>Tambah pasien</h2><form id="patientForm"><div class="grid"><label>Nomor RM<input name="mrn" placeholder="Contoh RM-0001" required></label><label>Nama lengkap<input name="name" required></label><label>NIK<input name="nik" maxlength="16"></label><label>Tanggal lahir<input name="dob" type="date"></label><label>Jenis kelamin<select name="sex"><option value="">Pilih</option><option>Laki-laki</option><option>Perempuan</option></select></label><label>Nomor HP<input name="phone"></label></div><label>Alamat<input name="address"></label><button>Simpan pasien online</button></form><p id="formMsg" class="muted"></p></section>
 <section class="panel"><div class="top"><h2>Data pasien</h2><span id="count" class="muted"></span></div><div class="tablewrap"><table><thead><tr><th>No. RM</th><th>Nama</th><th>Tanggal lahir</th><th>HP</th></tr></thead><tbody id="patients"><tr><td colspan="4">Memuat…</td></tr></tbody></table></div></section>
 <section class="panel message">Versi ini memerlukan internet untuk login dan menyimpan/membaca pasien. Mode offline dengan antrean sinkronisasi belum diaktifkan. Jangan gunakan untuk data pasien nyata sebelum audit keamanan, validasi klinis, dan pengujian RLS selesai.</section>`;
 document.querySelector('#refresh').onclick=loadPatients;
 document.querySelector('#patientForm').onsubmit=async e=>{e.preventDefault();const f=Object.fromEntries(new FormData(e.target));const button=e.target.querySelector('button');button.disabled=true;const {error}=await client.from('patients').insert({...f,clinic_id:CLINIC_ID,created_by:user.id});button.disabled=false;document.querySelector('#formMsg').textContent=error?error.message:'Pasien berhasil disimpan ke database.';if(!error){e.target.reset();await loadPatients()}};
 await loadPatients();
}
async function loadPatients(){const body=document.querySelector('#patients');if(!body)return;body.innerHTML='<tr><td colspan="4">Memuat…</td></tr>';const {data,error}=await client.from('patients').select('mrn,name,dob,phone').eq('clinic_id',CLINIC_ID).order('created_at',{ascending:false}).limit(100);if(error){body.innerHTML=`<tr><td colspan="4">${esc(error.message)}</td></tr>`;return}document.querySelector('#count').textContent=`${data.length} pasien terbaru`;body.innerHTML=data.map(p=>`<tr><td>${esc(p.mrn)}</td><td>${esc(p.name)}</td><td>${esc(p.dob)}</td><td>${esc(p.phone)}</td></tr>`).join('')||'<tr><td colspan="4">Belum ada pasien.</td></tr>'}
document.querySelector('#logout').onclick=async()=>{await client.auth.signOut();document.querySelector('#logout').hidden=true;statusEl.textContent='Keluar';loginView()};
client.auth.onAuthStateChange((_event,session)=>{if(session)dashboard().catch(e=>{app.textContent=e.message})});
(async()=>{if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});const {data:{session}}=await client.auth.getSession();if(session)await dashboard();else loginView()})();
