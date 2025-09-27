// app.js - frontend logic with gallery, theme switcher, clearer UI labels.
// All comments in English as requested.

const API = 'http://localhost:3000';
let token = localStorage.getItem('loop_token');
let me = null;

// Utility: simple API wrapper
async function api(path, opts = {}){
  opts.headers = opts.headers || {};
  opts.headers['Content-Type'] = 'application/json';
  if (token) opts.headers['Authorization'] = 'Bearer ' + token;
  const res = await fetch(API + path, opts);
  if (res.status === 401) {
    // Not authenticated or token expired
    return null;
  }
  return res.json();
}

// Theme handling
const themeSelect = document.getElementById('themeToggle');
function applyTheme(theme){
  if (theme === 'dark') document.body.classList.add('dark');
  else document.body.classList.remove('dark');
  localStorage.setItem('loop_theme', theme);
}
themeSelect.addEventListener('change', ()=> applyTheme(themeSelect.value));
// Initialize theme from localStorage
const savedTheme = localStorage.getItem('loop_theme') || 'light';
themeSelect.value = savedTheme;
applyTheme(savedTheme);

// Auth (register + login)
document.getElementById('btnRegister').addEventListener('click', async ()=>{
  const email = document.getElementById('email').value;
  const password = document.getElementById('password').value;
  const name = email.split('@')[0];
  const r = await api('/auth/register', { method: 'POST', body: JSON.stringify({email,password,name}) });
  if (r && r.success) alert('Registered! Please login');
  else alert('Register failed or user exists.');
});

document.getElementById('btnLogin').addEventListener('click', async ()=>{ 
  const email = document.getElementById('email').value;
  const password = document.getElementById('password').value;
  const r = await api('/auth/login', { method: 'POST', body: JSON.stringify({email,password}) });
  if (r && r.success){
    token = r.token;
    localStorage.setItem('loop_token', token);
    me = r.user;
    initApp();
  } else alert('Login failed');
});

// Initialize app after login
async function initApp(){
  const contacts = await api('/contacts');
  if (!contacts) return;
  window.contacts = contacts;
  renderContactList(contacts);
  populateContactSelect(contacts);
  populateGallerySelect(contacts);
  renderHeatmap(contacts);
  loadSchedules();
}

// Render contact list with clear labels and descriptions
function renderContactList(contacts){
  const list = document.getElementById('contactList');
  list.innerHTML = '';
  const filter = document.getElementById('filterPriority').value;
  contacts.forEach(c => {
    if (filter !== 'all' && c.priority !== filter) return;
    const li = document.createElement('li');
    li.className = 'list-item';
    const last = c.last_contacted ? formatDate(c.last_contacted) : 'never';
    li.innerHTML = `<div>
      <strong>${c.name}</strong> <span class="small">(${c.priority})</span><br/>
      <small class="small">Last contacted: ${last} • Birthday: ${c.birthday ? formatDate(c.birthday) : '-'}</small><br/>
      <small class="muted">${c.notes || ''}</small>
    </div>`;

    const actions = document.createElement('div');
    const btnEdit = document.createElement('button'); btnEdit.textContent='Edit'; btnEdit.className='small';
    btnEdit.addEventListener('click', ()=> populateFormForEdit(c));
    const btnGallery = document.createElement('button'); btnGallery.textContent='Gallery'; btnGallery.className='small';
    btnGallery.addEventListener('click', ()=> { document.getElementById('galleryContact').value = c.id; renderGalleryFor(c.id); });
    actions.appendChild(btnEdit); actions.appendChild(btnGallery);
    li.appendChild(actions);
    list.appendChild(li);

    // mark overdue contacts with color hint
    if (c.last_contacted){
      const now = new Date();
      const diffDays = Math.floor((now - new Date(c.last_contacted))/(1000*60*60*24));
      const thresh = c.priority === 'high' ? 7 : c.priority === 'medium' ? 30 : 90;
      if (diffDays > thresh) li.style.borderLeft = '4px solid var(--accent-rem)';
    }
  });
}

