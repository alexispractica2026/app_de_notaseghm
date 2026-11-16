window.addEventListener('DOMContentLoaded', async () => {
 await fetchInitialState();
 buildGradeSelector();
 initializeSubjectsDropdown();
 updateUndoButtonUI();
 renderAll();
 lucide.createIcons();
});

// Atajo de teclado Ctrl+Z / Cmd+Z para deshacer
window.addEventListener('keydown', (e) => {
 if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) {
 e.preventDefault();
 undoLastChange();
 }
});

function buildGradeSelector() {
 const gradeSelect = document.getElementById('global-grade-selector');
 if (gradeSelect) {
 gradeSelect.value = state.currentGrade || '1B';
 }
}

function selectGrade(gradeId) {
 state.currentGrade = gradeId;
 syncState();
 renderAll();
}

function changeGlobalSubject(subjectId) {
 state.currentSubject = subjectId || 'lenguaje';
 syncState();
 renderAll();
}

function updateCourseHeadTeacher(nameText) {
 if (!state.headTeachers) state.headTeachers = {};
 state.headTeachers[state.currentGrade] = nameText.trim();
 syncState();
 generateReport();
 showToast('Profesor(a) Jefe actualizado.', 'success');
}

function changeSchoolYear(newYearVal) {
 const parsed = parseInt(newYearVal, 10);
 if (isNaN(parsed) || parsed < 2000 || parsed > 2099) {
 showToast('Ingresa un año válido (ej. 2026).', 'error');
 renderAll();
 return;
 }
 state.schoolYear = parsed;
 if (state.currentAttendanceMonth) {
 const parts = state.currentAttendanceMonth.split('-');
 if (parts.length === 2) {
 state.currentAttendanceMonth = `${parsed}-${parts[1]}`;
 }
 } else {
 state.currentAttendanceMonth = `${parsed}-03`;
 }
 syncState();
 renderAll();
 showToast(`Año escolar actualizado a ${parsed}.`, 'success');
}

function initializeSubjectsDropdown() {
 const optionsHtml = SUBJECTS.map(subj =>
 `<option value="${subj.id}" ${subj.id === state.currentSubject ? 'selected' : ''}>${subj.name}</option>`
 ).join('');

 ['global-subject-selector', 'subject-selector'].forEach(id => {
 const el = document.getElementById(id);
 if (el) el.innerHTML = optionsHtml;
 });
}

function renderAll() {
 const year = state.schoolYear || 2026;
 document.querySelectorAll('.current-school-year-text').forEach(el => el.innerText = year);

 ['global-year-selector', 'report-year-selector'].forEach(id => {
 const el = document.getElementById(id);
 if (el) el.value = year;
 });

 const currentObj = GRADES.find(g => g.id === state.currentGrade);
 if (currentObj) {
 document.querySelectorAll('.current-grade-text').forEach(el => el.innerText = currentObj.name);
 }

 const gradeSelect = document.getElementById('global-grade-selector');
 if (gradeSelect) gradeSelect.value = state.currentGrade || '1B';

 ['global-subject-selector', 'subject-selector'].forEach(id => {
 const el = document.getElementById(id);
 if (el) el.value = state.currentSubject || 'lenguaje';
 });

 const headTeacherInput = document.getElementById('global-head-teacher');
 if (headTeacherInput) {
 const savedTeacher = state.headTeachers?.[state.currentGrade];
 if (savedTeacher !== undefined) {
 headTeacherInput.value = savedTeacher;
 } else {
 const defaultBadge = document.getElementById('header-teacher-badge');
 headTeacherInput.value = defaultBadge ? defaultBadge.innerText.trim() : '';
 }
 }

 const periodSelect = document.getElementById('global-period-selector');
 if (periodSelect) periodSelect.value = state.currentSemester || 'S1';

 renderStudentsList();
 renderGradeMatrix();
 renderAttendanceTable();
 updateStudentDropdowns();
 generateReport();

 const countBadge = document.getElementById('student-count-badge');
 if (countBadge) countBadge.innerText = getFilteredStudents().length;
 lucide.createIcons();
}

function getFilteredStudents() {
 return state.students.filter(s => s.grade === state.currentGrade);
}

