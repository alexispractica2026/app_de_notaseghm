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
    const container = document.getElementById('grade-selector-container');
    container.innerHTML = GRADES.map(g => `
        <button onclick="selectGrade('${g.id}')" id="grade-btn-${g.id}" class="px-2.5 py-1.5 rounded-lg text-xs font-bold transition duration-150 border ${g.id === state.currentGrade ? 'bg-blue-800 text-white border-blue-900 shadow-inner' : 'bg-gray-100 hover:bg-gray-200 text-gray-700 border-gray-300'}">
            ${g.name}
        </button>
    `).join('');
}

function selectGrade(gradeId) {
    state.currentGrade = gradeId;
    syncState();
    
    GRADES.forEach(g => {
        const btn = document.getElementById(`grade-btn-${g.id}`);
        if (btn) {
            btn.className = g.id === gradeId
                ? "px-2.5 py-1.5 rounded-lg text-xs font-bold transition duration-150 border bg-blue-800 text-white border-blue-900 shadow-inner"
                : "px-2.5 py-1.5 rounded-lg text-xs font-bold transition duration-150 border bg-gray-100 hover:bg-gray-200 text-gray-700 border-gray-300";
        }
    });

    const currentObj = GRADES.find(g => g.id === gradeId);
    document.getElementById('current-course-display').innerText = currentObj.name;
    document.querySelectorAll('.current-grade-text').forEach(el => el.innerText = currentObj.name);

    const firstStudent = getFilteredStudents()[0];
    const classInput = document.getElementById('global-total-classes');
    if (firstStudent && firstStudent.attendance && classInput) {
        classInput.value = firstStudent.attendance.total;
    } else if (classInput) {
        classInput.value = 45;
    }

    renderAll();
}

function initializeSubjectsDropdown() {
    const dropdown = document.getElementById('subject-selector');
    dropdown.innerHTML = SUBJECTS.map(subj => 
        `<option value="${subj.id}" ${subj.id === state.currentSubject ? 'selected' : ''}>${subj.name}</option>`
    ).join('');
}

function renderAll() {
    const currentObj = GRADES.find(g => g.id === state.currentGrade);
    if (currentObj) {
        document.getElementById('current-course-display').innerText = currentObj.name;
        document.querySelectorAll('.current-grade-text').forEach(el => el.innerText = currentObj.name);
    }

    renderStudentsList();
    renderGradeMatrix();
    renderAttendanceTable();
    updateStudentDropdowns();
    generateReport();
    
    document.getElementById('student-count-badge').innerText = getFilteredStudents().length;
    lucide.createIcons();
}

function getFilteredStudents() {
    return state.students.filter(s => s.grade === state.currentGrade);
}

function showToast(message, type = 'info') {
    const toast = document.getElementById('toast');
    const messageEl = document.getElementById('toast-message');
    const iconEl = document.getElementById('toast-icon');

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
    const namesPool = [
        { name: "Claudio Almonacid Vargas", rut: "22.104.384-K", grade: "1B" },
        { name: "María José Barrientos Soto", rut: "21.932.405-3", grade: "1B" },
        { name: "Constanza Delgado Pérez", rut: "22.012.941-2", grade: "1B" },
        { name: "Felipe González Lagos", rut: "21.584.903-8", grade: "2B" },
        { name: "Valentina Henríquez Maldonado", rut: "22.314.502-1", grade: "2B" },
        { name: "Diego Lagos Muñoz", rut: "20.593.184-2", grade: "5B" },
        { name: "Sofía Soto Aguilar", rut: "21.109.385-4", grade: "5B" },
        { name: "Andrés Silva Villanueva", rut: "20.392.482-K", grade: "8B" },
        { name: "Francisca Vera Coronado", rut: "19.837.284-8", grade: "8B" }
    ];

    state.students = [];
    state.grades = {};
    const globalClasses = 45;

    namesPool.forEach((item, idx) => {
        const sId = 'student_demo_' + idx;
        state.students.push({
            id: sId,
            name: item.name,
            rut: item.rut,
            grade: item.grade,
            attendance: { total: globalClasses, attended: globalClasses - Math.floor(Math.random() * 8) }
        });

        state.grades[sId] = {};
        SUBJECTS.forEach(sub => {
            const randomGrades = Array(10).fill(null);
            const notasALlenar = 4 + Math.floor(Math.random() * 3);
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
            state.grades[sId][sub.id] = randomGrades;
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
    return text.replace(/[&<>"']/g, m => map[m]);
}