function formatDate(d) {
  // returns DD/MM/YYYY string for clarity
  const dt = new Date(d);
  const dd = String(dt.getDate()).padStart(2,'0');
  const mm = String(dt.getMonth()+1).padStart(2,'0');
  const yyyy = dt.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function populateFormForEdit(c){
  document.getElementById('c_name').value = c.name;
  document.getElementById('c_priority').value = c.priority;
  document.getElementById('c_last').value = c.last_contacted || '';
  document.getElementById('c_bday').value = c.birthday || '';
  document.getElementById('c_notes').value = c.notes || '';
  document.getElementById('contactForm').dataset.editId = c.id;
}

// Add or update contact
document.getElementById('contactForm').addEventListener('submit', async (e)=>{
  e.preventDefault();
  const id = e.target.dataset.editId;
  const name = document.getElementById('c_name').value;
  const priority = document.getElementById('c_priority').value;
  const last_contacted = document.getElementById('c_last').value || null;
  const birthday = document.getElementById('c_bday').value || null;
  const notes = document.getElementById('c_notes').value || '';
  if (id){
    await api(`/contacts/${id}`, { method: 'PUT', body: JSON.stringify({name,priority,last_contacted,birthday,notes}) });
  } else {
    await api('/contacts', { method: 'POST', body: JSON.stringify({name,priority,last_contacted,birthday,notes}) });
  }
  // refresh
  initApp();
  e.target.reset();
  delete e.target.dataset.editId;
});

// Populate contact selects used in schedules and gallery
function populateContactSelect(contacts){
  const sel = document.getElementById('s_contact');
  sel.innerHTML = '';
  contacts.forEach(c => {
    const o = document.createElement('option'); o.value = c.id; o.textContent = c.name; sel.appendChild(o);
  });
}
function populateGallerySelect(contacts){
  const sel = document.getElementById('galleryContact');
  sel.innerHTML = '<option value="">-- select --</option>';
  contacts.forEach(c => {
    const o = document.createElement('option'); o.value = c.id; o.textContent = c.name; sel.appendChild(o);
  });
  sel.addEventListener('change', ()=> renderGalleryFor(sel.value));
}

// Schedules
document.getElementById('scheduleForm').addEventListener('submit', async (e)=>{
  e.preventDefault();
  const contact_id = document.getElementById('s_contact').value;
  const scheduled_at = document.getElementById('s_datetime').value;
  const title = document.getElementById('s_title').value || 'Follow-up';
  const notes = document.getElementById('s_notes').value || '';
  await api('/schedules', { method: 'POST', body: JSON.stringify({contact_id,scheduled_at,title,notes}) });
  loadSchedules();
});

async function loadSchedules(){
  const data = await api('/schedules');
  if (!data) return;
  // sort by scheduled_at ascending
  data.sort((a,b)=> new Date(a.scheduled_at) - new Date(b.scheduled_at));
  const list = document.getElementById('scheduleList');
  list.innerHTML = '';
  data.forEach(s => {
    const li = document.createElement('li');
    const when = new Date(s.scheduled_at);
    li.textContent = `${s.title} • ${formatDate(when)} ${when.toTimeString().split(' ')[0]} (contact ${s.contact_id})`;
    list.appendChild(li);
  });
}

// Invite
document.getElementById('btnInvite').addEventListener('click', async ()=>{
  const email = document.getElementById('invite_email').value;
  const c = window.contacts && window.contacts[0];
  if (!c) return alert('No contact to invite');
  const r = await api(`/contacts/${c.id}/share`, { method: 'POST', body: JSON.stringify({invitee_email: email}) });
  if (r && r.token) document.getElementById('inviteResult').textContent = 'Invite token: ' + r.token;
});

// Accept invite
document.getElementById('btnAcceptInvite').addEventListener('click', async ()=>{
  const token = document.getElementById('invite_token').value;
  const r = await api(`/contacts/invites/accept`, { method: 'POST', body: JSON.stringify({token}) });
  if (r && r.success) alert('Invite accepted');
});

// Heatmap rendering - 28 days
function renderHeatmap(contacts){
  const heat = document.getElementById('heatmap');
  heat.innerHTML = '';
  const now = new Date();
  const days = 28;
  const counts = {};
  contacts.forEach(c=>{
    if (!c.last_contacted) return;
    const d = new Date(c.last_contacted);
    const key = d.toISOString().split('T')[0];
    counts[key] = (counts[key] || 0) + 1;
  });

  for (let i = days-1; i >=0; i--) {
    const d = new Date();
    d.setDate(now.getDate() - i);
    const key = d.toISOString().split('T')[0];
    const v = counts[key] || 0;
    const cell = document.createElement('div');
    cell.classList.add('heatcell');
    const level = Math.min(v,3);
    cell.classList.add('heat-' + level);
    cell.title = key + ' (' + v + ')';
    cell.textContent = d.getDate();
    heat.appendChild(cell);
  }
}

// Gallery: mock images per contact (in real app images would be uploaded)
// For demo we generate placeholder cards with initials and captions
function renderGalleryFor(contactId){
  const grid = document.getElementById('galleryGrid');
  grid.innerHTML = '';
  if (!contactId) return;
  const contact = (window.contacts || []).find(c=> String(c.id) === String(contactId));
  if (!contact) return;
  // For demo, create 6 placeholder images labeled by contact name
  for (let i=1;i<=6;i++){
    const card = document.createElement('div'); card.className='gallery-card';
    const img = document.createElement('div'); img.className='gallery-img';
    img.textContent = contact.name.charAt(0).toUpperCase() + ' ' + i;
    const cap = document.createElement('div'); cap.textContent = `${contact.name} — photo ${i}`;
    card.appendChild(img); card.appendChild(cap);
    grid.appendChild(card);
  }
}

// Initialize app if token exists
if (token) initApp();

// Filter change
document.getElementById('filterPriority').addEventListener('change', ()=> renderContactList(window.contacts || []));