function showToast(message, type = 'info') {
 const toast = document.getElementById('toast');
 const messageEl = document.getElementById('toast-message');
 const iconEl = document.getElementById('toast-icon');
 if (!toast || !messageEl || !iconEl) return;

 messageEl.innerText = message;
 if (type === 'success') iconEl.innerHTML = '<i data-lucide="check-circle" class="w-5 h-5 text-emerald-400"></i>';
 else if (type === 'error') iconEl.innerHTML = '<i data-lucide="alert-triangle" class="w-5 h-5 text-red-400"></i>';
 else iconEl.innerHTML = '<i data-lucide="info" class="w-5 h-5 text-blue-400"></i>';
 lucide.createIcons();

 toast.classList.remove('hidden', 'translate-y-2', 'opacity-0');
 toast.classList.add('flex', 'translate-y-0', 'opacity-100');

 setTimeout(() => {
 toast.classList.remove('flex', 'translate-y-0', 'opacity-100');
 toast.classList.add('hidden', 'translate-y-2', 'opacity-0');
 }, 3000);
}

function switchTab(tabId) {
 document.querySelectorAll('.tab-pane').forEach(el => el.classList.add('hidden'));
 document.getElementById(`tab-content-${tabId}`).classList.remove('hidden');

 document.querySelectorAll('#main-nav button').forEach(btn => {
 btn.classList.remove('bg-blue-50', 'text-blue-700');
 btn.classList.add('text-gray-600', 'hover:bg-gray-50');
 });

 const activeBtn = document.getElementById(`tab-btn-${tabId}`);
 if (activeBtn) {
 activeBtn.classList.remove('text-gray-600', 'hover:bg-gray-50');
 activeBtn.classList.add('bg-blue-50', 'text-blue-700');
 }

 renderAll();
}

function loadDemoData() {
 pushHistorySnapshot();
 const year = state.schoolYear || 2026;
 const namesPool = [
 { name: "Claudio Almonacid Vargas", rut: "22.104.384-K", grade: "1B" },
 { name: "María José Barrientos Soto", rut: "21.932.405-3", grade: "1B" },
 { name: "Constanza Delgado Pérez", rut: "22.012.941-2", grade: "1B" },
 { name: "Felipe González Lagos", rut: "21.584.903-8", grade: "2B" },
 { name: "Valentina Henríquez Maldonado", rut: "22.314.502-1", grade: "2B" },
 { name: "Alvarado Cisternas Ian Vicente", rut: "25.829.963-9", grade: "4B" },
 { name: "Diego Lagos Muñoz", rut: "20.593.184-2", grade: "5B" },
 { name: "Sofía Soto Aguilar", rut: "21.109.385-4", grade: "5B" },
 { name: "Andrés Silva Villanueva", rut: "20.392.482-K", grade: "8B" }
 ];

 state.students = [];
 state.grades = {};
 const globalClasses = 45;
 const marchDays = getSchoolDaysForMonth(`${year}-03`);

 namesPool.forEach((item, idx) => {
 const sId = 'student_demo_' + idx;
 const demoCal = {};
 marchDays.forEach((d, dIdx) => {
 if (dIdx < 12) {
 demoCal[d.iso] = (idx === 1 && dIdx === 4) ? 'J' : ((idx === 2 && dIdx % 3 === 0) ? 'A' : 'P');
 }
 });

 state.students.push({
 id: sId,
 name: item.name,
 rut: item.rut,
 grade: item.grade,
 attendance: { total: globalClasses, attended: globalClasses - Math.floor(Math.random() * 8) },
 attendanceCalendar: demoCal,
 attendanceObs: { S1: idx === 1 ? 'Licencia médica presentada en inspectoría' : '', S2: '' }
 });

 state.grades[sId] = { S1: {}, S2: {} };
 ['S1', 'S2'].forEach(sem => {
 SUBJECTS.forEach(sub => {
 const randomGrades = Array(10).fill(null);
 const notasALlenar = 3 + Math.floor(Math.random() * 3);
 if (sub.type === 'concept') {
 const conceptsPool = ['MB', 'MB', 'B', 'B', 'S', 'I'];
 for (let i = 0; i < notasALlenar; i++) {
 randomGrades[i] = conceptsPool[Math.floor(Math.random() * conceptsPool.length)];
 }
 } else {
 for (let i = 0; i < notasALlenar; i++) {
 randomGrades[i] = Math.round((3.8 + Math.random() * 3.2) * 10) / 10;
 }
 }
 state.grades[sId][sem][sub.id] = randomGrades;
 });
 });
 });

 syncState();
 renderAll();
 showToast('Datos demo multigrado cargados correctamente.', 'success');
}

function clearSystemData() {
 if (confirm('¿Desea restablecer a cero toda su base de datos? (Podrá revertirlo con el botón Deshacer).')) {
 pushHistorySnapshot();
 state.students = [];
 state.grades = {};
 syncState();
 renderAll();
 showToast('Datos limpiados del sistema.', 'info');
 }
}

function escapeHtml(text) {
 if (!text) return '';
 const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' };
 return String(text).replace(/[&<>"']/g, m => map[m]);
}
