function setSaveStatus(status) {
 const el = document.getElementById('save-status-badge');
 if (!el) return;
 if (status === 'saving') {
 el.innerHTML = '<i data-lucide="loader-2" class="w-3.5 h-3.5 animate-spin text-yellow-300"></i> Guardando...';
 } else if (status === 'saved') {
 el.innerHTML = '<i data-lucide="cloud-check" class="w-3.5 h-3.5 text-emerald-300"></i> Guardado en servidor';
 } else {
 el.innerHTML = '<i data-lucide="wifi-off" class="w-3.5 h-3.5 text-red-300"></i> Sin conexión';
 }
 lucide.createIcons();
}

async function syncState() {
 setSaveStatus('saving');
 try {
 const res = await fetch('/api/state', {
 method: 'POST',
 headers: { 'Content-Type': 'application/json' },
 body: JSON.stringify(state)
 });
 if (res.status === 401) {
 window.location.href = '/login';
 return;
 }
 if (res.ok) {
 setSaveStatus('saved');
 } else {
 setSaveStatus('error');
 }
 } catch (e) {
 console.error('Error al sincronizar con Python:', e);
 setSaveStatus('error');
 }
}

async function fetchInitialState() {
 try {
 const res = await fetch('/api/state');
 if (res.status === 401) {
 window.location.href = '/login';
 return;
 }
 if (res.ok) {
 const serverData = await res.json();
 if (serverData && Array.isArray(serverData.students)) {
 state = serverData;
 normalizeState();
 setSaveStatus('saved');
 }
 }
 } catch (e) {
 console.error('Error al cargar datos del servidor:', e);
 setSaveStatus('error');
 }
}

function normalizeState() {
 state.students.forEach(s => {
 if (!s.grade) s.grade = '1B';
 if (!s.attendanceCalendar) s.attendanceCalendar = {};
 if (!s.attendanceObs) s.attendanceObs = { S1: '', S2: '' };
 if (!state.grades[s.id]) state.grades[s.id] = {};

 // Migrar notas antiguas al formato por semestre (S1 / S2)
 if (!state.grades[s.id].S1 && !state.grades[s.id].S2) {
 const oldSubjects = state.grades[s.id];
 state.grades[s.id] = { S1: {}, S2: {} };
 SUBJECTS.forEach(sub => {
 state.grades[s.id].S1[sub.id] = Array.isArray(oldSubjects[sub.id]) ? oldSubjects[sub.id] : Array(10).fill(null);
 state.grades[s.id].S2[sub.id] = Array(10).fill(null);
 });
 } else {
 if (!state.grades[s.id].S1) state.grades[s.id].S1 = {};
 if (!state.grades[s.id].S2) state.grades[s.id].S2 = {};
 SUBJECTS.forEach(sub => {
 if (!Array.isArray(state.grades[s.id].S1[sub.id])) state.grades[s.id].S1[sub.id] = Array(10).fill(null);
 if (!Array.isArray(state.grades[s.id].S2[sub.id])) state.grades[s.id].S2[sub.id] = Array(10).fill(null);
 });
 }
 });
 if (!state.currentGrade) state.currentGrade = '1B';
 if (!state.currentSubject) state.currentSubject = 'lenguaje';
 if (!state.currentSemester) state.currentSemester = 'S1';
 if (!state.currentAttendanceMonth) state.currentAttendanceMonth = state.currentSemester === 'S2' ? '2026-08' : '2026-03';
}
